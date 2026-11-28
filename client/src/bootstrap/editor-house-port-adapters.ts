import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import type {HouseRuntimeSnapshot} from '@/components/rac-editor/lib/house-runtime-snapshot.ts';
import type {
  HouseRuntimeGroupRef,
  HouseVisualRuntimePort,
} from '@/components/rac-editor/lib/editor-house-runtime-port.ts';
import type {
  HousePilotiPatch,
  InitialPilotiNivelDefinition,
} from '@/components/rac-editor/ports/HousePilotiPort.ts';
import type {HouseDrawingDocumentPort} from '@/components/rac-editor/ports/HouseDrawingDocumentPort.ts';
import type {HouseReadPort} from '@/components/rac-editor/ports/HouseReadPort.ts';
import type {HouseRuntimePort} from '@/components/rac-editor/ports/HouseRuntimePort.ts';
import type {HouseRuntimeSnapshotPort} from '@/components/rac-editor/ports/HouseRuntimeSnapshotPort.ts';
import type {HouseStatePort} from '@/components/rac-editor/ports/HouseStatePort.ts';
import type {ConstructionSiteManagementPort} from '@/components/construction-site/ports/ConstructionSiteManagementPort.ts';
import type {
  HouseViewRegistration,
  HouseViewRegistrationRequest,
} from '@/components/rac-editor/ports/HouseViewPort.ts';
import type {HouseWritePort} from '@/components/rac-editor/ports/HouseWritePort.ts';
import type {
  CreateHouseInput,
  CreateConstructionSiteInput,
  CreateMonitorInput,
  HouseDrawingSaveIntent,
  UpdateFamilyInput,
  UpdateHouseExtraMaterialsInput,
  UpdateHouseConfigurationInput,
  UpdateConstructionSiteInput,
  UpdateMonitorInput,
} from '@/components/rac-editor/lib/construction-site-session.ts';
import type {
  HousePiloti,
  HousePreAssignedSideDisplay,
  HouseSide,
  HouseState,
  HouseType,
  HouseViewInstanceId,
  HouseViewType,
} from '@/shared/types/house.ts';
import {
  HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
  HOUSE_DRAWING_DOCUMENT_TYPE,
  type HouseDrawingDocument,
  type HouseDrawingCanvasDocument,
  type HouseDrawingViewer3DDocument,
} from '@/shared/types/house-drawing-document.ts';
import {getHouse3DViewerCameraPoseStorageKey, readHouse3DViewerCameraPose} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';
import {getHouse3DViewerPreferencesStorageKey, readHouse3DViewerPreferences} from '@/components/rac-editor/@viewer-3d/lib/viewer-preferences.ts';
import type {
  MonitorRecord,
  PersistedHouseRecord,
  ConstructionSiteState,
  ConstructionSiteSummary,
  SiteAssessment,
} from '@/shared/types/construction-site.ts';

export interface EditorHouseReadSource<TGroup extends HouseRuntimeGroupRef = HouseRuntimeGroupRef> {
  getHouseType(): HouseType;
  getHouseState?(): HouseState | null;
  getFamilyName(): string;
  getSelectedPilotiHeights(): readonly number[];
  getTerrainType(): number;
  getHouse(): HouseRuntimeSnapshot<TGroup> | null;
  getPilotiData(pilotiId: string): HousePiloti;
  getHouseViewCount(viewType: HouseViewType): number;
  getMaxHouseViewCount(viewType: HouseViewType): number;
  canDeletePlant(): boolean;
  isViewAtLimit(viewType: HouseViewType): boolean;
  getPreAssignedSides(viewType: HouseViewType): HousePreAssignedSideDisplay[];
  getAvailableSides(viewType: HouseViewType): HouseSide[];
  hasPreAssignedSides(): boolean;
}

export interface EditorHouseWriteSource {
  setSelectedPilotiHeights(heights: number[], deferSave?: boolean): void;
  setFamilyName(name: string): void;
  refreshAutoStairsForCurrentSettings(): void;
  refreshAutoContraventamentoForCurrentHouse(): void;
  refreshTopDoorMarkersForCurrentHouse(): void;
  refreshHouseViewReferenceMarkersForCurrentHouse(): void;
  refreshPilotiNameLabelsForCurrentSettings(): void;
  refreshElevationNivelLabelsForCurrentSettings(): void;
  setHouseType(type: HouseType, definition?: ResilientDefinition, deferSave?: boolean): void;
  reset(houseId?: string): void;
  setTerrainType(terrainType: number): number;
  removeView(instanceId: HouseViewInstanceId): void;
  registerView(request: HouseViewRegistrationRequest): HouseViewRegistration | null;
  autoAssignAllSides(initialViewType: HouseViewType, initialSide: HouseSide): void;
  updatePiloti(pilotiId: string, pilotiData: HousePilotiPatch): void;
  getPilotiData(pilotiId: string): HousePiloti;
  applyInitialPilotiNiveis(niveis: Record<string, InitialPilotiNivelDefinition>): void;
  calculateAndApplyRecommendedHeights(): void;
}

export interface EditorHouseRuntimeSource<TGroup extends HouseRuntimeGroupRef = HouseRuntimeGroupRef> {
  initialize(canvasPort: HouseVisualRuntimePort<TGroup>): void;
}

export interface EditorHouseStateSource<TGroup extends HouseRuntimeGroupRef = HouseRuntimeGroupRef> {
  subscribe(listener: () => void): () => void;
  getHouseState(): HouseState | null;
  getHouse(): HouseRuntimeSnapshot<TGroup> | null;
}

export interface EditorHouseDocumentSource {
  getViewer3D(): HouseDrawingViewer3DDocument | null;
  setViewer3D(value: HouseDrawingViewer3DDocument): void;
  getFamilyName(): string;
  getSelectedPilotiHeights(): readonly number[];
  getHouseState(): HouseState | null;
  loadHouseDrawingDocument(document: HouseDrawingDocument): void;
}

export interface EditorConstructionSiteManagementSource {
  getHouseFieldAnalysis(constructionSiteId: string, houseId: string): import('@/shared/types/house-field-analysis.ts').HouseFieldAnalysisDraft;
  resetHouseDefinition(houseId: string): void;
  saveHouseFieldAnalysis(constructionSiteId: string, houseId: string, draft: import('@/shared/types/house-field-analysis.ts').HouseFieldAnalysisDraft): void;
  subscribe(listener: () => void): () => void;
  getConstructionSiteSummaries(): ConstructionSiteSummary[];
  getConstructionSiteSnapshots(): ConstructionSiteState[];
  getConstructionSiteSnapshot(): ConstructionSiteState | null;
  canOpenRacEditor(): boolean;
  prepareRacEditorOpening(): HouseDrawingDocument | null;
  createConstructionSite(input: CreateConstructionSiteInput): ConstructionSiteState;
  updateActiveConstructionSite(input: UpdateConstructionSiteInput): void;
  archiveActiveConstructionSite(): void;
  archiveConstructionSite(constructionSiteId: string): void;
  unarchiveConstructionSite(constructionSiteId: string): void;
  deleteArchivedConstructionSite(constructionSiteId: string): void;
  markConstructionSiteCompleted(constructionSiteId: string): void;
  markConstructionSiteInProgress(constructionSiteId: string): void;
  activateConstructionSite(constructionSiteId: string): HouseDrawingDocument | null;
  createMonitor(input: CreateMonitorInput): MonitorRecord;
  updateMonitor(monitorId: string, input: UpdateMonitorInput): void;
  inactivateMonitor(monitorId: string): void;
  reactivateMonitor(monitorId: string): void;
  deleteInactiveMonitor(monitorId: string): void;
  createHouse(input: CreateHouseInput): PersistedHouseRecord;
  duplicateActiveHouse(): PersistedHouseRecord;
  archiveActiveHouse(): void;
  archiveHouse(houseId: string): void;
  unarchiveHouse(houseId: string): void;
  deleteArchivedHouse(houseId: string): void;
  markActiveHouseRacPrinted(): void;
  markHouseRacPrinted(houseId: string): void;
  markHouseBuilt(houseId: string): void;
  markHouseDraft(houseId: string): void;
  activateHouse(constructionSiteId: string, houseId: string): HouseDrawingDocument | null;
  updateActiveFamily(input: UpdateFamilyInput): void;
  updateActiveHouseSiteAssessment(input: Partial<SiteAssessment>): void;
  updateActiveHouseConfiguration(input: UpdateHouseConfigurationInput): void;
  updateActiveHouseExtraMaterials(input: UpdateHouseExtraMaterialsInput): void;
  saveActiveHouseDrawingDocument(document: HouseDrawingDocument, intent?: HouseDrawingSaveIntent): void;
  getActiveHouseDrawingDocument(): HouseDrawingDocument | null;
}

export function createEditorHouseReadPort<TGroup extends HouseRuntimeGroupRef>(
  source: EditorHouseReadSource<TGroup>,
): HouseReadPort {
  return {
    getCurrentHouseType: () => source.getHouseType(),
    getResilientDefinition: () => source.getHouseState?.()?.houseDefinition,
    getResilientViewState: () => {
      const house = source.getHouseState?.();
      return house?.houseType === 'resiliente18' ? house : undefined;
    },
    getEmergencyViewState: () => {
      const house = source.getHouseState?.();
      return house?.houseType === 'tipo3' || house?.houseType === 'tipo6' ? house : undefined;
    },
    getFamilyName: () => source.getFamilyName(),
    getSelectedPilotiHeights: () => source.getSelectedPilotiHeights(),
    getTerrainType: () => source.getTerrainType(),
    getPilotis: () => source.getHouse()?.pilotis,
    getPilotiData: (pilotiId) => source.getPilotiData(pilotiId),
    getViewCount: (viewType) => ({
      current: source.getHouseViewCount(viewType),
      max: source.getMaxHouseViewCount(viewType),
    }),
    canDeleteTopView: () => source.canDeletePlant(),
    isViewAtLimit: (viewType) => source.isViewAtLimit(viewType),
    getPreAssignedSides: (viewType) => source.getPreAssignedSides(viewType),
    getAvailableSides: (viewType) => source.getAvailableSides(viewType),
    hasPreAssignedSides: () => source.hasPreAssignedSides(),
  };
}

export function createEditorHouseWritePort(source: EditorHouseWriteSource): HouseWritePort {
  return {
    applyPilotisSetup: (setup) => {
      if (setup.deferSave) source.setSelectedPilotiHeights([...setup.selectedPilotiHeights], true);
      else source.setSelectedPilotiHeights([...setup.selectedPilotiHeights]);
    },
    renameFamily: (name) => source.setFamilyName(name),
    refreshAutoStairsForCurrentSettings: () => source.refreshAutoStairsForCurrentSettings(),
    refreshAutoContraventamentoForCurrentHouse: () => source.refreshAutoContraventamentoForCurrentHouse(),
    refreshTopDoorMarkersForCurrentHouse: () => source.refreshTopDoorMarkersForCurrentHouse(),
    refreshHouseViewReferenceMarkersForCurrentHouse: () => source.refreshHouseViewReferenceMarkersForCurrentHouse(),
    refreshPilotiNameLabelsForCurrentSettings: () => source.refreshPilotiNameLabelsForCurrentSettings(),
    refreshElevationNivelLabelsForCurrentSettings: () => source.refreshElevationNivelLabelsForCurrentSettings(),
    setHouseType: (type, definition, deferSave) => source.setHouseType(type, definition, deferSave),
    resetHouse: (houseId) => houseId === undefined ? source.reset() : source.reset(houseId),
    setTerrainType: (terrainType) => source.setTerrainType(terrainType),
    removeView: (instanceId) => source.removeView(instanceId),
    registerView: (request) => source.registerView(request),
    autoAssignAllSides: (initialViewType, initialSide) => source.autoAssignAllSides(initialViewType, initialSide),
    updatePiloti: (pilotiId, pilotiData) => {
      source.updatePiloti(pilotiId, pilotiData);
      return source.getPilotiData(pilotiId);
    },
    applyInitialPilotiNiveis: (niveis) => source.applyInitialPilotiNiveis(niveis),
    calculateAndApplyRecommendedHeights: () => source.calculateAndApplyRecommendedHeights(),
  };
}

export function createEditorHouseRuntimePort<TGroup extends HouseRuntimeGroupRef>(
  source: EditorHouseRuntimeSource<TGroup>,
): HouseRuntimePort<TGroup> {
  return {
    initializeCanvas: (canvasPort) => source.initialize(canvasPort),
  };
}

export function createEditorHouseStatePorts<TGroup extends HouseRuntimeGroupRef>(
  source: EditorHouseStateSource<TGroup>,
): {
  houseStatePort: HouseStatePort;
  houseRuntimeSnapshotPort: HouseRuntimeSnapshotPort<TGroup>;
} {
  return {
    houseStatePort: {
      subscribe: (listener) => source.subscribe(listener),
      getStateSnapshot: () => source.getHouseState(),
    },
    houseRuntimeSnapshotPort: {
      subscribe: (listener) => source.subscribe(listener),
      getRuntimeSnapshot: () => source.getHouse(),
    },
  };
}

export function createEditorHouseDrawingDocumentPort(
  source: EditorHouseDocumentSource,
): HouseDrawingDocumentPort {
  return {
    getViewer3D: () => source.getViewer3D(),
    setViewer3D: (value) => source.setViewer3D(value),
    exportHouseDrawingDocument: (canvas: HouseDrawingCanvasDocument) => {
      const house = source.getHouseState();
      if (!house) return null;

      const storedViewer = source.getViewer3D();
      const cameraPose = readHouse3DViewerCameraPose(getHouse3DViewerCameraPoseStorageKey(house.id));
      const preferences = readHouse3DViewerPreferences(getHouse3DViewerPreferencesStorageKey(house.id));
      const viewer3D = storedViewer ?? {
        cameraPose: cameraPose ? {
          position: [...cameraPose.position] as [number, number, number],
          target: [...cameraPose.target] as [number, number, number],
          fov: cameraPose.fov,
          zoom: cameraPose.zoom,
        } : null,
        ...preferences,
      };

      return {
        documentType: HOUSE_DRAWING_DOCUMENT_TYPE,
        schemaVersion: HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
        setup: {
          familyName: source.getFamilyName(),
          selectedPilotiHeights: [...source.getSelectedPilotiHeights()],
        },
        house,
        canvas,
        viewer3D,
      };
    },
    importHouseDrawingDocument: (document) => source.loadHouseDrawingDocument(document),
  };
}

export function createEditorConstructionSiteManagementPort(
  source: EditorConstructionSiteManagementSource,
): ConstructionSiteManagementPort {
  return {
    subscribe: (listener) => source.subscribe(listener),
    getConstructionSiteSummaries: () => source.getConstructionSiteSummaries(),
    getConstructionSiteSnapshots: () => clonePortValue(source.getConstructionSiteSnapshots()),
    getConstructionSiteSnapshot: () => clonePortValue(source.getConstructionSiteSnapshot()),
    canOpenRacEditor: () => source.canOpenRacEditor(),
    prepareRacEditorOpening: () => source.prepareRacEditorOpening(),
    createConstructionSite: (input) => clonePortValue(source.createConstructionSite(input)),
    updateActiveConstructionSite: (input) => source.updateActiveConstructionSite(input),
    archiveActiveConstructionSite: () => source.archiveActiveConstructionSite(),
    archiveConstructionSite: (constructionSiteId) => source.archiveConstructionSite(constructionSiteId),
    unarchiveConstructionSite: (constructionSiteId) => source.unarchiveConstructionSite(constructionSiteId),
    deleteArchivedConstructionSite: (constructionSiteId) => source.deleteArchivedConstructionSite(constructionSiteId),
    markConstructionSiteCompleted: (constructionSiteId) => source.markConstructionSiteCompleted(constructionSiteId),
    markConstructionSiteInProgress: (constructionSiteId) => source.markConstructionSiteInProgress(constructionSiteId),
    activateConstructionSite: (constructionSiteId) => source.activateConstructionSite(constructionSiteId),
    createMonitor: (input) => clonePortValue(source.createMonitor(input)),
    updateMonitor: (monitorId, input) => source.updateMonitor(monitorId, input),
    inactivateMonitor: (monitorId) => source.inactivateMonitor(monitorId),
    reactivateMonitor: (monitorId) => source.reactivateMonitor(monitorId),
    deleteInactiveMonitor: (monitorId) => source.deleteInactiveMonitor(monitorId),
    createHouse: (input) => clonePortValue(source.createHouse(input)),
    duplicateActiveHouse: () => clonePortValue(source.duplicateActiveHouse()),
    archiveActiveHouse: () => source.archiveActiveHouse(),
    archiveHouse: (houseId) => source.archiveHouse(houseId),
    unarchiveHouse: (houseId) => source.unarchiveHouse(houseId),
    deleteArchivedHouse: (houseId) => source.deleteArchivedHouse(houseId),
    markActiveHouseRacPrinted: () => source.markActiveHouseRacPrinted(),
    markHouseRacPrinted: (houseId) => source.markHouseRacPrinted(houseId),
    markHouseBuilt: (houseId) => source.markHouseBuilt(houseId),
    markHouseDraft: (houseId) => source.markHouseDraft(houseId),
    activateHouse: (constructionSiteId, houseId) => source.activateHouse(constructionSiteId, houseId),
    updateActiveFamily: (input) => source.updateActiveFamily(input),
    updateActiveHouseSiteAssessment: (input) => source.updateActiveHouseSiteAssessment(input),
    updateActiveHouseConfiguration: (input) => source.updateActiveHouseConfiguration(input),
    updateActiveHouseExtraMaterials: (input) => source.updateActiveHouseExtraMaterials(input),
    saveActiveHouseDrawingDocument: (document, intent) => source.saveActiveHouseDrawingDocument(document, intent),
    getHouseFieldAnalysis: (siteId, houseId) => source.getHouseFieldAnalysis(siteId, houseId),
    resetHouseDefinition: (houseId) => source.resetHouseDefinition(houseId),
    saveHouseFieldAnalysis: (siteId, houseId, draft) => source.saveHouseFieldAnalysis(siteId, houseId, draft),
    getActiveHouseDrawingDocument: () => source.getActiveHouseDrawingDocument(),
  };
}

function clonePortValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
