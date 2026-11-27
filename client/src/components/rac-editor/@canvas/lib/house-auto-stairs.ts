import {Group as FabricGroup, Line, Rect} from 'fabric';
import {HousePiloti, HouseRuntimeViewInstance, HouseSide, HouseType, HouseViewType} from '@/shared/types/house.ts';
import {CANVAS_ELEMENT_STYLE, HOUSE_2D_STYLE} from '@/shared/config.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
import {
  calculateRenderedDoorGeometryForTopMarker,
  calculateTopDoorMarkerBodySize,
  calculateTopDoorPlacement,
  refreshTopDoorMarkerClearance,
  resolveTopDoorMarkerSide,
} from '@/components/rac-editor/@canvas/lib/house-top-view-door-marker.ts';
import {
  CanvasGroup,
  CanvasObject,
  appendCanvasGroupObjects,
  getCanvasGroupObjects,
  insertCanvasGroupObjects,
  refreshCanvasGroup,
  removeCanvasGroupObjectsWhere,
  toCanvasGroup,
  toCanvasObject,
} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {NUMERIC_EPSILON, PILOTI_DEFAULT_NIVEL} from '@/shared/constants.ts';
import {
  AUTO_STAIR_BASE_WIDTH_PX,
  buildStairMetricsFromGroundNiveis,
  DoorSideAxisContext,
  evaluateBinomialQuadraticNivel,
  resolveAverageNivelFromIds,
  resolveAxisCornerIds,
  resolveAxisMiddleIds,
  resolveStairDepthPxFromHeight,
  resolveTopStairMetrics,
  StairMetrics,
} from '@/components/rac-editor/@canvas/lib/house-auto-stairs-metrics.ts';
import {resolveHouseElevationAxisContext} from '@/domain/house/use-cases/house-view-orientation.use-case.ts';

interface ElevationViewsAutoStairsResult {
  hasChanges: boolean;
  metricsBySide: Partial<Record<HouseSide, StairMetrics>>;
}

const resilientGeometry = getResilientGeometry(DEFAULT_RESILIENT_DEFINITION);

export function refreshAutoStairsInViews(params: {
  houseType: HouseType;
  sideMappings: Record<HouseSide, HouseViewType | null>;
  pilotis: Record<string, HousePiloti>;
  topView: HouseRuntimeViewInstance<CanvasGroup>[];
  elevationViews: HouseRuntimeViewInstance<CanvasGroup>[];
  showStairsOnTopView?: boolean;
}): boolean {
  const showStairsOnTopView = params.showStairsOnTopView ?? true;

  const elevationResult = refreshElevationViewsAutoStairs({
    pilotis: params.pilotis,
    elevationViews: params.elevationViews,
    houseType: params.houseType,
  });

  const topViewChanged = showStairsOnTopView
    ? params.topView[0]
      ? refreshTopViewAutoStairs({
          houseType: params.houseType,
          sideMappings: params.sideMappings,
          pilotis: params.pilotis,
          topView: params.topView[0],
          sharedMetricsBySide: elevationResult.metricsBySide,
        })
      : false
    : removeAutoStairsFromTopViews(params.topView);

  return topViewChanged || elevationResult.hasChanges;
}

function removeAutoStairsFromTopViews(topViews: HouseRuntimeViewInstance<CanvasGroup>[]): boolean {
  let changed = false;
  for (const topView of topViews) {
    if (removeAutoStairsFromGroup(topView.group)) {
      topView.group.dirty = true;
      if (!refreshTopDoorMarkerClearance(topView.group)) refreshGroupBounds(topView.group);
      changed = true;
    }
  }
  return changed;
}

function refreshElevationViewsAutoStairs(params: {
  pilotis: Record<string, HousePiloti>;
  elevationViews: HouseRuntimeViewInstance<CanvasGroup>[];
  houseType: HouseType;
}): ElevationViewsAutoStairsResult {
  let hasChanges = false;
  const metricsBySide: Partial<Record<HouseSide, StairMetrics>> = {};

  for (const viewInstance of params.elevationViews) {
    const group = viewInstance.group;
    const removed = removeAutoStairsFromGroup(group);
    if (removed) hasChanges = true;

    const runtimeDoor = getCanvasGroupObjects(group).find((object) => object?.isHouseDoor);
    if (!runtimeDoor) continue;

    const doorLeft = Number(runtimeDoor.left ?? 0);
    const doorTop = Number(runtimeDoor.top ?? 0);
    const doorWidth = Number(runtimeDoor.width ?? 0) * Number(runtimeDoor.scaleX ?? 1);
    const doorHeight = Number(runtimeDoor.height ?? 0) * Number(runtimeDoor.scaleY ?? 1);
    if (doorWidth <= 0 || doorHeight <= 0) continue;
    const axisContext = resolveHouseElevationAxisContext(group);
    if (!axisContext) continue;

    const body = getCanvasGroupObjects(group).find((object) => object.isHouseBody);
    const resilient = params.houseType === 'resiliente18';
    const shortSide = axisContext.side === 'left' || axisContext.side === 'right';
    const faceWidth = shortSide ? HOUSE_DIMENSIONS.footprint.depth : HOUSE_DIMENSIONS.footprint.width;
    const scale = resilient && body
      ? body.getScaledWidth() / faceWidth
      : doorWidth / HOUSE_DIMENSIONS.elements.common.doorWidth;
    const stairWidth = resilient ? doorWidth : Math.max(doorWidth, AUTO_STAIR_BASE_WIDTH_PX * scale);
    const metrics = resolveElevationStairMetrics({
      pilotis: params.pilotis,
      group,
      axisContext,
      stairLeftX: doorLeft,
      stairRightX: doorLeft + stairWidth,
    });

    const stairDepth = resolveStairDepthPxFromHeight(metrics.stairHeight, scale);
    const doorStroke = Number(runtimeDoor?.strokeWidth ?? HOUSE_2D_STYLE.outlineStrokeWidth);
    const stairStroke = HOUSE_2D_STYLE.outlineStrokeWidth;
    const strokeOffset = (doorStroke + stairStroke) / 2;

    // Na elevação, a escada é igual à da planta: retângulo com linhas de degrau,
    // posicionada logo abaixo da porta.
    const elevationStair = createStripedTopStair({
      width: stairWidth,
      depth: stairDepth,
      steps: metrics.steps,
      lineOrientation: 'horizontal',
      metrics,
    });
    elevationStair.set({
      originX: 'left',
      left: doorLeft,
      top: doorTop + doorHeight + stairDepth / 2 + strokeOffset,
    });
    addObjectToGroup(group, elevationStair);

    hasChanges = true;
    metricsBySide[axisContext.side] = metrics;

    group.dirty = true;
    refreshGroupBounds(group);
  }

  return {hasChanges, metricsBySide};
}

function refreshTopViewAutoStairs(params: {
  houseType: HouseType;
  sideMappings: Record<HouseSide, HouseViewType | null>;
  pilotis: Record<string, HousePiloti>;
  topView: HouseRuntimeViewInstance<CanvasGroup>;
  sharedMetricsBySide: Partial<Record<HouseSide, StairMetrics>>;
}): boolean {
  const group = params.topView.group;
  let hasChanges = removeAutoStairsFromGroup(group);

  const resilient = params.houseType === 'resiliente18';
  const marker = resilient ? getCanvasGroupObjects(group).find((object) => object.isTopDoorMarker) : undefined;
  if (resilient && !marker?.doorMarkerSide) return hasChanges;
  const doorSide = marker?.doorMarkerSide ?? resolveTopDoorMarkerSide({
    houseType: params.houseType,
    sideMappings: params.sideMappings,
  });
  if (!doorSide) return hasChanges;

  const runtimeBody = getCanvasGroupObjects(group).find((object) => object?.isHouseBody);
  if (!runtimeBody) return hasChanges;

  const {bodyWidth, bodyHeight} = calculateTopDoorMarkerBodySize({
    width: runtimeBody.width ?? 0,
    height: runtimeBody.height ?? 0,
    scaleX: runtimeBody.scaleX ?? 1,
    scaleY: runtimeBody.scaleY ?? 1,
  });

  const bodyCenter = runtimeBody.getRelativeCenterPoint?.() ?? {x: runtimeBody.left ?? 0, y: runtimeBody.top ?? 0};
  const vertical = doorSide === 'left' || doorSide === 'right';
  const renderedDoorGeometry = calculateRenderedDoorGeometryForTopMarker({
    doorMarkerSide: doorSide,
    bodyWidth,
    bodyHeight,
  });
  const markerBody = marker?.getObjects?.()[0];
  const doorWidth = markerBody
    ? vertical ? markerBody.height * markerBody.scaleY : markerBody.width * markerBody.scaleX
    : renderedDoorGeometry.doorWidth;
  const placement = marker ? {
    doorMarkerSide: doorSide,
    targetLeft: marker.left - bodyCenter.x,
    targetTop: marker.top - bodyCenter.y,
  } : calculateTopDoorPlacement({
    doorMarkerSide: doorSide,
    doorX: renderedDoorGeometry.doorX,
    doorWidth,
    bodyWidth,
    bodyHeight,
  });
  if (!placement.doorMarkerSide) return hasChanges;

  const sideScale =
    placement.doorMarkerSide === 'left' || placement.doorMarkerSide === 'right'
      ? bodyHeight / HOUSE_DIMENSIONS.footprint.depth
      : bodyWidth / HOUSE_DIMENSIONS.footprint.width;

  const stairWidth = resilient ? doorWidth : Math.max(doorWidth, AUTO_STAIR_BASE_WIDTH_PX * sideScale);
  // Os níveis da planta seguem o eixo físico crescente, que pode ser invertido na elevação.
  const sharedMetrics = resilient ? undefined : params.sharedMetricsBySide[doorSide];

  // Quando não existe vista elevada correspondente no canvas, calculamos
  // as métricas no contexto da planta para manter a escada funcional.
  const metrics =
    sharedMetrics ??
    resolveTopStairMetrics({
      pilotis: params.pilotis,
      doorSide,
      bodyWidth,
      bodyHeight,
      stairSpan: stairWidth,
      axisBounds: resilient ? resolveResilientSupportAxisBounds(doorSide, bodyWidth, bodyHeight) : undefined,
      stairCenter:
        doorSide === 'left' || doorSide === 'right'
          ? Number(placement.targetTop ?? 0)
          : Number(placement.targetLeft ?? 0),
    });
  const stairDepth = resolveStairDepthPxFromHeight(metrics.stairHeight, sideScale);
  const markerShort = HOUSE_DIMENSIONS.elements.topDoorMarker.shortSize * sideScale;
  const markerOffset = markerShort / 2;

  let stairLeft = placement.targetLeft ?? 0;
  let stairTop = placement.targetTop ?? 0;
  let lineOrientation: 'horizontal' | 'vertical';

  if (placement.doorMarkerSide === 'top') {
    stairTop = -bodyHeight / 2 - markerOffset - stairDepth / 2;
    lineOrientation = 'horizontal';
  } else if (placement.doorMarkerSide === 'bottom') {
    stairTop = bodyHeight / 2 + markerOffset + stairDepth / 2;
    lineOrientation = 'horizontal';
  } else if (placement.doorMarkerSide === 'left') {
    stairLeft = -bodyWidth / 2 - markerOffset - stairDepth / 2;
    lineOrientation = 'vertical';
  } else {
    stairLeft = bodyWidth / 2 + markerOffset + stairDepth / 2;
    lineOrientation = 'vertical';
  }

  const topStair = createStripedTopStair({
    width: placement.doorMarkerSide === 'left' || placement.doorMarkerSide === 'right' ? stairDepth : stairWidth,

    depth: placement.doorMarkerSide === 'left' || placement.doorMarkerSide === 'right' ? stairWidth : stairDepth,

    steps: metrics.steps,
    lineOrientation,
    metrics,
  });
  topStair.set({left: bodyCenter.x + stairLeft, top: bodyCenter.y + stairTop});
  const objects = getCanvasGroupObjects(group);
  const markerIndex = objects.findIndex((object) => object.isTopDoorMarker && object.doorMarkerSide === doorSide);
  // O marcador cobre só o início da escada para manter o texto junto à fachada.
  insertCanvasGroupObjects(group, markerIndex === -1 ? objects.length : markerIndex, [topStair], {refresh: false});

  group.dirty = true;
  if (!refreshTopDoorMarkerClearance(group)) refreshGroupBounds(group);
  hasChanges = true;
  return hasChanges;
}

function resolveResilientSupportAxisBounds(side: HouseSide, bodyWidth: number, bodyHeight: number) {
  const ids = resolveAxisCornerIds({side, reverseAxis: false});
  // Os apoios da casa principal são fixos em todas as configurações.
  const left = resilientGeometry.supports.find(({id}) => id === ids.leftId);
  const right = resilientGeometry.supports.find(({id}) => id === ids.rightId);
  if (!left || !right) return undefined;
  const vertical = side === 'left' || side === 'right';
  const axis = vertical ? 'z' : 'x';
  const scale = vertical ? bodyHeight / resilientGeometry.body.depth : bodyWidth / resilientGeometry.body.width;
  return {left: left[axis] * scale, right: right[axis] * scale};
}

function removeAutoStairsFromGroup(group: CanvasGroup): boolean {
  return removeCanvasGroupObjectsWhere(
    group,
    (object) => object.isAutoStairs === true,
    {refresh: false},
  ) > 0;
}

function applyStairMetrics(canvasGroup: CanvasGroup, metrics: StairMetrics): void {
  canvasGroup.myType = 'stairs';
  canvasGroup.isAutoStairs = true;
  canvasGroup.stairsStepCount = metrics.steps;
  canvasGroup.stairsHeight = metrics.stairHeight;
  canvasGroup.stairsNivelLeft = metrics.leftNivel;
  canvasGroup.stairsNivelRight = metrics.rightNivel;
}

function resolveElevationStairMetrics(params: {
  pilotis: Record<string, HousePiloti>;
  group: CanvasGroup;
  axisContext: DoorSideAxisContext;
  stairLeftX: number;
  stairRightX: number;
}): StairMetrics {
  const corners = resolveAxisCornerIds(params.axisContext);

  const leftCornerNivelFallback = Number(params.pilotis[corners.leftId]?.nivel ?? PILOTI_DEFAULT_NIVEL);
  const rightCornerNivelFallback = Number(params.pilotis[corners.rightId]?.nivel ?? PILOTI_DEFAULT_NIVEL);

  const fallback = buildStairMetricsFromGroundNiveis({
    leftGroundNivel: leftCornerNivelFallback,
    rightGroundNivel: rightCornerNivelFallback,
    leftCornerNivel: leftCornerNivelFallback,
    rightCornerNivel: rightCornerNivelFallback,
  });

  const axisLeftX = resolvePilotiCenterX(params.group, corners.leftId);
  const axisRightX = resolvePilotiCenterX(params.group, corners.rightId);
  if (axisLeftX === null || axisRightX === null || Math.abs(axisRightX - axisLeftX) < NUMERIC_EPSILON) {
    return fallback;
  }

  const leftCornerNivel = Number(params.pilotis[corners.leftId]?.nivel ?? fallback.leftNivel);
  const rightCornerNivel = Number(params.pilotis[corners.rightId]?.nivel ?? fallback.rightNivel);
  const middleIds = resolveAxisMiddleIds(params.axisContext);
  const middleNivel = resolveAverageNivelFromIds({
    pilotis: params.pilotis,
    ids: middleIds,
    fallback: (leftCornerNivel + rightCornerNivel) / 2,
  });

  const leftEdgeNivel = evaluateBinomialQuadraticNivel({
    x: params.stairLeftX,
    leftX: axisLeftX,
    rightX: axisRightX,
    leftNivel: leftCornerNivel,
    middleNivel,
    rightNivel: rightCornerNivel,
  });
  const rightEdgeNivel = evaluateBinomialQuadraticNivel({
    x: params.stairRightX,
    leftX: axisLeftX,
    rightX: axisRightX,
    leftNivel: leftCornerNivel,
    middleNivel,
    rightNivel: rightCornerNivel,
  });

  return buildStairMetricsFromGroundNiveis({
    leftGroundNivel: leftEdgeNivel,
    rightGroundNivel: rightEdgeNivel,
    leftCornerNivel: leftCornerNivel,
    rightCornerNivel: rightCornerNivel,
  });
}

function resolvePilotiCenterX(group: CanvasGroup, pilotiId: string): number | null {
  const piloti =
    getCanvasGroupObjects(group).find((object) => {
      return object?.isPilotiRect === true && object?.pilotiId === pilotiId;
    }) ?? null;
  if (!piloti) return null;

  const width = Number(piloti.width ?? 0) * Number(piloti.scaleX ?? 1);
  if (width <= 0) return null;

  const left = Number(piloti.left ?? 0);
  return left + width / 2;
}

function addObjectToGroup(group: CanvasGroup, object: CanvasObject): void {
  appendCanvasGroupObjects(group, [object], {refresh: false});
}

function refreshGroupBounds(group: CanvasGroup): void {
  // Recalcula bounds antes do setCoords para evitar grupo menor que o desenho.
  refreshCanvasGroup(group, {recalculateBounds: true});
}

function createStripedTopStair(params: {
  width: number;
  depth: number;
  steps: number;
  lineOrientation: 'horizontal' | 'vertical';
  metrics: StairMetrics;
}): CanvasGroup {
  const objects: CanvasObject[] = [];
  const base = new Rect({
    width: params.width,
    height: params.depth,
    fill: CANVAS_ELEMENT_STYLE.fillColor.stairsBody,
    stroke: CANVAS_ELEMENT_STYLE.strokeColor.stairsElement,
    strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
    strokeUniform: true,
    originX: 'center',
    originY: 'center',
    selectable: false,
    evented: false,
    objectCaching: false,
  });
  objects.push(toCanvasObject(base));

  for (let i = 1; i < params.steps; i += 1) {
    if (params.lineOrientation === 'horizontal') {
      const y = -params.depth / 2 + (params.depth / params.steps) * i;
      objects.push(
        toCanvasObject(
          new Line([-params.width / 2, y, params.width / 2, y], {
            stroke: CANVAS_ELEMENT_STYLE.strokeColor.stairsElement,
            strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
            strokeUniform: true,
            selectable: false,
            evented: false,
          }),
        ),
      );
    } else {
      const x = -params.width / 2 + (params.width / params.steps) * i;
      objects.push(
        toCanvasObject(
          new Line([x, -params.depth / 2, x, params.depth / 2], {
            stroke: CANVAS_ELEMENT_STYLE.strokeColor.stairsElement,
            strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
            strokeUniform: true,
            selectable: false,
            evented: false,
          }),
        ),
      );
    }
  }

  const group = new FabricGroup(objects, {
    originX: 'center',
    originY: 'center',
    selectable: false,
    evented: false,
    objectCaching: false,
  });
  const canvasGroup = toCanvasGroup(group);
  applyStairMetrics(canvasGroup, params.metrics);
  return canvasGroup;
}
