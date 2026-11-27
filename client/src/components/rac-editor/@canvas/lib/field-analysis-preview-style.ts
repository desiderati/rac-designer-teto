import {Circle, type Text} from 'fabric';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {getBathroomPilotiPlanLabel, getBathroomPilotiPlanLabelAbove} from '@/shared/lib/resilient-plan.ts';
import type {CanvasObject} from './canvas.ts';
import type {createConfiguredHouseViewGroup} from './house-view-groups.ts';
import {refreshTopDoorMarkerClearance} from './house-top-view-door-marker.ts';
import {getMaxPlanPilotiNameLabelHeight, getPlanPilotiNameLabelPosition, getPlanPilotiNivelLabelPosition} from './piloti-plan-label.ts';

export function layoutFieldAnalysisLabels(group: ReturnType<typeof createConfiguredHouseViewGroup>) {
  const objects = group.getObjects() as CanvasObject[];
  const circles = objects.filter((object) => object.isPilotiCircle && object instanceof Circle);
  const names = new Map(objects.filter((object) => object.isPilotiNameLabel)
    .map((object) => [object.pilotiId, object as CanvasObject & Text]));
  const levels = new Map(objects.filter((object) => object.isPilotiNivelText && object.visible)
    .map((object) => [object.pilotiId, object]));
  const bathroomCircles = circles.filter((circle) => getBathroomPilotiPlanLabel(circle.pilotiId ?? ''));
  const bathroomRowSpacing = bathroomCircles.length
    ? Math.max(...bathroomCircles.map((circle) => circle.top)) - Math.min(...bathroomCircles.map((circle) => circle.top))
    : 0;

  for (const circle of circles) {
    const radius = (circle as unknown as Circle).radius;
    const isRowA = circle.pilotiId?.startsWith('piloti_') === true && circle.pilotiId.endsWith('_0');
    const name = names.get(circle.pilotiId);
    if (!name) continue;
    const bathroomLabelAbove = getBathroomPilotiPlanLabelAbove(name.text);
    if (bathroomLabelAbove !== undefined && bathroomRowSpacing > 0) {
      // Dividir a faixa entre as duas linhas mantém os textos separados mesmo após ampliar a fonte.
      const maxHeight = getMaxPlanPilotiNameLabelHeight(bathroomRowSpacing / 2 - radius - 1);
      if (maxHeight > 0 && name.height > maxHeight) {
        name.set({fontSize: name.fontSize * maxHeight / name.height});
      }
    }
    name.set(getPlanPilotiNameLabelPosition({
      centerX: circle.left, centerY: circle.top, radius, nameHeight: name.height,
      labelAbove: bathroomLabelAbove ?? !isRowA,
    }));
    const nivel = levels.get(circle.pilotiId);
    if (nivel) {
      nivel.set(getPlanPilotiNivelLabelPosition({
        nameLeft: name.left, nameTop: name.top, nameHeight: name.height,
        levelHeight: nivel.height, isTopCorner: isRowA,
      }));
    }
  }

  // Uma fonte ampliada na prévia compacta pode ocupar a faixa entre A e B.
  for (const circle of circles) {
    const id = circle.pilotiId;
    if (id !== 'piloti_0_1' && id !== 'piloti_3_1') continue;
    const name = names.get(id);
    const levelAbove = levels.get(id.replace(/_1$/, '_0'));
    if (!name || !levelAbove || name.top - name.height / 2 > levelAbove.top + levelAbove.height / 2) continue;
    const offset = (circle as unknown as Circle).radius + 4 + name.width / 2;
    name.set({left: circle.left + (id === 'piloti_0_1' ? offset : -offset), top: circle.top});
  }
  objects.forEach((object) => object.setCoords());
}

export function styleFieldAnalysisPilotis(group: ReturnType<typeof createConfiguredHouseViewGroup>, selectedPilotiId?: string) {
  const objects = group.getObjects() as CanvasObject[];
  const circles = objects.filter((object) => object.isPilotiCircle && object instanceof Circle);
  const bathroomFootprint = objects.find((object) => object.isResilientBathroomFootprint);
  const bathroomCenter = bathroomFootprint?.getRelativeCenterPoint();
  const selectionStrokeWidth = 4;

  for (const circle of circles) {
    const radius = (circle as unknown as Circle).radius;
    const row = Number(circle.pilotiId?.split('_')[2]);
    const delta = radius * .75;
    const dy = row === 0 ? delta : row === 2 ? -delta : 0;
    const bathroom = getBathroomPilotiPlanLabel(circle.pilotiId ?? '') !== undefined;
    const previewRadius = radius * (bathroom ? 1.25 : 1.75);
    let left = circle.left;
    let top = circle.top + dy;
    if (bathroom && bathroomFootprint && bathroomCenter) {
      // Reservar espaço para o traço da seleção mantém o centro estável ao trocar de apoio.
      const inset = previewRadius + (Math.max(circle.strokeWidth, selectionStrokeWidth) + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
      const halfWidth = bathroomFootprint.width / 2 - inset;
      const halfHeight = bathroomFootprint.height / 2 - inset;
      left = Math.max(bathroomCenter.x - halfWidth, Math.min(left, bathroomCenter.x + halfWidth));
      top = Math.max(bathroomCenter.y - halfHeight, Math.min(top, bathroomCenter.y + halfHeight));
    }

    circle.set({radius: previewRadius, left, top,
      ...(circle.pilotiId === selectedPilotiId ? {stroke: '#3b82f6', strokeWidth: selectionStrokeWidth} : {})});
    for (const object of objects.filter((item) => item.pilotiId === circle.pilotiId)) {
      if (object.isPilotiText) {
        const text = object as CanvasObject & {fontSize: number};
        const position = bathroom ? {left, top} : {top: text.top + dy};
        text.set({...position, fontSize: text.fontSize * (bathroom ? 1.2 : 1.35), fontWeight: 'bold'});
      }
      if (bathroom && object.isPilotiHitArea) object.set({left, top});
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
