import {Canvas as FabricCanvas, FabricImage, FabricObject, util} from 'fabric';
import {isCanvasGroup} from '../../lib/canvas.ts';
import {applyCurrentHouseDataToGroups} from '../../lib/house-visual-runtime.ts';
import {getPlanContraventamentoGeometry} from '../../lib/contraventamento-geometry.ts';
import {
  getPlanPilotiCenter,
  getPlanPilotiNameBackgroundColor,
  getPlanPilotiNameLabelPosition,
  getPlanPilotiValueLayout,
  PLAN_PILOTI_RADIUS_FACTOR,
} from '@/shared/lib/piloti-plan-layout.ts';
import {refreshResilientElevationDetails, restoreResilientElevationGroups} from '../../lib/house-view-groups.ts';
import {applyFieldAnalysisContraventamentos} from '../../lib/field-analysis-contraventamentos.ts';
import {canonicalizeProtectedImageSource, isProtectedImageSource, resolveProtectedImageSource} from '@/shared/lib/protected-image.ts';
import {refreshHouseGroupsOnCanvas} from '@/components/rac-editor/@canvas/lib';
import {
  type CanvasObject,
  canvasObjectProps,
  getCanvasGroupObjects,
  toCanvasGroup,
} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {addEmergencyElevationPanelSeparators} from '../../lib/factory/house/house-front-back.strategy.ts';
import {bindFenceScaling, refreshSiteElementGeometry} from '@/components/rac-editor/@canvas/lib/factory/elements/site.strategy.ts';
import {applyElementControlPolicy} from '@/components/rac-editor/@canvas/lib/factory/elements/shared.ts';
import {bindDirtRoadScaling} from '@/components/rac-editor/@canvas/lib/factory/elements/street.strategy.ts';
import {bindWallCanvasGroupScaling} from '@/components/rac-editor/@canvas/lib/factory/elements/wall.strategy.ts';
import {bindStairsCanvasGroupScaling} from '@/components/rac-editor/@canvas/lib/factory/elements/stairs.strategy.ts';
import {positionShapeLabel} from '@/components/rac-editor/@canvas/lib/factory/elements/shape-label-layout.ts';
import type {CanvasDocumentPort, CanvasImageExportOptions} from '@/components/rac-editor/@canvas/ports/CanvasDocumentPort.ts';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CONTRAVENTAMENTO_STROKE_WIDTH,
} from '@/shared/constants.ts';
import {
  CANVAS_STYLE,
  HOUSE_2D_STYLE,
  PILOTI_MASTER_STYLE,
  PILOTI_STYLE,
} from '@/shared/config.ts';
import {
  HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
  type HouseDrawingCanvasDocument,
  type HouseDrawingElementDocument,
  type HouseDrawingElementGeometry,
  type HouseDrawingPoint,
  isHouseDrawingCanvasDocument,
  isHouseDrawingElementShape,
  type JsonObject,
  type JsonValue,
} from '@/shared/types/house-drawing-document.ts';
import {getBathroomPilotiPlanLabel, getBathroomPilotiPlanLabelAbove, getBathroomPilotiPlanLabels} from '@/shared/lib/resilient-plan.ts';
import {offsetTopDoorMarkerFromPilotis} from '@/shared/lib/house-door-geometry.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {formatNivel, formatPilotiHeight} from '@/shared/types/piloti.ts';

const geometryKeys = [
  'left',
  'top',
  'width',
  'height',
  'scaleX',
  'scaleY',
  'angle',
  'skewX',
  'skewY',
  'radius',
  'x1',
  'y1',
  'x2',
  'y2',
] as const satisfies readonly (keyof HouseDrawingElementGeometry)[];

const styleKeys = [
  'fill',
  'stroke',
  'strokeWidth',
  'strokeDashArray',
  'strokeLineCap',
  'strokeLineJoin',
  'opacity',
  'paintFirst',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textAlign',
  'underline',
  'overline',
  'linethrough',
  'charSpacing',
  'backgroundColor',
  'visible',
  'selectable',
  'evented',
  'strokeUniform',
  'objectCaching',
  'originX',
  'originY',
  'hasControls',
  'hasBorders',
  'lockMovementX',
  'lockMovementY',
  'lockScalingX',
  'lockScalingY',
  'lockRotation',
  'flipX',
  'flipY',
  'lockScalingFlip',
] as const;

const resourceKeys = [
  'src',
  'storageUrl',
  'crossOrigin',
  'cropX',
  'cropY',
] as const;
const EXTERNAL_IMAGE_PROBE_TIMEOUT_MS = 2500;
const TRANSPARENT_IMAGE_DATA_URL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

const metadataKeys = canvasObjectProps.filter((key) => key !== 'myType' && key !== 'editorObjectId');
const exportVisualStyleKeys = ['fill', 'stroke', 'strokeWidth', 'strokeUniform', 'hoverCursor', 'visible'] as const;

interface ExportVisualSnapshot {
  object: CanvasObject;
  style: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toJsonValue(value: unknown): JsonValue | undefined {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value as JsonValue;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => toJsonValue(item))
      .filter((item): item is JsonValue => item !== undefined);
  }

  if (!isRecord(value)) return undefined;

  const jsonObject: JsonObject = {};
  Object.entries(value).forEach(([key, nested]) => {
    const jsonValue = toJsonValue(nested);
    if (jsonValue !== undefined) {
      jsonObject[key] = jsonValue;
    }
  });
  return jsonObject;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function normalizeFabricShape(value: unknown): HouseDrawingElementDocument['shape'] | null {
  const shape = readString(value)?.toLowerCase();
  if (!shape) return null;

  const normalized = shape === 'i-text' ? 'itext' : shape;
  return isHouseDrawingElementShape(normalized) ? normalized : null;
}

function isTextShape(shape: HouseDrawingElementDocument['shape']): boolean {
  return shape === 'itext' || shape === 'text' || shape === 'textbox';
}

function pickNumberRecord<TKeys extends readonly string[]>(
  source: Record<string, unknown>,
  keys: TKeys,
): Partial<Record<TKeys[number], number>> | undefined {
  const result: Partial<Record<TKeys[number], number>> = {};
  keys.forEach((key) => {
    const value = source[key];
    if (typeof value === 'number') {
      result[key] = value;
    }
  });
  return Object.keys(result).length > 0 ? result : undefined;
}

function pickPoints(value: unknown): HouseDrawingPoint[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const points = value
    .map((point) => {
      if (!isRecord(point)) return null;
      if (typeof point.x !== 'number' || typeof point.y !== 'number') return null;
      return {x: point.x, y: point.y};
    })
    .filter((point): point is HouseDrawingPoint => point !== null);

  return points.length > 0 ? points : undefined;
}

function pickGeometry(source: Record<string, unknown>): HouseDrawingElementGeometry | undefined {
  const geometry: HouseDrawingElementGeometry = {
    ...pickNumberRecord(source, geometryKeys),
  };
  const points = pickPoints(source.points);
  const path = toJsonValue(source.path);

  if (points) geometry.points = points;
  if (path !== undefined) geometry.path = path;

  return Object.keys(geometry).length > 0 ? geometry : undefined;
}

function pickJsonObject(source: Record<string, unknown>, keys: readonly string[]): JsonObject | undefined {
  const result: JsonObject = {};
  keys.forEach((key) => {
    const value = toJsonValue(source[key]);
    if (value !== undefined) {
      result[key] = value;
    }
  });
  return Object.keys(result).length > 0 ? result : undefined;
}

function serializeRasterStyleValue(value: unknown): JsonValue | undefined {
  if (!isRecord(value) || value.type !== 'pattern') return toJsonValue(value);

  const patternSource = value.source;
  if (isRecord(patternSource) && typeof patternSource.toDataURL === 'function') {
    try {
      return {
        ...value,
        source: patternSource.toDataURL('image/png'),
        crossOrigin: 'anonymous',
      } as JsonObject;
    } catch (error) {
      console.warn('[Canvas] Não foi possível serializar a textura raster do Pattern:', error);
    }
  }

  return toJsonValue(value);
}

function pickStyle(source: Record<string, unknown>): JsonObject | undefined {
  const style = pickJsonObject(source, styleKeys);
  if (!style) return undefined;

  for (const key of ['fill', 'stroke', 'backgroundColor'] as const) {
    if (!(key in source)) continue;
    const serialized = serializeRasterStyleValue(source[key]);
    if (serialized !== undefined) style[key] = serialized;
  }
  return style;
}

function pickResource(source: Record<string, unknown>): JsonObject | undefined {
  const resource = pickJsonObject(source, resourceKeys);
  if (!resource) return undefined;

  const storageUrl = resource.storageUrl;
  const src = resource.src;
  if (typeof storageUrl === 'string' && (
    /^data:image\//i.test(String(src ?? ''))
    || /^https?:\/\//i.test(String(src ?? ''))
    || /^\/manus-storage\//i.test(String(src ?? ''))
  )) {
    resource.src = storageUrl;
  }
  return resource;
}

function toDrawingElement(source: unknown, index: number, path = `${index}`): HouseDrawingElementDocument | null {
  if (!isRecord(source)) return null;

  const shape = normalizeFabricShape(source.type);
  if (!shape) return null;

  const kind = readString(source.myType) ?? shape;
  const id = readString(source.editorObjectId) ?? `${kind}-${path}`;
  const children = Array.isArray(source.objects)
    ? source.objects
      .map((child, childIndex) => toDrawingElement(child, childIndex, `${path}-${childIndex}`))
      .filter((child): child is HouseDrawingElementDocument => child !== null)
    : undefined;

  return {
    id,
    kind,
    shape,
    geometry: pickGeometry(source),
    style: pickStyle(source),
    text: readString(source.text) ?? undefined,
    metadata: pickJsonObject(source, metadataKeys),
    resource: pickResource(source),
    children: children && children.length > 0 ? children : undefined,
  };
}

function readFabricProperty(object: FabricObject, key: string): unknown {
  return (object as unknown as Record<string, unknown>)[key];
}

function readImageSourceWithoutFabricSerialization(image: FabricImage): string | null {
  const directSource = readString(readFabricProperty(image, 'src'));
  if (directSource) return directSource;

  const element = image.getElement();
  if ('src' in element && typeof element.src === 'string' && element.src.length > 0) {
    return element.src;
  }

  // A canvas-backed source is intentionally not converted to pixels here. If
  // it has no Storage reference, the safe snapshot omits it instead of
  // calling toDataURL and rethrowing a SecurityError from a tainted canvas.
  return null;
}

function toFabricSerializableObject(object: FabricObject): Record<string, unknown> {
  const group = 'getObjects' in object && typeof object.getObjects === 'function'
    ? object as FabricObject & {getObjects: () => FabricObject[]}
    : null;
  let nativeObject: Record<string, unknown> | null = null;
  if (!group && object.type !== 'image') {
    try {
      const serialized = object.toObject([...canvasObjectProps]);
      nativeObject = isRecord(serialized) ? serialized : null;
    } catch (error) {
      console.warn('[Canvas PDF export] Object serialization skipped native properties:', error);
    }
  }
  const source: Record<string, unknown> = isRecord(nativeObject)
    ? {...nativeObject}
    : {type: object.type};

  if (!nativeObject) {
    [...geometryKeys, ...styleKeys, ...metadataKeys].forEach((key) => {
      const value = readFabricProperty(object, key);
      if (value !== undefined) source[key] = value;
    });
  }

  const myType = readString(readFabricProperty(object, 'myType'));
  const editorObjectId = readString(readFabricProperty(object, 'editorObjectId'));
  const text = readFabricProperty(object, 'text');
  if (myType) source.myType = myType;
  if (editorObjectId) source.editorObjectId = editorObjectId;
  if (typeof text === 'string') source.text = text;

  if (object.type === 'image') {
    const image = object as FabricImage;
    const storageUrl = readString(readFabricProperty(image, 'storageUrl'));
    const elementSource = readImageSourceWithoutFabricSerialization(image);
    const src = storageUrl ?? elementSource;
    if (src) source.src = src;
    if (storageUrl) source.storageUrl = storageUrl;
    const crossOrigin = readFabricProperty(image, 'crossOrigin');
    if (crossOrigin !== undefined) source.crossOrigin = crossOrigin;
    for (const key of ['cropX', 'cropY']) {
      const value = readFabricProperty(image, key);
      if (value !== undefined) source[key] = value;
    }
  }

  if (group) {
    source.objects = group.getObjects().map((child) => toFabricSerializableObject(child));
  }

  return source;
}

function readCanvasObjectsForExport(canvas: FabricCanvas): unknown[] {
  if (typeof canvas.getObjects === 'function') {
    return canvas.getObjects().map((object) => {
      const serialized = toFabricSerializableObject(object);
      if (!object.group?.isType('ActiveSelection')) return serialized;

      // Durante a seleção múltipla, left/top pertencem à seleção, não ao
      // Canvas. Projete a transformação completa em um objeto temporário:
      // o autosave não pode desfazer a seleção nem alterar o desenho vivo.
      const absolute = new FabricObject({
        width: object.width,
        height: object.height,
        strokeWidth: object.strokeWidth,
        strokeUniform: object.strokeUniform,
        originX: object.originX,
        originY: object.originY,
      });
      util.applyTransformToObject(absolute, object.calcTransformMatrix());
      return {...serialized, ...util.saveObjectTransform(absolute)};
    });
  }

  const rawDocument = canvas.toJSON() as {objects?: unknown[]};
  return Array.isArray(rawDocument.objects) ? rawDocument.objects : [];
}

function normalizeStorageImageSource(source: unknown): unknown {
  if (typeof source !== 'string') return source;
  return canonicalizeProtectedImageSource(source);
}

function isSameOriginSource(source: string): boolean {
  if (/^(data:|blob:)/i.test(source)) return true;
  if (source.startsWith('/')) return true;
  try {
    return new URL(source, globalThis.location?.href).origin === globalThis.location?.origin;
  } catch {
    return false;
  }
}

function imageElementToDataUrl(element: Element): string {
  const width = 'naturalWidth' in element
    ? Number((element as HTMLImageElement).naturalWidth)
    : Number((element as HTMLCanvasElement).width);
  const height = 'naturalHeight' in element
    ? Number((element as HTMLImageElement).naturalHeight)
    : Number((element as HTMLCanvasElement).height);

  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw new Error('A imagem não possui dimensões renderizáveis.');
  }

  const raster = globalThis.document.createElement('canvas');
  raster.width = width;
  raster.height = height;
  const context = raster.getContext('2d');
  if (!context) throw new Error('Não foi possível criar o contexto de rasterização da imagem.');

  context.drawImage(element as CanvasImageSource, 0, 0, width, height);
  // This is intentionally done before Fabric receives the source. A failure
  // here means the image is not CORS-readable and must not enter the isolated
  // Fabric canvas at all.
  return raster.toDataURL('image/png');
}

async function loadFabricImageForExport(source: string): Promise<FabricImage> {
  source = await resolveProtectedImageSource(source);
  return new Promise((resolve, reject) => {
    const timeoutId = globalThis.setTimeout(() => {
      reject(new Error(`Tempo excedido ao carregar imagem externa após ${EXTERNAL_IMAGE_PROBE_TIMEOUT_MS} ms.`));
    }, EXTERNAL_IMAGE_PROBE_TIMEOUT_MS);

    FabricImage.fromURL(source, {crossOrigin: 'anonymous'}).then(
      (image) => {
        globalThis.clearTimeout(timeoutId);
        resolve(image);
      },
      (error) => {
        globalThis.clearTimeout(timeoutId);
        reject(error);
      },
    );
  });
}

async function sanitizeRasterStyleValue(value: JsonValue, markOmitted: () => void): Promise<JsonValue> {
  if (!isRecord(value) || (value.type !== 'pattern' && !('source' in value))) {
    return value;
  }

  const source = readString(value.source);
  if (!source) {
    markOmitted();
    return 'transparent';
  }
  if (/^(data:|blob:)/i.test(source)) return value;
  if (isSameOriginSource(source)) return value;

  let probe: FabricImage | null = null;
  try {
    probe = await loadFabricImageForExport(String(normalizeStorageImageSource(source)));
    return {
      ...value,
      source: imageElementToDataUrl(probe.getElement()),
      crossOrigin: 'anonymous',
    };
  } catch (error) {
    console.warn('[Canvas PDF export] Raster style omitted from isolated snapshot:', error);
    markOmitted();
    return 'transparent';
  } finally {
    probe?.dispose();
  }
}

async function sanitizeElementStyleForSafeExport(
  style: JsonObject | undefined,
  markOmitted: () => void,
): Promise<JsonObject | undefined> {
  if (!style) return undefined;

  const nextStyle = {...style};
  for (const key of ['fill', 'stroke', 'backgroundColor']) {
    const value = nextStyle[key];
    if (value === undefined) continue;
    nextStyle[key] = await sanitizeRasterStyleValue(value, markOmitted);
  }
  return nextStyle;
}

function getPlanPilotiCircles(children: HouseDrawingElementDocument[]) {
  return children.flatMap((element) => {
    const {geometry, metadata, style} = element;
    if (metadata?.isPilotiCircle !== true || typeof metadata.pilotiId !== 'string'
      || typeof geometry?.left !== 'number' || typeof geometry.top !== 'number') return [];
    const radius = geometry.radius ?? (geometry.width ?? 0) / 2;
    const radiusX = radius * Math.abs(geometry.scaleX ?? 1);
    const radiusY = radius * Math.abs(geometry.scaleY ?? 1);
    const centerX = geometry.left + (style?.originX === 'center' ? 0 : style?.originX === 'right' ? -radiusX : radiusX);
    const centerY = geometry.top + (style?.originY === 'center' ? 0 : style?.originY === 'bottom' ? -radiusY : radiusY);
    const scale = Math.max(Math.abs(geometry.scaleX ?? 1), Math.abs(geometry.scaleY ?? 1));
    const stroke = readFiniteNumber(style?.strokeWidth) * (style?.strokeUniform === true ? 1 : scale);
    return [{id: metadata.pilotiId, x: centerX, z: centerY, radiusX, radius: radiusY,
      paintedRadius: Math.max(radiusX, radiusY) + stroke / 2, element, baseRadius: radius}];
  });
}

function getPlanRect(element: HouseDrawingElementDocument | undefined) {
  const {geometry, style} = element ?? {};
  if (typeof geometry?.left !== 'number' || typeof geometry.top !== 'number'
    || !geometry.width || !geometry.height) return undefined;
  const width = geometry.width * Math.abs(geometry.scaleX ?? 1);
  const height = geometry.height * Math.abs(geometry.scaleY ?? 1);
  return {
    x: geometry.left + (style?.originX === 'center' ? 0 : style?.originX === 'right' ? -width / 2 : width / 2),
    y: geometry.top + (style?.originY === 'center' ? 0 : style?.originY === 'bottom' ? -height / 2 : height / 2),
    width,
    height,
  };
}

function positionPlanDoorMarkers(children: HouseDrawingElementDocument[], circles: ReturnType<typeof getPlanPilotiCircles>) {
  const isVisibleDoor = (child: HouseDrawingElementDocument) =>
    child.metadata?.isTopDoorMarker === true && child.style?.visible !== false;
  const markerIndex = children.findIndex(isVisibleDoor);
  const body = getPlanRect(children.find(({metadata}) => metadata?.isHouseBody === true));
  if (!body || markerIndex === -1) return children;

  const paintedCircles = circles.filter(({radius}) => radius > 0).map(({x, z, paintedRadius}) => ({x, y: z, radius: paintedRadius}));
  const stairs = children.filter((child) => child.metadata?.isAutoStairs === true && child.style?.visible !== false);
  const stairRects = stairs.map(getPlanRect).filter((rect) => rect !== undefined);
  const positioned = children.map((child) => {
    if (!isVisibleDoor(child)) return child;
    const direction = child.metadata.doorMarkerSide;
    const rect = getPlanRect(child);
    if (!rect || (direction !== 'top' && direction !== 'bottom' && direction !== 'left' && direction !== 'right')) return child;
    const vertical = direction === 'left' || direction === 'right';
    const outward = direction === 'left' || direction === 'top' ? -1 : 1;
    const edge = child.children?.find(({shape}) => shape === 'rect');
    const normalScale = Math.abs((vertical ? child.geometry?.scaleX : child.geometry?.scaleY) ?? 1);
    const edgeScale = edge?.style?.strokeUniform === true
      ? 1 : Math.abs((vertical ? edge?.geometry?.scaleX : edge?.geometry?.scaleY) ?? 1);
    const {x, y} = offsetTopDoorMarkerFromPilotis({
      ...rect, direction,
      edgeStroke: readFiniteNumber(edge?.style?.strokeWidth) * normalScale * edgeScale,
      x: vertical ? body.x + outward * body.width / 2 : rect.x,
      y: vertical ? rect.y : body.y + outward * body.height / 2,
    }, paintedCircles, stairRects);
    if (x === rect.x && y === rect.y) return child;
    return {
      ...child,
      geometry: {...child.geometry, left: x, top: y},
      style: {...child.style, originX: 'center', originY: 'center'},
    };
  });
  // Nas plantas salvas pela versão anterior, a escada podia encobrir o texto da porta.
  const stairsAboveDoor = stairs.filter((stair) => children.indexOf(stair) > markerIndex);
  if (!stairsAboveDoor.length) return positioned;
  return [
    ...positioned.slice(0, markerIndex),
    ...stairsAboveDoor,
    ...positioned.slice(markerIndex).filter((child) => !stairsAboveDoor.includes(child)),
  ];
}

function isPlanDocument({kind, metadata}: HouseDrawingElementDocument): boolean {
  return kind === 'house' && (metadata?.houseViewType === 'top' || metadata?.houseView === 'top');
}

function positionPlanBrace(element: HouseDrawingElementDocument, circles: ReturnType<typeof getPlanPilotiCircles>) {
  const {metadata, shape, style} = element;
  if (metadata?.isContraventamento !== true || shape !== 'rect') return element;
  const side = metadata.contraventamentoSide;
  if (side !== 'left' && side !== 'right' && side !== 'top' && side !== 'bottom') return element;

  const vertical = side === 'left' || side === 'right';
  const axisIndex = vertical ? metadata.contraventamentoCol : metadata.contraventamentoRow;
  const start = vertical ? metadata.contraventamentoStartRow : metadata.contraventamentoStartCol;
  const end = vertical ? metadata.contraventamentoEndRow : metadata.contraventamentoEndCol;
  if (typeof axisIndex !== 'number' || typeof start !== 'number' || typeof end !== 'number') return element;

  const supports = circles.filter(({id, radius}) => {
    const match = /^piloti_(\d)_(\d)$/.exec(id);
    if (!match || radius <= 0) return false;
    const axis = Number(match[vertical ? 1 : 2]);
    const index = Number(match[vertical ? 2 : 1]);
    return axis === axisIndex && index >= Math.min(start, end) && index <= Math.max(start, end);
  }).map(({x, z, radiusX, radius}) => ({
    x, y: z, radiusX, radiusY: radius,
  }));
  const strokeWidth = CONTRAVENTAMENTO_STROKE_WIDTH;
  const geometry = getPlanContraventamentoGeometry(side, supports, strokeWidth);
  if (!geometry) return element;
  return {
    ...element, geometry: {...element.geometry, ...geometry, scaleX: 1, scaleY: 1},
    style: {...style, strokeWidth, strokeUniform: true, originX: 'left', originY: 'top'},
  };
}

function resolvePlanChildren(document: HouseDrawingElementDocument, scaleStrokes = false): HouseDrawingElementDocument[] | undefined {
  const {children} = document;
  if (!children || !isPlanDocument(document)) {
    return children;
  }

  const storedCircles = getPlanPilotiCircles(children);
  const levelsById = new Map(children.filter(({metadata}) => metadata?.isPilotiNivelText === true)
    .map((element) => [element.metadata.pilotiId, element]));
  const body = getPlanRect(children.find(({metadata}) => metadata?.isHouseBody === true));
  // A fábrica antiga gravava a planta do banheiro como o retângulo branco logo após o corpo da casa.
  const [first, second] = children;
  const legacyBathroomFootprint = first?.metadata?.isHouseBody === true
    && second?.kind === 'rect' && second.shape === 'rect' && second.style?.fill === HOUSE_2D_STYLE.surfaceBackgroundColor
    && second.style.strokeWidth === 0 && second.style.selectable === false && second.style.evented === false
    && storedCircles.some(({id}) => getBathroomPilotiPlanLabel(id) !== undefined)
    ? second : undefined;
  const bathroom = getPlanRect(children.find(({metadata}) => metadata?.isResilientBathroomFootprint === true) ?? legacyBathroomFootprint);
  const {scaleX = 1, scaleY = 1, skewX = 0, skewY = 0} = document.geometry ?? {};
  // Distância perpendicular em cada eixo em relação à espessura fixa do traço no Canvas.
  const [a, b, c, d] = util.composeMatrix({scaleX, scaleY, skewX, skewY});
  const determinant = Math.abs(a * d - b * c);
  const strokeScale = scaleStrokes || !determinant ? undefined : {
    x: determinant / Math.hypot(c, d), y: determinant / Math.hypot(a, b),
  };
  const migratedCircles = new Map(storedCircles.map((circle) => {
    const {id, element, baseRadius} = circle;
    if (baseRadius <= 0) return [element, element];

    const hasInlineLevel = /^-?\d+,\d{2}$/.test(levelsById.get(id)?.text ?? '');
    const growth = hasInlineLevel ? 1 : PLAN_PILOTI_RADIUS_FACTOR;
    const radius = baseRadius * growth;
    const visualRadius = Math.max(circle.radiusX, circle.radius) * growth;
    const bounds = getBathroomPilotiPlanLabel(id) ? bathroom : body;
    const center = {x: circle.x, y: circle.z};
    const {x, y} = bounds ? getPlanPilotiCenter(center, visualRadius, {
      left: bounds.x - bounds.width / 2,
      top: bounds.y - bounds.height / 2,
      width: bounds.width,
      height: bounds.height,
    }, id, undefined, undefined, strokeScale) : center;
    return [element, {
      ...element,
      geometry: {...element.geometry, left: x, top: y, radius, width: radius * 2, height: radius * 2},
      style: {...element.style, originX: 'center', originY: 'center'},
    } satisfies HouseDrawingElementDocument];
  }));
  const migratedChildren = children.map((child) => migratedCircles.get(child) ?? child);
  const circles = getPlanPilotiCircles(migratedChildren);
  const circlesById = new Map(circles.map((circle) => [circle.id, circle]));
  const bathroomLabels = getBathroomPilotiPlanLabels(circles);
  const positionedNames = positionPlanDoorMarkers(migratedChildren, circles).map((child): HouseDrawingElementDocument => {
    const {geometry, metadata} = child;
    if (metadata?.isContraventamento === true) return positionPlanBrace(child, circles);
    if (child.shape === 'line' && child.style?.strokeUniform === false
      && (metadata?.isHouseBorderEdge === true || bathroom)) {
      return {...child, style: {...child.style, strokeUniform: true}};
    }
    if (metadata?.isResilientBathroomFootprint === true || child === legacyBathroomFootprint) {
      return {
        ...child,
        metadata: {...metadata, isResilientBathroomFootprint: true},
        style: {...child.style, fill: HOUSE_2D_STYLE.bathroomPlanBackgroundColor},
      };
    }
    const id = metadata?.pilotiId;
    if (typeof id !== 'string') return child;
    const circle = circlesById.get(id);
    if (metadata?.isPilotiHitArea === true && circle?.radius) {
      return {
        ...child,
        geometry: {...geometry, left: circle.x, top: circle.z},
        style: {...child.style, originX: 'center', originY: 'center'},
      };
    }
    if (metadata?.isPilotiNameLabel !== true) return child;
    const label = bathroomLabels.get(id);
    const named = {
      ...child,
      text: label ?? child.text,
      style: {...child.style, backgroundColor: getPlanPilotiNameBackgroundColor(id)},
    };
    if (!circle?.radius || typeof geometry?.height !== 'number') return named;
    const labelAbove = getBathroomPilotiPlanLabelAbove(label) ?? id.endsWith('_2');
    const position = getPlanPilotiNameLabelPosition({
      centerX: circle.x, centerY: circle.z, radius: circle.radius,
      nameHeight: geometry.height * Math.abs(geometry.scaleY ?? 1),
      labelAbove,
    });
    return {
      ...named,
      geometry: {...geometry, ...position},
      style: {...named.style, originX: 'center', originY: 'center'},
    };
  });
  const sizesById = new Map(children.filter(({metadata}) => metadata?.isPilotiText === true)
    .map((element) => [element.metadata.pilotiId, element]));
  const positionedValues = circles.filter(({radius}) => radius > 0).flatMap((circle): HouseDrawingElementDocument[] => {
    const {id, x, z, radius, element} = circle;
    const {sizeOffsetY, levelOffsetY, sizeFontSize, levelFontSize} = getPlanPilotiValueLayout(radius);
    const level = levelsById.get(id);
    const size = sizesById.get(id);
    const parsedLevel = Number.parseFloat((level?.text ?? '').replace(/^Nível\s*=\s*/i, '').replace(',', '.'));
    const nivel = readFiniteNumber(element.metadata?.pilotiNivel, Number.isFinite(parsedLevel) ? parsedLevel : DEFAULT_HOUSE_PILOTI.nivel);
    const height = readFiniteNumber(element.metadata?.pilotiHeight, Number.NaN);
    const style = {visible: true, originX: 'center', originY: 'center', selectable: false, evented: false, fontFamily: CANVAS_STYLE.fontFamily};
    return [{
      ...size,
      id: size?.id ?? `${element.id}-size`,
      kind: 'pilotiText', shape: 'itext',
      text: Number.isFinite(height) ? formatPilotiHeight(height) : (size?.text || formatPilotiHeight(DEFAULT_HOUSE_PILOTI.height)),
      metadata: {...size?.metadata, pilotiId: id, isPilotiText: true},
      geometry: {left: x, top: z + sizeOffsetY},
      style: {fill: PILOTI_STYLE.strokeColor, ...size?.style, ...style, fontSize: sizeFontSize},
    }, {
      ...level,
      id: level?.id ?? `${element.id}-level`,
      kind: 'pilotiNivelText', shape: 'itext',
      text: formatNivel(nivel),
      metadata: {...level?.metadata, pilotiId: id, isPilotiNivelText: true},
      geometry: {left: x, top: z + levelOffsetY},
      style: {...level?.style, ...style, backgroundColor: 'transparent', fill: PILOTI_MASTER_STYLE.strokeColor, fontSize: levelFontSize, fontWeight: 'bold'},
    }];
  });
  const isPilotiName = ({metadata}: HouseDrawingElementDocument) => metadata?.isPilotiNameLabel === true;
  const isPilotiCircle = ({metadata}: HouseDrawingElementDocument) => metadata?.isPilotiCircle === true;
  const isReplacedValue = ({metadata}: HouseDrawingElementDocument) =>
    typeof metadata?.pilotiId === 'string' && circlesById.has(metadata.pilotiId)
    && (metadata.isPilotiText === true || metadata.isPilotiNivelText === true);
  const base = positionedNames.filter((element) => !isPilotiName(element) && !isPilotiCircle(element) && !isReplacedValue(element));
  const firstBrace = base.findIndex(({metadata}) => metadata?.isContraventamento === true);
  const isHitArea = ({metadata}: HouseDrawingElementDocument) => metadata?.isPilotiHitArea === true;
  const surface = firstBrace === -1 ? base : [
    ...base.slice(0, firstBrace),
    ...base.slice(firstBrace).filter(isHitArea),
    ...base.slice(firstBrace).filter((element) => !isHitArea(element)),
  ];
  const orderedChildren = [
    ...surface,
    ...positionedNames.filter(isPilotiCircle),
    ...positionedValues,
    ...positionedNames.filter(isPilotiName),
  ];
  if (!positionedNames.some(({metadata}) => metadata?.isPilotiNameLabel === true
    && typeof metadata.pilotiId === 'string' && bathroomLabels.has(metadata.pilotiId))) {
    return orderedChildren;
  }

  // Plantas antigas já trazem o desenho estático serializado dentro do grupo da casa.
  return orderedChildren.flatMap((child) => {
    const {kind, shape, style, text, metadata} = child;
    if (metadata?.isResilientBathroomFootprint === true
      || kind !== shape || style?.selectable !== false || style.evented !== false) return [child];
    if ((shape === 'rect' && style.fill === '#eff9fc')
      || (shape === 'text' && (text === 'Vaso' || text === 'Pia' || text === 'Box'))) {
      return [];
    }
    if (shape === 'line' && style.stroke === '#1587ab') {
      return [{
        ...child,
        style: {...style, stroke: HOUSE_2D_STYLE.outlineStrokeColor, strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth},
      }];
    }
    return [child];
  });
}

function restoreElevationWithoutBathroomLevelGuides(document: HouseDrawingElementDocument): HouseDrawingElementDocument {
  const version = document.metadata?.resilientElevationGeometryVersion;
  if (document.kind !== 'house' || document.shape !== 'group' || (version !== 9 && version !== 10 && version !== 11)) return document;

  return {
    ...document,
    // A versão 8 já contém o contorno e os dois pilotis projetados.
    metadata: {...document.metadata, resilientElevationGeometryVersion: 8},
    children: document.children?.filter(({shape, style, metadata}) => {
      const id = metadata?.pilotiId;
      return !(shape === 'line' && style?.stroke === '#15546c' && typeof id === 'string' && getBathroomPilotiPlanLabel(id));
    }),
  };
}

function toRuntimePayload(element: HouseDrawingElementDocument): Record<string, unknown> {
  const document = restoreElevationWithoutBathroomLevelGuides(element);
  const text = document.text !== undefined
    ? document.text
    : isTextShape(document.shape)
      ? ''
      : undefined;

  const children = resolvePlanChildren(document);
  const payload: Record<string, unknown> = {
    type: document.shape,
    ...document.geometry,
    ...document.style,
    ...document.metadata,
    ...document.resource,
    myType: document.kind,
    editorObjectId: document.id,
    ...(text !== undefined ? {text} : {}),
    ...(children ? {objects: children.map(toRuntimePayload)} : {}),
  };

  if (document.shape === 'image') {
    payload.src = normalizeStorageImageSource(payload.src);
    payload.storageUrl = normalizeStorageImageSource(payload.storageUrl);
    const source = payload.src;
    const hasExternalSource = typeof source === 'string' && !/^(data:|blob:)/i.test(source);
    if (hasExternalSource && (payload.crossOrigin === undefined || payload.crossOrigin === null || payload.crossOrigin === '')) {
      payload.crossOrigin = 'anonymous';
    }
  }

  return payload;
}

function collectExportVisualObjects(canvas: FabricCanvas): CanvasObject[] {
  return canvas.getObjects()
    .flatMap((item) => {
      const group = toCanvasGroup(item);
      if (!group || group.myType !== 'house') return [];

      return getCanvasGroupObjects(group).filter((object) => (
        object.isPilotiCircle
        || object.isPilotiRect
        || object.isHouseBorderEdge
        || (object.isPilotiNameLabel && (group.houseViewType === 'top' || group.houseView === 'top'))
      ));
    });
}

async function hydrateProtectedImages(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const result = {...payload};
  if (typeof result.src === 'string' && isProtectedImageSource(result.src)) {
    result.storageUrl = result.storageUrl ?? result.src;
    try {
      result.src = await resolveProtectedImageSource(result.src);
    } catch (error) {
      // Uma foto protegida não pode impedir que paredes, portas e demais
      // objetos vetoriais sejam restaurados. O recurso continua referenciado
      // em storageUrl para que uma nova hidratação possa tentar carregá-lo.
      console.debug('[Canvas] Imagem protegida indisponível durante a hidratação; mantendo o desenho restante.', error);
      result.src = TRANSPARENT_IMAGE_DATA_URL;
    }
  }
  if (Array.isArray(result.objects)) {
    result.objects = await Promise.all(result.objects.map(hydrateProtectedImages));
  }
  return result;
}

type FabricRuntimePayload = Record<string, unknown>;
const canvasWithIncompleteDocument = new WeakMap<FabricCanvas, boolean>();

/**
 * Tenta restaurar exatamente o conjunto recebido, sem deixar uma falha
 * parcial contaminar o estado visual anterior da tentativa.
 */
async function tryLoadRuntimePayloads(
  canvas: FabricCanvas,
  payloads: FabricRuntimePayload[],
): Promise<boolean> {
  canvas.clear();
  try {
    await canvas.loadFromJSON({objects: payloads});
    return true;
  } catch {
    canvas.clear();
    return false;
  }
}

/**
 * Recupera grupos Fabric em que apenas um filho legado/incompatível quebrou a
 * hidratação. O preview já faz esse tipo de sanitização; o Canvas vivo precisa
 * aplicar a mesma tolerância sem descartar os demais objetos.
 */
async function recoverRuntimePayload(
  canvas: FabricCanvas,
  payload: FabricRuntimePayload,
): Promise<{payload: FabricRuntimePayload; omittedCount: number} | null> {
  if (!Array.isArray(payload.objects)) return null;

  const recoveredChildren: FabricRuntimePayload[] = [];
  let omittedCount = 0;
  for (const child of payload.objects) {
    if (!isRecord(child)) {
      omittedCount += 1;
      continue;
    }
    const childPayload = child as FabricRuntimePayload;
    if (await tryLoadRuntimePayloads(canvas, [childPayload])) {
      recoveredChildren.push(childPayload);
      continue;
    }

    const recoveredChild = await recoverRuntimePayload(canvas, childPayload);
    if (recoveredChild && await tryLoadRuntimePayloads(canvas, [recoveredChild.payload])) {
      recoveredChildren.push(recoveredChild.payload);
      omittedCount += recoveredChild.omittedCount;
    } else {
      omittedCount += 1;
    }
  }

  return recoveredChildren.length > 0
    ? {payload: {...payload, objects: recoveredChildren}, omittedCount}
    : null;
}

async function loadRuntimePayloadsWithRecovery(
  canvas: FabricCanvas,
  payloads: FabricRuntimePayload[],
): Promise<{loaded: boolean; omittedCount: number}> {
  if (await tryLoadRuntimePayloads(canvas, payloads)) {
    return {loaded: true, omittedCount: 0};
  }

  const recoveredPayloads: FabricRuntimePayload[] = [];
  let omittedCount = 0;
  for (const payload of payloads) {
    if (await tryLoadRuntimePayloads(canvas, [...recoveredPayloads, payload])) {
      recoveredPayloads.push(payload);
      continue;
    }

    const recovered = await recoverRuntimePayload(canvas, payload);
    if (recovered && await tryLoadRuntimePayloads(canvas, [...recoveredPayloads, recovered.payload])) {
      recoveredPayloads.push(recovered.payload);
      omittedCount += recovered.omittedCount;
    } else {
      omittedCount += 1;
    }
  }

  const loaded = await tryLoadRuntimePayloads(canvas, recoveredPayloads);
  return {loaded, omittedCount};
}

function captureExportVisualState(canvas: FabricCanvas): ExportVisualSnapshot[] {
  return collectExportVisualObjects(canvas).map((object) => ({
    object,
    style: Object.fromEntries(
      exportVisualStyleKeys.map((key) => [key, object[key]]),
    ),
  }));
}

function applyCleanExportVisualState(canvas: FabricCanvas, options?: CanvasImageExportOptions): void {
  collectExportVisualObjects(canvas).forEach((object) => {
    if (object.isPilotiNameLabel && options?.showPilotiLabelsOnTopView !== undefined) {
      object.set({visible: options.showPilotiLabelsOnTopView});
      object.dirty = true;
      return;
    }
    if (object.isPilotiCircle || object.isPilotiRect) {
      const isRect = Boolean(object.isPilotiRect);
      const isMaster = Boolean(object.pilotiIsMaster);

      object.set({
        fill: isMaster ? PILOTI_MASTER_STYLE.fillColor : PILOTI_STYLE.fillColor,
        stroke: isMaster ? PILOTI_MASTER_STYLE.strokeColor : PILOTI_STYLE.strokeColor,
        strokeWidth: isMaster
          ? (isRect ? PILOTI_MASTER_STYLE.strokeWidth : PILOTI_MASTER_STYLE.strokeWidthTopView)
          : (isRect ? PILOTI_STYLE.strokeWidth : PILOTI_STYLE.strokeWidthTopView),
        strokeUniform: true,
        hoverCursor: 'default',
      });
      object.dirty = true;
      return;
    }

    if (object.isHouseBorderEdge) {
      object.set({
        stroke: HOUSE_2D_STYLE.outlineStrokeColor,
        strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
        hoverCursor: 'default',
      });
      object.dirty = true;
    }
  });
}

function restoreExportVisualState(snapshot: ExportVisualSnapshot[]): void {
  snapshot.forEach(({object, style}) => {
    object.set(style);
    object.dirty = true;
  });
}

function restoreCanvasRuntimeBehaviors(canvas: FabricCanvas): void {
  canvas.getObjects().forEach((object) => {
    const group = toCanvasGroup(object);
    if (!group) return;
    const kind = group.myType;
    applyElementControlPolicy(group);
    refreshSiteElementGeometry(group);
    if (kind === 'street' && group.streetVariant === 'dirt') bindDirtRoadScaling(group);
    if (kind === 'wall') bindWallCanvasGroupScaling(group);
    if (kind === 'fence') bindFenceScaling(group);
    if (kind === 'stairs') bindStairsCanvasGroupScaling(group);
    if (kind === 'wall' || kind === 'square' || kind === 'circle' || kind === 'triangle') {
      positionShapeLabel(group, kind);
    }
  });
}

function collectFabricImages(objects: FabricObject[]): FabricImage[] {
  return objects.flatMap((object) => {
    if (object.type === 'image') return [object as FabricImage];

    const nestedObjects = 'getObjects' in object && typeof object.getObjects === 'function'
      ? object.getObjects()
      : [];
    return collectFabricImages(nestedObjects);
  });
}

async function prepareImageAssetsForExport(canvas: FabricCanvas): Promise<() => void> {
  const visibilitySnapshot = new Map<FabricImage, boolean>();
  const images = collectFabricImages(canvas.getObjects());

  await Promise.all(images.map(async (image) => {
    const src = image.getSrc();
    if (!src || /^(data:|blob:)/i.test(src)) return;

    visibilitySnapshot.set(image, image.visible !== false);
    try {
      const rehydrated = await FabricImage.fromURL(await resolveProtectedImageSource(src), {crossOrigin: 'anonymous'});
      image.setElement(rehydrated.getElement());
      image.set({crossOrigin: 'anonymous'});
      image.setCoords();
      image.dirty = true;
    } catch (error) {
      // Uma imagem legada sem CORS não pode contaminar a captura inteira. Ela
      // fica temporariamente invisível e volta ao estado original ao final.
      console.warn('[Canvas PDF export] Image could not be rehydrated:', error);
      image.set({visible: false});
      image.dirty = true;
    }
  }));

  canvas.requestRenderAll();
  return () => {
    visibilitySnapshot.forEach((visible, image) => {
      image.set({visible});
      image.dirty = true;
    });
    canvas.requestRenderAll();
  };
}

async function sanitizeElementForSafeExport(
  element: HouseDrawingElementDocument,
  markOmitted: () => void,
): Promise<HouseDrawingElementDocument | null> {
  const children = element.children
    ? (await Promise.all(element.children.map((child) => sanitizeElementForSafeExport(child, markOmitted))))
      .filter((child): child is HouseDrawingElementDocument => child !== null)
    : undefined;

  const style = await sanitizeElementStyleForSafeExport(element.style, markOmitted);

  if (element.shape !== 'image') {
    return children || style
      ? {...element, ...(style ? {style} : {}), ...(children ? {children} : {})}
      : element;
  }

  const resource = element.resource;
  const source = readString(resource?.src) ?? readString(resource?.storageUrl);
  if (!source) {
    markOmitted();
    return null;
  }

  const normalizedSource = String(normalizeStorageImageSource(source));
  if (isSameOriginSource(normalizedSource)) {
    return {
      ...element,
      ...(style ? {style} : {}),
      resource: {
        ...resource,
        src: normalizedSource,
      },
      ...(children ? {children} : {}),
    };
  }

  let probe: FabricImage | null = null;
  try {
    // This is deliberately performed before Fabric receives the document. If
    // the response has no CORS permission, the object is omitted before any
    // pixel can reach the temporary canvas.
    probe = await loadFabricImageForExport(normalizedSource);
    const dataUrl = imageElementToDataUrl(probe.getElement());

    return {
      ...element,
      ...(style ? {style} : {}),
      resource: {
        ...resource,
        src: dataUrl,
      },
      ...(children ? {children} : {}),
    };
  } catch (error) {
    console.warn('[Canvas PDF export] Image omitted from isolated snapshot:', error);
    markOmitted();
    return null;
  } finally {
    probe?.dispose();
  }
}

export async function sanitizeCanvasDocumentForSafeExport(
  document: HouseDrawingCanvasDocument,
): Promise<{document: HouseDrawingCanvasDocument; hasOmittedRasterSources: boolean}> {
  let hasOmittedRasterSources = false;
  const markOmitted = () => { hasOmittedRasterSources = true; };
  const objects = await Promise.all(document.objects.map((object) => sanitizeElementForSafeExport(object, markOmitted)));
  return {
    document: {
      ...document,
      objects: objects.filter((object): object is HouseDrawingElementDocument => object !== null),
    },
    hasOmittedRasterSources,
  };
}

function isSecurityError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'SecurityError'
    : error instanceof Error && /tainted canvases|not be exported/i.test(error.message);
}

function isRasterBackedStyleValue(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.type === 'pattern') return true;
  return 'source' in value && value.source !== undefined;
}

function removeRasterSourcesFromDocument(
  document: HouseDrawingCanvasDocument,
): {document: HouseDrawingCanvasDocument; changed: boolean} {
  let changed = false;
  const removeRasterSources = (objects: HouseDrawingElementDocument[]): HouseDrawingElementDocument[] => objects
    .flatMap((object) => {
      if (object.shape === 'image') {
        changed = true;
        return [];
      }

      let style = object.style;
      if (style) {
        const nextStyle = {...style};
        (['fill', 'stroke', 'backgroundColor'] as const).forEach((key) => {
          if (!isRasterBackedStyleValue(nextStyle[key])) return;
          nextStyle[key] = 'transparent';
          changed = true;
        });
        style = nextStyle;
      }

      return [{
        ...object,
        ...(style ? {style} : {}),
        ...(object.children ? {children: removeRasterSources(object.children)} : {}),
      }];
    });

  return {
    document: {...document, objects: removeRasterSources(document.objects)},
    changed,
  };
}

function createIsolatedCanvas(width: number, height: number): {
  canvas: FabricCanvas;
  element: HTMLCanvasElement;
} {
  const element = globalThis.document.createElement('canvas');
  element.width = width;
  element.height = height;
  element.style.position = 'fixed';
  element.style.left = '-10000px';
  element.style.top = '0';
  element.setAttribute('aria-hidden', 'true');
  globalThis.document.body.appendChild(element);

  return {
    element,
    canvas: new FabricCanvas(element, {
      width,
      height,
      backgroundColor: CANVAS_STYLE.backgroundColor,
      renderOnAddRemove: false,
    }),
  };
}

function readFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readStyleString(style: JsonObject | undefined, key: string, fallback: string): string {
  const value = style?.[key];
  return typeof value === 'string' ? value : fallback;
}

function applySafe2DStyle(context: CanvasRenderingContext2D, element: HouseDrawingElementDocument): void {
  const style = element.style;
  context.globalAlpha = Math.max(0, Math.min(1, readFiniteNumber(style?.opacity, 1)));
  context.fillStyle = readStyleString(style, 'fill', 'transparent');
  context.strokeStyle = readStyleString(style, 'stroke', 'transparent');
  context.lineWidth = Math.max(0, readFiniteNumber(style?.strokeWidth, 1));
  context.lineCap = readStyleString(style, 'strokeLineCap', 'butt') as CanvasLineCap;
  context.lineJoin = readStyleString(style, 'strokeLineJoin', 'miter') as CanvasLineJoin;
  const dash = style?.strokeDashArray;
  context.setLineDash?.(Array.isArray(dash) ? dash.filter((item): item is number => typeof item === 'number' && item >= 0 && Number.isFinite(item)) : []);
  context.font = `${readStyleString(style, 'fontWeight', 'normal')} ${readFiniteNumber(style?.fontSize, 16)}px ${readStyleString(style, 'fontFamily', 'sans-serif')}`;
  context.textAlign = readStyleString(style, 'textAlign', 'left') as CanvasTextAlign;
  context.textBaseline = 'middle';
}

function drawSafe2DElement(
  context: CanvasRenderingContext2D,
  element: HouseDrawingElementDocument,
): void {
  if (element.style?.visible === false) return;
  if (element.shape === 'image') return;

  const geometry = element.geometry ?? {};
  const left = readFiniteNumber(geometry.left);
  const top = readFiniteNumber(geometry.top);
  const width = readFiniteNumber(geometry.width);
  const height = readFiniteNumber(geometry.height);
  const scaleX = readFiniteNumber(geometry.scaleX, 1);
  const scaleY = readFiniteNumber(geometry.scaleY, 1);
  const angle = readFiniteNumber(geometry.angle) * Math.PI / 180;

  context.save();
  context.translate(left, top);
  context.rotate(angle);
  context.scale(scaleX * (element.style?.flipX === true ? -1 : 1),
    scaleY * (element.style?.flipY === true ? -1 : 1));
  applySafe2DStyle(context, element);

  if (element.shape === 'group') {
    const group = restoreElevationWithoutBathroomLevelGuides(element);
    resolvePlanChildren(group, true)?.forEach((child) => drawSafe2DElement(context, child));
    context.restore();
    return;
  }

  const drawFillAndStroke = () => {
    if (context.fillStyle !== 'transparent') context.fill();
    if (context.strokeStyle !== 'transparent' && context.lineWidth > 0) context.stroke();
  };

  context.beginPath();
  switch (element.shape) {
    case 'circle':
      context.arc(0, 0, readFiniteNumber(geometry.radius, Math.max(width, height) / 2), 0, Math.PI * 2);
      drawFillAndStroke();
      break;
    case 'triangle':
      context.moveTo(0, -height / 2);
      context.lineTo(width / 2, height / 2);
      context.lineTo(-width / 2, height / 2);
      context.closePath();
      drawFillAndStroke();
      break;
    case 'line':
      context.moveTo(readFiniteNumber(geometry.x1, -width / 2), readFiniteNumber(geometry.y1));
      context.lineTo(readFiniteNumber(geometry.x2, width / 2), readFiniteNumber(geometry.y2));
      if (context.strokeStyle !== 'transparent' && context.lineWidth > 0) context.stroke();
      break;
    case 'polygon':
    case 'polyline':
      geometry.points?.forEach((point, index) => {
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      if (element.shape === 'polygon') context.closePath();
      drawFillAndStroke();
      break;
    case 'path': {
      const commands = Array.isArray(geometry.path) ? geometry.path : [];
      commands.forEach((command) => {
        if (!Array.isArray(command) || command.length === 0) return;
        const [operation, x, y] = command;
        if (operation === 'M') context.moveTo(readFiniteNumber(x), readFiniteNumber(y));
        if (operation === 'L') context.lineTo(readFiniteNumber(x), readFiniteNumber(y));
        if (operation === 'Q' && command.length >= 5) {
          context.quadraticCurveTo(readFiniteNumber(command[1]), readFiniteNumber(command[2]), readFiniteNumber(command[3]), readFiniteNumber(command[4]));
        }
        if (operation === 'C' && command.length >= 7) {
          context.bezierCurveTo(readFiniteNumber(command[1]), readFiniteNumber(command[2]), readFiniteNumber(command[3]), readFiniteNumber(command[4]), readFiniteNumber(command[5]), readFiniteNumber(command[6]));
        }
      });
      drawFillAndStroke();
      break;
    }
    case 'itext':
    case 'text':
    case 'textbox':
      if (element.text) {
        const isPilotiLabel = element.metadata?.isPilotiNameLabel || element.metadata?.isPilotiNivelText || element.metadata?.isPilotiText;
        if (isPilotiLabel && element.style?.originX === 'center') {
          context.textAlign = 'center';
        }
        if (isPilotiLabel && typeof element.style?.backgroundColor === 'string') {
          context.save();
          context.fillStyle = element.style.backgroundColor;
          context.fillRect(-width / 2, -height / 2, width, height);
          context.restore();
        }
        if (context.fillStyle !== 'transparent') context.fillText(element.text, 0, 0, width || undefined);
        if (context.strokeStyle !== 'transparent' && context.lineWidth > 0) context.strokeText(element.text, 0, 0, width || undefined);
      }
      break;
    case 'rect':
    default:
      if (element.metadata?.isContraventamento === true && element.style?.originX === 'left' && element.style.originY === 'top') {
        context.rect(context.lineWidth / 2, context.lineWidth / 2, width, height);
      } else {
        context.rect(-width / 2, -height / 2, width, height);
      }
      drawFillAndStroke();
      break;
  }

  context.restore();
}

function exportDocumentWithSafe2DCanvas(
  document: HouseDrawingCanvasDocument,
  width: number,
  height: number,
): string {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível criar o canvas 2D de contingência.');

  context.fillStyle = CANVAS_STYLE.backgroundColor;
  context.fillRect(0, 0, width, height);
  document.objects.forEach((object) => drawSafe2DElement(context, object));
  return canvas.toDataURL('image/png');
}

async function exportDocumentFromFreshCanvas(
  document: HouseDrawingCanvasDocument,
  width: number,
  height: number,
  allowRasterFallback = true,
): Promise<string | null> {
  const isolated = createIsolatedCanvas(width, height);
  try {
    const isolatedPort = createFabricCanvasDocumentPort(isolated.canvas);
    const loaded = await isolatedPort.loadCanvasDocument(document);
    if (!loaded) return null;
    isolated.canvas.renderAll();
    try {
      return isolatedPort.exportImageDataUrl();
    } catch (error) {
      if (!allowRasterFallback || !isSecurityError(error)) {
        if (isSecurityError(error)) return exportDocumentWithSafe2DCanvas(document, width, height);
        throw error;
      }

      const fallback = removeRasterSourcesFromDocument(document);
      if (!fallback.changed) return exportDocumentWithSafe2DCanvas(document, width, height);

      console.warn('[Canvas PDF export] Fresh canvas was tainted; retrying after removing raster sources.', error);
      return exportDocumentFromFreshCanvas(fallback.document, width, height, false);
    }
  } finally {
    await isolated.canvas.dispose();
    isolated.element.remove();
  }
}

function withPlanPilotiNameVisibility(element: HouseDrawingElementDocument, visible: boolean): HouseDrawingElementDocument {
  if (!element.children) return element;
  const isPlan = isPlanDocument(element);
  return {
    ...element,
    children: element.children.map((child) => isPlan && child.metadata?.isPilotiNameLabel === true
      ? {...child, style: {...child.style, visible}}
      : withPlanPilotiNameVisibility(child, visible)),
  };
}

async function exportSafeImageDataUrlWithStatus(canvas: FabricCanvas, options?: CanvasImageExportOptions): Promise<{
  imageDataUrl: string | null;
  hasOmittedRasterSources: boolean;
}> {
  const sourcePort = createFabricCanvasDocumentPort(canvas);
  const canvasDocument = sourcePort.exportCanvasDocument();
  if (!canvasDocument) return {imageDataUrl: null, hasOmittedRasterSources: false};

  const showIds = options?.showPilotiLabelsOnTopView;
  const exportDocument = showIds === undefined ? canvasDocument : {
    ...canvasDocument,
    objects: canvasDocument.objects.map((element) => withPlanPilotiNameVisibility(element, showIds)),
  };
  const {document: safeDocument, hasOmittedRasterSources} = await sanitizeCanvasDocumentForSafeExport(exportDocument);
  const width = canvas.getWidth() || CANVAS_WIDTH;
  const height = canvas.getHeight() || CANVAS_HEIGHT;
  const isolated = createIsolatedCanvas(width, height);

  try {
    const isolatedPort = createFabricCanvasDocumentPort(isolated.canvas);
    const loaded = await isolatedPort.loadCanvasDocument(safeDocument);
    if (!loaded) return {imageDataUrl: null, hasOmittedRasterSources};
    isolated.canvas.renderAll();
    try {
      return {imageDataUrl: isolatedPort.exportImageDataUrl(), hasOmittedRasterSources};
    } catch (error) {
      if (!isSecurityError(error)) throw error;

      // A legacy image can still arrive through a browser-specific source
      // path (for example a Blob URL). Do not let that single object abort the
      // whole RAC: remove all image pixels from this disposable canvas and
      // retry the export. The user's live canvas is never touched.
      console.warn('[Canvas PDF export] Isolated canvas was tainted; retrying without image pixels.', error);
      const withoutRasterSources = removeRasterSourcesFromDocument(safeDocument);
      return {
        imageDataUrl: await exportDocumentFromFreshCanvas(
          withoutRasterSources.document,
          width,
          height,
        ),
        hasOmittedRasterSources: hasOmittedRasterSources || withoutRasterSources.changed,
      };
    }
  } finally {
    await isolated.canvas.dispose();
    isolated.element.remove();
  }
}

/**
 * Cria a borda documental do Fabric.
 *
 * Esta é a única camada que traduz entre serialização Fabric e o documento
 * visual canônico consumido pelos hooks do editor.
 */
export function createFabricCanvasDocumentPort(canvas: FabricCanvas): CanvasDocumentPort {
  return {
    applyHouseDefinition: (house, pendingBraces) => {
      const savedGroups = canvas.getObjects().filter((object) => isCanvasGroup(object) && (object as CanvasObject).myType === 'house')
        .map((object) => toCanvasGroup(object)).filter((group): group is NonNullable<typeof group> => group !== null);
      const {house: restored, groups, rebuilt} = restoreResilientElevationGroups(canvas, house, savedGroups);
      if (house.houseType === 'tipo6' || house.houseType === 'tipo3') {
        groups.forEach(addEmergencyElevationPanelSeparators);
      }
      applyCurrentHouseDataToGroups({groups, pilotis: house.pilotis, terrainType: house.terrainType});
      if (pendingBraces) groups.filter((group) => group.houseViewType === 'top' || group.houseView === 'top').forEach((group) => {
        group.remove(...group.getObjects().filter((object) => (object as CanvasObject).isContraventamento));
        applyFieldAnalysisContraventamentos(group, pendingBraces);
      });
      refreshResilientElevationDetails(restored, groups, rebuilt);
      canvas.requestRenderAll();
      if (restored !== house) return restored;
    },
    exportCanvasDocument: () => {
      if (canvasWithIncompleteDocument.get(canvas)) {
        throw new Error('O desenho não foi carregado por completo; recarregue o documento antes de salvar.');
      }
      const objects = readCanvasObjectsForExport(canvas);

      return {
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
        objects: objects
          .map((object, index) => toDrawingElement(object, index))
          .filter((object): object is HouseDrawingElementDocument => object !== null),
      };
    },

    loadCanvasDocument: async (document: HouseDrawingCanvasDocument) => {
      // Uma tentativa pode limpar o Fabric antes de falhar. Enquanto ela não
      // terminar com todos os objetos restaurados, nenhuma porta pode gravar
      // o snapshot possivelmente vazio ou incompleto dessa instância.
      canvasWithIncompleteDocument.set(canvas, true);
      if (!isHouseDrawingCanvasDocument(document)) return false;

      const objects = await Promise.all(document.objects.map(toRuntimePayload).map(hydrateProtectedImages));
      const recovery = await loadRuntimePayloadsWithRecovery(canvas, objects);
      if (!recovery.loaded) return false;
      if (recovery.omittedCount > 0) {
        console.warn(
          `[Canvas] ${recovery.omittedCount} objeto(s) incompatível(is) foram omitidos; o restante do desenho foi restaurado.`,
        );
      }

      refreshHouseGroupsOnCanvas(canvas);
      restoreCanvasRuntimeBehaviors(canvas);

      canvas.renderAll();
      setTimeout(() => {
        canvas.requestRenderAll();
      }, 100);
      if (recovery.omittedCount === 0) canvasWithIncompleteDocument.delete(canvas);
      return true;
    },

    exportImageDataUrl: (options) => {
      const activeObject = canvas.getActiveObject();
      const visualSnapshot = captureExportVisualState(canvas);

      try {
        canvas.discardActiveObject();
        applyCleanExportVisualState(canvas, options);
        canvas.renderAll();
        return canvas.toDataURL();
      } finally {
        restoreExportVisualState(visualSnapshot);
        if (activeObject) {
          canvas.setActiveObject(activeObject);
        }
        canvas.renderAll();
      }
    },

    exportSafeImageDataUrl: async (options) => (await exportSafeImageDataUrlWithStatus(canvas, options)).imageDataUrl,
    exportSafeImageDataUrlWithStatus: (options) => exportSafeImageDataUrlWithStatus(canvas, options),

    prepareImageAssetsForExport: () => prepareImageAssetsForExport(canvas),
  };
}
