import type {HouseSide, HouseType, HouseViewType, HousePreAssignedSides} from '@/shared/types/house.ts';
import type {TopDoorPlacement} from '@/shared/types/house-door.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';

interface PlanRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function offsetTopDoorMarkerFromPilotis(
  marker: PlanRect & {direction: HouseSide; edgeStroke?: number},
  circles: readonly {x: number; y: number; radius: number}[],
  obstacles: readonly PlanRect[] = [],
): {x: number; y: number} {
  const {x, y, width, height, direction} = marker;
  const vertical = direction === 'left' || direction === 'right';
  const outward = direction === 'left' || direction === 'top' ? -1 : 1;
  const normal = outward * (vertical ? x : y);
  const tangent = vertical ? y : x;
  const halfNormal = (vertical ? width : height) / 2;
  const halfTangent = (vertical ? height : width) / 2;
  // A linha da fachada e a borda interna do marcador coincidem no centro do traço.
  const preferred = Math.max(0, halfNormal - (marker.edgeStroke ?? 0) / 2);
  const circleIntervals = circles.flatMap((circle) => {
    // Só o traço do marcador e uma pequena faixa do anel podem se sobrepor.
    // A faixa depende da espessura do marcador para proteger o número na prévia.
    const protectedRadius = circle.radius - Math.min(circle.radius, 2 * halfNormal) * 0.2;
    const distance = Math.max(0, Math.abs((vertical ? circle.y : circle.x) - tangent) - halfTangent);
    if (distance >= protectedRadius) return [];
    const reach = Math.sqrt(protectedRadius ** 2 - distance ** 2);
    const position = outward * (vertical ? circle.x : circle.y) - normal;
    return [{start: position - reach - preferred, end: position + reach + preferred}];
  });

  const firstFreeOffset = (intervals: {start: number; end: number}[], initial: number) => {
    let offset = initial;
    for (const {start, end} of [...intervals].sort((a, b) => a.start - b.start)) {
      if (start >= offset) break;
      offset = Math.max(offset, end);
    }
    return offset;
  };
  const circleDisplacement = firstFreeOffset(circleIntervals, preferred);
  const stairBlocksClearance = obstacles.some((rect) => {
    const distance = Math.abs((vertical ? rect.y : rect.x) - tangent);
    const otherHalfTangent = (vertical ? rect.height : rect.width) / 2;
    if (distance >= halfTangent + otherHalfTangent) return false;
    const reach = (vertical ? rect.width : rect.height) / 2 + halfNormal;
    const position = outward * (vertical ? rect.x : rect.y) - normal;
    return position - reach < circleDisplacement && position + reach > preferred;
  });
  // A indicação fica no vão quando afastá-la exigiria passar pela escada.
  const displacement = stairBlocksClearance ? preferred : circleDisplacement;
  return vertical ? {x: x + outward * displacement, y} : {x, y: y + outward * displacement};
}

/**
 * Resolve qual tipo de vista define a posição da porta na planta,
 * de acordo com o tipo da casa.
 *
 * @param params Parâmetros de resolução com o tipo da casa.
 * @returns Tipo de vista fonte (`front`/`side2`) ou `null`.
 */
export function resolveTopDoorSourceViewType(params: {
  houseType: HouseType;
}): HouseViewType | null {
  if (params.houseType === 'tipo6') return 'front';
  if (params.houseType === 'tipo3') return 'side2';
  return null;
}

/**
 * Resolve em qual lado da planta o marcador de porta deve aparecer.
 *
 * @param params Tipo da casa e mapeamento de lados para vistas.
 * @returns Lado da planta (`top`, `bottom`, `left`, `right`) ou `null`.
 */
export function resolveTopDoorMarkerSide(params: {
  houseType: HouseType;
  sideMappings: Record<HouseSide, HouseViewType | null>;
  preAssignedSides?: HousePreAssignedSides;
}): HouseSide | null {
  const sourceViewType = resolveTopDoorSourceViewType({
    houseType: params.houseType,
  });
  if (!sourceViewType) return null;

  return (Object.keys(params.sideMappings) as HouseSide[]).find(
    (side) => params.sideMappings[side] === sourceViewType,
  ) ?? params.preAssignedSides?.[sourceViewType] ?? null;
}

/**
 * Calcula a posição final do marcador de porta na planta.
 *
 * @param params Dados do lado alvo, geometria da porta e dimensões do corpo da casa.
 * @returns Estrutura com lado e coordenadas alvo do marcador.
 */
export function calculateTopDoorPlacement(params: {
  doorMarkerSide: HouseSide | null;
  doorX: number;
  doorWidth: number;
  bodyWidth: number;
  bodyHeight: number;
}): TopDoorPlacement {
  if (!params.doorMarkerSide) {
    return {doorMarkerSide: null};
  }

  const axisLength =
    params.doorMarkerSide === 'top' || params.doorMarkerSide === 'bottom'
      ? params.bodyWidth
      : params.bodyHeight;

  const rawDoorCenter = params.doorX + params.doorWidth / 2;
  const doorCenter = Math.max(0, Math.min(axisLength, rawDoorCenter));

  if (params.doorMarkerSide === 'top') {
    return {
      doorMarkerSide: 'top',
      targetLeft: params.bodyWidth / 2 - doorCenter,
      targetTop: -params.bodyHeight / 2,
    };
  }
  if (params.doorMarkerSide === 'bottom') {
    return {
      doorMarkerSide: 'bottom',
      targetLeft: -params.bodyWidth / 2 + doorCenter,
      targetTop: params.bodyHeight / 2,
    };
  }
  if (params.doorMarkerSide === 'left') {
    return {
      doorMarkerSide: 'left',
      targetLeft: -params.bodyWidth / 2,
      targetTop: -params.bodyHeight / 2 + doorCenter,
    };
  }

  return {
    doorMarkerSide: 'right',
    targetLeft: params.bodyWidth / 2,
    targetTop: params.bodyHeight / 2 - doorCenter,
  };
}

/**
 * Calcula a geometria da porta já renderizada na escala atual da planta.
 *
 * @param params Lado do marcador e dimensões atuais do corpo da casa.
 * @returns Posição inicial da porta no eixo e largura renderizada.
 */
export function calculateRenderedDoorGeometryForTopMarker(params: {
  doorMarkerSide: HouseSide | null;
  bodyWidth: number;
  bodyHeight: number;
}): { doorX: number; doorWidth: number } {
  if (!params.doorMarkerSide) {
    return {doorX: 0, doorWidth: 0};
  }

  const isFrontBack = params.doorMarkerSide === 'top' || params.doorMarkerSide === 'bottom';
  if (isFrontBack) {
    const axisLength = params.bodyWidth;
    const scale = axisLength / HOUSE_DIMENSIONS.footprint.width;
    const doorWidth = HOUSE_DIMENSIONS.elements.common.doorWidth * scale;
    const windowWidth = HOUSE_DIMENSIONS.elements.common.windowWidth * scale;
    const windowShiftX = HOUSE_DIMENSIONS.elements.frontBack.windowShiftX * scale;
    const doorShiftX = HOUSE_DIMENSIONS.elements.frontBack.doorShiftX * scale;
    const doorX = axisLength - windowWidth - windowShiftX - doorWidth - doorShiftX;
    return {doorX, doorWidth};
  }

  const axisLength = params.bodyHeight;
  const scale = axisLength / HOUSE_DIMENSIONS.footprint.depth;
  const doorWidth = HOUSE_DIMENSIONS.elements.common.doorWidth * scale;
  const doorShiftX = HOUSE_DIMENSIONS.elements.side.doorShiftX * scale;
  const doorX = axisLength - doorWidth - doorShiftX;
  return {doorX, doorWidth};
}
