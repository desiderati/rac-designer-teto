import { describe, expect, it } from 'vitest';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import { mergeConstructionSiteStates } from './construction-site-conflict-merge.ts';
import type { ConstructionSiteState, PersistedHouseRecord } from '@/shared/types/construction-site.ts';

function house(id: string, updatedAt = '2026-09-23T10:00:00.000Z'): PersistedHouseRecord {
  return {
    id,
    constructionSiteId: 'site-1',
    familyId: `family-${id}`,
    houseType: 'tipo6',
    terrainType: 1,
    status: 'draft',
    designSettings: {selectedPilotiHeights: []},
    siteAssessment: {},
    pilotiLayout: {points: []},
    drawingDocument: {schemaVersion: 1, house: null, canvas: {schemaVersion: 1, objects: []}, views: {}},
    version: 1,
    createdAt: updatedAt,
    updatedAt,
  } as unknown as PersistedHouseRecord;
}

function state(houses: PersistedHouseRecord[] = []): ConstructionSiteState {
  return {
    constructionSite: {
      id: 'site-1',
      externalCode: 'RAC-001',
      documentVersion: 4,
      constructionDate: '2026-09-23',
      communityId: 'community-1',
      status: 'in_progress',
      createdAt: '2026-09-23T10:00:00.000Z',
      updatedAt: '2026-09-23T10:00:00.000Z',
    },
    communities: [{id: 'community-1', name: 'Comunidade Base'}],
    families: [],
    monitors: [],
    houses,
  };
}

describe('mergeConstructionSiteStates', () => {
  it('trata o encaixe e as três janelas como uma configuração indivisível em conflitos', () => {
    const model = house('h');
    model.houseType = 'resiliente18';
    model.drawingDocument.house = {
      id: model.id, houseType: 'resiliente18', houseDefinition: DEFAULT_RESILIENT_DEFINITION,
      pilotis: {}, terrainType: 1, views: {front: [], back: [], side1: [], side2: [], top: []},
      sideMappings: {left: null, right: null, top: null, bottom: null}, preAssignedSides: {},
    };
    const base = state([model]);
    const local = structuredClone(base);
    const remote = structuredClone(base);
    local.houses[0].drawingDocument.house!.houseDefinition!.windows = ['front-2', 'left-2', 'right-1'];
    local.houses[0].drawingDocument.house!.houseDefinition!.doorPanel = 'left-1';
    remote.houses[0].notes = 'Acesso confirmado';
    const independent = mergeConstructionSiteStates(base, local, remote);
    expect(independent.state?.houses[0].drawingDocument.house?.houseDefinition)
      .toEqual(local.houses[0].drawingDocument.house!.houseDefinition);
    expect(independent.state?.houses[0].notes).toBe('Acesso confirmado');
    remote.houses[0].drawingDocument.house!.houseDefinition = {
      model: 'resiliente18', bathroomDock: 'right', windows: ['front-2', 'left-2', 'rear-1'],
    };
    const conflicting = mergeConstructionSiteStates(base, local, remote);
    expect(conflicting.state).toBeNull();
    expect(conflicting.conflicts).toEqual(['houses.h.drawingDocument.house.houseDefinition: alterações concorrentes no mesmo campo']);
  });

  it('preserva a preparação de campo ao combinar alteração independente de outra casa', () => {
    const base = state([house('campo'), house('outra')]);
    const local = structuredClone(base);
    const remote = structuredClone(base);
    local.houses[0].fieldAnalysis = {status: 'prepared', contraventamentos: [{
      originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_0_2', side: 'left', isAuto: true,
    }]};
    remote.houses[1].terrainType = 4;
    const result = mergeConstructionSiteStates(base, local, remote);
    expect(result.ok).toBe(true);
    expect(result.state?.houses[0].fieldAnalysis).toEqual(local.houses[0].fieldAnalysis);
    expect(result.state?.houses[1].terrainType).toBe(4);
  });
  it('preserva casas criadas independentemente por duas sessões', () => {
    const base = state([house('house-base')]);
    const local = state([house('house-base'), house('house-local')]);
    const remote = state([house('house-base'), house('house-remote')]);

    const result = mergeConstructionSiteStates(base, local, remote);

    expect(result.ok).toBe(true);
    expect(result.state?.houses.map((entry) => entry.id)).toEqual([
      'house-base',
      'house-remote',
      'house-local',
    ]);
    expect(result.remoteOnlyEntities).toEqual([
      {kind: 'houses', id: 'house-remote', label: 'Casa house-remote'},
    ]);
  });

  it('não permite que uma sessão stale remova uma casa que só existe no servidor', () => {
    const base = state([house('house-base')]);
    const local = state([house('house-base')]);
    const remote = state([house('house-base'), house('house-thais')]);

    const result = mergeConstructionSiteStates(base, local, remote);

    expect(result.ok).toBe(true);
    expect(result.state?.houses.map((entry) => entry.id)).toContain('house-thais');
    expect(result.conflicts).toEqual([]);
  });

  it('bloqueia alteração concorrente no mesmo campo em vez de escolher um lado silenciosamente', () => {
    const base = state([house('house-base')]);
    const local = state([house('house-base')]);
    const remote = state([house('house-base')]);
    local.constructionSite.externalCode = 'RAC-LOCAL';
    remote.constructionSite.externalCode = 'RAC-REMOTE';

    const result = mergeConstructionSiteStates(base, local, remote);

    expect(result.ok).toBe(false);
    expect(result.state).toBeNull();
    expect(result.conflicts).toEqual([
      'constructionSite.externalCode: alterações concorrentes no mesmo campo',
    ]);
  });

  it('bloqueia remoção de entidade que o outro lado ainda mantém', () => {
    const base = state([house('house-base')]);
    const local = state([house('house-base')]);
    const remote = state([]);

    const result = mergeConstructionSiteStates(base, local, remote);

    expect(result.ok).toBe(false);
    expect(result.conflicts[0]).toContain('houses.house-base');
    expect(result.conflicts[0]).toContain('removida no servidor');
  });
});
