import type {HouseSide} from '@/shared/types/house.ts';
import type {ResilientFace, ResilientPanel} from '@/shared/types/resilient-house.ts';

export function isResilientShortFace(face: ResilientFace): boolean {
  return face === 'front' || face === 'rear';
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
