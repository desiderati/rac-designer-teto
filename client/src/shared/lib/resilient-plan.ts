import {HOUSE_OPPOSITE_SIDE, type HouseSide, type HouseState, type HouseViewType, type ResilientElevationPart} from '../types/house.ts';
import {
  BATHROOM_PILOTI_IDS, getResilientGeometry, isResilientShortFace,
  type ResilientDefinition, type ResilientFace, type ResilientPanel,
} from '../types/resilient-house.ts';

export {isResilientShortFace};

export const RESILIENT_ROOF_COLOR = '#536970';

export type ResilientFrontSide = Extract<HouseSide, 'left' | 'right'>;
export type ResilientViewState = Pick<HouseState, 'houseDefinition' | 'preAssignedSides' | 'sideMappings' | 'views'>;

const ELEVATION_BY_SIDE = {
  left: {left: 'front', top: 'side1', right: 'back', bottom: 'side2'},
  right: {left: 'back', top: 'side2', right: 'front', bottom: 'side1'},
} as const;
const ELEVATION_FACE_BY_VIEW = {front: 'front', back: 'rear', side1: 'left', side2: 'right'} as const;

export function getSavedResilientFrontSide(house: Pick<HouseState, 'preAssignedSides' | 'sideMappings'>): ResilientFrontSide {
  return house.preAssignedSides.front === 'right' || house.sideMappings.right === 'front' ? 'right' : 'left';
}

export function getResilientElevationViewType(
  house: Pick<HouseState, 'preAssignedSides' | 'sideMappings'>,
  side: HouseSide,
): Exclude<HouseViewType, 'top'> {
  return ELEVATION_BY_SIDE[getSavedResilientFrontSide(house)][side];
}

export function getResilientElevationSide(
  house: Pick<HouseState, 'preAssignedSides' | 'sideMappings'>,
  viewType: Exclude<HouseViewType, 'top'>,
): HouseSide {
  const bySide = ELEVATION_BY_SIDE[getSavedResilientFrontSide(house)];
  return (Object.keys(bySide) as HouseSide[]).find((side) => bySide[side] === viewType)!;
}

export function hasResilientElevationForSide(house: ResilientViewState, side: HouseSide): boolean {
  return house.views[getResilientElevationViewType(house, side)].length > 0;
}

export function getResilientElevationFace(viewType: Exclude<HouseViewType, 'top'>): ResilientFace {
  return ELEVATION_FACE_BY_VIEW[viewType];
}

export function getResilientElevationZones(dock: ResilientFace, face: ResilientFace): readonly ('body' | 'bathroom')[] {
  if (dock === face && isResilientShortFace(face)) return ['bathroom'];
  if (isResilientShortFace(dock) === isResilientShortFace(face)) return ['body'];
  return ['body', 'bathroom'];
}

export function isResilientContactSide(house: ResilientViewState, part: ResilientElevationPart, side: HouseSide): boolean {
  if (!house.houseDefinition) return false;
  const dockSide = getResilientPlanSide(house.houseDefinition.bathroomDock, getSavedResilientFrontSide(house));
  return side === (part === 'main' ? dockSide : HOUSE_OPPOSITE_SIDE[dockSide]);
}

export function getBathroomPilotiPlanLabel(id: string): string | undefined {
  const index = BATHROOM_PILOTI_IDS.findIndex((bathroomId) => bathroomId === id);
  return index >= 0 ? `BA${index + 1}` : undefined;
}

/** Os rótulos seguem a ordem de leitura da planta, da esquerda para a direita em cada linha. */
export function getBathroomPilotiPlanLabels(
  points: readonly {id: string; x: number; z: number}[],
): ReadonlyMap<string, string> {
  const projected = BATHROOM_PILOTI_IDS
    .map((id) => points.find((point) => point.id === id && Number.isFinite(point.x) && Number.isFinite(point.z)))
    .filter((point) => point !== undefined);
  const ids: readonly string[] = projected.length === BATHROOM_PILOTI_IDS.length
    ? projected.sort((a, b) => a.z - b.z || a.x - b.x).map(({id}) => id)
    : BATHROOM_PILOTI_IDS;
  return new Map(ids.map((id, index) => [id, `BA${index + 1}`] as const));
}

export function getBathroomPilotiPlanLabelAbove(label: string | undefined): boolean | undefined {
  if (label === 'BA1' || label === 'BA2') return false;
  if (label === 'BA3' || label === 'BA4') return true;
  return undefined;
}

export function getResilientBathroomPlanLabels(
  definition: ResilientDefinition | undefined,
  frontSide: HouseSide | undefined,
): ReadonlyMap<string, string> | undefined {
  if (!definition) return undefined;
  const projected = getResilientGeometry(definition).supports
    .filter(({id}) => getBathroomPilotiPlanLabel(id))
    .map((point) => orientResilientPlanPoint(point, frontSide));
  return getBathroomPilotiPlanLabels(projected);
}

export function getResilientPlanSide(face: ResilientFace, frontSide?: HouseSide): HouseSide {
  if (frontSide === 'right') {
    return {front: 'right', rear: 'left', left: 'bottom', right: 'top'}[face] as HouseSide;
  }
  return {front: 'left', rear: 'right', left: 'top', right: 'bottom'}[face] as HouseSide;
}

export function orientResilientPlanPoint<T extends {x: number; z: number}>(point: T, frontSide?: HouseSide): T {
  if (frontSide !== 'right') return point;
  return {...point, x: -point.x, z: -point.z};
}

export function getResilientPanelPoint(panel: ResilientPanel, along: number): {x: number; z: number} {
  return isResilientShortFace(panel.face)
    ? {x: panel.x, z: panel.z + along}
    : {x: panel.x + along, z: panel.z};
}
