import {HouseRuntimeViewInstance, HouseSide, HouseType, HouseViewType, type HousePreAssignedSides} from '@/shared/types/house.ts';
import {TopDoorMarkerBodySize, TopDoorMarkerVisualPatch} from '@/shared/types/house-door.ts';
import {calculateRenderedDoorGeometryForTopMarker, calculateTopDoorPlacement, offsetTopDoorMarkerFromPilotis, resolveTopDoorMarkerSide} from '@/shared/lib/house-door-geometry.ts';
export {calculateRenderedDoorGeometryForTopMarker, calculateTopDoorPlacement, resolveTopDoorMarkerSide, resolveTopDoorSourceViewType} from '@/shared/lib/house-door-geometry.ts';
import {CanvasGroup, CanvasObject, getCanvasGroupObjects, refreshCanvasGroup} from './canvas.ts';

/**
 * Calcula largura e altura renderizadas do corpo da casa considerando escala.
 *
 * @param params Dimensões base e escalas atuais.
 * @returns Dimensões renderizadas usadas no posicionamento do marcador.
 */
export function calculateTopDoorMarkerBodySize(params: {
  width: number;
  height: number;
  scaleX?: number;
  scaleY?: number;
}): TopDoorMarkerBodySize {
  return {
    bodyWidth: Math.max(params.width * (params.scaleX ?? 1), 1),
    bodyHeight: Math.max(params.height * (params.scaleY ?? 1), 1),
  };
}

/**
 * Cria o patch visual do marcador de porta para aplicar no objeto Fabric.
 *
 * @param params Lado ativo, lado do marcador candidato e coordenadas alvo.
 * @returns Patch com visibilidade e, quando ativo, posição (`left`/`top`).
 */
export function createTopDoorMarkerVisualPatch(params: {
  doorMarkerSide: HouseSide | null;
  markerCandidateSide: HouseSide;
  targetLeft?: number;
  targetTop?: number;
}): TopDoorMarkerVisualPatch {
  const isActive = params.doorMarkerSide !== null && params.markerCandidateSide === params.doorMarkerSide;
  return {
    visible: isActive,
    ...(isActive && params.targetLeft !== undefined ? {left: params.targetLeft} : {}),
    ...(isActive && params.targetTop !== undefined ? {top: params.targetTop} : {}),
  };
}

function getMarkerSide(marker: CanvasObject): HouseSide | undefined {
  return marker.doorMarkerSide ?? (marker as CanvasObject & {markerSide?: HouseSide}).markerSide;
}

export function refreshTopDoorMarkerClearance(group: CanvasGroup): boolean {
  const objects = getCanvasGroupObjects(group);
  const body = objects.find(({isHouseBody}) => isHouseBody);
  const markers = objects.filter(({isTopDoorMarker, visible}) => isTopDoorMarker && visible !== false);
  if (!body || markers.length === 0) return false;
  const bodyCenter = body.getRelativeCenterPoint?.() ?? {x: body.left, y: body.top};
  const circles = objects.filter(({isPilotiCircle, radius}) => isPilotiCircle && Number(radius) > 0).map((circle) => {
    const center = circle.getRelativeCenterPoint?.() ?? {x: circle.left, y: circle.top};
    const scale = Math.max(Math.abs(circle.scaleX ?? 1), Math.abs(circle.scaleY ?? 1));
    return {
      x: center.x, y: center.y,
      radius: Number(circle.radius) * scale + (circle.strokeWidth ?? 0) * (circle.strokeUniform ? 1 : scale) / 2,
    };
  });
  const stairs = objects.filter(({isAutoStairs, visible}) => isAutoStairs && visible !== false).map((stair) => {
    const {x, y} = stair.getRelativeCenterPoint?.() ?? {x: stair.left, y: stair.top};
    return {x, y, width: stair.width * Math.abs(stair.scaleX ?? 1), height: stair.height * Math.abs(stair.scaleY ?? 1)};
  });

  let changed = false;
  for (const marker of markers) {
    const direction = getMarkerSide(marker);
    if (!direction || !marker.width || !marker.height) continue;
    const vertical = direction === 'left' || direction === 'right';
    const outward = direction === 'left' || direction === 'top' ? -1 : 1;
    const edge = marker.getObjects?.().find(({type}) => type === 'rect');
    const normalScale = Math.abs((vertical ? marker.scaleX : marker.scaleY) ?? 1);
    const edgeScale = edge?.strokeUniform ? 1 : Math.abs((vertical ? edge?.scaleX : edge?.scaleY) ?? 1);
    const {x, y} = offsetTopDoorMarkerFromPilotis({
      x: vertical ? bodyCenter.x + outward * body.width * (body.scaleX ?? 1) / 2 : marker.left,
      y: vertical ? marker.top : bodyCenter.y + outward * body.height * (body.scaleY ?? 1) / 2,
      width: marker.width * Math.abs(marker.scaleX ?? 1),
      height: marker.height * Math.abs(marker.scaleY ?? 1),
      edgeStroke: (edge?.strokeWidth ?? 0) * normalScale * edgeScale,
      direction,
    }, circles, stairs);
    if (x === marker.left && y === marker.top) continue;
    marker.set({left: x, top: y});
    marker.setCoords?.();
    changed = true;
  }
  if (changed) refreshCanvasGroup(group, {recalculateBounds: true});
  return changed;
}

/**
 * Atualiza os marcadores de porta em todas as vistas de planta informadas.
 *
 * A função resolve o lado da porta pela configuração da casa, calcula
 * posicionamento em cada grupo e aplica o patch visual em cada marcador.
 *
 * @param params Tipo da casa, mapeamentos de lado e instâncias de planta.
 * @returns `true` quando houve mudança visual em pelo menos um marcador.
 */
export function refreshTopDoorMarkersInViews(params: {
  houseType: HouseType;
  sideMappings: Record<HouseSide, HouseViewType | null>;
  preAssignedSides?: HousePreAssignedSides;
  topViews: HouseRuntimeViewInstance<CanvasGroup>[];
  /** Recalcula a posição longitudinal; false a preserva e apenas centraliza na borda. */
  reposition?: boolean;
}): boolean {
  // Na Resiliente, o eixo longitudinal já vem do painel selecionado.
  if (params.houseType === 'resiliente18') {
    return params.topViews.map(({group}) => refreshTopDoorMarkerClearance(group)).some(Boolean);
  }
  const doorMarkerSide = resolveTopDoorMarkerSide({
    houseType: params.houseType,
    sideMappings: params.sideMappings,
    preAssignedSides: params.preAssignedSides,
  });

  let hasChanges = false;
  for (const topInstance of params.topViews) {
    const group = topInstance.group;
    const groupObjects = getCanvasGroupObjects(group);

    const topDoorMarker =
      groupObjects.filter((object) => object.isTopDoorMarker);
    if (topDoorMarker.length === 0) continue;

    const houseBody =
      groupObjects.find((object) => object.isHouseBody);
    const canvasObjectHouseBody = houseBody ?? null;

    const {bodyWidth, bodyHeight} = calculateTopDoorMarkerBodySize({
      width: canvasObjectHouseBody?.width ?? 0,
      height: canvasObjectHouseBody?.height ?? 0,
      scaleX: canvasObjectHouseBody?.scaleX ?? 1,
      scaleY: canvasObjectHouseBody?.scaleY ?? 1,
    });

    const renderedDoorGeometry =
      calculateRenderedDoorGeometryForTopMarker({
        doorMarkerSide,
        bodyWidth,
        bodyHeight,
      });

    const placement = calculateTopDoorPlacement({
      doorMarkerSide,
      doorX: renderedDoorGeometry.doorX,
      doorWidth: renderedDoorGeometry.doorWidth,
      bodyWidth,
      bodyHeight,
    });

    // O layout do Fabric recentraliza os filhos ao acrescentar setas/legendas.
    // As medidas da planta partem do corpo, não da origem variável do grupo.
    const bodyCenter = canvasObjectHouseBody?.getRelativeCenterPoint?.()
      ?? {x: canvasObjectHouseBody?.left ?? 0, y: canvasObjectHouseBody?.top ?? 0};
    const targetLeft = placement.targetLeft === undefined ? undefined : bodyCenter.x + placement.targetLeft;
    const targetTop = placement.targetTop === undefined ? undefined : bodyCenter.y + placement.targetTop;

    for (const canvasObjectMarker of topDoorMarker) {
      const side = getMarkerSide(canvasObjectMarker);
      if (!side) continue;

      canvasObjectMarker.set(createTopDoorMarkerVisualPatch({
        doorMarkerSide: placement.doorMarkerSide,
        markerCandidateSide: side,
        ...(params.reposition === false
          ? (side === 'top' || side === 'bottom'
            ? {targetTop}
            : {targetLeft})
          : {targetLeft, targetTop}),
      }));
      canvasObjectMarker.setCoords?.();
      canvasObjectMarker.dirty = true;
      hasChanges = true;
    }

    hasChanges = refreshTopDoorMarkerClearance(group) || hasChanges;
    group.setCoords();
    group.dirty = true;
  }

  return hasChanges;
}
