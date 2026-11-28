import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import type {HouseAggregate} from '@/domain/house/house.aggregate.ts';
import type {HouseType} from '@/shared/types/house.ts';

interface EditorHouseSetupCommandServiceArgs {
  getAggregate: () => HouseAggregate | null;
  persistHouse: () => void;
  syncConstructionSiteSession: () => void;
  notify: () => void;
  refreshTopDoorMarkers: () => void;
}

/**
 * Centraliza comandos de configuração estrutural da casa.
 */
export class EditorHouseSetupCommandService {
  constructor(private readonly args: EditorHouseSetupCommandServiceArgs) {
  }

  setHouseType(type: HouseType, definition?: ResilientDefinition, deferSave = false): void {
    const aggregate = this.args.getAggregate();
    if (!aggregate) return;

    const previousType = aggregate.getHouseType();
    aggregate.setHouseType(type, definition);
    this.args.persistHouse();
    // Na inserção e nas transições da Resiliente, os metadados são salvos junto com o desenho.
    if (!deferSave && type !== 'resiliente18' && previousType !== 'resiliente18') this.args.syncConstructionSiteSession();
    this.args.refreshTopDoorMarkers();
    this.args.notify();
  }
}
