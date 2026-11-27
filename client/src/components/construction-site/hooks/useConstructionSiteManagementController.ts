import {withPreparedHouseRacView} from '@/components/rac-editor/lib/prepared-house-rac.ts';
import {preparePdfHouseIllustration} from '@/components/rac-editor/lib/pdf-house-illustration.ts';
import {getHouse3DViewerPreferencesStorageKey, readHouse3DViewerPreferences} from '@/components/rac-editor/@viewer-3d/lib/viewer-preferences.ts';
import {type RefObject, useCallback, useEffect, useRef, useState} from 'react';
import {createRacPdfExportTask, type RacPdfExportTask} from '@/components/rac-editor/lib/rac-pdf-export-task.ts';
import {waitForPdfExport} from '@/components/rac-editor/lib/rac-pdf-export-cancellation.ts';
import {toast} from '@/components/ui/sonner.tsx';
import {jsPDF} from 'jspdf';
import type {CanvasDocumentHandle} from '@/components/rac-editor/@canvas/ports/CanvasDocumentHandle.ts';
import type {CanvasHistoryHandle} from '@/components/rac-editor/@canvas/ports/CanvasHistoryHandle.ts';
import {useEditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {useHouseStoreEmitter} from '@/components/rac-editor/lib/house-store.ts';
import type {
  CreateHouseInput,
  CreateConstructionSiteInput,
  CreateMonitorInput,
  UpdateFamilyInput,
  UpdateHouseExtraMaterialsInput,
  UpdateHouseConfigurationInput,
  UpdateConstructionSiteInput,
  UpdateMonitorInput,
} from '@/components/rac-editor/lib/construction-site-session.ts';
import type {ConstructionSiteState, SiteAssessment} from '@/shared/types/construction-site.ts';
import {getConstructionSiteCommunityName} from '@/shared/types/construction-site.ts';
import {useHouseDocumentLifecycle} from '@/components/construction-site/hooks/useHouseDocumentLifecycle.ts';
import {
  buildRacPdfExportChecklist,
  formatRacPdfExportChecklistSummary,
} from '@/components/rac-editor/lib/rac-pdf-export-checklist.ts';
import {
  buildRacPdfHouseExport,
  buildRacPdfZipExport,
  downloadBlob,
  type RacPdfHouseExportResult,
} from '@/components/rac-editor/lib/rac-pdf-zip-export.ts';
import {renderHouseDrawingCanvasImageDataUrl} from '@/components/rac-editor/@canvas/ui/adapters/render-house-drawing-canvas-image.ts';
import {renderHouse3DPdfSnapshotImageDataUrl} from '@/components/rac-editor/@viewer-3d/lib/render-house-3d-pdf-snapshot.tsx';
import {HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION, HOUSE_DRAWING_DOCUMENT_TYPE} from '@/shared/types/house-drawing-document.ts';
import type {PersistedHouseRecord} from '@/shared/types/construction-site.ts';
import {requestChunkRecovery} from '@/shared/lib/runtime-resilience.ts';
import type {HouseFieldAnalysisDraft} from '@/shared/types/house-field-analysis.ts';

interface UseConstructionSiteManagementControllerArgs {
  canvasRef?: RefObject<(CanvasDocumentHandle & CanvasHistoryHandle) | null>;
}

async function renderPersistedHouse3D(persisted: PersistedHouseRecord) {
  const house = withPreparedHouseRacView(persisted);
  if (!house.drawingDocument.house) return null;
  return renderHouse3DPdfSnapshotImageDataUrl({
    documentType: HOUSE_DRAWING_DOCUMENT_TYPE,
    schemaVersion: HOUSE_DRAWING_DOCUMENT_SCHEMA_VERSION,
    setup: {familyName: '', selectedPilotiHeights: [...house.designSettings.selectedPilotiHeights]},
    house: {...house.drawingDocument.house, id: house.id, houseType: house.houseType, terrainType: house.terrainType},
    canvas: house.drawingDocument.canvas,
    viewer3D: house.drawingDocument.viewer3D,
  });
}

export function useConstructionSiteManagementController({
  canvasRef,
}: UseConstructionSiteManagementControllerArgs) {

  const {
    houseDrawingDocumentPort,
    constructionSiteManagementPort,
    houseIllustrationPort,
    settingsPort,
  } = useEditorPorts();

  const renderPersistedHouseIllustration = useCallback(async (house: PersistedHouseRecord, signal?: AbortSignal) => {
    const screenshot = await waitForPdfExport(renderPersistedHouse3D(house), signal);
    if (!screenshot) return null;
    // O perfil isolado mantém a captura 3D local, sem serviço de ilustração por IA.
    if (!houseIllustrationPort) return screenshot;
    const wallColor = house.drawingDocument.viewer3D?.wallColor
      ?? readHouse3DViewerPreferences(getHouse3DViewerPreferencesStorageKey(house.id)).wallColor;
    return preparePdfHouseIllustration(screenshot, wallColor, houseIllustrationPort, signal);
  }, [houseIllustrationPort]);

  const emitHouseStoreChange = useHouseStoreEmitter();
  const [version, setVersion] = useState(0);
  const houseExportTask = useRef<RacPdfExportTask | null>(null);
  const zipExportTask = useRef<RacPdfExportTask | null>(null);
  useEffect(() => () => {
    houseExportTask.current?.cancel(false);
    zipExportTask.current?.cancel(false);
  }, []);
  const {
    documentSaveStatus,
    runCanvasDocumentTransaction,
    suspendForFieldAnalysis,
    suspendForManagement,
    resumeAfterFieldAnalysis,
    isDocumentTransitioning,
    saveActiveHouseDocument,
    notifyActiveHouseDocumentChanged,
    flushActiveHouseDocumentSave,
    acknowledgeActiveHouseDocumentSaved,
    loadHouseDocument,
    hydrateActiveHouseDocument,
    runDocumentMutation,
    runDocumentSelection,
  } = useHouseDocumentLifecycle({
    canvasRef,
    houseDrawingDocumentPort,
    constructionSiteManagementPort,
    emitHouseStoreChange,
  });

  useEffect(() => constructionSiteManagementPort.subscribe(() => {
    setVersion((current) => current + 1);
  }), [constructionSiteManagementPort]);

  const activateHouse = useCallback(async (constructionSiteId: string, houseId: string) => {
    await runDocumentSelection(() => constructionSiteManagementPort.activateHouse(constructionSiteId, houseId));
  }, [constructionSiteManagementPort, runDocumentSelection]);

  const activateHouseForManagement = useCallback(async (siteId: string, houseId: string) => {
    await suspendForManagement();
    const document = constructionSiteManagementPort.activateHouse(siteId, houseId);
    if (document) houseDrawingDocumentPort.importHouseDrawingDocument(document);
    setVersion(current => current + 1);
  }, [constructionSiteManagementPort, houseDrawingDocumentPort, suspendForManagement]);

  const openHouseFieldAnalysis = useCallback(async (siteId: string, houseId: string) => {
    await suspendForFieldAnalysis();
    try {
      return constructionSiteManagementPort.getHouseFieldAnalysis(siteId, houseId);
    } catch (error) {
      await resumeAfterFieldAnalysis();
      throw error;
    }
  }, [constructionSiteManagementPort, resumeAfterFieldAnalysis, suspendForFieldAnalysis]);

  const saveHouseFieldAnalysis = useCallback(async (siteId: string, houseId: string, draft: HouseFieldAnalysisDraft) => {
    constructionSiteManagementPort.saveHouseFieldAnalysis(siteId, houseId, draft);
  }, [constructionSiteManagementPort]);

  const createHouse = useCallback(async (input: CreateHouseInput) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.createHouse(input);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const updateActiveHouseConfiguration = useCallback(async (input: UpdateHouseConfigurationInput) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.updateActiveHouseConfiguration(input);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const duplicateActiveHouse = useCallback(async () => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.duplicateActiveHouse();
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const archiveActiveHouse = useCallback(async () => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.archiveActiveHouse();
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const archiveHouse = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.archiveHouse(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const unarchiveHouse = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.unarchiveHouse(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const deleteArchivedHouse = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.deleteArchivedHouse(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const markHouseBuilt = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.markHouseBuilt(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const markHouseDraft = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.markHouseDraft(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const markHouseRacPrinted = useCallback(async (houseId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.markHouseRacPrinted(houseId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const exportHouseRacPdf = useCallback(async (
    constructionSiteId: string,
    houseId: string,
    onPrepared?: (result: RacPdfHouseExportResult, signal?: AbortSignal) => void | Promise<void>,
  ) => {
    if (houseExportTask.current) return;
    const task = createRacPdfExportTask();
    houseExportTask.current = task;
    try {
      await task.wait(flushActiveHouseDocumentSave({force: true}));

      const snapshots = constructionSiteManagementPort.getConstructionSiteSnapshots();
      const targetConstructionSite = snapshots.find((snapshot) => snapshot.constructionSite.id === constructionSiteId)
        ?? null;

      if (!targetConstructionSite) {
        toast.error('Nenhuma construção encontrada para imprimir a RAC.');
        task.dismiss();
        return;
      }

      if (targetConstructionSite.constructionSite.status !== 'in_progress') {
        toast.error('A impressão de RAC só está disponível para construções em andamento.');
        task.dismiss();
        return;
      }

      const targetHouse = targetConstructionSite.houses
        .find((house) => house.id === houseId && house.status !== 'archived');
      if (!targetHouse) {
        toast.error('A impressão de RAC só está disponível para casas não arquivadas.');
        task.dismiss();
        return;
      }

      const checklist = buildRacPdfExportChecklist(targetConstructionSite, houseId);
      if (checklist.hasBlockingItems) {
        toast.error(`Checklist da RAC possui pendências obrigatórias: ${formatRacPdfExportChecklistSummary(checklist)}.`);
        task.dismiss();
        return;
      }

      const {showPilotiLabelsOnTopView} = settingsPort.getSettings();
      const result = await task.wait(buildRacPdfHouseExport({
        signal: task.signal,
        onProgress: task.update,
        constructionSite: targetConstructionSite,
        houseId,
        jsPDF,
        showPilotiLabelsOnTopView,
        renderCanvasImageDataUrl: (house) => renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView}),
        renderHouse3DImageDataUrl: renderPersistedHouseIllustration,
      }));

      if (onPrepared) {
        await task.wait(Promise.resolve(onPrepared(result, task.signal)));
        task.finish('success');
        return;
      }

      task.check();
      downloadBlob(result.blob, result.fileName);
      constructionSiteManagementPort.markHouseRacPrinted(result.exportedHouseId);
      task.finish('success', 'PDF da RAC gerado.');
    } catch (error) {
      if (task.signal.aborted) return;
      console.error('[useConstructionSiteManagementController] Failed to export house RAC PDF:', error);
      requestChunkRecovery(error);
      task.finish('error', error instanceof Error && error.message.trim()
        ? error.message
        : 'Falha ao imprimir RAC.');
    } finally {
      if (houseExportTask.current === task) houseExportTask.current = null;
    }
  }, [constructionSiteManagementPort, flushActiveHouseDocumentSave, renderPersistedHouseIllustration, settingsPort]);

  const exportConstructionRacsZip = useCallback(async (constructionSiteId?: string) => {
    if (zipExportTask.current) return;
    const task = createRacPdfExportTask(true);
    zipExportTask.current = task;
    try {
      await task.wait(flushActiveHouseDocumentSave({force: true}));

      const snapshots = constructionSiteManagementPort.getConstructionSiteSnapshots();
      const targetConstructionSite = snapshots.find((snapshot) => snapshot.constructionSite.id === constructionSiteId)
        ?? constructionSiteManagementPort.getConstructionSiteSnapshot();

      if (!targetConstructionSite) {
        throw new Error('Nenhuma construção ativa para exportar RACs.');
      }

      if (targetConstructionSite.constructionSite.status !== 'in_progress') {
        throw new Error('A exportação em ZIP só está disponível para construções em andamento.');
      }

      const {default: JSZip} = await task.wait(import('jszip'));

      const {showPilotiLabelsOnTopView} = settingsPort.getSettings();
      const result = await task.wait(buildRacPdfZipExport({
        signal: task.signal,
        onProgress: task.update,
        constructionSite: targetConstructionSite,
        JSZip,
        jsPDF,
        showPilotiLabelsOnTopView,
        renderCanvasImageDataUrl: (house) => renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView}),
        renderHouse3DImageDataUrl: renderPersistedHouseIllustration,
      }));

      task.check();
      downloadBlob(result.blob, result.fileName);
      result.exportedHouseIds.forEach((houseId) => {
        constructionSiteManagementPort.markHouseRacPrinted(houseId);
      });

      const failureMessage = result.failures.length > 0
        ? ` ${result.failures.length} falha(s) foram relatadas no ZIP.`
        : '';
      task.finish(result.failures.length ? 'warning' : 'success', `ZIP de RACs gerado com ${result.exportedHouseIds.length} PDF(s).${failureMessage}`);
    } catch (error) {
      if (task.signal.aborted) return;
      console.error('[useConstructionSiteManagementController] Failed to export RAC ZIP:', error);
      requestChunkRecovery(error);
      const resultMessage = error instanceof Error && error.message.trim() ? error.message : 'Falha ao exportar RACs em ZIP.';
      task.finish('error', resultMessage);
    } finally {
      if (zipExportTask.current === task) zipExportTask.current = null;
    }
  }, [constructionSiteManagementPort, flushActiveHouseDocumentSave, renderPersistedHouseIllustration, settingsPort]);

  const createConstructionSite = useCallback(async (input: CreateConstructionSiteInput) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.createConstructionSite(input);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const archiveConstructionSite = useCallback(async (constructionSiteId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.archiveConstructionSite(constructionSiteId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const unarchiveConstructionSite = useCallback(async (constructionSiteId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.unarchiveConstructionSite(constructionSiteId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const deleteArchivedConstructionSite = useCallback(async (constructionSiteId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.deleteArchivedConstructionSite(constructionSiteId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const markConstructionSiteCompleted = useCallback(async (constructionSiteId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.markConstructionSiteCompleted(constructionSiteId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const markConstructionSiteInProgress = useCallback(async (constructionSiteId: string) => {
    await runDocumentMutation(() => {
      constructionSiteManagementPort.markConstructionSiteInProgress(constructionSiteId);
    });
  }, [constructionSiteManagementPort, runDocumentMutation]);

  const activateConstructionSite = useCallback(async (constructionSiteId: string) => {
    await runDocumentSelection(() => constructionSiteManagementPort.activateConstructionSite(constructionSiteId));
  }, [constructionSiteManagementPort, runDocumentSelection]);

  const prepareRacEditorOpening = useCallback(() => (
    constructionSiteManagementPort.prepareRacEditorOpening()
  ), [constructionSiteManagementPort]);

  void version;
  const constructionSite = constructionSiteManagementPort.getConstructionSiteSnapshot();
  const constructionSiteSnapshots = constructionSiteManagementPort.getConstructionSiteSnapshots();

  return {
    runCanvasDocumentTransaction,
    constructionSite,
    summaries: constructionSiteManagementPort.getConstructionSiteSummaries(),
    canOpenRacEditor: constructionSiteManagementPort.canOpenRacEditor(),
    constructionGroups: getConstructionGroups(constructionSiteSnapshots, constructionSite),
    documentSaveStatus,
    isDocumentTransitioning,
    saveActiveHouseDocument,
    notifyActiveHouseDocumentChanged,
    flushActiveHouseDocumentSave,
    acknowledgeActiveHouseDocumentSaved,
    loadHouseDocument,
    hydrateActiveHouseDocument,
    prepareRacEditorOpening,
    actions: {
      resetHouseDefinition: (houseId: string) => runDocumentMutation(() => constructionSiteManagementPort.resetHouseDefinition(houseId)),
      openHouseFieldAnalysis,
      saveHouseFieldAnalysis,
      closeHouseFieldAnalysis: resumeAfterFieldAnalysis,
      createConstructionSite,
      updateActiveConstructionSite: (input: UpdateConstructionSiteInput) => constructionSiteManagementPort.updateActiveConstructionSite(input),
      archiveActiveConstructionSite: () => constructionSiteManagementPort.archiveActiveConstructionSite(),
      archiveConstructionSite,
      unarchiveConstructionSite,
      deleteArchivedConstructionSite,
      markConstructionSiteCompleted,
      markConstructionSiteInProgress,
      activateConstructionSite,
      createMonitor: (input: CreateMonitorInput) => constructionSiteManagementPort.createMonitor(input),
      updateMonitor: (monitorId: string, input: UpdateMonitorInput) =>
        constructionSiteManagementPort.updateMonitor(monitorId, input),
      inactivateMonitor: (monitorId: string) => constructionSiteManagementPort.inactivateMonitor(monitorId),
      reactivateMonitor: (monitorId: string) => constructionSiteManagementPort.reactivateMonitor(monitorId),
      deleteInactiveMonitor: (monitorId: string) => constructionSiteManagementPort.deleteInactiveMonitor(monitorId),
      createHouse,
      duplicateActiveHouse,
      archiveActiveHouse,
      archiveHouse,
      unarchiveHouse,
      deleteArchivedHouse,
      exportHouseRacPdf,
      exportConstructionRacsZip,
      markHouseRacPrinted,
      markHouseBuilt,
      markHouseDraft,
      activateHouse,
      activateHouseForManagement,
      updateActiveFamily: (input: UpdateFamilyInput) => constructionSiteManagementPort.updateActiveFamily(input),
      updateActiveHouseSiteAssessment: (input: Partial<SiteAssessment>) =>
        constructionSiteManagementPort.updateActiveHouseSiteAssessment(input),
      updateActiveHouseConfiguration,
      updateActiveHouseExtraMaterials: (input: UpdateHouseExtraMaterialsInput) =>
        constructionSiteManagementPort.updateActiveHouseExtraMaterials(input),
    },
  };
}

function getConstructionGroups(constructionSites: ConstructionSiteState[], activeConstructionSite: ConstructionSiteState | null) {
  const activeConstructionSiteId = activeConstructionSite?.constructionSite.id;

  return constructionSites
    .filter((constructionSite) => constructionSite.constructionSite.status !== 'archived')
    .sort((a, b) => getConstructionCode(a).localeCompare(getConstructionCode(b), 'pt-BR'))
    .map((constructionSite) => ({
      id: constructionSite.constructionSite.id,
      code: getConstructionCode(constructionSite),
      communityName: getConstructionSiteCommunityName(constructionSite),
      documentVersion: constructionSite.constructionSite.documentVersion,
      canAddHouse: constructionSite.constructionSite.status === 'in_progress',
      active: constructionSite.constructionSite.id === activeConstructionSiteId,
      houses: constructionSite.houses
        .filter((house) => house.status !== 'archived')
        .map((house) => ({
          id: house.id,
          label: constructionSite.families.find((family) => family.id === house.familyId)?.name ?? 'Família sem nome',
          active: constructionSite.constructionSite.id === activeConstructionSiteId && house.id === constructionSite.constructionSite.activeHouseId,
        })),
    }));
}

function getConstructionCode(constructionSite: ConstructionSiteState): string {
  return constructionSite.constructionSite.externalCode?.trim() || 'Construção sem código';
}
