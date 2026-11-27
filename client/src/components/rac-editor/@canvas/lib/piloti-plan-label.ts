import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_MASTER_STYLE, PILOTI_STYLE} from '@/shared/config.ts';
import {getBathroomPilotiPlanLabel} from '@/shared/lib/resilient-plan.ts';
import {formatNivel} from '@/shared/types/piloti.ts';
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

export function containPlanPilotiCenter(
  center: {x: number; y: number},
  radius: number,
  bounds: {left: number; top: number; width: number; height: number},
  strokeWidth: number = PILOTI_STYLE.selectedStrokeWidthTopView,
): {x: number; y: number} {
  const inset = radius + (strokeWidth + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
  const halfWidth = Math.max(0, bounds.width / 2 - inset);
  const halfHeight = Math.max(0, bounds.height / 2 - inset);
  const x = bounds.left + bounds.width / 2, y = bounds.top + bounds.height / 2;
  return {
    x: Math.max(x - halfWidth, Math.min(center.x, x + halfWidth)),
    y: Math.max(y - halfHeight, Math.min(center.y, y + halfHeight)),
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
