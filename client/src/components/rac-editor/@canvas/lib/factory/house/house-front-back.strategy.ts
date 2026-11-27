import {Canvas as FabricCanvas, Group as FabricGroup, Line, Point, Polygon, Polyline, Rect, util} from 'fabric';

import {createPilotis} from '../../piloti.ts';
import {getHouseScaleFactors} from '@/components/rac-editor/@canvas/lib/factory/house/shared.ts';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {CanvasGroup, CanvasObject, getCanvasGroupObjects, insertCanvasGroupObjects, toCanvasObject} from '../../canvas.ts';
import {setCanvasGroupMyType} from '@/components/rac-editor/@canvas/lib/factory/elements/shared.ts';
import type {HouseSide} from '@/shared/types/house.ts';

/** Desenha as junções da capela no plano local do contorno para preservar a vista salva. */
export function addEmergencyElevationPanelSeparators(group: CanvasGroup): void {
  const viewType = group.houseViewType ?? group.houseView;
  if (viewType !== 'front' && viewType !== 'back') return;

  const objects = getCanvasGroupObjects(group);
  if (objects.some(({isEmergencyPanelSeparator}) => isEmergencyPanelSeparator)) return;
  const bodyIndex = objects.findIndex((object) => object.isHouseBody && object instanceof Polyline);
  const body = objects[bodyIndex];
  if (!body || !body.width || !body.height) return;

  const {diagonalWidth, chapelWidth, bodyHeight, diagonalHeight} = HOUSE_DIMENSIONS.structure;
  const widthRatio = body.width / (2 * diagonalWidth + chapelWidth);
  const seamTop = body.height * (0.5 - diagonalHeight / bodyHeight);
  const seamBottom = body.height / 2;
  const transform = body.calcOwnMatrix();
  const separators = [diagonalWidth, diagonalWidth + chapelWidth].map((offset) => {
    const x = offset * widthRatio - body.width / 2;
    const start = util.transformPoint(new Point(x, seamTop), transform);
    const end = util.transformPoint(new Point(x, seamBottom), transform);
    const separator = toCanvasObject(new Line([start.x, start.y, end.x, end.y], {
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true, selectable: false, evented: false,
    }));
    separator.isEmergencyPanelSeparator = true;
    return separator;
  });
  // As aberturas devem ser pintadas por cima dos separadores.
  insertCanvasGroupObjects(group, bodyIndex + 1, separators);
}

export function createHouseFrontBack(
  canvas: FabricCanvas,
  isFront: boolean,
  flipHorizontal: boolean = false,
  side?: HouseSide,
): CanvasGroup {
  const factors = getHouseScaleFactors(canvas);

  // Front/Back views use the WIDTH of the plant view (horizontal side)
  // The body width should match the plant view's width exactly
  const plantWidth = factors.actualWidth;
  const s = factors.widthFactor;

  const bodyW = plantWidth; // Match the plant view width exactly
  const bodyH = HOUSE_DIMENSIONS.structure.bodyHeight * s;

  const floorW = bodyW;
  const floorH = HOUSE_DIMENSIONS.structure.floorHeight * s;

  const floorBeanW = bodyW;
  const floorBeanH = HOUSE_DIMENSIONS.structure.floorBeamHeight * s;

  const diagH1 = HOUSE_DIMENSIONS.structure.wallHeight * s;
  const diagH2 = HOUSE_DIMENSIONS.structure.diagonalHeight * s;
  const diagW = HOUSE_DIMENSIONS.structure.diagonalWidth * s;

  const leftDiagFill = new Polygon(
    [
      {x: 0, y: diagH2 - diagH1},
      {x: diagW, y: 0},
      {x: diagW, y: diagH2},
      {x: 0, y: diagH2},
    ],
    {fill: HOUSE_2D_STYLE.panelBackgroundColor, strokeWidth: 0, left: 0, top: bodyH - diagH2},
  );

  const chapelW = HOUSE_DIMENSIONS.structure.chapelWidth * s;
  const chapelFill = new Polygon(
    [
      {x: 0, y: bodyH - diagH2},
      {x: chapelW / 2, y: 0},
      {x: chapelW, y: bodyH - diagH2},
      {x: chapelW, y: bodyH},
      {x: 0, y: bodyH},
    ],
    {fill: HOUSE_2D_STYLE.panelBackgroundColor, strokeWidth: 0, left: diagW, top: 0},
  );

  const rightDiagFill = new Polygon(
    [
      {x: 0, y: 0},
      {x: diagW, y: diagH2 - diagH1},
      {x: diagW, y: diagH2},
      {x: 0, y: diagH2},
    ],
    {fill: HOUSE_2D_STYLE.panelBackgroundColor, strokeWidth: 0, left: diagW + chapelW, top: bodyH - diagH2},
  );

  const bodyStroke = new Polyline(
    [
      {x: 0, y: bodyH - diagH1},
      {x: bodyW / 2, y: 0},
      {x: bodyW, y: bodyH - diagH1},
      {x: bodyW, y: bodyH},
      {x: 0, y: bodyH},
      {x: 0, y: bodyH - diagH1},
    ],
    {
      fill: HOUSE_2D_STYLE.transparentColor,
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true,
      left: 0,
      top: 0,
    },
  );

  const bodyStrokeObject = toCanvasObject(bodyStroke);
  bodyStrokeObject.isHouseBody = true;

  const elements: CanvasObject[] = [
    toCanvasObject(leftDiagFill),
    toCanvasObject(chapelFill),
    toCanvasObject(rightDiagFill),
    bodyStrokeObject,
  ];

  const floor = new Rect({
    width: floorW,
    height: floorH,
    fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
    stroke: HOUSE_2D_STYLE.outlineStrokeColor,
    strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
    strokeUniform: true,
    left: 0,
    top: bodyH,
  });
  elements.push(toCanvasObject(floor));

  const floorBean = new Rect({
    width: floorBeanW,
    height: floorBeanH,
    fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
    stroke: HOUSE_2D_STYLE.outlineStrokeColor,
    strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
    strokeUniform: true,
    left: 0,
    top: bodyH + floorH,
  });
  elements.push(toCanvasObject(floorBean));

  // Front view: door + 2 windows
  // Back view: only right window (w1), no door, no left window
  const doorW = HOUSE_DIMENSIONS.elements.common.doorWidth * s;
  const doorH = HOUSE_DIMENSIONS.elements.common.doorHeight * s;
  const doorShiftX = HOUSE_DIMENSIONS.elements.frontBack.doorShiftX * s;

  const windowW = HOUSE_DIMENSIONS.elements.common.windowWidth * s;
  const windowH = HOUSE_DIMENSIONS.elements.common.windowHeight * s;
  const windowShiftX = HOUSE_DIMENSIONS.elements.frontBack.windowShiftX * s;

  const doorX = bodyW - windowW - windowShiftX - doorW - doorShiftX;
  const doorY = bodyH - doorH;

  const window1FrontX = bodyW - windowW - windowShiftX;
  const window1FrontY = bodyH - doorH;

  const window1BackX = HOUSE_DIMENSIONS.elements.frontBack.windowLateralX * s;
  const window1BackY = bodyH - doorH;

  const window2X = HOUSE_DIMENSIONS.elements.frontBack.windowLateralX * s;
  const window2Y = bodyH - doorH;

  if (isFront) {
    // Front view: right window next to door
    const w1 = new Rect({
      width: windowW,
      height: windowH,
      fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true,
      left: window1FrontX,
      top: window1FrontY,
    });
    elements.push(toCanvasObject(w1));

  } else {
    // Back view: window on the left side (mirrored from front)
    const w1 = new Rect({
      width: windowW,
      height: windowH,
      fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true,
      left: window1BackX,
      top: window1BackY,
    });
    elements.push(toCanvasObject(w1));
  }

  if (isFront) {
    const doorObj = new Rect({
      width: doorW,
      height: doorH,
      fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true,
      left: doorX,
      top: doorY,
    });
    const doorObjCanvas = toCanvasObject(doorObj);
    doorObjCanvas.isHouseDoor = true;
    doorObjCanvas.myType = 'door';

    const w2 = new Rect({
      width: windowW,
      height: windowH,
      fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
      stroke: HOUSE_2D_STYLE.outlineStrokeColor,
      strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
      strokeUniform: true,
      left: window2X,
      top: window2Y,
    });
    elements.push(toCanvasObject(doorObj), toCanvasObject(w2));
  }

  // Não precisamos adicionar o terreno, pois o mesmo será criado pelo House Manager.
  createPilotis(elements, bodyW, s, flipHorizontal);
  const viewType = isFront ? 'front' : 'back';

  const group = new FabricGroup(elements, {
    left: canvas.width! / 2,
    top: canvas.height! / 2,
    originX: 'center',
    originY: 'center',
    subTargetCheck: true,
    objectCaching: false,
  });
  group.setControlsVisibility({mt: false, mb: false, ml: false, mr: false});

  const groupObj = setCanvasGroupMyType(group, 'house');
  groupObj.houseView = viewType;
  groupObj.isFlippedHorizontally = flipHorizontal;
  addEmergencyElevationPanelSeparators(groupObj);
  return groupObj;
}
