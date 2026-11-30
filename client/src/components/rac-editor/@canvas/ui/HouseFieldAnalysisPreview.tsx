import {layoutFieldAnalysisLabels, styleFieldAnalysisPilotis} from '../lib/field-analysis-preview-style.ts';
import {useContext, useEffect, useRef, useState} from 'react';
import {Canvas, Circle, util} from 'fabric';
import {EditorPortsContext} from '@/bootstrap/editor-bootstrap.ts';
import {APP_SETTINGS_DEFAULTS} from '@/shared/config.ts';
import type {HouseFieldAnalysisDraft} from '@/shared/types/house-field-analysis.ts';
import type {CanvasObject} from '../lib/canvas.ts';
import {createConfiguredHouseViewGroup} from '../lib/house-view-groups.ts';
import {applyFieldAnalysisContraventamentos} from '../lib/field-analysis-contraventamentos.ts';
import {refreshTopDoorMarkersInViews} from '../lib/house-top-view-door-marker.ts';
import {getPilotiName} from '@/shared/types/piloti.ts';
import {getBathroomPilotiPlanLabel, getResilientBathroomPlanLabels, getSavedResilientFrontSide} from '@/shared/lib/resilient-plan.ts';
import {createResizeObserverScheduler} from '@/shared/lib/resize-observer-scheduler.ts';
import {PLAN_PILOTI_RADIUS_FACTOR} from '@/shared/lib/piloti-plan-layout.ts';

interface Target {
  id: string;
  x: number;
  y: number;
  diameter: number;
  clipPath?: string;
}

function separateTouchTarget(target: Target, targets: readonly Target[]): Target {
  const radius = target.diameter / 2;
  let top = 0, right = 0, bottom = 0, left = 0;
  for (const neighbor of targets) {
    if (neighbor === target) continue;
    const dx = neighbor.x - target.x;
    const dy = neighbor.y - target.y;
    const reach = radius + neighbor.diameter / 2;
    if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;

    // A linha média divide somente o eixo em que os dois alvos mais se afastam.
    if (Math.abs(dx) >= Math.abs(dy)) {
      const inset = radius - Math.abs(dx) / 2;
      if (dx < 0) left = Math.max(left, inset);
      else right = Math.max(right, inset);
    } else {
      const inset = radius - Math.abs(dy) / 2;
      if (dy < 0) top = Math.max(top, inset);
      else bottom = Math.max(bottom, inset);
    }
  }
  if (top === 0 && right === 0 && bottom === 0 && left === 0) return target;
  return {...target, clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px)`};
}

/** Projeção isolada: nunca altera o documento nem a geometria real da casa. */
export function HouseFieldAnalysisPreview({
  draft, selectedPilotiId, onSelectPiloti, visiblePilotiIds, destinationPilotiIds, compact = false,
}: {
  draft: HouseFieldAnalysisDraft; selectedPilotiId?: string; onSelectPiloti?(id: string): void;
  visiblePilotiIds?: readonly string[];
  destinationPilotiIds?: readonly string[];
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const ports = useContext(EditorPortsContext);
  const showPilotiIds = ports?.settingsPort.getSettings().showPilotiLabelsOnTopView ?? APP_SETTINGS_DEFAULTS.showPilotiLabelsOnTopView;
  const house = draft.house;
  const frontSide = house.houseType === 'resiliente18'
    ? getSavedResilientFrontSide(house)
    : house.sideMappings.right === 'front' ? 'right' : house.preAssignedSides.front;
  const bathroomLabels = getResilientBathroomPlanLabels(house.houseDefinition, frontSide);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const element = document.createElement('canvas');
    container.prepend(element);
    const canvas = new Canvas(element, {width: 960, height: 600, selection: false, skipTargetFind: true,
      renderOnAddRemove: false, backgroundColor: '#fff'});
    const group = createConfiguredHouseViewGroup({canvas, viewType: 'top', instanceId: 'field-analysis-preview',
      houseType: draft.house.houseType, houseDefinition: draft.house.houseDefinition,
      frontSide, pilotis: house.pilotis, terrainType: house.terrainType});
    refreshTopDoorMarkersInViews({houseType: draft.house.houseType, sideMappings: draft.house.sideMappings,
      preAssignedSides: draft.house.preAssignedSides, topViews: [{instanceId: 'field-analysis-preview', group}]});
    const circles = styleFieldAnalysisPilotis(group, selectedPilotiId);
    const includesPiloti = (id: string) => visiblePilotiIds?.includes(id) ?? true;
    applyFieldAnalysisContraventamentos(group, draft.contraventamentos.filter(
      ({originPilotiId, destinationPilotiId}) => includesPiloti(originPilotiId) && includesPiloti(destinationPilotiId),
    ));
    const objects = group.getObjects() as CanvasObject[];
    objects.forEach((object) => {
      if ((object.pilotiId && !includesPiloti(object.pilotiId)) || (object.isPilotiNameLabel && !showPilotiIds)) {
        object.set({visible: false});
      }
    });
    const labels = objects.filter((object) => object.visible && object.isPilotiNameLabel)
      .map((label) => ({label, fontSize: Number((label as CanvasObject & {fontSize: number}).fontSize)}));
    const visibleBounds = () => {
      const bounds = objects.filter((object) => object.visible && (compact || !object.isPilotiHitArea))
        .map((object) => object.getBoundingRect());
      const left = Math.min(...bounds.map((rect) => rect.left));
      const top = Math.min(...bounds.map((rect) => rect.top));
      return {left, top, width: Math.max(...bounds.map((rect) => rect.left + rect.width)) - left,
        height: Math.max(...bounds.map((rect) => rect.top + rect.height)) - top};
    };
    group.set({selectable: false, evented: false});
    canvas.add(group);
    let disposed = false;
    const fit = () => {
      if (disposed) return;
      const width = Math.max(1, container.clientWidth);
      const fixedHeight = compact ? Math.max(1, container.clientHeight) : undefined;
      const padding = 16;
      const availableWidth = Math.max(1, width - padding);
      const availableHeight = fixedHeight === undefined ? Infinity : Math.max(1, fixedHeight - padding);
      const fitScale = (bounds: {width: number; height: number}) =>
        Math.min(availableWidth / bounds.width, availableHeight / bounds.height);
      let bounds = visibleBounds();
      let scale = fitScale(bounds);
      for (let pass = 0; pass < 2; pass++) {
        labels.forEach(({label, fontSize}) => label.set({fontSize: Math.max(fontSize, 10.8 / scale)}));
        layoutFieldAnalysisLabels(group, {scale, useSideLabels: width < 540});
        bounds = visibleBounds();
        scale = fitScale(bounds);
      }
      // Na edição empilhada, aplicar o mesmo recuo sobre o contorno completo da planta.
      const verticalInset = Math.min(32, Math.max(24, width * .05));
      const height = fixedHeight ?? Math.ceil(bounds.height * scale + 2 * verticalInset);
      canvas.setDimensions({width, height});
      canvas.setViewportTransform([scale, 0, 0, scale,
        (width - bounds.width * scale) / 2 - bounds.left * scale,
        (height - bounds.height * scale) / 2 - bounds.top * scale]);
      canvas.requestRenderAll();
      const anchors = circles.filter((circle) => circle.visible).map((circle) => {
        const point = util.transformPoint(circle.getCenterPoint(), canvas.viewportTransform);
        const targetDiameter = (circle as unknown as Circle).radius * PLAN_PILOTI_RADIUS_FACTOR * 4 * scale;
        return {id: circle.pilotiId!, x: point.x, y: point.y, diameter: targetDiameter};
      });
      const touchTargets = anchors.map((anchor) => {
        // O alvo quadrado do botão deve terminar antes de competir com o do piloti vizinho.
        const spacing = Math.min(...anchors.filter((other) => anchor !== other)
          .map((other) => Math.max(Math.abs(anchor.x - other.x), Math.abs(anchor.y - other.y))));
        return {...anchor, diameter: Math.max(44, Math.min(anchor.diameter, Math.floor(spacing)))};
      });
      const hasBothParts = compact && touchTargets.some(({id}) => getBathroomPilotiPlanLabel(id))
        && touchTargets.some(({id}) => !getBathroomPilotiPlanLabel(id));
      setTargets(hasBothParts ? touchTargets.map((target) => separateTouchTarget(target, touchTargets)) : touchTargets);
    };
    fit();
    const scheduler = createResizeObserverScheduler(fit);
    const observer = new ResizeObserver(scheduler.schedule);
    observer.observe(container);
    return () => {
      disposed = true;
      observer.disconnect();
      scheduler.cancel();
      void canvas.dispose().then(() => element.remove());
    };
  }, [compact, draft, frontSide, house, selectedPilotiId, showPilotiIds, visiblePilotiIds]);
  return <div ref={containerRef} aria-label='Planta da casa: selecione um piloti'
    className={`relative w-full min-w-0${compact ? ' overflow-hidden' : ''}`}>
    {targets.map(({id, x, y, diameter, clipPath}) => <button key={id} type='button' aria-label={`Selecionar piloti ${getPilotiName(id, bathroomLabels)}`}
      aria-pressed={id === selectedPilotiId}
      disabled={destinationPilotiIds !== undefined && !destinationPilotiIds.includes(id)} onClick={() => onSelectPiloti?.(id)}
      style={{left: x, top: y, width: diameter, height: diameter, clipPath, transform: 'translate(-50%, -50%)'}}
      className={`absolute z-10 touch-manipulation rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${clipPath ? 'focus-visible:-outline-offset-2' : ''} ${destinationPilotiIds?.includes(id) ? 'ring-2 ring-blue-500 bg-blue-100/30' : ''}`} />) }
  </div>;
}
