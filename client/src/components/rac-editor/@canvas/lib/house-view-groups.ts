import type {Canvas as FabricCanvas} from 'fabric';
import {ALL_HOUSE_VIEW_TYPES, type HousePiloti, type HouseRuntimeViews, type HouseSide, type HouseState, type HouseType, type HouseViewType, type ResilientElevationPart} from '@/shared/types/house.ts';
import {getCanvasGroupObjects, type CanvasGroup} from './canvas.ts';
import {getHouseViewStrategy} from '@/components/rac-editor/@canvas/lib';
import {getResilientGeometry, type ResilientDefinition} from '@/shared/types/resilient-house.ts';
import {createResilientHouseView} from './factory/house/resilient-house.strategy.ts';
import {applyPilotiDataToGroup} from './piloti-visual.ts';
import {createViewGroupMetadataPatch} from '@/components/rac-editor/lib/house-view.ts';
import {getResilientElevationFace, getResilientElevationSide, getResilientElevationZones, getSavedResilientFrontSide, isResilientContactSide} from '@/shared/lib/resilient-plan.ts';
import {rebuildSideMappingsFromViews} from '@/domain/house/use-cases/house-views.use-case.ts';
import {refreshAutoStairsInViews} from './house-auto-stairs.ts';
import {refreshHouseViewReferenceMarkersInViews} from './factory/house/house-view-reference-marker.ts';
import {syncContraventamentoElevationViews} from './contraventamento.ts';

const RESILIENT_ELEVATION_GEOMETRY_VERSION = 6;

export function createHouseGroupForView(params: {
  canvas: FabricCanvas;
  viewType: HouseViewType;
  side?: HouseSide;
  part?: ResilientElevationPart;
  houseType?: HouseType;
  houseDefinition?: ResilientDefinition;
  frontSide?: HouseSide;
  elevationScale?: number;
}): CanvasGroup {
  if (params.houseType === 'resiliente18') return createResilientHouseView(params);
  return getHouseViewStrategy(params.viewType).create(params.canvas, {side: params.side});
}

/** Construção visual compartilhada pelo editor e pela prévia isolada. */
export function createConfiguredHouseViewGroup(params: {
  canvas: FabricCanvas;
  viewType: HouseViewType;
  instanceId: string;
  side?: HouseSide;
  part?: ResilientElevationPart;
  houseType?: HouseType;
  houseDefinition?: ResilientDefinition;
  frontSide?: HouseSide;
  elevationScale?: number;
  pilotis: Record<string, HousePiloti>;
  terrainType: number;
  showAllElevationNivelLabels?: boolean;
}): CanvasGroup {
  const group = createHouseGroupForView(params);
  Object.assign(group, createViewGroupMetadataPatch<HouseViewType, HouseSide>({...params, side: params.side ?? group.houseSide}));
  if (params.part) group.houseViewPart = params.part;
  if (params.houseType === 'resiliente18' && params.viewType !== 'top') {
    group.resilientElevationGeometryVersion = RESILIENT_ELEVATION_GEOMETRY_VERSION;
  }
  group.groundTerrainType = params.terrainType;
  applyPilotiDataToGroup(group, params.pilotis, {showAllElevationNivelLabels: params.showAllElevationNivelLabels});
  return group;
}

function findFloorAnchor(group: CanvasGroup, part?: ResilientElevationPart) {
  const floors = getCanvasGroupObjects(group).filter((object) => object.isHouseFoundation);
  const floor = floors.find((object) => object.houseViewPart === part) ?? floors[0];
  if (!floor) return group.getCenterPoint();
  const [left, right] = floor.getCoords();
  return left.midPointFrom(right);
}

type GroupBounds = ReturnType<CanvasGroup['getBoundingRect']>;
type PlantClearance = {side: 'left' | 'right'; distance: number};
type RebuiltElevation = {group: CanvasGroup; plantClearance?: PlantClearance};

function getPlantClearance(original: GroupBounds, plant: GroupBounds): PlantClearance | undefined {
  const gapOnLeft = plant.left - (original.left + original.width);
  if (gapOnLeft >= 0) return {side: 'left', distance: Math.min(gapOnLeft, 1)};
  const gapOnRight = original.left - (plant.left + plant.width);
  return gapOnRight >= 0 ? {side: 'right', distance: Math.min(gapOnRight, 1)} : undefined;
}

function getReplacementClearanceX(replacement: GroupBounds, plant: GroupBounds, clearance: PlantClearance): number {
  const plantRight = plant.left + plant.width;
  const replacementRight = replacement.left + replacement.width;
  if (replacement.left >= plantRight || replacementRight <= plant.left
    || replacement.top >= plant.top + plant.height || replacement.top + replacement.height <= plant.top) return 0;

  return clearance.side === 'left' ? plant.left - replacementRight - clearance.distance
    : plantRight - replacement.left + clearance.distance;
}

function unifyResilientElevationViews(house: HouseState, groups: CanvasGroup[]): HouseState {
  const views = {...house.views};
  const dock = house.houseDefinition!.bathroomDock;
  const groupIds = new Set(groups.map((group) => group.houseInstanceId));
  let changed = false;
  for (const type of ALL_HOUSE_VIEW_TYPES) {
    if (type === 'top' || !views[type].length) continue;
    const side = getResilientElevationSide(house, type);
    if (views[type].length === 1 && !views[type][0].part && views[type][0].side === side) continue;

    const present = views[type].filter(({instanceId}) => groupIds.has(instanceId));
    const candidates = present.length ? present : views[type];
    const [anchorZone] = getResilientElevationZones(dock, getResilientElevationFace(type));
    const anchorPart = anchorZone === 'bathroom' ? 'bathroom' : 'main';
    const anchor = candidates.find(({part}) => !part) ?? candidates.find(({part}) => part === anchorPart) ?? candidates[0];
    views[type] = [{instanceId: anchor.instanceId, side}];
    changed = true;
  }
  return changed ? {...house, views, sideMappings: rebuildSideMappingsFromViews({views, sideMappingsTemplate: house.sideMappings})} : house;
}

/** Reúne as elevações antigas e mantém no desenho a posição do piso escolhido como referência. */
export function restoreResilientElevationGroups(canvas: FabricCanvas, house: HouseState, groups: CanvasGroup[]): {
  house: HouseState;
  groups: CanvasGroup[];
  rebuilt: RebuiltElevation[];
} {
  const {houseDefinition} = house;
  if (house.houseType !== 'resiliente18' || !houseDefinition) return {house, groups, rebuilt: []};
  const geometry = getResilientGeometry(houseDefinition);
  const unifiedHouse = unifyResilientElevationViews(house, groups);
  const plantId = unifiedHouse.views.top[0]?.instanceId;
  const plantBounds = groups.find((group) => group.houseViewType === 'top'
    && group.houseInstanceId === plantId && group.visible)?.getBoundingRect();
  const rebuilt: RebuiltElevation[] = [];
  const restored = groups.flatMap((group) => {
    const viewType = group.houseViewType as HouseViewType;
    if (!group.houseInstanceId || !ALL_HOUSE_VIEW_TYPES.includes(viewType) || viewType === 'top') return group;
    const previous = house.views[viewType].find(({instanceId}) => instanceId === group.houseInstanceId);
    const registered = unifiedHouse.views[viewType].find(({instanceId}) => instanceId === group.houseInstanceId);
    if (!registered) {
      if (!previous) return group;
      canvas.remove(group);
      return [];
    }
    const part = group.houseViewPart ?? previous?.part;
    const side = registered.side!;
    if (!part && group.resilientElevationGeometryVersion === RESILIENT_ELEVATION_GEOMETRY_VERSION && group.houseSide === side) return group;

    const originalObjects = getCanvasGroupObjects(group);
    const body = originalObjects.find((object) => object.isHouseBody);
    const originalPart = part ?? originalObjects.find((object) => object.isHouseFoundation)?.houseViewPart;
    const dimensions = originalPart === 'bathroom' ? geometry.bathroom : geometry.body;
    const span = viewType === 'front' || viewType === 'back' ? dimensions.depth : dimensions.width;
    const savedScale = (body?.width ?? 0) * (body?.scaleX ?? 1) / span;
    const updated = createConfiguredHouseViewGroup({
      canvas, viewType, instanceId: group.houseInstanceId, side,
      houseType: house.houseType, houseDefinition, frontSide: getSavedResilientFrontSide(house),
      elevationScale: Number.isFinite(savedScale) && savedScale > 0 ? savedScale : undefined,
      pilotis: house.pilotis, terrainType: house.terrainType, showAllElevationNivelLabels: group.showAllPilotiNivelLabels,
    });
    updated.editorObjectId = group.editorObjectId;
    const {
      left, top, originX, originY, angle, scaleX, scaleY, skewX, skewY, flipX, flipY,
      lockMovementX, lockMovementY, lockScalingX, lockScalingY, lockRotation,
      visible, opacity, selectable, evented, hasControls,
    } = group;
    const wasHiddenContact = Boolean(part && !visible && isResilientContactSide(house, part, side));
    updated.set({
      left, top, originX, originY, angle, scaleX, scaleY, skewX, skewY, flipX, flipY,
      lockMovementX, lockMovementY, lockScalingX, lockScalingY, lockRotation,
      visible: wasHiddenContact || visible, opacity, selectable: wasHiddenContact || selectable,
      evented: wasHiddenContact || evented, hasControls,
    });
    const delta = findFloorAnchor(group, originalPart).subtract(findFloorAnchor(updated, originalPart));
    updated.set({left: updated.left + delta.x, top: updated.top + delta.y});
    const plantClearance = plantBounds && updated.visible && originalPart === 'bathroom' && (side === 'top' || side === 'bottom')
      && getResilientElevationFace(viewType) === houseDefinition.bathroomDock
      ? getPlantClearance(group.getBoundingRect(), plantBounds) : undefined;
    const index = canvas.getObjects().indexOf(group);
    canvas.remove(group);
    canvas.insertAt(index, updated);
    updated.setCoords();
    rebuilt.push({group: updated, plantClearance});
    return updated;
  });
  return {house: unifiedHouse, groups: restored, rebuilt};
}

export function refreshResilientElevationDetails(house: HouseState, groups: CanvasGroup[], rebuilt: RebuiltElevation[]): void {
  if (house.houseType !== 'resiliente18') return;
  const groupsById = new Map(groups.map((group) => [group.houseInstanceId, group]));
  const views: HouseRuntimeViews<CanvasGroup> = {top: [], front: [], back: [], side1: [], side2: []};
  for (const viewType of ALL_HOUSE_VIEW_TYPES) {
    for (const instance of house.views[viewType]) {
      const group = groupsById.get(instance.instanceId);
      if (group) views[viewType].push({...instance, group});
    }
  }
  if (rebuilt.length) {
    const rebuiltGroups = rebuilt.map(({group}) => group);
    refreshAutoStairsInViews({
      houseType: house.houseType, sideMappings: house.sideMappings, pilotis: house.pilotis,
      topView: [], elevationViews: rebuiltGroups.map((group) => ({group, instanceId: group.houseInstanceId!, side: group.houseSide})),
    });
    if (views.top[0]) {
      syncContraventamentoElevationViews(views.top[0].group, rebuiltGroups, (id) => house.pilotis[id]?.nivel ?? 0);
    }
  }
  refreshHouseViewReferenceMarkersInViews({
    houseType: house.houseType, sideMappings: house.sideMappings, resilientPlan: house,
    topViews: views.top, elevationViews: views,
  });
  const plant = views.top[0]?.group;
  if (!plant?.visible) return;
  const plantBounds = plant.getBoundingRect();
  // Conferir os limites finais, incluindo o título e os detalhes de uma vista rotacionada.
  for (const {group, plantClearance} of rebuilt) {
    if (!plantClearance) continue;
    const offsetX = getReplacementClearanceX(group.getBoundingRect(), plantBounds, plantClearance);
    if (!offsetX) continue;
    group.set({left: group.left + offsetX});
    group.setCoords();
  }
}
