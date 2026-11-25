import {type Canvas as FabricCanvas, Group, Line, Polygon, Rect, Text} from 'fabric';
import {CANVAS_ELEMENT_STYLE, CANVAS_STYLE, HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_STYLE} from '@/shared/config.ts';
import type {HouseSide, HouseViewType, ResilientElevationPart} from '@/shared/types/house.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {
  BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, getResilientRoofHeight,
  RESILIENT_WALL_HEIGHT, type ResilientDefinition, type ResilientFace, type ResilientGeometry, type ResilientPanel,
} from '@/shared/types/resilient-house.ts';
import {
  getBathroomPilotiPlanLabel, getBathroomPilotiPlanLabels, getResilientPanelPoint, getResilientPlanSide,
  isResilientShortFace, orientResilientPlanPoint,
} from '@/shared/lib/resilient-plan.ts';
import {type CanvasGroup, type CanvasObject, toCanvasObject} from '../../canvas.ts';
import {createPilotiRect, createPilotiStripeOverlay} from '../../piloti.ts';
import {setCanvasGroupMyType} from '../elements/shared.ts';
import {createHouseTopPilotis} from './house-top.strategy.ts';
import {getHouseScaleFactors} from './shared.ts';

const viewFaces = {front: 'front', back: 'rear', side1: 'left', side2: 'right'} as const;
const {outlineStrokeColor: outline, outlineStrokeWidth, panelBackgroundColor, surfaceBackgroundColor} = HOUSE_2D_STYLE;
const detailStroke = {stroke: outline, strokeWidth: outlineStrokeWidth, strokeUniform: true, selectable: false, evented: false};
const plateStyle = {...detailStroke, fill: surfaceBackgroundColor};
const roofStyle = {...detailStroke, fill: panelBackgroundColor};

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
  const footprints = [geometry.body, geometry.bathroom].map((rect, index) => {
    const {x, z} = orientResilientPlanPoint(rect, frontSide);
    const object = toCanvasObject(new Rect({
      ...plateStyle, left: x * scale, top: z * scale, width: rect.width * scale, height: rect.depth * scale,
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
  const supports = projectedSupports.map(({id, x, z}) => ({
    id, x: x * scale, y: z * scale, labelAbove: z > 0, label: labels.get(id),
  }));
  return [...footprints, ...walls, ...createHouseTopPilotis(supports, scale, HOUSE_DIMENSIONS.piloti.radius * scale)];
}

function elevationObjects(params: {
  canvas: FabricCanvas;
  geometry: ResilientGeometry;
  definition: ResilientDefinition;
  face: ResilientFace;
  side: HouseSide;
  frontSide?: HouseSide;
  part?: ResilientElevationPart;
}): CanvasObject[] {
  const {canvas, geometry, definition, face, side, frontSide, part} = params;
  const short = isResilientShortFace(face);
  const factors = getHouseScaleFactors(canvas);
  const scale = short ? factors.depthFactor : factors.widthFactor;
  // A elevação é sempre vista de fora da casa para dentro.
  const direction = side === 'top' || side === 'right' ? -1 : 1;
  const projectWorld = (point: {x: number; z: number}) => direction * (short ? point.z : point.x) * scale;
  const project = (point: {x: number; z: number}) => projectWorld(orientResilientPlanPoint(point, frontSide));
  const floorThickness = HOUSE_DIMENSIONS.structure.floorHeight * scale;
  const beamHeight = HOUSE_DIMENSIONS.structure.floorBeamHeight * scale;
  const panelTop = -RESILIENT_WALL_HEIGHT * scale;
  const faceDirection = face === 'front' || face === 'left' ? -1 : 1;
  const boundsZone = part === 'bathroom' ? 'bathroom' : 'body';
  const boundsRect = geometry[boundsZone];
  const width = (short ? boundsRect.depth : boundsRect.width) * scale;
  const xSigns = part && short ? [faceDirection] : [-1, 1];
  const zSigns = part && !short ? [faceDirection] : [-1, 1];
  const bodyTop = Math.max(...xSigns.flatMap((xSign) => zSigns.map((zSign) =>
    getResilientRoofHeight(boundsZone,
      boundsRect.x + xSign * boundsRect.width / 2,
      boundsRect.z + zSign * boundsRect.depth / 2,
      definition,
    ),
  ))) * scale;
  const body = toCanvasObject(new Rect({
    width, height: bodyTop, left: project(boundsRect) - width / 2, top: -bodyTop,
    fill: 'transparent', strokeWidth: 0, selectable: false, evented: false,
  }));
  body.isHouseBody = true;

  const elevations: CanvasObject[] = [body];
  const depthAxis = (point: {x: number; z: number}) => (short ? point.x : point.z) * faceDirection;
  const zones: ('body' | 'bathroom')[] = part ? [boundsZone] : ['body', 'bathroom'];
  if (!part) zones.sort((a, b) => depthAxis(geometry[a]) - depthAxis(geometry[b]));
  for (const zone of zones) {
    const rect = geometry[zone];
    const panels = geometry.panels.filter((panel) => panel.zone === zone && panel.face === face);
    const sideWall = panels[0];
    if (!sideWall) continue;
    const wallStart = getResilientPanelPoint(sideWall, -sideWall.width / 2);
    const wallEnd = getResilientPanelPoint(panels[panels.length - 1], panels[panels.length - 1].width / 2);
    const wallLeft = Math.min(project(wallStart), project(wallEnd));
    const wallWidth = (short ? rect.depth : rect.width) * scale;
    const foundationBands = part
      ? [{top: 0, height: floorThickness}, {top: floorThickness, height: beamHeight}]
      : [{top: 0, height: floorThickness + beamHeight}];
    for (const band of foundationBands) {
      const foundation = toCanvasObject(new Rect({...plateStyle, left: wallLeft, width: wallWidth, ...band}));
      foundation.isHouseFoundation = true;
      elevations.push(foundation);
    }
    const roofEdges = [wallStart, wallEnd].map((point) => {
      const x = project(point);
      const eave = -getResilientRoofHeight(zone, point.x, point.z, definition) * scale;
      if (part) return {x, eave, silhouette: eave};

      // Elevações combinadas mantêm a silhueta completa usada nos desenhos anteriores.
      const far = short ? {x: 2 * rect.x - point.x, z: point.z} : {x: point.x, z: 2 * rect.z - point.z};
      const farEdge = -getResilientRoofHeight(zone, far.x, far.z, definition) * scale;
      return {x, eave, silhouette: Math.min(eave, farEdge)};
    });
    const [startEdge, endEdge] = roofEdges;
    const roofTop = Math.min(startEdge.silhouette, endEdge.silhouette);
    if (roofTop < panelTop) {
      elevations.push(toCanvasObject(new Polygon([
        {x: startEdge.x, y: startEdge.silhouette},
        {x: endEdge.x, y: endEdge.silhouette},
        {x: endEdge.x, y: panelTop},
        {x: startEdge.x, y: panelTop},
      ], part ? {...roofStyle, left: wallLeft, top: roofTop} : roofStyle)));
    }
    if (roofEdges.some(({eave, silhouette}) => eave > silhouette)) {
      elevations.push(toCanvasObject(new Line([startEdge.x, startEdge.eave, endEdge.x, endEdge.eave], detailStroke)));
    }
    for (const panel of panels) {
      const start = project(getResilientPanelPoint(panel, -panel.width / 2));
      const end = project(getResilientPanelPoint(panel, panel.width / 2));
      elevations.push(toCanvasObject(new Rect({
        ...roofStyle, left: Math.min(start, end), top: panelTop,
        width: panel.width * scale, height: RESILIENT_WALL_HEIGHT * scale,
      })));
      if (panel.openingWidth > 0) {
        const openingCenter = project(getResilientPanelPoint(panel, panel.openingOffset));
        const openingWidth = panel.openingWidth * scale;
        const opening = toCanvasObject(new Rect({
          ...plateStyle, left: openingCenter - openingWidth / 2, top: -(panel.sill + panel.openingHeight) * scale,
          width: openingWidth, height: panel.openingHeight * scale,
          fill: panel.kind === 'window' ? '#e5f6fc' : surfaceBackgroundColor,
        }));
        if (panel.kind === 'door') {
          opening.isHouseDoor = true;
          opening.myType = 'door';
        }
        elevations.push(opening);
      }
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
    if (isBathroom(support.id)) return part !== 'main' && support[axis] === bathroomEdge;
    return part !== 'bathroom' && mainEdge.test(support.id);
  });

  for (const support of visibleSupports) {
    const left = projectWorld(support) - HOUSE_DIMENSIONS.piloti.width * scale / 2;
    const rect = createPilotiRect([], 0, 0, 0, left, scale, support.id);
    elevations.push(rect, createPilotiStripeOverlay(
      support.id, left + PILOTI_STYLE.selectedStrokeWidth / 2, rect.top, rect.width, rect.height,
    ));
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
}): CanvasGroup {
  const {canvas, viewType, frontSide} = params;
  const definition = params.houseDefinition ?? DEFAULT_RESILIENT_DEFINITION;
  const geometry = getResilientGeometry(definition);
  const face = viewType === 'top' ? undefined : viewFaces[viewType];
  const side = face ? params.side ?? getResilientPlanSide(face, frontSide) : undefined;
  const elements = face && side
    ? elevationObjects({canvas, geometry, definition, face, side, frontSide, part: params.part})
    : planObjects(geometry, frontSide);
  const group = new Group(elements, {
    left: canvas.getWidth() / 2, top: canvas.getHeight() / 2,
    originX: 'center', originY: 'center', subTargetCheck: true, objectCaching: false,
  });
  group.setControlsVisibility({mt: false, mb: false, ml: false, mr: false});
  const result = setCanvasGroupMyType(group, 'house');
  // Nas elevações, houseSide é a origem do contexto físico. O campo legado
  // houseView deduz o lado pelos modelos Tipo 3/6 e só é necessário na planta.
  if (viewType === 'top') result.houseView = 'top';
  result.houseSide = side;
  return result;
}
