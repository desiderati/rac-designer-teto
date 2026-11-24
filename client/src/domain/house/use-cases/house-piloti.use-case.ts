import {BATHROOM_PILOTI_IDS} from '@/shared/types/resilient-house.ts';
import type {HousePiloti} from '@/shared/types/house.ts';
import {PILOTI_CORNER_ID, PILOTI_CORNER_IDS} from '@/shared/config.ts';
import {clampNivelByHeight, getRecommendedHeight} from '@/shared/types/piloti.ts';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Recalcula níveis e alturas recomendadas dos pilotis pela interpolação
 * bilinear dos quatro cantos estruturais da casa.
 */
export function recalculateRecommendedPilotiData(params: {
  pilotis: Record<string, HousePiloti>;
  defaultPiloti: HousePiloti;
  recalculateHeight?: boolean;
  availableHeights?: readonly number[];
}): Record<string, HousePiloti> {
  const nextPilotis: Record<string, HousePiloti> = {...params.pilotis};
  const recalculateHeight = params.recalculateHeight ?? true;

  const a1 = params.pilotis[PILOTI_CORNER_ID.topLeft]?.nivel ?? params.defaultPiloti.nivel;
  const a4 = params.pilotis[PILOTI_CORNER_ID.topRight]?.nivel ?? params.defaultPiloti.nivel;
  const c1 = params.pilotis[PILOTI_CORNER_ID.bottomLeft]?.nivel ?? params.defaultPiloti.nivel;
  const c4 = params.pilotis[PILOTI_CORNER_ID.bottomRight]?.nivel ?? params.defaultPiloti.nivel;

  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const id = `piloti_${col}_${row}`;
      const u = col / 3;
      const v = row / 2;

      const nivel = (1 - u) * (1 - v) * a1 + u * (1 - v) * a4 + (1 - u) * v * c1 + u * v * c4;
      const currentPiloti = nextPilotis[id] ?? params.defaultPiloti;
      const nextNivel = recalculateHeight
        ? round2(nivel)
        : clampNivelByHeight(round2(nivel), currentPiloti.height);
      const height = getRecommendedHeight(nextNivel, params.availableHeights);

      nextPilotis[id] = {
        ...currentPiloti,
        nivel: nextNivel,
        ...(recalculateHeight ? {height} : {}),
      };
    }
  }

  return nextPilotis;
}

export function applyPilotiPatch(params: {
  pilotis: Record<string, HousePiloti>;
  pilotiId: string;
  patch: Partial<HousePiloti>;
  defaultPiloti: HousePiloti;
}): {
  pilotis: Record<string, HousePiloti>;
  clearedMasters: string[];
} {
  const nextPilotis: Record<string, HousePiloti> = {...params.pilotis};
  const clearedMasters: string[] = [];

  if (params.patch.isMaster === true) {
    Object.entries(nextPilotis).forEach(([id, piloti]) => {
      if (id !== params.pilotiId && piloti.isMaster) {
        nextPilotis[id] = {...piloti, isMaster: false};
        clearedMasters.push(id);
      }
    });
  }

  const current = nextPilotis[params.pilotiId] ?? params.defaultPiloti;
  nextPilotis[params.pilotiId] = {...current, ...params.patch};

  return {pilotis: nextPilotis, clearedMasters};
}

/**
 * Decide quais efeitos lógicos uma alteração de piloti deve acionar.
 *
 * A decisão é independente de canvas: quem chama escolhe como sincronizar a
 * representação visual depois que o domínio informa o impacto da mudança.
 */
export function resolvePilotiUpdateEffects(params: {
  pilotiId: string;
  pilotiData: Partial<HousePiloti>;
  previousPiloti: HousePiloti | null;
  hasTopView: boolean;
}): {
  hasNivelChange: boolean;
  shouldRefreshAutoContraventamento: boolean;
  shouldRecalculateInterpolatedNiveis: boolean;
} {
  const hasNivelChange =
    params.pilotiData.nivel !== undefined
    && params.previousPiloti?.nivel !== Number(params.pilotiData.nivel);
  const hasHeightChange =
    params.pilotiData.height !== undefined
    && params.previousPiloti?.height !== Number(params.pilotiData.height);

  return {
    hasNivelChange,
    shouldRefreshAutoContraventamento: (hasNivelChange || hasHeightChange) && params.hasTopView
      && !BATHROOM_PILOTI_IDS.some(id => id === params.pilotiId),
    shouldRecalculateInterpolatedNiveis:
      PILOTI_CORNER_IDS.includes(params.pilotiId)
      && hasNivelChange,
  };
}
