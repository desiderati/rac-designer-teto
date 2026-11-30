import {Canvas as FabricCanvas, Circle, Group as FabricGroup, IText, Line, Rect, Text} from 'fabric';
import {
  CANVAS_ELEMENT_STYLE,
  CANVAS_STYLE,
  HOUSE_2D_STYLE,
  HOUSE_DEFAULTS,
  PILOTI_STYLE,
} from '@/shared/config.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {CanvasGroup, CanvasObject, toCanvasObject} from '../../canvas.ts';
import {setCanvasGroupMyType} from '@/components/rac-editor/@canvas/lib/factory/elements/shared.ts';
import {formatPilotiHeight, getPilotiName} from '@/shared/types/piloti.ts';
import {HOUSE_BASE_HEIGHT, HOUSE_BASE_WIDTH} from '@/shared/constants.ts';
import {refreshTopSlopeIndicator} from '@/components/rac-editor/@canvas/lib/house-top-slope-indicator.ts';
import {
  getPlanPilotiCenter,
  getPlanPilotiNameBackgroundColor,
  getPlanPilotiNameLabelPosition,
  getPlanPilotiValueLayout,
  PLAN_PILOTI_RADIUS_FACTOR,
} from '@/shared/lib/piloti-plan-layout.ts';
import {setPlanPilotiNivelLabel} from '../../piloti-plan-label.ts';

export function createHouseTop(canvas: FabricCanvas): CanvasGroup {

  const s = HOUSE_DEFAULTS.viewScale;
  const w = HOUSE_BASE_WIDTH * s;
  const h = HOUSE_BASE_HEIGHT * s;
  const rad = HOUSE_DIMENSIONS.piloti.radius * s * PLAN_PILOTI_RADIUS_FACTOR;
  const cD = HOUSE_DIMENSIONS.piloti.columnSpacing * s;
  const rD = HOUSE_DIMENSIONS.piloti.rowSpacing * s;

  // Main rect with NO stroke (we'll use 4 separate border lines instead)
  const rect = new Rect({
    width: w,
    height: h,
    fill: HOUSE_2D_STYLE.surfaceBackgroundColor,
    stroke: 'transparent',
    strokeWidth: 0,
    originX: 'center',
    originY: 'center',
  });
  const rectObject = toCanvasObject(rect);
  rectObject.isHouseBody = true;

  const houseObjects: CanvasObject[] = [rect];

  // Create 4 border lines for individual side highlighting
  const borderStyle = {
    stroke: HOUSE_2D_STYLE.outlineStrokeColor,
    strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
    strokeUniform: true,
    selectable: false,
    evented: false,
  };

  const borderTop = new Line([-w / 2, -h / 2, w / 2, -h / 2], {...borderStyle});
  const borderTopObj = toCanvasObject(borderTop);
  borderTopObj.isHouseBorderEdge = true;
  borderTopObj.edgeSide = 'top';

  const borderBottom = new Line([-w / 2, h / 2, w / 2, h / 2], {...borderStyle});
  const borderBottomObj = toCanvasObject(borderBottom);
  borderBottomObj.isHouseBorderEdge = true;
  borderBottomObj.edgeSide = 'bottom';

  const borderLeft = new Line([-w / 2, -h / 2, -w / 2, h / 2], {...borderStyle});
  const borderLeftObj = toCanvasObject(borderLeft);
  borderLeftObj.isHouseBorderEdge = true;
  borderLeftObj.edgeSide = 'left';

  const borderRight = new Line([w / 2, -h / 2, w / 2, h / 2], {...borderStyle});
  const borderRightObj = toCanvasObject(borderRight);
  borderRightObj.isHouseBorderEdge = true;
  borderRightObj.edgeSide = 'right';

  houseObjects.push(borderTop, borderBottom, borderLeft, borderRight);

  // Door markers on top view (hidden by default, positioned by the house controller based on side assignments)
  const doorMarkerLong = HOUSE_DIMENSIONS.elements.topDoorMarker.longSize * s;
  const doorMarkerShort = HOUSE_DIMENSIONS.elements.topDoorMarker.shortSize * s;
  const doorMarkerFill = CANVAS_ELEMENT_STYLE.fillColor.doorBody;
  const doorMarkerStroke = CANVAS_ELEMENT_STYLE.strokeColor.doorElement;

  const createDoorMarker =
    (side: 'top' | 'bottom' | 'left' | 'right'): CanvasObject => {
      const vertical = side === 'left' || side === 'right';
      const rect = new Rect({
        width: vertical ? doorMarkerShort : doorMarkerLong,
        height: vertical ? doorMarkerLong : doorMarkerShort,
        fill: doorMarkerFill,
        stroke: doorMarkerStroke,
        strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
        strokeUniform: true,
        originX: 'center',
        originY: 'center',
        selectable: false,
        evented: false,
      });

      const label = new Text('Porta', {
        fontSize: CANVAS_STYLE.fontSize * s,
        fontFamily: CANVAS_STYLE.fontFamily,
        fill: doorMarkerStroke,
        originX: 'center',
        originY: 'center',
        selectable: false,
        evented: false,
        angle: vertical ? 90 : 0,
      });

      const basePos: Record<typeof side, { left: number; top: number }> = {
        top: {left: 0, top: -h / 2},
        bottom: {left: 0, top: h / 2},
        left: {left: -w / 2, top: 0},
        right: {left: w / 2, top: 0},
      };

      const doorMarker = new FabricGroup([rect, label], {
        ...basePos[side],
        originX: 'center',
        originY: 'center',
        selectable: false,
        evented: false,
        visible: false,
        objectCaching: false,
      });

      const doorMarkerObj = toCanvasObject(doorMarker);
      doorMarkerObj.isTopDoorMarker = true;
      doorMarkerObj.doorMarkerSide = side;
      return doorMarkerObj;
    };

  houseObjects.push(
    createDoorMarker('top'),
    createDoorMarker('bottom'),
    createDoorMarker('left'),
    createDoorMarker('right'),
  );

  const bounds = {left: -w / 2, top: -h / 2, width: w, height: h};
  const supports = [-1.5 * cD, -0.5 * cD, 0.5 * cD, 1.5 * cD].flatMap((x, col) =>
    [-rD, 0, rD].map((y, row) => {
      const id = `piloti_${col}_${row}`;
      return {id, ...getPlanPilotiCenter({x, y}, rad, bounds, id), labelAbove: row === 2};
    }),
  );
  houseObjects.push(...createHouseTopPilotis(supports, s, rad));

  const group = new FabricGroup(houseObjects, {
    left: canvas.width! / 2,
    top: canvas.height! / 2,
    originX: 'center',
    originY: 'center',
    subTargetCheck: true,
  });
  group.setControlsVisibility({mt: false, mb: false, ml: false, mr: false});

  const groupObj = setCanvasGroupMyType(group, 'house');
  groupObj.houseView = 'top';
  refreshTopSlopeIndicator(groupObj);
  return groupObj;
}

export function createHouseTopPilotis(
  supports: readonly {id: string; x: number; y: number; labelAbove: boolean; label?: string}[],
  s: number,
  rad: number,
): CanvasObject[] {
  const hitAreas: CanvasObject[] = [];
  const objects: CanvasObject[] = [];
  const defaultHeight = DEFAULT_HOUSE_PILOTI.height;
  const defaultIsMaster = DEFAULT_HOUSE_PILOTI.isMaster;
  const defaultNivel = DEFAULT_HOUSE_PILOTI.nivel;
  const {sizeOffsetY, sizeFontSize} = getPlanPilotiValueLayout(rad);

  for (const {id: pilotiId, x, y, labelAbove, label} of supports) {
    // Invisible hit area for mobile (larger touch target)
    const hitArea = new Circle({
      radius: rad * 2 / PLAN_PILOTI_RADIUS_FACTOR,
      fill: 'transparent',
      stroke: 'transparent',
      strokeWidth: 0,
      left: x,
      top: y,
      originX: 'center',
      originY: 'center',
    });

    const hitAreaObj = toCanvasObject(hitArea);
    hitAreaObj.myType = 'pilotiHitArea';
    hitAreaObj.pilotiId = pilotiId;
    hitAreaObj.isPilotiHitArea = true;

    const circle = new Circle({
      radius: rad,
      fill: PILOTI_STYLE.fillColor,
      stroke: PILOTI_STYLE.strokeColor,
      strokeWidth: PILOTI_STYLE.strokeWidthTopView,
      strokeUniform: true,
      left: x,
      top: y,
      originX: 'center',
      originY: 'center',
    });

    const circleObj = toCanvasObject(circle);
    circleObj.myType = 'piloti';
    circleObj.pilotiId = pilotiId;
    circleObj.pilotiHeight = defaultHeight;
    circleObj.pilotiIsMaster = defaultIsMaster;
    circleObj.pilotiNivel = defaultNivel;
    circleObj.isPilotiCircle = true;

    const text = new IText(formatPilotiHeight(defaultHeight), {
      fontSize: sizeFontSize,
      fontFamily: CANVAS_STYLE.fontFamily,
      fill: PILOTI_STYLE.strokeColor,
      originX: 'center',
      originY: 'center',
      left: x,
      top: y + sizeOffsetY,
      editable: false,
      selectable: false,
      evented: false,
    });

    const textObj = toCanvasObject(text);
    textObj.myType = 'pilotiText';
    textObj.pilotiId = pilotiId;
    textObj.isPilotiText = true;

    const nivelText = new IText('', {
      fontFamily: CANVAS_STYLE.fontFamily,
      fontWeight: 'bold',
      originX: 'center',
      originY: 'center',
      left: x,
      top: y,
      editable: false,
      selectable: false,
      evented: false,
    });

    const nivelTextObj = toCanvasObject(nivelText);
    nivelTextObj.myType = 'pilotiNivelText';
    nivelTextObj.pilotiId = pilotiId;
    nivelTextObj.isPilotiNivelText = true;

    const nameLabel = new Text(label ?? getPilotiName(pilotiId), {
      fontSize: PILOTI_STYLE.nameFontSizeTopView * s,
      fontFamily: CANVAS_STYLE.fontFamily,
      fontWeight: 'bold',
      fill: PILOTI_STYLE.nameFontColor,
      backgroundColor: getPlanPilotiNameBackgroundColor(pilotiId),
      originX: 'center',
      originY: 'center',
      selectable: false,
      evented: false,
    });
    nameLabel.set(getPlanPilotiNameLabelPosition({
      centerX: x, centerY: y, radius: rad, nameHeight: nameLabel.height, labelAbove,
    }));

    const nameLabelObj = toCanvasObject(nameLabel);
    nameLabelObj.myType = 'pilotiNameLabel';
    nameLabelObj.pilotiId = pilotiId;
    nameLabelObj.isPilotiNameLabel = true;
    setPlanPilotiNivelLabel(nivelTextObj, defaultNivel, {circle: circleObj});

    hitAreas.push(hitAreaObj);
    objects.push(circle, text, nameLabel, nivelText);
  }
  return [...hitAreas, ...objects];
}
