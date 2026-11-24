import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import type {ConstructionSiteState} from '../client/src/shared/types/construction-site.ts';
import {ConstructionSiteVersionConflictError, saveConstructionSiteDocument, UnsupportedHouseModelError} from './db.ts';

const queries = vi.hoisted(() => {
  const limit = vi.fn();
  const select = vi.fn(() => ({from: () => ({where: () => ({limit})})}));
  const update = vi.fn();
  const insert = vi.fn();
  return {limit, select, update, insert};
});
vi.mock('drizzle-orm/mysql2', () => ({
  drizzle: () => ({transaction: (run: (tx: typeof queries) => Promise<unknown>) => run(queries)}),
}));

const stripped: ConstructionSiteState = {
  constructionSite: {id: 'site', externalCode: 'CC', communityId: 'comunidade', constructionDate: '2026-11-24',
    status: 'in_progress', createdAt: '2026-11-24', updatedAt: '2026-11-24'},
  houses: [], communities: [], families: [], monitors: [],
};

describe('gravação transacional de uma construção com Resiliente', () => {
  beforeAll(() => vi.stubEnv('DATABASE_URL', 'mock'));
  afterAll(() => vi.unstubAllEnvs());

  it('impede sobrescrita pelo cliente legado mesmo com versão atual e casa ausente na requisição', async () => {
    queries.limit.mockResolvedValueOnce([{documentVersion: 3, document: {houses: [{houseType: 'resiliente18'}]}}]);
    await expect(saveConstructionSiteDocument(stripped, 3)).rejects.toBeInstanceOf(UnsupportedHouseModelError);
    expect(queries.select).toHaveBeenCalledWith(expect.objectContaining({document: expect.anything()}));
    expect(queries.update).not.toHaveBeenCalled();
    expect(queries.insert).not.toHaveBeenCalled();
  });

  it('mantém a checagem de versão para o cliente atualizado', async () => {
    queries.limit.mockResolvedValueOnce([{documentVersion: 4}]);
    await expect(saveConstructionSiteDocument(stripped, 3, true)).rejects.toBeInstanceOf(ConstructionSiteVersionConflictError);
    expect(queries.update).not.toHaveBeenCalled();
  });
});
