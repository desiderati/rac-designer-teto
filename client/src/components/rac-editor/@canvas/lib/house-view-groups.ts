import type {Canvas as FabricCanvas} from 'fabric';
import {ALL_HOUSE_VIEW_TYPES, type HousePiloti, type HouseRuntimeViews, type HouseSide, type HouseState, type HouseType, type HouseViewType, type ResilientElevationPart} from '@/shared/types/house.ts';
import {getCanvasGroupObjects, type CanvasGroup} from './canvas.ts';
import {getHouseViewStrategy} from '@/components/rac-editor/@canvas/lib';
import {getResilientGeometry, type ResilientDefinition} from '@/shared/types/resilient-house.ts';
import {createResilientHouseView} from './factory/house/resilient-house.strategy.ts';
import {applyPilotiDataToGroup} from './piloti-visual.ts';
import {createViewGroupMetadataPatch} from '@/components/rac-editor/lib/house-view.ts';
import {getSavedResilientFrontSide, isResilientContactSide} from '@/shared/lib/resilient-plan.ts';
import {refreshAutoStairsInViews} from './house-auto-stairs.ts';
import {refreshHouseViewReferenceMarkersInViews} from './factory/house/house-view-reference-marker.ts';
import {syncContraventamentoElevationViews} from './contraventamento.ts';

const RESILIENT_ELEVATION_GEOMETRY_VERSION = 3;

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

function findFloorAnchor(group: CanvasGroup) {
  const floor = getCanvasGroupObjects(group).find((object) => object.isHouseFoundation);
  if (!floor) return group.getCenterPoint();
  const [left, right] = floor.getCoords();
  return left.midPointFrom(right);
}

/** Atualiza as elevações geradas antes da revisão visual, mantendo a posição do piso no desenho. */
export function restoreResilientElevationGroups(canvas: FabricCanvas, house: HouseState, groups: CanvasGroup[]): CanvasGroup[] {
  const {houseDefinition} = house;
  if (house.houseType !== 'resiliente18' || !houseDefinition) return groups;
  const geometry = getResilientGeometry(houseDefinition);
  return groups.map((group) => {
    const viewType = group.houseViewType as HouseViewType;
    if (!group.houseInstanceId || !ALL_HOUSE_VIEW_TYPES.includes(viewType) || viewType === 'top') return group;
    const registered = house.views[viewType].find(({instanceId}) => instanceId === group.houseInstanceId);
    if (!registered && !group.houseViewPart) return group;
    const part = group.houseViewPart ?? registered?.part;
    const side = group.houseSide ?? registered?.side;
    if (!side) return group;
    if (part && isResilientContactSide(house, part, side)) {
      group.set({visible: false, selectable: false, evented: false});
      return group;
    }
    if (group.resilientElevationGeometryVersion === RESILIENT_ELEVATION_GEOMETRY_VERSION) return group;

    const body = getCanvasGroupObjects(group).find((object) => object.isHouseBody);
    const dimensions = part === 'bathroom' ? geometry.bathroom : geometry.body;
    const span = viewType === 'front' || viewType === 'back' ? dimensions.depth : dimensions.width;
    const savedScale = (body?.width ?? 0) * (body?.scaleX ?? 1) / span;
    const updated = createConfiguredHouseViewGroup({
      canvas, viewType, instanceId: group.houseInstanceId, side, part,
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
    updated.set({
      left, top, originX, originY, angle, scaleX, scaleY, skewX, skewY, flipX, flipY,
      lockMovementX, lockMovementY, lockScalingX, lockScalingY, lockRotation,
      visible, opacity, selectable, evented, hasControls,
    });
    const delta = findFloorAnchor(group).subtract(findFloorAnchor(updated));
    updated.set({left: updated.left + delta.x, top: updated.top + delta.y});
    const index = canvas.getObjects().indexOf(group);
    canvas.remove(group);
    canvas.insertAt(index, updated);
    updated.setCoords();
    return updated;
  });
}

export function refreshResilientElevationDetails(house: HouseState, groups: CanvasGroup[], rebuilt: CanvasGroup[]): void {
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
    refreshAutoStairsInViews({
      houseType: house.houseType, sideMappings: house.sideMappings, pilotis: house.pilotis,
      topView: [], elevationViews: rebuilt.map((group) => ({group, instanceId: group.houseInstanceId!, side: group.houseSide})),
    });
    if (views.top[0]) {
      syncContraventamentoElevationViews(views.top[0].group, rebuilt, (id) => house.pilotis[id]?.nivel ?? 0);
    }
  }
  refreshHouseViewReferenceMarkersInViews({
    houseType: house.houseType, sideMappings: house.sideMappings, resilientPlan: house,
    topViews: views.top, elevationViews: views,
  });
}
