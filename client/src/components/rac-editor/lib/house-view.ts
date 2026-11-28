import {HOUSE_OPPOSITE_SIDE, type HousePreAssignedSides, type HouseSide, type HouseSideMapping, type HouseState, type HouseType, type HouseViewType} from '@/shared/types/house.ts';
import {resolveTopDoorMarkerSide} from '@/shared/lib/house-door-geometry.ts';

export function getResilientElevationLabel(side: HouseSide): string {
  return {left: 'Lateral esquerda', top: 'Vista superior', right: 'Lateral direita', bottom: 'Vista inferior'}[side];
}

export interface ViewGroupMetadataPatch<TView extends string, TSide extends string> {
  houseViewType: TView;
  houseInstanceId: string;
  houseSide: TSide | undefined;
}

export interface ViewGroupControlsVisibilityPatch extends Record<string, boolean> {
  mt: false;
  mb: false;
  ml: false;
  mr: false;
}

export interface ViewGroupRemovalHints<TView extends string> {
  viewType?: TView;
  instanceId?: string;
}

export function createViewGroupMetadataPatch<TView extends string, TSide extends string>(params: {
  viewType: TView;
  instanceId: string;
  side?: TSide;
}): ViewGroupMetadataPatch<TView, TSide> {
  return {
    houseViewType: params.viewType,
    houseInstanceId: params.instanceId,
    houseSide: params.side,
  };
}

export function createViewGroupControlsVisibilityPatch(): ViewGroupControlsVisibilityPatch {
  return {mt: false, mb: false, ml: false, mr: false};
}

export function extractViewGroupRemovalHints<TView extends string>(params: {
  houseViewType?: unknown;
  houseInstanceId?: unknown;
}): ViewGroupRemovalHints<TView> {
  return {
    viewType: typeof params.houseViewType === 'string' ? (params.houseViewType as TView) : undefined,
    instanceId: typeof params.houseInstanceId === 'string' ? params.houseInstanceId : undefined,
  };
}

export function getViewLabelForHouseType(viewType: HouseViewType, houseType: HouseType): string {
  if (houseType === 'resiliente18') {
    return {top: 'Planta', front: 'Frontal', back: 'Posterior', side1: 'Lateral Esquerda', side2: 'Lateral Direita'}[viewType];
  }

  switch (viewType) {
    case 'top':
      return 'Planta';

    case 'front':
      return 'Frontal';

    case 'back':
      return houseType === 'tipo3' ? 'Lateral' : 'Posterior';

    case 'side1':
      return houseType === 'tipo6' ? 'Lateral' : 'Quadrado Fechado';

    case 'side2':
      return 'Quadrado Aberto';
  }
}

interface HouseElevationLabelParams {
  houseType: HouseType;
  side?: HouseSide;
  sideMappings?: HouseSideMapping;
  preAssignedSides?: HousePreAssignedSides;
  viewType: Exclude<HouseViewType, 'top'>;
}

export function getElevationViewLabelForHouseType(params: HouseElevationLabelParams): string {
  if (params.houseType === 'resiliente18' && params.side) return getResilientElevationLabel(params.side);
  if (params.houseType === 'tipo6') {
    if (params.viewType === 'front') return 'Frontal';
    if (params.viewType === 'back') return 'Posterior';
    if (params.viewType === 'side1') {
      return getRelativeLateralLabel(params, 'front');
    }
  }

  if (params.houseType === 'tipo3') {
    if (params.viewType === 'side2') return 'Quadrado Aberto';
    if (params.viewType === 'side1') return 'Quadrado Fechado';
    if (params.viewType === 'back') {
      return getRelativeLateralLabel(params, 'side2');
    }
  }

  return getViewLabelForHouseType(params.viewType, params.houseType);
}

const RELATIVE_LATERAL_SIDES_BY_PRIMARY_SIDE: Record<HouseSide, {
  left: HouseSide;
  right: HouseSide;
}> = {
  top: {left: 'right', right: 'left'},
  bottom: {left: 'left', right: 'right'},
  left: {left: 'top', right: 'bottom'},
  right: {left: 'bottom', right: 'top'},
};

export type EmergencyViewState = Pick<HouseState, 'houseType' | 'sideMappings' | 'preAssignedSides'>;

function resolveEmergencyDoorSide(house: EmergencyViewState): HouseSide | undefined {
  const isTipo3 = house.houseType === 'tipo3';
  const oppositeView = isTipo3 ? 'side1' : 'back';
  const existingOppositeSide = (Object.keys(house.sideMappings) as HouseSide[])
    .find(canvasSide => house.sideMappings[canvasSide] === oppositeView);
  const doorSide = resolveTopDoorMarkerSide(house)
    ?? (existingOppositeSide && HOUSE_OPPOSITE_SIDE[existingOppositeSide]);
  if (!doorSide || (doorSide === 'left' || doorSide === 'right') !== isTipo3) return;
  return doorSide;
}

export function getEmergencyElevationForSide(house: EmergencyViewState, side: HouseSide): {
  viewType: Exclude<HouseViewType, 'top'>;
  label: string;
} | undefined {
  if (house.houseType !== 'tipo3' && house.houseType !== 'tipo6') return;

  const isTipo3 = house.houseType === 'tipo3';
  const doorSide = resolveEmergencyDoorSide(house);
  if (!doorSide) return;

  if (side === doorSide) {
    return isTipo3 ? {viewType: 'side2', label: 'Quadrado aberto'} : {viewType: 'front', label: 'Vista frontal'};
  }
  if (side === HOUSE_OPPOSITE_SIDE[doorSide]) {
    return isTipo3 ? {viewType: 'side1', label: 'Quadrado fechado'} : {viewType: 'back', label: 'Vista posterior'};
  }
  return {
    viewType: isTipo3 ? 'back' : 'side1',
    label: side === RELATIVE_LATERAL_SIDES_BY_PRIMARY_SIDE[doorSide].left ? 'Lateral esquerda' : 'Lateral direita',
  };
}

function getRelativeLateralLabel(
  {houseType, side, sideMappings, preAssignedSides}: HouseElevationLabelParams,
  primaryViewType: 'front' | 'side2',
): string {
  if (!side || !sideMappings) return getLateralLabel(side);

  const doorSide = resolveEmergencyDoorSide({houseType, sideMappings, preAssignedSides: preAssignedSides ?? {}});
  const isCompatibleLateral = doorSide && side !== doorSide && side !== HOUSE_OPPOSITE_SIDE[doorSide];
  const primarySide = isCompatibleLateral ? doorSide
    : (Object.keys(sideMappings) as HouseSide[]).find(candidate => sideMappings[candidate] === primaryViewType);
  if (!primarySide) return getLateralLabel(side);

  const relativeSides = RELATIVE_LATERAL_SIDES_BY_PRIMARY_SIDE[primarySide];
  if (side === relativeSides.left) return 'Lateral Esquerda';
  if (side === relativeSides.right) return 'Lateral Direita';
  return 'Lateral';
}

function getLateralLabel(side?: HouseSide): string {
  if (side === 'left' || side === 'top') return 'Lateral Esquerda';
  if (side === 'right' || side === 'bottom') return 'Lateral Direita';
  return 'Lateral';
}
