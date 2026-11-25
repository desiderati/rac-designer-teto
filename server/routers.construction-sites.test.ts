import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrpcContext } from './_core/context.ts';

const db = vi.hoisted(() => ({
  listConstructionSiteSummaries: vi.fn(),
  getConstructionSiteDocument: vi.fn(),
  saveConstructionSiteDocument: vi.fn(),
  removeConstructionSiteDocument: vi.fn(),
  registerPendingStorageAsset: vi.fn(),
}));
const storage = vi.hoisted(() => ({ storagePut: vi.fn() }));
const imageGeneration = vi.hoisted(() => ({ generateImage: vi.fn() }));

vi.mock('./db.ts', () => ({
  ...db,
  UnsupportedHouseModelError: class UnsupportedHouseModelError extends Error {},
  ConstructionSiteVersionConflictError: class ConstructionSiteVersionConflictError extends Error {},
  ConstructionSiteDeleteNotAllowedError: class ConstructionSiteDeleteNotAllowedError extends Error {},
}));
vi.mock('./storage.ts', () => storage);
vi.mock('./_core/imageGeneration.ts', () => imageGeneration);

import { appRouter } from './routers.ts';
import {UnsupportedHouseModelError} from './db.ts';
import type {ConstructionSiteState} from '../client/src/shared/types/construction-site.ts';
import {DEFAULT_RESILIENT_DEFINITION, DEFAULT_RESILIENT_LAYOUT} from '../client/src/shared/types/resilient-house.ts';

function createContext(): TrpcContext {
  return {
    user: {
      id: 1,
      openId: 'manus-user',
      name: 'Pessoa de Teste',
      email: 'person@example.com',
      loginMethod: 'manus',
      role: 'user',
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {} as TrpcContext['req'],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext['res'],
  };
}

function constructionSiteState() {
  return {
    constructionSite: {
      id: 'construction-1',
      externalCode: 'CC2603',
      constructionDate: '2026-09-17',
      communityId: 'community-1',
      status: 'in_progress' as const,
      photoDataUrl: undefined as string | undefined,
      createdAt: '2026-09-17T00:00:00.000Z',
      updatedAt: '2026-09-17T00:00:00.000Z',
    },
    communities: [],
    families: [],
    monitors: [],
    houses: [],
  };
}

describe('constructionSites procedures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retorna o horário da versão remota junto ao documento carregado', async () => {
    const result = {
      state: constructionSiteState(),
      documentVersion: 3,
      savedAt: '2026-09-24T13:00:00.000Z',
    };
    db.getConstructionSiteDocument.mockResolvedValue(result);

    const caller = appRouter.createCaller(createContext());
    await expect(caller.constructionSites.load({ constructionSiteId: 'construction-1' })).resolves.toEqual(result);
  });

  it('persists a canonical document behind a protected procedure', async () => {
    db.saveConstructionSiteDocument.mockResolvedValue({ documentVersion: 1 });
    const caller = appRouter.createCaller(createContext());
    const state = constructionSiteState();

    await expect(caller.constructionSites.save({ state, expectedDocumentVersion: 0 })).resolves.toEqual({ documentVersion: 1 });
    expect(db.saveConstructionSiteDocument).toHaveBeenCalledWith(state, 0, false);
  });

  it('preserves canonical records and additional editor data in the saved document', async () => {
    db.saveConstructionSiteDocument.mockResolvedValue({documentVersion: 1});
    const caller = appRouter.createCaller(createContext());
    const state = {
      ...constructionSiteState(),
      communities: [{id: 'community-1', name: 'Comunidade', city: 'São Paulo'}],
      families: [{id: 'family-1', constructionSiteId: 'construction-1', name: 'Família', notes: 'Nota'}],
      monitors: [{
        id: 'monitor-1', constructionSiteId: 'construction-1', name: 'Monitor', phone: '',
        status: 'active' as const, createdAt: '2026-09-17', updatedAt: '2026-09-17',
      }],
      houses: [{
        id: 'house-1', constructionSiteId: 'construction-1', familyId: 'family-1',
        houseType: 'tipo6' as const, terrainType: 1, status: 'draft' as const,
        hasHouseBeenDefined: true,
        fieldAnalysis: {status: 'prepared' as const, contraventamentos: [{
          originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_0_2', side: 'left' as const, isAuto: true,
        }]},
        designSettings: {selectedPilotiHeights: []}, siteAssessment: {residentActions: ['excavate' as const]},
        pilotiLayout: {points: []},
        drawingDocument: {schemaVersion: 1, house: null, canvas: {schemaVersion: 1 as const, objects: []}, views: {}},
        version: 1, createdAt: '2026-09-17', updatedAt: '2026-09-17',
      }],
    };

    await expect(caller.constructionSites.save({state, expectedDocumentVersion: 0}))
      .resolves.toEqual({documentVersion: 1});
    expect(db.saveConstructionSiteDocument).toHaveBeenCalledWith(state, 0, false);
  });

  it('salva as janelas, o encaixe e os apoios do banheiro somente com definição coerente', async () => {
    const legacyDefinition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: 'left' as const, windows: ['front-2', 'right-2', 'right-4']};
    const state: ConstructionSiteState = {...constructionSiteState(), houses: [{
      id: 'h', familyId: 'f', constructionSiteId: 'construction-1',
      status: 'draft', houseType: 'resiliente18', terrainType: 1,
      version: 1, createdAt: '2026-11-24', updatedAt: '2026-11-24',
      designSettings: {selectedPilotiHeights: []}, siteAssessment: {},
      pilotiLayout: {points: [{id: 'bathroom_1', code: 'wc1', height: 1, nivel: 0, isMaster: false}]},
      drawingDocument: {schemaVersion: 1, canvas: {schemaVersion: 1, objects: []}, house: {
        id: 'h', houseType: 'resiliente18', houseDefinition: legacyDefinition,
        terrainType: 1, pilotis: {}, views: {front: [], side1: [], side2: [], back: [], top: []},
        sideMappings: {left: null, right: null, top: null, bottom: null}, preAssignedSides: {},
      }},
    }]};
    const caller = appRouter.createCaller(createContext());
    const save = () => caller.constructionSites.save({state, expectedDocumentVersion: 3, supportsResilientHouse: true});
    await expect(save()).rejects.toMatchObject({code: 'BAD_REQUEST'});

    const newLayout = structuredClone(DEFAULT_RESILIENT_LAYOUT);
    const drawing = state.houses[0].drawingDocument.house!;
    for (const incompleteOrInvalid of [
      {...newLayout, doorPanel: undefined},
      {...newLayout, bathroomSlot: undefined},
      {...newLayout, adjustments: undefined},
      {...newLayout, roofSlope: undefined},
      {...newLayout, windows: ['left-1', 'left-1', 'left-2']},
      {...newLayout, doorPanel: 'front-2'},
      {...newLayout, doorPanel: 'right-5'},
      {...newLayout, roofSlope: 'right' as const},
      {...newLayout, bathroomSlot: 4},
    ]) {
      drawing.houseDefinition = incompleteOrInvalid;
      await expect(save()).rejects.toMatchObject({code: 'BAD_REQUEST'});
    }
    expect(db.saveConstructionSiteDocument).not.toHaveBeenCalled();

    drawing.houseDefinition = newLayout;
    db.saveConstructionSiteDocument.mockResolvedValueOnce({documentVersion: 4});
    await expect(save()).resolves.toEqual({documentVersion: 4});
    expect(db.saveConstructionSiteDocument).toHaveBeenCalledWith(state, 3, true);
    expect(db.saveConstructionSiteDocument).toHaveBeenCalledTimes(1);
    state.houses[0].houseType = 'tipo3';
    await expect(save()).rejects.toMatchObject({code: 'BAD_REQUEST'});
    expect(db.saveConstructionSiteDocument).toHaveBeenCalledTimes(1);
  });

  it('retorna a orientação de atualizar quando uma escrita legada ameaça a Resiliente salva', async () => {
    const caller = appRouter.createCaller(createContext());
    db.saveConstructionSiteDocument.mockRejectedValueOnce(new UnsupportedHouseModelError());
    await expect(caller.constructionSites.save({state: constructionSiteState(), expectedDocumentVersion: 3}))
      .rejects.toMatchObject({code: 'PRECONDITION_FAILED'});
  });

  it('rejects incomplete documents and malformed canonical collections before writing', async () => {
    const caller = appRouter.createCaller(createContext());
    const canonical = constructionSiteState();
    const invalidDocuments = [
      {constructionSite: {id: 'construction-1'}},
      {...canonical, communities: null},
      {...canonical, communities: [null]},
      {...canonical, families: [{id: 'family-1'}]},
      {...canonical, houses: [{id: 'house-1'}]},
    ];

    for (const state of invalidDocuments) {
      await expect(caller.constructionSites.save({
        state: state as typeof canonical,
        expectedDocumentVersion: 0,
      })).rejects.toMatchObject({code: 'BAD_REQUEST'});
    }
    expect(db.saveConstructionSiteDocument).not.toHaveBeenCalled();
  });

  it('rejeita metadado de campo malformado antes de persistir', async () => {
    const caller = appRouter.createCaller(createContext());
    const state = {...constructionSiteState(), houses: [{
      id: 'house-1', constructionSiteId: 'construction-1', familyId: 'family-1',
      houseType: 'tipo6' as const, terrainType: 1, status: 'draft' as const,
      designSettings: {selectedPilotiHeights: []}, siteAssessment: {}, pilotiLayout: {points: []},
      drawingDocument: {schemaVersion: 1, house: null, canvas: {schemaVersion: 1 as const, objects: []}, views: {}},
      version: 1, createdAt: '2026-10-03', updatedAt: '2026-10-03',
      fieldAnalysis: {status: 'prepared' as const, contraventamentos: [{
        originPilotiId: 'piloti_99_0', destinationPilotiId: 'piloti_0_2', side: 'left' as const, isAuto: false,
      }]},
    }]};
    await expect(caller.constructionSites.save({state, expectedDocumentVersion: 0})).rejects.toMatchObject({code: 'BAD_REQUEST'});
    expect(db.saveConstructionSiteDocument).not.toHaveBeenCalled();
  });

  it('does not log a document carried by a database error', async () => {
    const marker = 'DOCUMENTO_SINTETICO_SECRETO';
    const error = new Error(`SQL params: ${marker}`);
    Object.assign(error, {code: 'ER_LOCK_DEADLOCK'});
    db.saveConstructionSiteDocument.mockRejectedValue(error);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const caller = appRouter.createCaller(createContext());
      await expect(caller.constructionSites.save({
        state: constructionSiteState(), expectedDocumentVersion: 0,
      })).rejects.toMatchObject({code: 'INTERNAL_SERVER_ERROR'});
      expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
      expect(log).toHaveBeenCalledWith('[constructionSites] operação remota falhou', {code: 'ER_LOCK_DEADLOCK'});
    } finally {
      log.mockRestore();
    }
  });

  it('rejects embedded image data instead of writing base64 into the document', async () => {
    const caller = appRouter.createCaller(createContext());
    const state = constructionSiteState();
    state.constructionSite.photoDataUrl = 'data:image/png;base64,iVBORw0KGgo=';

    await expect(caller.constructionSites.save({ state, expectedDocumentVersion: 0 }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.saveConstructionSiteDocument).not.toHaveBeenCalled();
  });

  it('validates a PNG signature and delegates bytes to native storage', async () => {
    storage.storagePut.mockResolvedValue({
      key: 'rac-designer-teto/unassigned/photos/terreno_123.png',
      url: '/api/private-storage/rac-designer-teto/unassigned/photos/terreno_123.png',
    });
    const caller = appRouter.createCaller(createContext());
    const base64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

    await expect(caller.storage.uploadImage({
      fileName: 'terreno.png',
      mimeType: 'image/png',
      base64,
    })).resolves.toMatchObject({
      key: 'rac-designer-teto/unassigned/photos/terreno_123.png',
      mimeType: 'image/png',
      bytes: 8,
    });
    expect(storage.storagePut).toHaveBeenCalledWith(
      'rac-designer-teto/unassigned/photos/terreno.png',
      expect.any(Buffer),
      'image/png',
    );
    expect(db.registerPendingStorageAsset).toHaveBeenCalledWith({
      storageKey: 'rac-designer-teto/unassigned/photos/terreno_123.png',
      purpose: 'house-photo',
      contentType: 'image/png',
      sizeBytes: 8,
    });
  });

  it('generates a house illustration behind a protected procedure', async () => {
    const generatedBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    imageGeneration.generateImage.mockResolvedValue({
      url: '/manus-storage/generated/house-illustration.png',
      dataUrl: `data:image/png;base64,${generatedBase64}`,
    });
    storage.storagePut.mockResolvedValue({
      key: 'rac-designer-teto/generated/house-illustration-processed.png',
      url: '/api/private-storage/rac-designer-teto/generated/house-illustration-processed.png',
    });
    const caller = appRouter.createCaller(createContext());

    const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    await expect(caller.storage.generateHouseIllustration({base64, wallColor: '#c4967a'}))
      .resolves.toMatchObject({
        url: '/api/private-storage/rac-designer-teto/generated/house-illustration-processed.png',
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/),
      });
    expect(storage.storagePut).toHaveBeenCalledWith(
      expect.stringMatching(/^rac-designer-teto\/temp\/house-3d\/illustration-/),
      expect.any(Buffer),
      'image/png',
    );
    expect(db.registerPendingStorageAsset).toHaveBeenCalledWith(expect.objectContaining({
      storageKey: 'rac-designer-teto/generated/house-illustration-processed.png',
      purpose: 'generated-3d',
      contentType: 'image/png',
    }));
    expect(imageGeneration.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      model: 'MODEL_GPT_IMAGE_2',
      quality: 'medium',
      prompt: expect.stringContaining('mandatory target wall color is #c4967a'),
      originalImages: [{
        b64Json: base64,
        mimeType: 'image/png',
      }],
    }));
  });
});
