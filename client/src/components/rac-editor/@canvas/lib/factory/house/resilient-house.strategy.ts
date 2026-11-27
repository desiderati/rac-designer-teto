import {type Canvas as FabricCanvas, Group, Line, Polygon, Polyline, Rect, Text} from 'fabric';
import {CANVAS_ELEMENT_STYLE, CANVAS_STYLE, HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_STYLE} from '@/shared/config.ts';
import {NUMERIC_EPSILON, PILOTI_BASE_HEIGHT_PX} from '@/shared/constants.ts';
import {DEFAULT_HOUSE_PILOTI, type HouseSide, type HouseViewType, type ResilientElevationPart} from '@/shared/types/house.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {
  BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, getResilientRoofHeight,
  RESILIENT_WALL_HEIGHT, type ResilientDefinition, type ResilientFace, type ResilientGeometry, type ResilientPanel,
} from '@/shared/types/resilient-house.ts';
import {
  getBathroomPilotiPlanLabel, getBathroomPilotiPlanLabelAbove, getBathroomPilotiPlanLabels, getResilientElevationFace, getResilientElevationZones,
  getResilientPanelPoint, getResilientPlanSide,
  isResilientShortFace, orientResilientPlanPoint,
} from '@/shared/lib/resilient-plan.ts';
import {type CanvasGroup, type CanvasObject, toCanvasObject} from '../../canvas.ts';
import {createPilotiRect, createPilotiStripeOverlay} from '../../piloti.ts';
import {containPlanPilotiCenter, PLAN_PILOTI_RADIUS_FACTOR} from '../../piloti-plan-label.ts';
import {refreshTopDoorMarkerClearance} from '../../house-top-view-door-marker.ts';
import {setCanvasGroupMyType} from '../elements/shared.ts';
import {createHouseTopPilotis} from './house-top.strategy.ts';
import {getHouseScaleFactors} from './shared.ts';

const {
  outlineStrokeColor: outline, outlineStrokeWidth, panelBackgroundColor, surfaceBackgroundColor, bathroomPlanBackgroundColor,
} = HOUSE_2D_STYLE;
const detailStroke = {stroke: outline, strokeWidth: outlineStrokeWidth, strokeUniform: true, selectable: false, evented: false};
const plateStyle = {...detailStroke, fill: surfaceBackgroundColor};
const wallStyle = {...detailStroke, fill: panelBackgroundColor};
const roofStyle = {...detailStroke, fill: '#B6D7EC'};
const bathroomProjectionStyle = {
  ...detailStroke, stroke: '#1c637d', fill: 'rgba(28, 99, 125, 0.16)',
  strokeWidth: 1.9, strokeDashArray: [6, 4], strokeLineJoin: 'round',
} as const;

function sectionLine(panel: ResilientPanel, start: number, end: number, scale: number, frontSide?: HouseSide) {
  const a = orientResilientPlanPoint(getResilientPanelPoint(panel, start), frontSide);
  const b = orientResilientPlanPoint(getResilientPanelPoint(panel, end), frontSide);
  return toCanvasObject(new Line([a.x * scale, a.z * scale, b.x * scale, b.z * scale], detailStroke));
}

function openingBounds(panel: ResilientPanel) {
  return {
    start: panel.openingOffset - panel.openingWidth / 2,
    end: panel.openingOffset + panel.openingWidth / 2,
  };
}

function elevationOpenings(
  panels: ResilientPanel[],
  project: (point: {x: number; z: number}) => number,
  scale: number,
) {
  const openings = panels.filter(({openingWidth}) => openingWidth > 0).map((panel) => {
    const width = panel.openingWidth * scale;
    const center = project(getResilientPanelPoint(panel, panel.openingOffset));
    return {
      kind: panel.kind, left: center - width / 2, width,
      top: -(panel.sill + panel.openingHeight) * scale, height: panel.openingHeight * scale,
    };
  }).sort((a, b) => a.left - b.left);
  return openings.reduce<typeof openings>((merged, opening) => {
    const previous = merged.at(-1);
    // Um vão de passagem pode ocupar mais de um painel nas vistas combinadas.
    if (previous?.kind === 'passage' && opening.kind === 'passage'
      && Math.abs(previous.left + previous.width - opening.left) < NUMERIC_EPSILON) {
      previous.width += opening.width;
    } else {
      merged.push(opening);
    }
    return merged;
  }, []);
}

function doorMarker(panel: ResilientPanel, scale: number, frontSide?: HouseSide): CanvasObject {
  const width = panel.openingWidth * scale;
  const thickness = HOUSE_DIMENSIONS.elements.topDoorMarker.shortSize * scale;
  const position = orientResilientPlanPoint(getResilientPanelPoint(panel, panel.openingOffset), frontSide);
  const vertical = isResilientShortFace(panel.face);
  const stroke = CANVAS_ELEMENT_STYLE.strokeColor.doorElement;
  const rect = new Rect({
    ...detailStroke, width: vertical ? thickness : width, height: vertical ? width : thickness,
    fill: CANVAS_ELEMENT_STYLE.fillColor.doorBody, stroke, originX: 'center', originY: 'center',
  });
  const label = new Text('Porta', {
    fontSize: CANVAS_STYLE.fontSize * scale, fontFamily: CANVAS_STYLE.fontFamily, fill: stroke,
    originX: 'center', originY: 'center', angle: vertical ? 90 : 0, selectable: false, evented: false,
  });
  const marker = toCanvasObject(new Group([rect, label], {
    originX: 'center', originY: 'center', left: position.x * scale, top: position.z * scale,
    selectable: false, evented: false, objectCaching: false,
  }));
  marker.isTopDoorMarker = true;
  marker.doorMarkerSide = getResilientPlanSide(panel.face, frontSide);
  return marker;
}

function planObjects(geometry: ResilientGeometry, frontSide?: HouseSide): CanvasObject[] {
  const scale = HOUSE_DEFAULTS.viewScale;
  const radius = HOUSE_DIMENSIONS.piloti.radius * scale * PLAN_PILOTI_RADIUS_FACTOR;
  const planRectangles = [geometry.body, geometry.bathroom].map((rect) => orientResilientPlanPoint(rect, frontSide));
  const footprints = planRectangles.map(({x, z, width, depth}, index) => {
    const object = toCanvasObject(new Rect({
      ...plateStyle, left: x * scale, top: z * scale, width: width * scale, height: depth * scale,
      fill: index === 0 ? surfaceBackgroundColor : bathroomPlanBackgroundColor,
      strokeWidth: 0, originX: 'center', originY: 'center',
    }));
    if (index === 0) object.isHouseBody = true;
    else object.isResilientBathroomFootprint = true;
    return object;
  });
  const walls = geometry.panels.flatMap((panel) => {
    const {start, end} = openingBounds(panel);
    const halfLength = panel.width / 2;
    const hasPassage = panel.kind === 'door' || panel.kind === 'passage';
    const segments = hasPassage ? [[-halfLength, start], [end, halfLength]] : [[-halfLength, halfLength]];
    const lines = segments.filter(([a, b]) => b > a).map(([a, b]) => {
      const line = sectionLine(panel, a, b, scale, frontSide);
      if (panel.zone === 'body') {
        line.isHouseBorderEdge = true;
        line.edgeSide = getResilientPlanSide(panel.face, frontSide);
      }
      return line;
    });
    if (panel.kind === 'door') lines.push(doorMarker(panel, scale, frontSide));
    return lines;
  });
  const projectedSupports = geometry.supports.map((point) =>
    getBathroomPilotiPlanLabel(point.id) ? orientResilientPlanPoint(point, frontSide) : point,
  );
  const labels = getBathroomPilotiPlanLabels(projectedSupports);
  const supports = projectedSupports.map(({id, x, z}) => {
    const label = labels.get(id);
    const footprint = planRectangles[label ? 1 : 0];
    const bounds = {
      left: (footprint.x - footprint.width / 2) * scale,
      top: (footprint.z - footprint.depth / 2) * scale,
      width: footprint.width * scale,
      height: footprint.depth * scale,
    };
    return {
      id,
      ...containPlanPilotiCenter({x: x * scale, y: z * scale}, radius, bounds),
      labelAbove: getBathroomPilotiPlanLabelAbove(label) ?? z > 0,
      label,
    };
  });
  return [...footprints, ...walls, ...createHouseTopPilotis(supports, scale, radius)];
}

function elevationObjects(params: {
  canvas: FabricCanvas;
  geometry: ResilientGeometry;
  definition: ResilientDefinition;
  face: ResilientFace;
  side: HouseSide;
  frontSide?: HouseSide;
  part?: ResilientElevationPart;
  elevationScale?: number;
}): CanvasObject[] {
  const {canvas, geometry, definition, face, side, frontSide, part, elevationScale} = params;
  const short = isResilientShortFace(face);
  const scale = elevationScale ?? getHouseScaleFactors(canvas)[short ? 'depthFactor' : 'widthFactor'];
  // A elevação é sempre vista de fora da casa para dentro.
  const direction = side === 'top' || side === 'right' ? -1 : 1;
  const projectWorld = (point: {x: number; z: number}) => direction * (short ? point.z : point.x) * scale;
  const project = (point: {x: number; z: number}) => projectWorld(orientResilientPlanPoint(point, frontSide));
  const floorThickness = HOUSE_DIMENSIONS.structure.floorHeight * scale;
  const beamHeight = HOUSE_DIMENSIONS.structure.floorBeamHeight * scale;
  const panelTop = -RESILIENT_WALL_HEIGHT * scale;
  // A telha começa 2 cm acima do fechamento no 3D. O mínimo gráfico de duas
  // larguras de traço mantém a faixa visível nos beirais mais baixos no 2D.
  const roofDisplayOffset = Math.max(2 * scale, 2 * outlineStrokeWidth);
  const projectRoof = (zone: ResilientPanel['zone'], point: {x: number; z: number}) => ({
    x: project(point), y: -getResilientRoofHeight(zone, point.x, point.z, definition) * scale - roofDisplayOffset,
  });
  const faceDirection = face === 'front' || face === 'left' ? -1 : 1;
  const zones = part ? [part === 'bathroom' ? 'bathroom' : 'body'] as const
    : getResilientElevationZones(definition.bathroomDock, face);
  const showBathroomProjection = !part && face === definition.bathroomDock;
  const boundsZone = zones[0];
  const boundsRect = geometry[boundsZone];
  const width = (short ? boundsRect.depth : boundsRect.width) * scale;
  const xSigns = short ? [faceDirection] : [-1, 1];
  const zSigns = short ? [-1, 1] : [faceDirection];
  const bodyTop = Math.max(...xSigns.flatMap((xSign) => zSigns.map((zSign) =>
    getResilientRoofHeight(boundsZone,
      boundsRect.x + xSign * boundsRect.width / 2,
      boundsRect.z + zSign * boundsRect.depth / 2,
      definition,
    ),
  ))) * scale + roofDisplayOffset;
  const body = toCanvasObject(new Rect({
    width, height: bodyTop, left: project(boundsRect) - width / 2, top: -bodyTop,
    fill: 'transparent', strokeWidth: 0, selectable: false, evented: false,
  }));
  body.isHouseBody = true;

  const elevations: CanvasObject[] = [body];
  const facadeOpenings: CanvasObject[] = [];
  for (const zone of zones) {
    const rect = geometry[zone];
    const panels = geometry.panels.filter((panel) => panel.zone === zone && panel.face === face);
    const sideWall = panels[0];
    if (!sideWall) continue;
    const wallStart = getResilientPanelPoint(sideWall, -sideWall.width / 2);
    const wallEnd = getResilientPanelPoint(panels[panels.length - 1], panels[panels.length - 1].width / 2);
    const wallLeft = Math.min(project(wallStart), project(wallEnd));
    const wallWidth = (short ? rect.depth : rect.width) * scale;
    const foundationBands = [{top: 0, height: floorThickness}, {top: floorThickness, height: beamHeight}];
    for (const band of foundationBands) {
      const foundation = toCanvasObject(new Rect({...plateStyle, left: wallLeft, width: wallWidth, ...band}));
      foundation.isHouseFoundation = true;
      foundation.houseViewPart = zone === 'body' ? 'main' : 'bathroom';
      elevations.push(foundation);
    }
    const wallRight = wallLeft + wallWidth;
    // O polígono da cobertura fornece o traço superior da fachada.
    elevations.push(toCanvasObject(new Polyline([
      {x: wallLeft, y: panelTop},
      {x: wallLeft, y: 0},
      {x: wallRight, y: 0},
      {x: wallRight, y: panelTop},
    ], {...wallStyle, left: wallLeft, top: panelTop,
      fill: zone === 'bathroom' ? HOUSE_2D_STYLE.bathroomElevationBackgroundColor : panelBackgroundColor,
    })));
    const seams = panels.slice(1).map((panel) => project(getResilientPanelPoint(panel, -panel.width / 2)));
    if (zone === 'bathroom' && short === isResilientShortFace(definition.bathroomDock)) {
      // A face larga do anexo ocupa dois módulos; a estreita ocupa um.
      seams.push(project(rect));
    }
    for (const x of seams) {
      elevations.push(toCanvasObject(new Line([x, panelTop, x, 0], {...detailStroke, left: x, top: panelTop})));
    }
    const [startEdge, endEdge] = [wallStart, wallEnd].map((point) => projectRoof(zone, point));
    elevations.push(toCanvasObject(new Polygon([
      startEdge, endEdge,
      {x: endEdge.x, y: panelTop},
      {x: startEdge.x, y: panelTop},
    ], {...roofStyle, left: wallLeft, top: Math.min(startEdge.y, endEdge.y)})));
    for (const {kind, ...geometry} of elevationOpenings(panels, project, scale)) {
      const fill = showBathroomProjection && kind === 'passage' ? '#d9edf7' : surfaceBackgroundColor;
      const opening = toCanvasObject(new Rect({...plateStyle, ...geometry, fill}));
      if (kind === 'door') {
        opening.isHouseDoor = true;
        opening.myType = 'door';
      }
      (showBathroomProjection ? facadeOpenings : elevations).push(opening);
    }
  }

  const isBathroom = (id: string) => (BATHROOM_PILOTI_IDS as readonly string[]).includes(id);
  const supports = geometry.supports.map((point) => isBathroom(point.id) ? orientResilientPlanPoint(point, frontSide) : point);
  const mainEdge = {
    top: /_0$/, bottom: /_2$/, left: /^piloti_0_/, right: /^piloti_3_/,
  }[side];
  const moduleSupports = supports.filter((support) => isBathroom(support.id));
  const axis = short ? 'x' : 'z';
  const axes = moduleSupports.map((point) => point[axis]);
  const bathroomEdge = side === 'top' || side === 'left' ? Math.min(...axes) : Math.max(...axes);
  const visibleSupports = supports.filter((support) => {
    if (isBathroom(support.id)) return zones.includes('bathroom') && support[axis] === bathroomEdge;
    return zones.includes('body') && mainEdge.test(support.id);
  });

  if (showBathroomProjection) {
    const bathroomWall = geometry.panels.find((panel) => panel.zone === 'bathroom' && panel.face === face)!;
    const roof = [-bathroomWall.width / 2, bathroomWall.width / 2].map((along) =>
      projectRoof('bathroom', getResilientPanelPoint(bathroomWall, along)),
    );
    const floorBottom = floorThickness + beamHeight;
    const x = (roof[0].x + roof[1].x) / 2;
    const y = (Math.min(roof[0].y, roof[1].y) + floorBottom) / 2;
    const silhouette = [...roof, {x: roof[1].x, y: floorBottom}, {x: roof[0].x, y: floorBottom}];
    elevations.push(toCanvasObject(new Polygon(silhouette.map((point) => ({x: point.x - x, y: point.y - y})), {
      ...bathroomProjectionStyle, strokeDashArray: [...bathroomProjectionStyle.strokeDashArray],
      left: x, top: y, originX: 'center', originY: 'center',
    })));
  }
  elevations.push(...facadeOpenings);

  for (const support of visibleSupports) {
    const left = projectWorld(support) - HOUSE_DIMENSIONS.piloti.width * scale / 2;
    const rect = createPilotiRect([], 0, 0, 0, left, scale, support.id);
    elevations.push(rect, createPilotiStripeOverlay(
      support.id, left + PILOTI_STYLE.selectedStrokeWidth / 2, rect.top, rect.width, rect.height,
    ));
  }
  if (showBathroomProjection) {
    const baseHeight = PILOTI_BASE_HEIGHT_PX * scale;
    const height = baseHeight * DEFAULT_HOUSE_PILOTI.height;
    for (const support of moduleSupports.filter((point) => point[axis] === bathroomEdge)) {
      const projection = toCanvasObject(new Rect({
        ...bathroomProjectionStyle, strokeDashArray: [...bathroomProjectionStyle.strokeDashArray],
        left: projectWorld(support), top: floorThickness + beamHeight + height / 2,
        width: HOUSE_DIMENSIONS.piloti.width * scale, height, originX: 'center', originY: 'center',
      }));
      // Reaproveitar o vínculo de altura sem registrar o contorno como piloti editável.
      projection.pilotiId = support.id;
      projection.pilotiBaseHeight = baseHeight;
      elevations.push(projection);
    }
  }
  return elevations;
}

export function createResilientHouseView(params: {
  canvas: FabricCanvas;
  viewType: HouseViewType;
  houseDefinition?: ResilientDefinition;
  frontSide?: HouseSide;
  side?: HouseSide;
  part?: ResilientElevationPart;
  elevationScale?: number;
}): CanvasGroup {
  const {canvas, viewType, frontSide} = params;
  const definition = params.houseDefinition ?? DEFAULT_RESILIENT_DEFINITION;
  const geometry = getResilientGeometry(definition);
  const face = viewType === 'top' ? undefined : getResilientElevationFace(viewType);
  const side = face ? params.side ?? getResilientPlanSide(face, frontSide) : undefined;
  const elements = face && side
    ? elevationObjects({canvas, geometry, definition, face, side, frontSide, part: params.part, elevationScale: params.elevationScale})
    : planObjects(geometry, frontSide);
  const group = new Group(elements, {
    left: canvas.getWidth() / 2, top: canvas.getHeight() / 2,
    originX: 'center', originY: 'center', subTargetCheck: true, objectCaching: false,
  });
  group.setControlsVisibility({mt: false, mb: false, ml: false, mr: false});
  const result = setCanvasGroupMyType(group, 'house');
  // Nas elevações, houseSide é a origem do contexto físico. O campo legado
  // houseView deduz o lado pelos modelos Tipo 3/6 e só é necessário na planta.
  if (viewType === 'top') {
    result.houseView = 'top';
    refreshTopDoorMarkerClearance(result);
  }
  result.houseSide = side;
  return result;
}
