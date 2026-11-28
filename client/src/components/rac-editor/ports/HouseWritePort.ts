import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import type {HouseType} from '@/shared/types/house.ts';
import type {HousePilotiWritePort} from '@/components/rac-editor/ports/HousePilotiPort.ts';
import type {HouseViewWritePort} from '@/components/rac-editor/ports/HouseViewPort.ts';

/**
 * Dados necessários para configurar as alturas de piloti disponíveis na casa.
 */
export interface PilotisSetup {
  /** Alturas de piloti habilitadas para essa casa. */
  selectedPilotiHeights: readonly number[];
  deferSave?: boolean;
}

/**
 * Comandos de configuração inicial da casa e da família associada.
 */
export interface HouseSetupWritePort {
  /** Aplica as alturas de piloti disponíveis à casa ativa. */
  applyPilotisSetup(setup: PilotisSetup): void;

  /** Renomeia a família associada à casa em edição. */
  renameFamily(name: string): void;
}

/**
 * Comandos de ciclo de vida da casa no editor.
 */
export interface HouseLifecycleWritePort {
  /** Define o tipo ativo, com opção de adiar a gravação até salvar o desenho completo. */
  setHouseType(type: HouseType, definition?: ResilientDefinition, deferSave?: boolean): void;

  /** Atualiza escadas automáticas conforme as configurações atuais. */
  refreshAutoStairsForCurrentSettings(): void;

  /** Recalcula o contraventamento automático para as vistas atualmente no canvas. */
  refreshAutoContraventamentoForCurrentHouse(): void;

  /** Atualiza os marcadores de porta derivados entre vista elevada e planta. */
  refreshTopDoorMarkersForCurrentHouse(): void;

  /** Atualiza os marcadores de referência entre planta e vistas elevadas. */
  refreshHouseViewReferenceMarkersForCurrentHouse(): void;

  /** Atualiza a visibilidade das labels dos pilotis na vista planta conforme as configurações atuais. */
  refreshPilotiNameLabelsForCurrentSettings(): void;

  /** Atualiza a visibilidade dos níveis intermediários nas vistas elevadas conforme o modo manual/automático. */
  refreshElevationNivelLabelsForCurrentSettings(): void;

  /** Reinicia o estado lógico da casa e suas projeções de runtime conhecidas. */
  resetHouse(houseId?: string): void;
}

/**
 * Comandos ligados ao terreno da casa.
 */
export interface HouseTerrainWritePort {
  /** Define o tipo de terreno e retorna o valor normalizado efetivamente aplicado. */
  setTerrainType(terrainType: number): number;
}

/**
 * Porta agregadora de escrita para os fluxos de casa usados pelo editor.
 *
 * Esta porta ainda pode ser implementada por adapters de infraestrutura, mas a
 * UI passa a depender de comandos explícitos em vez de conhecer diretamente a
 * implementação transitória de estado.
 *
 * A divisão em subinterfaces é deliberada: ela deixa claro quais métodos são
 * comandos e impede que consultas sejam herdadas por uma porta de escrita.
 */
export interface HouseWritePort
  extends HouseSetupWritePort,
    HouseLifecycleWritePort,
    HouseTerrainWritePort,
    HouseViewWritePort,
    HousePilotiWritePort {
}
