import {getResilientPlanSide, orientResilientPlanPoint} from '../../../shared/lib/resilient-plan.ts';
import type {HousePiloti, HouseSide} from '../../../shared/types/house.ts';
import {
  getResilientGeometry, getResilientLayoutIssue, isResilientShortFace, type ResilientDefinition,
} from '../../../shared/types/resilient-house.ts';
import {resolveStairDepthPxFromHeight, resolveTopStairMetrics} from './house-stair-metrics.ts';

function getResilientEntryStairMetrics(
  definition: ResilientDefinition, pilotis: Record<string, HousePiloti>, frontSide?: HouseSide,
) {
  const geometry = getResilientGeometry(definition);
  const door = geometry.panels.find(panel => panel.zone === 'body' && panel.kind === 'door');
  if (!door) return null;
  const axis = isResilientShortFace(door.face) ? 'z' : 'x';
  const along = orientResilientPlanPoint(door, frontSide)[axis];
  const supportAxis = geometry.supports.filter(point => point.id.startsWith('piloti_')).map(point => point[axis]);
  return resolveTopStairMetrics({
    pilotis,
    doorSide: getResilientPlanSide(door.face, frontSide),
    bodyWidth: geometry.body.width,
    bodyHeight: geometry.body.depth,
    stairSpan: door.openingWidth,
    stairCenter: along,
    axisBounds: {left: Math.min(...supportAxis), right: Math.max(...supportAxis)},
  });
}

export function getResilientLevelLayoutIssue(
  definition: ResilientDefinition, pilotis: Record<string, HousePiloti>, frontSide?: HouseSide,
) {
  if (definition.bathroomSlot === undefined) return null;
  const metrics = getResilientEntryStairMetrics(definition, pilotis, frontSide);
  const stairDepth = metrics ? Math.max(100, resolveStairDepthPxFromHeight(metrics.stairHeight, 1)) : undefined;
  return getResilientLayoutIssue(definition, {stairDepth});
}
