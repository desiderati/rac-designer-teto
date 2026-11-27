import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_CORNER_ID, PILOTI_CORNER_IDS, PILOTI_STYLE} from '@/shared/config.ts';
import {getBathroomPilotiPlanLabel} from '@/shared/lib/resilient-plan.ts';
import {formatNivel} from '@/shared/types/piloti.ts';
import type {CanvasObject} from './canvas.ts';

const NAME_LABEL_GAP_RATIO = .3;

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

export function getPlanPilotiNivelLabelPosition(params: {
  nameLeft: number;
  nameTop: number;
  nameHeight: number;
  levelHeight: number;
  isTopCorner: boolean;
}): {left: number; top: number} {
  const {nameLeft, nameTop, nameHeight, levelHeight, isTopCorner} = params;
  const offset = (nameHeight + levelHeight) / 2 + levelHeight * .2;
  return {left: nameLeft, top: nameTop + (isTopCorner ? offset : -offset)};
}

export function setPlanPilotiNivelLabel(
  levelLabel: CanvasObject,
  value: number,
  {nameLabel, circle}: {nameLabel?: CanvasObject; circle?: CanvasObject},
): void {
  const id = levelLabel.pilotiId;
  if (!id || !PILOTI_CORNER_IDS.includes(id)) {
    levelLabel.set({text: '', visible: false});
    return;
  }

  levelLabel.set({
    text: `Nível = ${formatNivel(value)}`,
    visible: true,
    backgroundColor: HOUSE_2D_STYLE.surfaceBackgroundColor,
  });
  if (!nameLabel && !circle) return;

  const isTopCorner = id === PILOTI_CORNER_ID.topLeft || id === PILOTI_CORNER_ID.topRight;
  const radius = circle?.radius ?? HOUSE_DEFAULTS.pilotiRadius * HOUSE_DEFAULTS.viewScale;
  const scale = radius / HOUSE_DEFAULTS.pilotiRadius;
  const nameCenter = nameLabel?.getRelativeCenterPoint?.();
  const nameHeight = (nameLabel?.height ?? PILOTI_STYLE.nameFontSizeTopView * scale) * Math.abs(nameLabel?.scaleY ?? 1);
  const levelHeight = (levelLabel.height ?? PILOTI_STYLE.nivelFontSizeTopView * scale) * Math.abs(levelLabel.scaleY ?? 1);
  // Plantas anteriores à identificação nominal dos pilotis usam a posição que o nome teria.
  const nameLeft = nameCenter?.x ?? nameLabel?.left ?? circle?.left ?? levelLabel.left;
  const nameTop = nameCenter?.y ?? nameLabel?.top ?? getPlanPilotiNameLabelPosition({
    centerX: nameLeft, centerY: circle?.top ?? levelLabel.top, radius, nameHeight, labelAbove: !isTopCorner,
  }).top;
  levelLabel.set({
    ...getPlanPilotiNivelLabelPosition({nameLeft, nameTop, nameHeight, levelHeight, isTopCorner}),
    originX: 'center',
    originY: 'center',
  });
  levelLabel.setCoords?.();
}
