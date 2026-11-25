import {BATHROOM_PILOTI_IDS} from '@/shared/types/resilient-house.ts';
import {ALL_PILOTI_HEIGHTS, DEFAULT_HOUSE_PILOTI_HEIGHTS, type HouseSide, type HouseType} from '@/shared/types/house.ts';
import {NUMERIC_EPSILON, PILOTI_DEFAULT_NIVEL} from '../constants';

export const getPilotiIdsForSide =
  (side: HouseSide): string[] => {
    switch (side) {
      case 'top':
        return ['piloti_0_0', 'piloti_1_0', 'piloti_2_0', 'piloti_3_0'];

      case 'bottom':
        return ['piloti_0_2', 'piloti_1_2', 'piloti_2_2', 'piloti_3_2'];

      case 'left':
        return ['piloti_0_0', 'piloti_0_1', 'piloti_0_2'];

      case 'right':
        return ['piloti_3_0', 'piloti_3_1', 'piloti_3_2'];

      default:
        return [];
    }
  };

export function resolveDoorSideCornerIds(
  side: HouseSide
): { leftId: string; rightId: string } {
  if (side === 'top') return {leftId: 'piloti_0_0', rightId: 'piloti_3_0'};
  if (side === 'bottom') return {leftId: 'piloti_0_2', rightId: 'piloti_3_2'};
  if (side === 'left') return {leftId: 'piloti_0_0', rightId: 'piloti_0_2'};
  return {leftId: 'piloti_3_0', rightId: 'piloti_3_2'};
}

export function parsePilotiGridPosition(pilotiId: string): { col: number; row: number } | null {
  const match = pilotiId.match(/piloti_(\d+)_(\d+)/);
  if (!match) return null;
  return {
    col: parseInt(match[1], 10),
    row: parseInt(match[2], 10),
  };
}

export function isPilotiOutOfProportion(height: number, nivel: number): boolean {
  if (!Number.isFinite(height) || !Number.isFinite(nivel)) return false;
  if (height <= 0 || nivel <= 0) return false;

  return height + NUMERIC_EPSILON < getMinimumPilotiHeightForNivel(nivel);
}

export function getMaxNivelForPilotiHeight(pilotiHeight: number): number {
  return Math.round((pilotiHeight / 2) * 100) / 100;
}

export function getMinimumPilotiHeightForNivel(nivel: number): number {
  return nivel * 3;
}

export function normalizeAvailablePilotiHeights(availableHeights?: readonly number[]): number[] {
  const allowedHeights = new Set<number>(ALL_PILOTI_HEIGHTS);
  const normalized = [...new Set(
    (availableHeights ?? DEFAULT_HOUSE_PILOTI_HEIGHTS)
      .map((height) => Number(height))
      .filter((height) => Number.isFinite(height) && allowedHeights.has(height))
  )].sort((a, b) => a - b);

  return normalized.length > 0
    ? normalized
    : [...DEFAULT_HOUSE_PILOTI_HEIGHTS];
}

export function getMaxNivelForAvailableHeights(availableHeights?: readonly number[]): number {
  const heights = normalizeAvailablePilotiHeights(availableHeights);
  return getMaxNivelForPilotiHeight(Math.max(...heights));
}

export const MAX_AVAILABLE_PILOTI_HEIGHT = Math.max(...ALL_PILOTI_HEIGHTS);
export const MAX_AVAILABLE_PILOTI_NIVEL = getMaxNivelForPilotiHeight(MAX_AVAILABLE_PILOTI_HEIGHT);

export function clampNivelByHeight(nivel: number, pilotiHeight: number): number {
  const maxNivel = getMaxNivelForPilotiHeight(pilotiHeight);
  return clampNivel(nivel, PILOTI_DEFAULT_NIVEL, maxNivel);
}

export function clampNivel(
  nivel: number,
  minNivel: number = PILOTI_DEFAULT_NIVEL,
  maxNivel: number = MAX_AVAILABLE_PILOTI_NIVEL
): number {
  return Math.round(Math.max(minNivel, Math.min(nivel, maxNivel)) * 100) / 100;
}

export function formatPilotiHeight(height: number): string {
  return height.toFixed(1).replace('.', ',');
}

export function formatNivel(nivel: number): string {
  return nivel.toFixed(2).replace('.', ',');
}

export function getRecommendedHeight(nivel: number, availableHeights?: readonly number[]): number {
  const heights = normalizeAvailablePilotiHeights(availableHeights);
  const minHeight = getMinimumPilotiHeightForNivel(nivel);
  return heights.find(
    (h) => h + NUMERIC_EPSILON >= minHeight
  ) ?? Math.max(...heights);
}

// Get piloti name from ID (e.g., "piloti_0_0" -> "A1")
export function getPilotiName(pilotiId: string, bathroomLabels?: ReadonlyMap<string, string>): string {
  const planLabel = bathroomLabels?.get(pilotiId);
  if (planLabel) return planLabel;
  const bathroomIndex = BATHROOM_PILOTI_IDS.findIndex((id) => id === pilotiId);
  if (bathroomIndex >= 0) return `Banheiro ${bathroomIndex + 1}`;
  const match = pilotiId.match(/piloti_(\d+)_(\d+)/);
  if (!match) return pilotiId;

  const col = parseInt(match[1], 10);
  const row = parseInt(match[2], 10);

  const rowLetter = String.fromCharCode(65 + row); // 0 -> A, 1 -> B, 2 -> C
  const colNumber = col + 1; // 0 -> 1, 1 -> 2, etc.

  return `${rowLetter}${colNumber}`;
}

// Get ordered list of all piloti IDs
export function getAllPilotiIds(houseType?: HouseType, bathroomLabels?: ReadonlyMap<string, string>): string[] {
  const ids: string[] = [];
  // Order: A1, A2, A3, A4, B1, B2, B3, B4, C1, C2, C3, C4
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      ids.push(`piloti_${col}_${row}`);
    }
  }
  if (houseType === 'resiliente18') ids.push(...(bathroomLabels?.keys() ?? BATHROOM_PILOTI_IDS));
  return ids;
}

