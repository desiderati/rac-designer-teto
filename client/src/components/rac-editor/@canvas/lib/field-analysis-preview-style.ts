import {Circle, type Text} from 'fabric';
import {PILOTI_VISUAL_FEEDBACK_COLORS} from '@/shared/config.ts';
import {getBathroomPilotiPlanLabel, getBathroomPilotiPlanLabelAbove} from '@/shared/lib/resilient-plan.ts';
import type {CanvasObject} from './canvas.ts';
import type {createConfiguredHouseViewGroup} from './house-view-groups.ts';
import {refreshTopDoorMarkerClearance} from './house-top-view-door-marker.ts';
import {getMaxPlanPilotiNameLabelHeight, getPlanPilotiCenter, getPlanPilotiNameLabelPosition, getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '@/shared/lib/piloti-plan-layout.ts';

export function layoutFieldAnalysisLabels(
  group: ReturnType<typeof createConfiguredHouseViewGroup>,
  {scale = 1, useSideLabels = false}: {scale?: number; useSideLabels?: boolean} = {},
) {
  const objects = group.getObjects() as CanvasObject[];
  const circles = objects.filter((object) => object.isPilotiCircle && object instanceof Circle);
  const names = new Map(objects.filter((object) => object.isPilotiNameLabel && object.visible)
    .map((object) => [object.pilotiId, object as CanvasObject & Text]));
  const levels = new Map(objects.filter((object) => object.isPilotiNivelText && object.visible)
    .map((object) => [object.pilotiId, object]));
  const bathroomCircles = circles.filter((circle) => getBathroomPilotiPlanLabel(circle.pilotiId ?? ''));
  const bathroomRowSpacing = bathroomCircles.length
    ? Math.max(...bathroomCircles.map((circle) => circle.top)) - Math.min(...bathroomCircles.map((circle) => circle.top))
    : 0;

  for (const circle of circles) {
    const radius = (circle as unknown as Circle).radius;
    const level = levels.get(circle.pilotiId);
    if (level) {
      // A fonte pode crescer em escala reduzida até o limite da faixa inferior do círculo.
      const {levelFontSize} = getPlanPilotiValueLayout(radius);
      level.set({fontSize: Math.max(levelFontSize, Math.min(7.56 / scale, radius * .54))});
    }
    const name = names.get(circle.pilotiId);
    if (!name) continue;
    const bathroomLabelAbove = getBathroomPilotiPlanLabelAbove(name.text);
    if (bathroomLabelAbove === undefined && useSideLabels) {
      const direction = circle.pilotiId?.startsWith('piloti_3_') ? -1 : 1;
      name.set({left: circle.left + direction * (radius + name.width / 2 + 2 / scale),
        top: circle.top + direction * 7 / scale});
      continue;
    }
    if (bathroomLabelAbove !== undefined && bathroomRowSpacing > 0) {
      // Dividir a faixa entre as duas linhas mantém os textos separados mesmo após ampliar a fonte.
      const maxHeight = getMaxPlanPilotiNameLabelHeight(bathroomRowSpacing / 2 - radius - 1);
      if (maxHeight > 0 && name.height > maxHeight) {
        name.set({fontSize: name.fontSize * maxHeight / name.height});
      }
    }
    name.set(getPlanPilotiNameLabelPosition({
      centerX: circle.left, centerY: circle.top, radius, nameHeight: name.height,
      labelAbove: bathroomLabelAbove ?? circle.pilotiId?.endsWith('_2') ?? false,
    }));
  }
  objects.forEach((object) => object.setCoords());
}

export function styleFieldAnalysisPilotis(group: ReturnType<typeof createConfiguredHouseViewGroup>, selectedPilotiId?: string) {
  const objects = group.getObjects() as CanvasObject[];
  const circles = objects.filter((object) => object.isPilotiCircle && object instanceof Circle);
  const houseFootprint = objects.find((object) => object.isHouseBody);
  const bathroomFootprint = objects.find((object) => object.isResilientBathroomFootprint);
  const selectionStrokeWidth = 4;

  for (const circle of circles) {
    const radius = (circle as unknown as Circle).radius;
    const pilotiId = circle.pilotiId ?? '';
    const bathroom = getBathroomPilotiPlanLabel(pilotiId) !== undefined;
    // A ampliação da prévia parte do raio nominal, antes do aumento aplicado à planta.
    const previewRadius = radius / PLAN_PILOTI_RADIUS_FACTOR * (bathroom ? 1.25 : 1.75);
    const footprint = bathroom ? bathroomFootprint : houseFootprint;
    let center = {x: circle.left, y: circle.top};
    if (footprint) {
      const {x, y} = footprint.getRelativeCenterPoint();
      const {width, height} = footprint;
      center = getPlanPilotiCenter(center, previewRadius, {left: x - width / 2, top: y - height / 2, width, height}, pilotiId);
    }

    const {x: left, y: top} = center;
    circle.set({radius: previewRadius, left, top,
      ...(circle.pilotiId === selectedPilotiId ? {stroke: PILOTI_VISUAL_FEEDBACK_COLORS.focusedStrokeColor, strokeWidth: selectionStrokeWidth} : {})});
    const {sizeOffsetY, levelOffsetY, sizeFontSize, levelFontSize} = getPlanPilotiValueLayout(previewRadius);
    for (const object of objects.filter((item) => item.pilotiId === circle.pilotiId)) {
      if (object.isPilotiText) {
        object.set({left, top: top + sizeOffsetY, fontSize: sizeFontSize, fontWeight: 'bold'});
      }
      if (object.isPilotiNivelText) object.set({left, top: top + levelOffsetY, fontSize: levelFontSize});
      if (object.isPilotiHitArea) object.set({left, top});
    }
  }
  objects.filter((object) => object.isPilotiNameLabel).forEach((object) => {
    const text = object as CanvasObject & {fontSize: number};
    text.set({fontSize: text.fontSize * 1.2});
  });
  layoutFieldAnalysisLabels(group);
  refreshTopDoorMarkerClearance(group);
  return circles;
}
