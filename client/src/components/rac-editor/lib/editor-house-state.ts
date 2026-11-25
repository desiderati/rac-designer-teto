import {createHouseId} from '@/components/rac-editor/lib/house-identity.ts';
import {HouseAggregate} from '@/domain/house/house.aggregate.ts';
import type {HousePersistencePort} from '@/domain/house/house-persistence.port.ts';
import {normalizeTerrainSolidityLevel, TERRAIN_SOLIDITY} from '@/shared/config.ts';
import {DEFAULT_HOUSE_PILOTI, type HouseState} from '@/shared/types/house.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';

export class EditorHouseState {

  private houseAggregate: HouseAggregate | null = null;

  constructor(private readonly persistence: HousePersistencePort) {
    this.houseAggregate = HouseAggregate.fromState(this.loadInitialHouse());
  }

  get house(): HouseState | null {
    return this.houseAggregate?.toState() ?? null;
  }

  set house(nextHouse: HouseState | null) {
    this.houseAggregate = nextHouse ? HouseAggregate.fromState(nextHouse) : null;
    this.persistence.save(nextHouse);
  }

  get aggregate(): HouseAggregate | null {
    return this.houseAggregate;
  }

  persist(): void {
    this.persistence.save(this.houseAggregate?.toState() ?? null);
  }

  reset(houseId = createHouseId()): void {
    this.house = HouseAggregate.createInitialHouseState({
      id: houseId,
      pilotiIds: getAllPilotiIds(),
      defaultPiloti: DEFAULT_HOUSE_PILOTI,
      defaultTerrainType: this.getDefaultTerrainType(),
    });
  }

  getDefaultTerrainType(): number {
    return normalizeTerrainSolidityLevel(TERRAIN_SOLIDITY.defaultLevel);
  }

  private loadInitialHouse(): HouseState {
    const persisted = this.persistence.load();

    if (!persisted) {
      return HouseAggregate.createInitialHouseState({
        id: createHouseId(),
        pilotiIds: getAllPilotiIds(),
        defaultPiloti: DEFAULT_HOUSE_PILOTI,
        defaultTerrainType: this.getDefaultTerrainType(),
      });
    }

    persisted.terrainType = normalizeTerrainSolidityLevel(
      persisted.terrainType ?? this.getDefaultTerrainType(),
    );
    return persisted;
  }
}
