import type {HouseSide} from '../types/house.ts';
import {BATHROOM_PILOTI_IDS, isResilientShortFace, type ResilientFace, type ResilientPanel} from '../types/resilient-house.ts';

export {isResilientShortFace};

export function getBathroomPilotiPlanLabel(id: string): string | undefined {
  const index = BATHROOM_PILOTI_IDS.findIndex((bathroomId) => bathroomId === id);
  return index >= 0 ? `BA${index + 1}` : undefined;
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
