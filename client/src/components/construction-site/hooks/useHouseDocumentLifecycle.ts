import {type RefObject, useCallback, useEffect, useRef, useState} from 'react';
import type {EditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import type {CanvasDocumentHandle} from '@/components/rac-editor/@canvas/ports/CanvasDocumentHandle.ts';
import type {CanvasHistoryHandle} from '@/components/rac-editor/@canvas/ports/CanvasHistoryHandle.ts';
import type {HouseDocumentSaveStatus} from '@/components/rac-editor/ports/HouseDocumentSaveStatus.ts';
import type {HouseDrawingDocument} from '@/shared/types/house-drawing-document.ts';
import type {HouseDrawingSaveIntent} from '@/components/rac-editor/lib/construction-site-session.ts';

const DOCUMENT_SAVE_DEBOUNCE_MS = 400;
const DOCUMENT_SAVE_SPINNER_MIN_MS = 300;

interface PendingDocumentSaveWaiter {
  resolve(): void;
  reject(error: unknown): void;
}

interface UseHouseDocumentLifecycleArgs {
  canvasRef?: RefObject<(CanvasDocumentHandle & CanvasHistoryHandle & {
    fitContentInView?: (force?: boolean) => void;
  }) | null>;
  houseDrawingDocumentPort: EditorPorts['houseDrawingDocumentPort'];
  constructionSiteManagementPort: EditorPorts['constructionSiteManagementPort'];
  emitHouseStoreChange: () => void;
}

type DocumentTransitionMutation = () => HouseDrawingDocument | null | void;

export function useHouseDocumentLifecycle({
  canvasRef,
  houseDrawingDocumentPort,
  constructionSiteManagementPort,
  emitHouseStoreChange,
}: UseHouseDocumentLifecycleArgs) {
  const [documentSaveStatus, setDocumentSaveStatus] = useState<HouseDocumentSaveStatus>('saved');
  const [isDocumentTransitioning, setIsDocumentTransitioning] = useState(false);
  const [isHydrating, setIsHydrating] = useState(false);
  const pendingHouseDocumentRef = useRef<HouseDrawingDocument | null>(null);
  const hydrationFrameRef = useRef<number | null>(null);
  const hydrationRunIdRef = useRef(0);
  const documentLoadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeDocumentLoadRef = useRef<{document: HouseDrawingDocument; promise: Promise<boolean>} | null>(null);
  const documentTransitionRef = useRef<Promise<void>>(Promise.resolve());
  const documentTransitionDepthRef = useRef(0);
  const documentSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const documentRevisionRef = useRef(0);
  const fieldAnalysisOpenRef = useRef(false);
  const managementOpenRef = useRef(false);
  const savedDocumentRevisionRef = useRef(0);
  const documentSaveStatusRef = useRef<HouseDocumentSaveStatus>('saved');
  const documentSaveTimerRef = useRef<number | null>(null);
  const pendingDocumentSaveWaitersRef = useRef<PendingDocumentSaveWaiter[]>([]);

  const setTrackedDocumentSaveStatus = useCallback((status: HouseDocumentSaveStatus) => {
    documentSaveStatusRef.current = status;
    setDocumentSaveStatus(status);
  }, []);

  const waitForCanvasDocumentPort = useCallback(async () => {
    if (!canvasRef) return null;
    for (let attempt = 0; attempt <= 60; attempt += 1) {
      const documentPort = canvasRef.current?.createDocumentPort();
      if (documentPort) return documentPort;
      if (typeof window === 'undefined') return null;
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    }
    return null;
  }, [canvasRef]);

  const loadHouseDocument = useCallback(async (
    document = constructionSiteManagementPort.getActiveHouseDrawingDocument(),
  ) => {
    if (!document || !canvasRef) return false;
    const activeLoad = activeDocumentLoadRef.current;
    if (activeLoad?.document === document) return activeLoad.promise;

    const load = async () => {
      const documentPort = await waitForCanvasDocumentPort();
      if (!documentPort) return false;

      const loaded = await documentPort.loadCanvasDocument(document.canvas);
      if (!loaded) return false;

      const currentDocument = constructionSiteManagementPort.getActiveHouseDrawingDocument();
      if (currentDocument && currentDocument.house.id !== document.house.id) {
        // Uma troca de casa aconteceu enquanto Fabric carregava. Não permita
        // que a carga antiga importe metadados nem reenquadre a superfície
        // atual.
        return false;
      }
      const record = constructionSiteManagementPort.getConstructionSiteSnapshot()?.houses.find((house) => house.id === document.house.id);
      const house = documentPort.applyHouseDefinition?.(document.house, record?.fieldAnalysis?.status === 'prepared' ? record.fieldAnalysis.contraventamentos : undefined);

      // O estado canônico precisa ser importado somente depois que a porta
      // visual concluir a limpeza/restauração. Assim, uma troca ou retry não
      // consegue deixar o Fabric e a casa ativa apontando para documentos
      // diferentes.
      houseDrawingDocumentPort.importHouseDrawingDocument(house ? {...document, house} : document);
      emitHouseStoreChange();
      canvasRef.current?.saveHistory({notifyDocumentChange: false});
      // A troca de casa pode ocorrer enquanto a viewport anterior ainda está
      // sendo substituída pela viewport da nova casa. Reenquadrar no próximo
      // frame corrige apenas a apresentação; não move objetos nem grava o
      // documento remoto.
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const latestDocument = constructionSiteManagementPort.getActiveHouseDrawingDocument();
          if (!latestDocument || latestDocument.house.id === document.house.id) canvasRef.current?.fitContentInView?.(true);
        });
      } else {
        canvasRef.current?.fitContentInView?.(true);
      }
      documentRevisionRef.current = 0;
      savedDocumentRevisionRef.current = 0;
      setTrackedDocumentSaveStatus('saved');
      return true;
    };

    setIsHydrating(true);
    const queuedLoad = documentLoadQueueRef.current.then(load, load);
    const trackedLoad = queuedLoad.finally(() => {
      if (activeDocumentLoadRef.current?.promise === trackedLoad) {
        activeDocumentLoadRef.current = null;
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          if (!activeDocumentLoadRef.current) setIsHydrating(false);
        }));
      }
    });
    activeDocumentLoadRef.current = {document, promise: trackedLoad};
    documentLoadQueueRef.current = trackedLoad.then(() => undefined, () => undefined);
    return trackedLoad;
  }, [
    canvasRef,
    constructionSiteManagementPort,
    emitHouseStoreChange,
    houseDrawingDocumentPort,
    setTrackedDocumentSaveStatus,
    waitForCanvasDocumentPort,
  ]);

  const waitForDocumentLoads = useCallback(() => documentLoadQueueRef.current, []);

  const cancelScheduledHydration = useCallback(() => {
    hydrationRunIdRef.current += 1;
    if (hydrationFrameRef.current === null) return;
    window.cancelAnimationFrame(hydrationFrameRef.current);
    hydrationFrameRef.current = null;
  }, []);

  const hydrateActiveHouseDocument = useCallback((document?: HouseDrawingDocument | null) => {
    if (!canvasRef) return;
    const nextDocument = document ?? pendingHouseDocumentRef.current
      ?? constructionSiteManagementPort.getActiveHouseDrawingDocument();
    if (!nextDocument) return;

    // A gestão suspende autosave/hidratação. O retorno ao Canvas retoma esse
    // contrato antes do próximo frame, inclusive se outra casa for escolhida já.
    managementOpenRef.current = false;
    setIsHydrating(true);
    pendingHouseDocumentRef.current = nextDocument;
    cancelScheduledHydration();

    const hydrationRunId = hydrationRunIdRef.current + 1;
    hydrationRunIdRef.current = hydrationRunId;
    let attempts = 0;
    const hydrate = () => {
      if (hydrationRunIdRef.current !== hydrationRunId) return;
      hydrationFrameRef.current = null;
      const pendingDocument = pendingHouseDocumentRef.current;
      if (!pendingDocument) return;

      void loadHouseDocument(pendingDocument).then((loaded) => {
        if (hydrationRunIdRef.current !== hydrationRunId) return;
        if (loaded) {
          pendingHouseDocumentRef.current = null;
          return;
        }

        attempts += 1;
        if (attempts <= 60) {
          hydrationFrameRef.current = window.requestAnimationFrame(hydrate);
        }
      }).catch((error) => {
        if (hydrationRunIdRef.current !== hydrationRunId) return;
        attempts += 1;
        console.debug('[HouseDocumentLifecycle] Falha transitória ao hidratar o Canvas; tentando novamente.', error);
        if (attempts <= 60) {
          hydrationFrameRef.current = window.requestAnimationFrame(hydrate);
        }
      });
    };

    hydrationFrameRef.current = window.requestAnimationFrame(hydrate);
  }, [cancelScheduledHydration, canvasRef, constructionSiteManagementPort, loadHouseDocument]);

  const loadOrQueueHouseDocument = useCallback(async (document: HouseDrawingDocument | null) => {
    cancelScheduledHydration();

    if (!document) {
      pendingHouseDocumentRef.current = null;
      return false;
    }

    pendingHouseDocumentRef.current = document;
    const loaded = await loadHouseDocument(document);
    if (loaded) {
      pendingHouseDocumentRef.current = null;
    } else {
      hydrateActiveHouseDocument(document);
    }
    return loaded;
  }, [cancelScheduledHydration, hydrateActiveHouseDocument, loadHouseDocument]);

  const runDocumentTransition = useCallback((transition: () => Promise<void>) => {
    const nextTransition = documentTransitionRef.current
      .catch(() => undefined)
      .then(async () => {
        documentTransitionDepthRef.current += 1;
        setIsDocumentTransitioning(true);

        try {
          await transition();
        } finally {
          documentTransitionDepthRef.current -= 1;
          if (documentTransitionDepthRef.current <= 0) {
            documentTransitionDepthRef.current = 0;
            setIsDocumentTransitioning(false);
          }
        }
      });
    documentTransitionRef.current = nextTransition.catch(() => undefined);
    return nextTransition;
  }, []);

  const saveActiveHouseDocument = useCallback(() => {
    if (fieldAnalysisOpenRef.current || managementOpenRef.current) return null;
    cancelScheduledHydration();

    const canvasDocument = canvasRef?.current?.createDocumentPort()?.exportCanvasDocument();
    if (!canvasDocument) return null;

    const activeHouseDocument = houseDrawingDocumentPort.exportHouseDrawingDocument(canvasDocument);
    if (!activeHouseDocument) return null;

    constructionSiteManagementPort.saveActiveHouseDrawingDocument(activeHouseDocument);
    return activeHouseDocument;
  }, [cancelScheduledHydration, canvasRef, constructionSiteManagementPort, houseDrawingDocumentPort]);

  const saveActiveHouseDocumentRevision = useCallback(async (revision: number) => {
    setTrackedDocumentSaveStatus('saving');

    try {
      const savedDocument = saveActiveHouseDocument();
      if (!savedDocument) {
        setTrackedDocumentSaveStatus(
          documentRevisionRef.current > savedDocumentRevisionRef.current ? 'dirty' : 'saved',
        );
        return null;
      }

      savedDocumentRevisionRef.current = Math.max(savedDocumentRevisionRef.current, revision);
      await new Promise((resolve) => window.setTimeout(resolve, DOCUMENT_SAVE_SPINNER_MIN_MS));
      setTrackedDocumentSaveStatus(documentRevisionRef.current === revision ? 'saved' : 'saving');
      return savedDocument;
    } catch (error) {
      setTrackedDocumentSaveStatus('error');
      throw error;
    }
  }, [saveActiveHouseDocument, setTrackedDocumentSaveStatus]);

  const runPendingDocumentSave = useCallback(() => {
    if (documentSaveTimerRef.current !== null) {
      window.clearTimeout(documentSaveTimerRef.current);
      documentSaveTimerRef.current = null;
    }

    const waiters = pendingDocumentSaveWaitersRef.current;
    pendingDocumentSaveWaitersRef.current = [];
    const revision = documentRevisionRef.current;
    const queuedSave = documentSaveQueueRef.current
      .catch(() => undefined)
      .then(() => saveActiveHouseDocumentRevision(revision));

    documentSaveQueueRef.current = queuedSave.then(() => undefined).catch(() => undefined);
    void queuedSave.then(
      () => {
        waiters.forEach((waiter) => waiter.resolve());
      },
      (error) => {
        waiters.forEach((waiter) => waiter.reject(error));
      },
    );

    return queuedSave;
  }, [saveActiveHouseDocumentRevision]);

  const scheduleActiveHouseDocumentSave = useCallback(() => {
    const queuedSave = new Promise<void>((resolve, reject) => {
      pendingDocumentSaveWaitersRef.current.push({resolve, reject});
    });

    if (documentSaveTimerRef.current !== null) {
      window.clearTimeout(documentSaveTimerRef.current);
    }

    documentSaveTimerRef.current = window.setTimeout(() => {
      void runPendingDocumentSave();
    }, DOCUMENT_SAVE_DEBOUNCE_MS);

    return queuedSave;
  }, [runPendingDocumentSave]);

  const notifyActiveHouseDocumentChanged = useCallback(() => {
    if (fieldAnalysisOpenRef.current || managementOpenRef.current) return Promise.resolve();
    documentRevisionRef.current += 1;
    setTrackedDocumentSaveStatus('saving');

    return scheduleActiveHouseDocumentSave();
  }, [scheduleActiveHouseDocumentSave, setTrackedDocumentSaveStatus]);

  const flushActiveHouseDocumentSave = useCallback(async (options: { force?: boolean } = {}) => {
    let pendingSaveResult: HouseDrawingDocument | null = null;
    if (documentSaveTimerRef.current !== null) {
      pendingSaveResult = await runPendingDocumentSave().catch(() => null);
    }

    await documentSaveQueueRef.current.catch(() => undefined);

    const currentRevision = documentRevisionRef.current;
    const mustSave = (options.force && pendingSaveResult === null)
      || currentRevision > savedDocumentRevisionRef.current
      || documentSaveStatusRef.current === 'dirty'
      || documentSaveStatusRef.current === 'error';

    if (!mustSave) return pendingSaveResult;

    return saveActiveHouseDocumentRevision(currentRevision);
  }, [runPendingDocumentSave, saveActiveHouseDocumentRevision]);

  const acknowledgeActiveHouseDocumentSaved = useCallback(() => {
    if (documentSaveTimerRef.current !== null) {
      window.clearTimeout(documentSaveTimerRef.current);
      documentSaveTimerRef.current = null;
    }
    pendingDocumentSaveWaitersRef.current.forEach((waiter) => waiter.resolve());
    pendingDocumentSaveWaitersRef.current = [];
    savedDocumentRevisionRef.current = documentRevisionRef.current;
    setTrackedDocumentSaveStatus('saved');
  }, [setTrackedDocumentSaveStatus]);

  const runDocumentMutation = useCallback(async (
    mutate: DocumentTransitionMutation,
    options: { forceSave?: boolean } = {},
  ) => {
    await runDocumentTransition(async () => {
      await flushActiveHouseDocumentSave({force: options.forceSave ?? true});
      const mutationDocument = mutate();
      const document: HouseDrawingDocument | null = mutationDocument === undefined
        ? constructionSiteManagementPort.getActiveHouseDrawingDocument()
        : mutationDocument as HouseDrawingDocument | null;
      if (managementOpenRef.current) {
        if (document) houseDrawingDocumentPort.importHouseDrawingDocument(document);
        emitHouseStoreChange();
      } else {
        await loadOrQueueHouseDocument(document);
      }
    });
  }, [
    constructionSiteManagementPort,
    emitHouseStoreChange,
    houseDrawingDocumentPort,
    flushActiveHouseDocumentSave,
    loadOrQueueHouseDocument,
    runDocumentTransition,
  ]);

  const runDocumentSelection = useCallback((select: DocumentTransitionMutation) => (
    runDocumentMutation(select, {forceSave: false})
  ), [runDocumentMutation]);

  const runCanvasDocumentTransaction = useCallback((mutate: () => void, intent?: HouseDrawingSaveIntent) => {
    const startedWithActiveLoad = activeDocumentLoadRef.current;
    return runDocumentTransition(async () => {
      // A casa preparada pode aparecer antes de uma hidratação Fabric lenta
      // (especialmente quando há imagens protegidas). Aguarde a carga atual
      // antes de inserir para que o comando não encontre o estado interno vazio
      // nem seja apagado por um retry posterior.
      const pendingDocument = pendingHouseDocumentRef.current
        ?? startedWithActiveLoad?.document
        ?? activeDocumentLoadRef.current?.document;
      cancelScheduledHydration();
      if (pendingDocument) {
        let loaded = false;
        try {
          loaded = startedWithActiveLoad?.document === pendingDocument
            ? await startedWithActiveLoad.promise
            : await loadHouseDocument(pendingDocument);
        } catch (error) {
          pendingHouseDocumentRef.current = pendingDocument;
          hydrateActiveHouseDocument(pendingDocument);
          throw error;
        }
        if (!loaded) {
          pendingHouseDocumentRef.current = pendingDocument;
          hydrateActiveHouseDocument(pendingDocument);
          throw new Error('Não foi possível carregar o desenho antes de alterar a casa.');
        }
        if (pendingHouseDocumentRef.current === pendingDocument) pendingHouseDocumentRef.current = null;
      }
      await waitForDocumentLoads();
      await flushActiveHouseDocumentSave();
      const previous = constructionSiteManagementPort.getActiveHouseDrawingDocument();
      if (intent && previous?.house.id !== intent.houseId) {
        throw new Error('A casa a redefinir não está mais ativa.');
      }
      fieldAnalysisOpenRef.current = true;
      try {
        mutate();
        const canvasDocument = canvasRef?.current?.createDocumentPort()?.exportCanvasDocument();
        const document = canvasDocument && houseDrawingDocumentPort.exportHouseDrawingDocument(canvasDocument);
        if (!document) throw new Error('Não foi possível salvar o desenho da casa.');
        if (intent) {
          constructionSiteManagementPort.saveActiveHouseDrawingDocument(document, intent);
        } else {
          constructionSiteManagementPort.saveActiveHouseDrawingDocument(document);
        }
        acknowledgeActiveHouseDocumentSaved();
        canvasRef?.current?.saveHistory({notifyDocumentChange: false});
      } catch (error) {
        if (previous) await loadHouseDocument(previous);
        acknowledgeActiveHouseDocumentSaved();
        throw error;
      } finally {
        fieldAnalysisOpenRef.current = false;
      }
    });
  }, [acknowledgeActiveHouseDocumentSaved, cancelScheduledHydration, canvasRef, constructionSiteManagementPort,
    flushActiveHouseDocumentSave, houseDrawingDocumentPort, hydrateActiveHouseDocument, loadHouseDocument, runDocumentTransition,
    waitForDocumentLoads]);

  const suspendForFieldAnalysis = useCallback(() => runDocumentTransition(async () => {
    await flushActiveHouseDocumentSave();
    fieldAnalysisOpenRef.current = true;
    cancelScheduledHydration();
  }), [cancelScheduledHydration, flushActiveHouseDocumentSave, runDocumentTransition]);

  const suspendForManagement = useCallback(() => runDocumentTransition(async () => {
    await flushActiveHouseDocumentSave();
    managementOpenRef.current = true;
    cancelScheduledHydration();
  }), [cancelScheduledHydration, flushActiveHouseDocumentSave, runDocumentTransition]);

  const resumeAfterFieldAnalysis = useCallback(() => runDocumentTransition(async () => {
    await loadOrQueueHouseDocument(constructionSiteManagementPort.getActiveHouseDrawingDocument());
    acknowledgeActiveHouseDocumentSaved();
    fieldAnalysisOpenRef.current = false;
  }), [acknowledgeActiveHouseDocumentSaved, constructionSiteManagementPort, loadOrQueueHouseDocument, runDocumentTransition]);

  useEffect(() => () => {
    if (documentSaveTimerRef.current !== null) {
      window.clearTimeout(documentSaveTimerRef.current);
      documentSaveTimerRef.current = null;
    }
    pendingDocumentSaveWaitersRef.current.forEach((waiter) => waiter.resolve());
    pendingDocumentSaveWaitersRef.current = [];
  }, []);

  useEffect(() => {
    hydrateActiveHouseDocument();
    return () => {
      cancelScheduledHydration();
    };
  }, [cancelScheduledHydration, hydrateActiveHouseDocument]);

  return {
    runCanvasDocumentTransaction,
    suspendForFieldAnalysis,
    suspendForManagement,
    resumeAfterFieldAnalysis,
    documentSaveStatus,
    isDocumentTransitioning: isDocumentTransitioning || isHydrating,
    saveActiveHouseDocument,
    notifyActiveHouseDocumentChanged,
    flushActiveHouseDocumentSave,
    acknowledgeActiveHouseDocumentSaved,
    loadHouseDocument,
    hydrateActiveHouseDocument,
    runDocumentMutation,
    runDocumentSelection,
  };
}
