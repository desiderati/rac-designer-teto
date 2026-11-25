import type {CanvasGroup, CanvasObject, ElementStrategyKey} from '@/components/rac-editor/@canvas/lib';
import type {HousePiloti, HouseSide, HouseViewInstanceId, HouseType, HouseViewType, ResilientElevationPart} from '@/shared/types/house.ts';

import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';

/**
 * Capacidade de criar e posicionar objetos visuais no canvas.
 */
export interface CanvasObjectCreationHandle {
  /** Cria um objeto visual de elemento sem adicioná-lo automaticamente ao canvas. */
  createElementObject(kind: ElementStrategyKey): CanvasObject | null;

  /** Cria o grupo visual de uma vista da casa com a identidade lógica já definida. */
  createHouseViewGroup(payload: {
    viewType: HouseViewType;
    instanceId: HouseViewInstanceId;
    side?: HouseSide;
    part?: ResilientElevationPart;
    houseType?: HouseType;
    houseDefinition?: ResilientDefinition;
    frontSide?: HouseSide;
    pilotis: Record<string, HousePiloti>;
    terrainType: number;
    showAllElevationNivelLabels?: boolean;
  }): CanvasGroup | null;

  /** Adiciona um objeto visual no centro visível do canvas. */
  addObjectAtVisibleCenter(object: CanvasObject): boolean;

  /** Remove as vistas geradas para redefinir a casa, preservando as demais anotações. */
  removeHouseViews(): void;
}
