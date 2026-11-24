import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Canvas as FabricCanvas} from 'fabric';
import {createCanvasHouseController} from '@/components/rac-editor/@canvas/lib/canvas-house-controller.ts';
import {createCanvasHouseRuntimePort} from '@/components/rac-editor/@canvas/ui/adapters/fabric-canvas-house-runtime-port.ts';
import {InMemoryHousePersistenceAdapter} from '@/infra/persistence/in-memory-house-persistence.adapter.ts';
import {createConstructionSiteSession, type ConstructionSiteSessionStoragePort} from '@/components/rac-editor/lib/construction-site-session.ts';
import {createEditorHouseDrawingDocumentPort, createEditorHouseWritePort} from '@/bootstrap/editor-house-port-adapters.ts';
import {restartActiveHouseDrawing} from '@/components/rac-editor/hooks/restart-active-house-drawing.ts';
import type {CanvasHandle} from '@/components/rac-editor/@canvas/ports/CanvasHandle.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import type {HouseSide, HouseViewInstanceId, HouseViewType} from '@/shared/types/house.ts';
import {APP_SETTINGS_DEFAULTS, HOUSE_3D_WALL_COLOR_BY_NAME} from '@/shared/config.ts';
import type {AppSettings} from '@/shared/types/settings.ts';
import {
  HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
  HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
  HOUSE_DRAWING_DOCUMENT_TYPE,
} from '@/shared/types/house-drawing-document.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import {getHouse3DViewerCameraPoseStorageKey, writeHouse3DViewerCameraPose} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';
import {getHouse3DViewerPreferencesStorageKey, writeHouse3DViewerPreferences} from '@/components/rac-editor/@viewer-3d/lib/viewer-preferences.ts';

type MockObject = {
  [key: string]: unknown;
  set?: (patch: Record<string, unknown>) => void;
  setCoords?: () => void;
};

function createMockObject(props: Record<string, unknown> = {}): MockObject {
  return {
    ...props,
    set(patch: Record<string, unknown>) {
      Object.assign(this, patch);
    },
    setCoords: vi.fn(),
  };
}

function createMockGroup(props: Record<string, unknown> = {}) {
  const objects: MockObject[] = [];

  const group = {
    type: 'group',
    myType: 'house',
    _objects: objects,
    getObjects: vi.fn(() => objects),
    setControlsVisibility: vi.fn(),
    setCoords: vi.fn(),
    add: vi.fn((...items: MockObject[]) => {
      objects.push(...items);
    }),
    remove: vi.fn((...items: MockObject[]) => {
      const toRemove = new Set(items);
      const next = objects.filter((item) => !toRemove.has(item));
      objects.splice(0, objects.length, ...next);
    }),
    ...props,
  };

  return {group, objects};
}

function createMockCanvas(groups: Array<Record<string, unknown>>) {
  return {
    getObjects: vi.fn(() => groups),
    requestRenderAll: vi.fn(),
  };
}

function initializeHouseControllerCanvas(canvas: any) {
  houseController.initialize(createCanvasHouseRuntimePort(canvas));
}

function createSettingsPort(overrides: Partial<AppSettings> = {}) {
  return {
    getSettings: () => ({
      ...APP_SETTINGS_DEFAULTS,
      ...overrides,
    }),
    updateSetting: vi.fn(),
  };
}

function createConstructionSiteSessionForTest(write: ConstructionSiteSessionStoragePort['write'] = vi.fn()) {
  const constructionSiteSession = createConstructionSiteSession({
    read: () => ({version: 1, constructionSites: []}),
    write,
  });
  constructionSiteSession.createConstructionSite({
    externalCode: 'CC2603',
    constructionDate: '2026-05-11',
    communityName: 'Tiradentes',
  });
  constructionSiteSession.createHouse({
    familyName: 'Familia teste',
  });
  return constructionSiteSession;
}

let houseController: ReturnType<typeof createCanvasHouseController>;
let viewSequence = 0;

function registerMockView(
  viewType: HouseViewType,
  group: Record<string, unknown>,
  side?: HouseSide,
): HouseViewInstanceId {
  viewSequence += 1;
  const instanceId = `${viewType}_${viewSequence}`;
  Object.assign(group, {
    houseViewType: viewType,
    houseView: viewType,
    houseInstanceId: instanceId,
    houseSide: side,
  });
  const registration = houseController.registerView({viewType, instanceId, side});
  expect(registration?.instanceId).toBe(instanceId);
  return instanceId;
}

describe('editor house controller', () => {
  beforeEach(() => {
    const constructionSiteSession = createConstructionSiteSessionForTest();

    houseController = createCanvasHouseController({
      persistence: new InMemoryHousePersistenceAdapter(),
      settingsPort: createSettingsPort(),
      constructionSiteSession,
    });
    viewSequence = 0;
  });

  it('hidrata documento remoto sem gravar a Construção TETO novamente', () => {
    const writes = vi.fn();
    const constructionSiteSession = createConstructionSiteSession({
      read: () => ({version: 1, constructionSites: []}),
      write: writes,
    });
    constructionSiteSession.createConstructionSite({
      externalCode: 'CC2604',
      constructionDate: '2026-05-11',
      communityName: 'Rio Negro',
    });
    constructionSiteSession.createHouse({familyName: 'Patrícia', houseType: 'tipo6'});
    writes.mockClear();

    const controller = createCanvasHouseController({
      persistence: new InMemoryHousePersistenceAdapter(),
      settingsPort: createSettingsPort(),
      constructionSiteSession,
    });
    const document = constructionSiteSession.getActiveHouseDrawingDocument();
    if (!document) throw new Error('Documento da casa não foi criado.');
    writes.mockClear();

    controller.loadHouseDrawingDocument(document);

    expect(writes).not.toHaveBeenCalled();
  });

  it.each(['resiliente18', 'tipo3', 'tipo6'] as const)(
    'reinicia o desenho %s com o estado final persistido',
    (model) => {
      const writes = vi.fn((sites: Parameters<ConstructionSiteSessionStoragePort['write']>[0]) => structuredClone(sites));
      const constructionSiteSession = createConstructionSiteSessionForTest(writes);
      const controller = createCanvasHouseController({
        persistence: new InMemoryHousePersistenceAdapter(), settingsPort: createSettingsPort(), constructionSiteSession,
      });
      const activeHouseId = constructionSiteSession.getActiveHouse().id;
      const documentPort = createEditorHouseDrawingDocumentPort(controller);
      const houseWritePort = createEditorHouseWritePort(controller);
      controller.loadHouseDrawingDocument(constructionSiteSession.getActiveHouseDrawingDocument()!);
      controller.setHouseType(model, model === 'resiliente18' ? DEFAULT_RESILIENT_DEFINITION : undefined);
      const cameraPose = {position: [180, 140, 250], target: [0, 40, 0], zoom: 1, fov: 45} as const;
      const preferences = {wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Rosa, hideBelowTerrain: false};
      const cameraKey = getHouse3DViewerCameraPoseStorageKey(activeHouseId)!;
      const preferencesKey = getHouse3DViewerPreferencesStorageKey(activeHouseId)!;
      writeHouse3DViewerCameraPose(cameraKey, cameraPose);
      writeHouse3DViewerPreferences(preferencesKey, preferences);
      controller.setViewer3D({...preferences, cameraPose: {...cameraPose, position: [...cameraPose.position], target: [...cameraPose.target]}});
      const document = documentPort.exportHouseDrawingDocument({
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
        objects: [{id: 'area', shape: 'rect', kind: 'rect', geometry: {width: 30, height: 30}}],
      })!;
      expect(document.viewer3D?.cameraPose).toEqual(cameraPose);
      controller.saveActiveHouseDrawingDocument(document);
      if (model === 'tipo6') {
        // Simula uma sessão que só conhece as preferências antigas do navegador.
        controller.loadHouseDrawingDocument({...document, viewer3D: undefined});
      }
      writes.mockClear();

      restartActiveHouseDrawing({
        canvasRef: {current: {resetSurface: vi.fn()} as unknown as CanvasHandle},
        activeHouseId,
        houseDrawingDocumentPort: documentPort,
        houseWritePort,
      });
      if (model === 'resiliente18') expect(writes).not.toHaveBeenCalled();
      else expect(writes).toHaveBeenCalledOnce();

      const cleared = documentPort.exportHouseDrawingDocument({
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION, objects: [],
      })!;
      controller.saveActiveHouseDrawingDocument(cleared);
      const snapshot = writes.mock.results.at(-1)!.value;
      const reloaded = createConstructionSiteSession({
        read: () => ({version: 1, constructionSites: snapshot}), write: vi.fn(),
      }).getActiveHouse();
      expect(reloaded.houseType).toBeNull();
      expect(reloaded.drawingDocument.house?.houseType).toBeNull();
      expect(reloaded.drawingDocument.house?.houseDefinition).toBeUndefined();
      expect(reloaded.drawingDocument.canvas.objects).toEqual([]);
      expect(reloaded.drawingDocument.viewer3D).toEqual({...preferences, cameraPose: null});
      expect(reloaded.pilotiLayout.points).toHaveLength(12);
      expect(writes).toHaveBeenCalledTimes(model === 'resiliente18' ? 1 : 2);

      controller.loadHouseDrawingDocument(constructionSiteSession.getActiveHouseDrawingDocument()!);
      controller.setHouseType('resiliente18', {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'right-1'});
      const newDrawing = documentPort.exportHouseDrawingDocument({
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION, objects: [],
      })!;
      expect(newDrawing.house.id).toBe(activeHouseId);
      expect(newDrawing.house.houseDefinition?.doorPanel).toBe('right-1');
      expect(newDrawing.viewer3D).toEqual({...preferences, cameraPose: null});
      localStorage.removeItem(cameraKey);
      localStorage.removeItem(preferencesKey);
    },
  );

  it('creates house state for tipo6 and tipo3 with expected view limits', () => {
    houseController.setHouseType('tipo6');

    expect(houseController.getMaxHouseViewCount('top')).toBe(1);
    expect(houseController.getMaxHouseViewCount('front')).toBe(1);
    expect(houseController.getMaxHouseViewCount('back')).toBe(1);
    expect(houseController.getMaxHouseViewCount('side1')).toBe(2);
    expect(houseController.getMaxHouseViewCount('side2')).toBe(0);
    expect(houseController.canAddView('side2')).toBe(false);
    expect(houseController.getAvailableViews()).toEqual(['top', 'front', 'back', 'side1']);

    houseController.setHouseType('tipo3');

    expect(houseController.getMaxHouseViewCount('top')).toBe(1);
    expect(houseController.getMaxHouseViewCount('front')).toBe(0);
    expect(houseController.getMaxHouseViewCount('back')).toBe(2);
    expect(houseController.getMaxHouseViewCount('side1')).toBe(1);
    expect(houseController.getMaxHouseViewCount('side2')).toBe(1);
    expect(houseController.canAddView('front')).toBe(false);
    expect(houseController.getAvailableViews()).toEqual(['top', 'back', 'side1', 'side2']);
  });

  it('updates piloti data and keeps single master globally', () => {
    houseController.setHouseType('tipo6');

    houseController.updatePiloti('piloti_0_0', {height: 2.0, nivel: 0.5, isMaster: true});
    houseController.updatePiloti('piloti_3_2', {isMaster: true});

    expect(houseController.getPilotiData('piloti_3_2').isMaster).toBe(true);
    expect(houseController.getPilotiData('piloti_0_0').isMaster).toBe(false);
    // Precedência: quando o caller passa uma altura explícita junto com o novo nível,
    // a altura escolhida não é sobrescrita pelo recálculo global. Recálculo continua
    // propagando níveis e alturas para os demais pilotis.
    expect(houseController.getPilotiData('piloti_0_0').height).toBe(2.0);
    expect(houseController.getPilotiData('piloti_0_0').nivel).toBe(0.5);
  });

  it('atualiza os objetos do canvas atual após trocar a instância visual', () => {
    const {group: previousGroup} = createMockGroup({houseView: 'top'});
    initializeHouseControllerCanvas(createMockCanvas([previousGroup]));
    houseController.setHouseType('tipo6');
    const instanceId = registerMockView('top', previousGroup);

    const {group: currentGroup, objects} = createMockGroup({
      houseView: 'top',
      houseViewType: 'top',
      houseInstanceId: instanceId,
    });
    const circle = createMockObject({
      pilotiId: 'piloti_0_0',
      isPilotiCircle: true,
      pilotiHeight: 1,
      pilotiNivel: 0.2,
      left: 0,
      top: 0,
      radius: 8,
    });
    const heightText = createMockObject({
      pilotiId: 'piloti_0_0',
      isPilotiText: true,
      text: '1,0',
    });
    const nivelText = createMockObject({
      pilotiId: 'piloti_0_0',
      isPilotiNivelText: true,
      text: 'Nível = 0,20',
    });
    objects.push(circle, heightText, nivelText);

    initializeHouseControllerCanvas(createMockCanvas([currentGroup]));
    houseController.updatePiloti('piloti_0_0', {height: 1.5, nivel: 0.5});

    expect(circle.pilotiHeight).toBe(1.5);
    expect(circle.pilotiNivel).toBe(0.5);
    expect(heightText.text).toBe('1,5');
    expect(nivelText.text).toBe('Nível = 0,50');
  });

  it('notifies subscribers when the family name changes', () => {
    const listener = vi.fn();
    const unsubscribe = houseController.subscribe(listener);

    houseController.setFamilyName('Família Nova');

    expect(houseController.getFamilyName()).toBe('Família Nova');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('atualiza o nome da família do editor ao salvar configuração da casa', () => {
    const listener = vi.fn(() => houseController.getFamilyName());
    const unsubscribe = houseController.subscribe(listener);

    houseController.updateActiveHouseConfiguration({
      familyName: 'Família Formulário',
    });

    expect(houseController.getFamilyName()).toBe('Família Formulário');
    expect(houseController.getActiveHouseDrawingDocument()?.setup.familyName).toBe('Família Formulário');
    expect(listener).toHaveBeenCalled();
    expect(listener.mock.results.at(-1)?.value).toBe('Família Formulário');
    unsubscribe();
  });

  it('não sincroniza nome solicitado quando a casa construída recusa a edição', () => {
    const site = houseController.getConstructionSiteSnapshot();
    const houseId = site?.houses[0]?.id;
    expect(houseId).toBeDefined();
    houseController.markHouseBuilt(houseId!);
    const nameBefore = houseController.getFamilyName();

    houseController.updateActiveHouseConfiguration({familyName: 'Nome recusado'});

    expect(houseController.getFamilyName()).toBe(nameBefore);
    expect(houseController.getActiveHouseDrawingDocument()?.setup.familyName).not.toBe('Nome recusado');
  });

  it('não sincroniza nome solicitado quando a casa está arquivada', () => {
    const nameBefore = houseController.getFamilyName();
    houseController.archiveActiveHouse();

    houseController.updateActiveHouseConfiguration({familyName: 'Nome recusado'});

    expect(houseController.getFamilyName()).toBe(nameBefore);
    expect(houseController.getActiveHouseDrawingDocument()).toBeNull();
  });

  it('recalcula níveis intermediários e alturas recomendadas quando um nível de canto é alterado', () => {
    houseController.setHouseType('tipo6');

    houseController.updatePiloti('piloti_0_0', {nivel: 0.2});
    houseController.updatePiloti('piloti_3_0', {nivel: 1.0});
    houseController.updatePiloti('piloti_0_2', {nivel: 0.2});
    houseController.updatePiloti('piloti_3_2', {nivel: 1.0});

    expect(houseController.getPilotiData('piloti_1_1').nivel).toBe(0.47);
    expect(houseController.getPilotiData('piloti_2_1').nivel).toBe(0.73);

    // Mudança de nível em canto afeta toda a casa: alturas recomendadas são
    // recalculadas em todos os 12 pilotis via regra de ouro (altura = menor ≥ nivel*3).
    // piloti_1_1 @ nivel=0.47 → minHeight=1.41 → recommended=1.5.
    expect(houseController.getPilotiData('piloti_1_1').height).toBe(1.5);
    // piloti_2_1 @ nivel=0.73 → minHeight=2.19 → recommended=2.2.
    expect(houseController.getPilotiData('piloti_2_1').height).toBe(2.2);
  });

  it.each(getAllPilotiIds())(
    'altera somente o piloti %s quando o ajuste automático está desativado',
    (pilotiId) => {
    const manualController = createCanvasHouseController({
      persistence: new InMemoryHousePersistenceAdapter(),
      settingsPort: createSettingsPort({autoAdjustPilotiHeightsFromNivel: false}),
      constructionSiteSession: createConstructionSiteSessionForTest(),
    });
    manualController.setHouseType('tipo6');

    const before = Object.fromEntries(
      getAllPilotiIds().map((id) => [id, manualController.getPilotiData(id)])
    );

    manualController.updatePiloti(pilotiId, {height: 1.0, nivel: 1.0});

    expect(manualController.getPilotiData(pilotiId)).toMatchObject({
      height: 1.0,
      nivel: 0.5,
    });
    getAllPilotiIds()
      .filter((id) => id !== pilotiId)
      .forEach((id) => {
        expect(manualController.getPilotiData(id)).toEqual(before[id]);
      });
    }
  );

  it('mantém interpolação e alturas recomendadas no modo automático', () => {
    houseController.setHouseType('tipo6');

    houseController.updatePiloti('piloti_0_0', {nivel: 0.2});
    houseController.updatePiloti('piloti_3_0', {nivel: 1.0});
    houseController.updatePiloti('piloti_0_2', {nivel: 0.2});
    houseController.updatePiloti('piloti_3_2', {nivel: 1.0});

    expect(houseController.getPilotiData('piloti_1_1')).toMatchObject({
      nivel: 0.47,
      height: 1.5,
    });
    expect(houseController.getPilotiData('piloti_2_1')).toMatchObject({
      nivel: 0.73,
      height: 2.2,
    });
  });

  it('aplica níveis iniciais com recalculo automático mesmo quando a preferência global está manual', () => {
    const manualController = createCanvasHouseController({
      persistence: new InMemoryHousePersistenceAdapter(),
      settingsPort: createSettingsPort({autoAdjustPilotiHeightsFromNivel: false}),
      constructionSiteSession: createConstructionSiteSessionForTest(),
    });
    manualController.setSelectedPilotiHeights([1, 1.5, 2, 2.5, 3]);
    manualController.setHouseType('tipo6');

    manualController.applyInitialPilotiNiveis({
      piloti_0_0: {nivel: 0.45, isMaster: true},
      piloti_3_0: {nivel: 0.95, isMaster: false},
      piloti_0_2: {nivel: 1.11, isMaster: false},
      piloti_3_2: {nivel: 1.45, isMaster: false},
    });

    expect(manualController.getPilotiData('piloti_0_0')).toMatchObject({
      nivel: 0.45,
      height: 1.5,
      isMaster: true,
    });
    expect(manualController.getPilotiData('piloti_3_0')).toMatchObject({
      nivel: 0.95,
      height: 3.0,
    });
    expect(manualController.getPilotiData('piloti_0_2')).toMatchObject({
      nivel: 1.11,
      height: 3.0,
    });
    expect(manualController.getPilotiData('piloti_3_2')).toMatchObject({
      nivel: 1.45,
      height: 3.0,
    });
    expect(manualController.getPilotiData('piloti_1_1')).toMatchObject({
      nivel: 0.92,
      height: 3.0,
    });
  });

  it('registers and removes views while syncing side assignments', () => {
    const {group} = createMockGroup();
    const canvasGroups = [group];
    initializeHouseControllerCanvas(createMockCanvas(canvasGroups));
    houseController.setHouseType('tipo6');
    expect(houseController.hasAnyView()).toBe(false);

    const instanceId = registerMockView('front', group as any, 'top');
    expect(houseController.getHouseViewCount('front')).toBe(1);
    expect(houseController.hasOtherViews()).toBe(true);
    expect(houseController.hasAnyView()).toBe(true);
    expect(houseController.getAllGroups()).toHaveLength(1);
    expect(houseController.getHouse()?.sideMappings.top).toBe('front');

    houseController.removeView(instanceId);
    canvasGroups.splice(0, 1);
    expect(houseController.getHouseViewCount('front')).toBe(0);
    expect(houseController.hasAnyView()).toBe(false);
    expect(houseController.getAllGroups()).toHaveLength(0);
    expect(houseController.getHouse()?.sideMappings.top).toBeNull();
  }, 30_000);

  it('não descarta estado existente quando o runtime visual é inicializado', () => {
    const {group} = createMockGroup();
    houseController.setHouseType('tipo6');
    registerMockView('front', group as any, 'top');

    initializeHouseControllerCanvas(createMockCanvas([group]));

    expect(houseController.getHouseType()).toBe('tipo6');
    expect(houseController.getHouseViewCount('front')).toBe(1);
    expect(houseController.getHouse()?.sideMappings.top).toBe('front');
  });

  it('mantém tipo de terreno global e aplica para todas as vistas elevadas', () => {
    const {group: topGroup} = createMockGroup({houseView: 'top'});
    const {group: frontGroup} = createMockGroup({houseView: 'front'});
    const {group: sideGroup} = createMockGroup({houseView: 'side'});
    initializeHouseControllerCanvas(createMockCanvas([topGroup, frontGroup, sideGroup]));
    houseController.setHouseType('tipo6');

    registerMockView('top', topGroup as any);
    registerMockView('front', frontGroup as any, 'top');
    registerMockView('side1', sideGroup as any, 'left');

    const terrain = houseController.setTerrainType(4);
    expect(terrain).toBe(4);
    expect(houseController.getTerrainType()).toBe(4);
    expect(houseController.getHouse()?.terrainType).toBe(4);
    expect((frontGroup as any).groundTerrainType).toBe(4);
    expect((sideGroup as any).groundTerrainType).toBe(4);
  });

  it('limpa a casa ativa ao arquivar e reidrata o documento ao desarquivar', () => {
    const listener = vi.fn();
    const unsubscribe = houseController.subscribe(listener);
    houseController.setHouseType('tipo6');
    const houseState = houseController.getHouseState();
    expect(houseState).not.toBeNull();
    const activeHouseId = houseController.getConstructionSiteSnapshot()?.constructionSite.activeHouseId;
    expect(activeHouseId).toBeTruthy();

    houseController.saveActiveHouseDrawingDocument({
      documentType: HOUSE_DRAWING_DOCUMENT_TYPE,
      schemaVersion: HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
      setup: {
        familyName: houseController.getFamilyName(),
        selectedPilotiHeights: [...houseController.getSelectedPilotiHeights()],
      },
      house: houseState!,
      canvas: {
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
        objects: [],
      },
    });

    houseController.archiveActiveHouse();

    expect(houseController.canOpenRacEditor()).toBe(false);
    expect(houseController.getHouseState()).toBeNull();

    houseController.unarchiveHouse(activeHouseId!);

    expect(houseController.canOpenRacEditor()).toBe(true);
    expect(houseController.getHouseState()?.houseType).toBe('tipo6');
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('positions top door marker using rendered door geometry instead of stored door coordinates', () => {
    const topMarkerTop = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'top', visible: false});
    const topMarkerBottom = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'bottom', visible: false});
    const topMarkerLeft = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'left', visible: false});
    const topMarkerRight = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'right', visible: false});
    const topBody = createMockObject({
      isHouseBody: true,
      width: HOUSE_DIMENSIONS.footprint.width * HOUSE_DIMENSIONS.view.scale,
      height: HOUSE_DIMENSIONS.footprint.depth * HOUSE_DIMENSIONS.view.scale,
      scaleX: 1,
      scaleY: 1,
    });

    const {group: topGroup, objects: topObjects} = createMockGroup();
    topObjects.push(topBody, topMarkerTop, topMarkerBottom, topMarkerLeft, topMarkerRight);

    const {group: frontGroup} = createMockGroup();
    const canvas = createMockCanvas([topGroup, frontGroup]);
    initializeHouseControllerCanvas(canvas);
    houseController.setHouseType('tipo6');

    registerMockView('top', topGroup as any);
    registerMockView('front', frontGroup as any, 'bottom');
    houseController.refreshTopDoorMarkersForCurrentHouse();

    expect(topMarkerBottom.visible).toBe(true);
    expect(topMarkerTop.visible).toBe(false);
    expect(topMarkerLeft.visible).toBe(false);
    expect(topMarkerRight.visible).toBe(false);

    const expectedScale = HOUSE_DIMENSIONS.view.scale;
    const expectedDoorWidth = HOUSE_DIMENSIONS.elements.common.doorWidth * expectedScale;
    const expectedWindowWidth = HOUSE_DIMENSIONS.elements.common.windowWidth * expectedScale;
    const expectedDoorShiftX = HOUSE_DIMENSIONS.elements.frontBack.doorShiftX * expectedScale;
    const expectedWindowShiftX = HOUSE_DIMENSIONS.elements.frontBack.windowShiftX * expectedScale;
    const expectedBodyWidth = HOUSE_DIMENSIONS.footprint.width * expectedScale;
    const expectedDoorX = expectedBodyWidth - expectedWindowWidth - expectedWindowShiftX - expectedDoorWidth - expectedDoorShiftX;
    const expectedDoorCenter = expectedDoorX + expectedDoorWidth / 2;
    const expectedBottomLeft = -expectedBodyWidth / 2 + expectedDoorCenter;

    expect(topMarkerBottom.left).toBe(expectedBottomLeft);
  });

  it('mostra a porta na planta sem a vista elevada', () => {
    const topMarkerTop = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'top', visible: false});
    const topMarkerBottom = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'bottom', visible: false});
    const topBody = createMockObject({
      isHouseBody: true,
      width: HOUSE_DIMENSIONS.footprint.width * HOUSE_DIMENSIONS.view.scale,
      height: HOUSE_DIMENSIONS.footprint.depth * HOUSE_DIMENSIONS.view.scale,
    });
    const {group: topGroup, objects: topObjects} = createMockGroup();
    topObjects.push(topBody, topMarkerTop, topMarkerBottom);

    initializeHouseControllerCanvas(createMockCanvas([topGroup]));
    houseController.setHouseType('tipo6');
    houseController.autoAssignAllSides('front', 'bottom');
    registerMockView('top', topGroup);

    expect(topMarkerBottom.visible).toBe(true);
    expect(topMarkerTop.visible).toBe(false);
    expect(houseController.getHouseViewCount('front')).toBe(0);
  });

  it('rebuilds stale side mappings before refreshing plant door markers', () => {
    const topMarkerTop = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'top', visible: false});
    const topMarkerBottom = createMockObject({isTopDoorMarker: true, doorMarkerSide: 'bottom', visible: false});
    const topBody = createMockObject({
      isHouseBody: true,
      width: HOUSE_DIMENSIONS.footprint.width * HOUSE_DIMENSIONS.view.scale,
      height: HOUSE_DIMENSIONS.footprint.depth * HOUSE_DIMENSIONS.view.scale,
      scaleX: 1,
      scaleY: 1,
    });
    const {group: topGroup, objects: topObjects} = createMockGroup({
      houseViewType: 'top',
      houseView: 'top',
      houseInstanceId: 'top_stale',
    });
    const {group: frontGroup} = createMockGroup({
      houseViewType: 'front',
      houseView: 'front',
      houseInstanceId: 'front_stale',
      houseSide: 'bottom',
    });
    topObjects.push(topBody, topMarkerTop, topMarkerBottom);

    houseController.loadHouseDrawingDocument({
      documentType: HOUSE_DRAWING_DOCUMENT_TYPE,
      schemaVersion: HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
      setup: {
        familyName: 'Família stale',
        selectedPilotiHeights: [1, 1.5, 2],
      },
      house: {
        id: 'house_stale',
        houseType: 'tipo6',
        pilotis: Object.fromEntries(
          getAllPilotiIds().map((pilotiId) => [
            pilotiId,
            {height: 1, isMaster: false, nivel: 0.2},
          ]),
        ),
        terrainType: 1,
        views: {
          top: [{instanceId: 'top_stale'}],
          front: [{instanceId: 'front_stale', side: 'bottom'}],
          back: [],
          side1: [],
          side2: [],
        },
        sideMappings: {top: null, bottom: null, left: null, right: null},
        preAssignedSides: {},
      },
      canvas: {
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
        objects: [],
      },
    });

    initializeHouseControllerCanvas(createMockCanvas([topGroup, frontGroup]));

    expect(houseController.getHouseState()?.sideMappings.bottom).toBe('front');
    expect(topMarkerBottom.visible).toBe(true);
    expect(topMarkerTop.visible).toBe(false);
  });

  it('aplica auto contraventamento ao inserir a vista superior da casa', () => {
    const {group: topGroup, objects: topObjects} = createMockGroup({houseView: 'top'});
    initializeHouseControllerCanvas(createMockCanvas([topGroup]));
    houseController.setHouseType('tipo6');

    houseController.updatePiloti('piloti_1_1', {height: 1.0, nivel: 0.5});

    registerMockView('top', topGroup as any);

    expect(topObjects.some((object) => object?.isAutoContraventamento === true)).toBe(true);
  });

  it('atualiza a visibilidade das labels dos pilotis na vista planta pela configuração global', () => {
    const settings: AppSettings = {
      ...APP_SETTINGS_DEFAULTS,
      showPilotiLabelsOnTopView: true,
    };
    const controller = createCanvasHouseController({
      persistence: new InMemoryHousePersistenceAdapter(),
      settingsPort: {
        getSettings: () => settings,
        updateSetting: vi.fn(),
      },
      constructionSiteSession: createConstructionSiteSessionForTest(),
    });
    const pilotiNameLabel = createMockObject({
      isPilotiNameLabel: true,
      visible: true,
    });
    const {group: topGroup, objects: topObjects} = createMockGroup({houseView: 'top'});
    topObjects.push(pilotiNameLabel);

    controller.initialize(createCanvasHouseRuntimePort(createMockCanvas([topGroup]) as unknown as FabricCanvas));
    controller.setHouseType('tipo6');
    const instanceId = 'top_settings_labels';
    Object.assign(topGroup, {
      houseViewType: 'top',
      houseView: 'top',
      houseInstanceId: instanceId,
    });
    controller.registerView({viewType: 'top', instanceId});

    settings.showPilotiLabelsOnTopView = false;
    controller.refreshPilotiNameLabelsForCurrentSettings();

    expect(pilotiNameLabel.visible).toBe(false);
  });

  it('recalcula auto contraventamento quando a altura muda sem alterar o nível', () => {
    const {group: topGroup, objects: topObjects} = createMockGroup({houseView: 'top'});
    initializeHouseControllerCanvas(createMockCanvas([topGroup]));
    houseController.setHouseType('tipo6');

    houseController.updatePiloti('piloti_1_1', {height: 1.5, nivel: 0.5});
    registerMockView('top', topGroup as any);
    expect(topObjects.some((object) => object?.isAutoContraventamento === true)).toBe(false);

    houseController.updatePiloti('piloti_1_1', {height: 1.0});

    expect(topObjects.some((object) => object?.isAutoContraventamento === true)).toBe(true);
  });

});
