import {resolveTopStairMetrics} from '@/domain/house/use-cases/house-stair-metrics.ts';
import {DEFAULT_HOUSE_PILOTI, type House3DFace, type HousePiloti, type HouseSide} from '@/shared/types/house.ts';
import {getPilotiIdsForSide} from '@/shared/types/piloti.ts';
import {
  getResilientGeometry,
  type ResilientDefinition,
  type ResilientFace,
} from '@/shared/types/resilient-house.ts';
import {HOUSE_3D_FINAL_SCALE, PILOTI_BASE_HEIGHT_PX, PILOTI_TOP_Y, WALL_BASE_Y} from './constants.ts';
import type {Stairs3DData} from './parsers/stairs-parser.ts';
import type {computeStairs3DPlacement} from './scene-geometry.ts';

export type Stairs3DPlacement = NonNullable<ReturnType<typeof computeStairs3DPlacement>>;

const facePlacement: Record<ResilientFace, {
  scene: House3DFace;
  terrain: HouseSide;
  opposite: ResilientFace;
  x: number;
  z: number;
}> = {
  front: {scene: 'left', terrain: 'left', opposite: 'rear', x: -1, z: 0},
  rear: {scene: 'right', terrain: 'right', opposite: 'front', x: 1, z: 0},
  left: {scene: 'back', terrain: 'top', opposite: 'right', x: 0, z: -1},
  right: {scene: 'front', terrain: 'bottom', opposite: 'left', x: 0, z: 1},
};

export function buildResilientScenePlan(definition: ResilientDefinition, mirrored: boolean) {
  const geometry = getResilientGeometry(definition);
  const direction = mirrored ? -1 : 1;
  const scale = HOUSE_3D_FINAL_SCALE;
  const toScene = (x: number, z: number) => [x * scale * direction, z * scale * direction] as const;

  // A malha do terreno mantém os IDs físicos ao girar edifício e anexo.
  const supports = geometry.supports.map((support) => {
    const position = support.id.startsWith('bathroom_')
      ? toScene(support.x, support.z)
      : [support.x * scale, support.z * scale] as const;
    return {id: support.id, x: position[0], z: position[1]};
  });
  const supportXYZ = new Map(supports.map(({id, x, z}) => [id, [x, z] as [number, number]]));
  const [bathroomX, bathroomZ] = toScene(geometry.bathroom.x, geometry.bathroom.z);
  const minX = Math.min(-geometry.body.width * scale / 2, bathroomX - geometry.bathroom.width * scale / 2);
  const maxX = Math.max(geometry.body.width * scale / 2, bathroomX + geometry.bathroom.width * scale / 2);
  const minZ = Math.min(-geometry.body.depth * scale / 2, bathroomZ - geometry.bathroom.depth * scale / 2);
  const maxZ = Math.max(geometry.body.depth * scale / 2, bathroomZ + geometry.bathroom.depth * scale / 2);
  const door = geometry.panels.find((panel) => panel.kind === 'door');
  const entry = door ? getEntryPlacement(door, mirrored) : null;

  return {
    geometry,
    supports,
    supportXYZ,
    bathroomCenter: [bathroomX, bathroomZ] as const,
    entry,
    bounds: {
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      width: maxX - minX,
      depth: maxZ - minZ,
    },
  };
}

type ResilientScenePlan = ReturnType<typeof buildResilientScenePlan>;

function getEntryPlacement(door: {
  face: ResilientFace;
  x: number;
  z: number;
  openingOffset: number;
  openingWidth: number;
}, mirrored: boolean) {
  const localFace = facePlacement[door.face];
  const face = mirrored ? facePlacement[localFace.opposite] : localFace;
  const direction = mirrored ? -1 : 1;
  const onShortFace = localFace.x !== 0;
  const x = (door.x + (onShortFace ? 0 : door.openingOffset)) * direction;
  const z = (door.z + (onShortFace ? door.openingOffset : 0)) * direction;
  return {
    face,
    x,
    z,
    onShortFace,
    centerAlongSide: onShortFace ? z : x,
    openingWidth: door.openingWidth,
  };
}

/** Usa as cotas dos 16 apoios sem degrau artificial entre a casa e o módulo. */
export function createResilientTerrainHeight(
  supports: ResilientScenePlan['supports'],
  pilotis: Record<string, HousePiloti>,
) {
  const samples = supports.map(({id, x, z}) => ({
    x, z, level: pilotis[id]?.nivel ?? DEFAULT_HOUSE_PILOTI.nivel,
  }));

  return (x: number, z: number) => {
    let levelSum = 0;
    let weightSum = 0;
    for (const sample of samples) {
      const distanceSqr = (x - sample.x) ** 2 + (z - sample.z) ** 2;
      if (distanceSqr < 1e-6) return PILOTI_TOP_Y - sample.level * PILOTI_BASE_HEIGHT_PX;
      const weight = 1 / distanceSqr ** 2;
      levelSum += sample.level * weight;
      weightSum += weight;
    }
    return PILOTI_TOP_Y - levelSum / weightSum * PILOTI_BASE_HEIGHT_PX;
  };
}

export function buildResilientStairs({
  plan,
  pilotis,
}: {
  plan: ResilientScenePlan;
  pilotis: Record<string, HousePiloti>;
}): Stairs3DData | null {
  const {geometry, entry} = plan;
  if (!entry) return null;

  const axis = entry.onShortFace ? 1 : 0;
  const supportAxisCoordinates = getPilotiIdsForSide(entry.face.terrain)
    .map((id) => plan.supportXYZ.get(id)?.[axis])
    .filter((coordinate): coordinate is number => coordinate !== undefined)
    .map((coordinate) => coordinate / HOUSE_3D_FINAL_SCALE);
  const axisBounds = supportAxisCoordinates.length < 2 ? undefined : {
    left: Math.min(...supportAxisCoordinates),
    right: Math.max(...supportAxisCoordinates),
  };

  const metrics = resolveTopStairMetrics({
    pilotis,
    doorSide: entry.face.terrain,
    bodyWidth: geometry.body.width,
    bodyHeight: geometry.body.depth,
    stairSpan: entry.openingWidth,
    stairCenter: entry.centerAlongSide,
    axisBounds,
  });
  const sideSpan = entry.onShortFace ? geometry.body.depth : geometry.body.width;

  return {
    id: 'resilient-entry-stairs',
    face: entry.face.scene,
    centerFromLeft: (entry.centerAlongSide + sideSpan / 2) / 2,
    stairWidth: entry.openingWidth / 2,
    stairHeightMts: metrics.stairHeight,
    stepCount: metrics.steps,
  };
}

export function placeResilientStairs(
  plan: ResilientScenePlan,
  stairs: Stairs3DData | null,
): Stairs3DPlacement | null {
  const {entry} = plan;
  if (!stairs || !entry || stairs.stairHeightMts <= 0) return null;

  const height = stairs.stairHeightMts * PILOTI_BASE_HEIGHT_PX;
  const x = (entry.x + entry.face.x * 2) * HOUSE_3D_FINAL_SCALE;
  const z = (entry.z + entry.face.z * 2) * HOUSE_3D_FINAL_SCALE;
  const bottomY = WALL_BASE_Y - height;

  return {
    position: {x, y: bottomY, z},
    rotationY: Math.atan2(entry.face.x, entry.face.z),
    totalDepth3D: height,
    totalHeight3D: height,
    topY: WALL_BASE_Y,
    bottomY,
  };
}
