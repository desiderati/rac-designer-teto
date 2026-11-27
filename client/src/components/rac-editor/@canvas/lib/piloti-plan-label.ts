import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_MASTER_STYLE, PILOTI_STYLE} from '@/shared/config.ts';
import {getBathroomPilotiPlanLabel} from '@/shared/lib/resilient-plan.ts';
import {formatNivel} from '@/shared/types/piloti.ts';
import {getResilientBathroomPilotiLongitudinalOffset} from '@/shared/types/resilient-house.ts';
import type {CanvasObject} from './canvas.ts';

const NAME_LABEL_GAP_RATIO = .3;
export const PLAN_PILOTI_RADIUS_FACTOR = 1.24;

export function getPlanPilotiValueLayout(radius: number) {
  return {
    sizeOffsetY: -.34 * radius,
    levelOffsetY: .39 * radius,
    sizeFontSize: (8.2 / 9.3) * radius,
    levelFontSize: (5.3 * .6875 / 9.3) * radius,
  };
}

export function getPlanPilotiCenter(
  center: {x: number; y: number},
  radius: number,
  bounds: {left: number; top: number; width: number; height: number},
  pilotiId: string,
  strokeWidth: number = PILOTI_STYLE.strokeWidthTopView,
  outlineStrokeWidth: number = HOUSE_2D_STYLE.outlineStrokeWidth,
  strokeScale = {x: 1, y: 1},
): {x: number; y: number} {
  const {left, top, width, height} = bounds;
  const x = left + width / 2, y = top + height / 2;
  const halfStroke = (strokeWidth + outlineStrokeWidth) / 2;
  const halfWidth = Math.max(0, width / 2 - radius - halfStroke / strokeScale.x);
  const halfHeight = Math.max(0, height / 2 - radius - halfStroke / strokeScale.y);
  const anchoredCenter = {...center};
  if (getBathroomPilotiPlanLabel(pilotiId)) {
    // O eixo curto tangencia as paredes. O eixo longo conserva o balanço nas pontas.
    const lateral = width < height;
    const longitudinalOffset = getResilientBathroomPilotiLongitudinalOffset(lateral ? height : width);
    const offsetX = lateral ? halfWidth : longitudinalOffset;
    const offsetY = lateral ? longitudinalOffset : halfHeight;
    anchoredCenter.x = x + (center.x < x ? -offsetX : offsetX);
    anchoredCenter.y = y + (center.y < y ? -offsetY : offsetY);
  } else if (pilotiId.endsWith('_0')) anchoredCenter.y = y - halfHeight;
  else if (pilotiId.endsWith('_2')) anchoredCenter.y = y + halfHeight;
  return {
    x: Math.max(x - halfWidth, Math.min(anchoredCenter.x, x + halfWidth)),
    y: Math.max(y - halfHeight, Math.min(anchoredCenter.y, y + halfHeight)),
  };
}

export function getPlanPilotiNameBackgroundColor(pilotiId: string): string {
  return getBathroomPilotiPlanLabel(pilotiId)
    ? HOUSE_2D_STYLE.bathroomPlanBackgroundColor
    : HOUSE_2D_STYLE.surfaceBackgroundColor;
}

export function getPlanPilotiNameLabelPosition(params: {
  centerX: number;
  centerY: number;
  radius: number;
  nameHeight: number;
  labelAbove: boolean;
}): {left: number; top: number} {
  const {centerX, centerY, radius, nameHeight, labelAbove} = params;
  const offset = radius + nameHeight * (.5 + NAME_LABEL_GAP_RATIO);
  return {left: centerX, top: centerY + (labelAbove ? -offset : offset)};
}

export function getMaxPlanPilotiNameLabelHeight(availableHeight: number): number {
  return availableHeight / (1 + NAME_LABEL_GAP_RATIO);
}

export function setPlanPilotiNivelLabel(
  levelLabel: CanvasObject,
  value: number,
  {circle}: {circle?: CanvasObject},
): void {
  const radius = circle?.radius ?? HOUSE_DEFAULTS.pilotiRadius * HOUSE_DEFAULTS.viewScale * PLAN_PILOTI_RADIUS_FACTOR;
  const {levelOffsetY, levelFontSize} = getPlanPilotiValueLayout(radius);
  const center = circle?.getRelativeCenterPoint?.() ?? {x: circle?.left ?? levelLabel.left, y: circle?.top ?? levelLabel.top};
  levelLabel.set({
    text: formatNivel(value),
    visible: true,
    backgroundColor: '',
    fontSize: levelFontSize,
    fill: PILOTI_MASTER_STYLE.strokeColor,
    evented: false,
    left: center.x,
    top: circle ? center.y + levelOffsetY : center.y,
    originX: 'center',
    originY: 'center',
  });
  levelLabel.setCoords?.();
}
