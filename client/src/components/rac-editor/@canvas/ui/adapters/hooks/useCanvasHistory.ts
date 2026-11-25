import {useRef} from 'react';
import type {CanvasDocumentPort} from '@/components/rac-editor/@canvas/ports/CanvasDocumentPort.ts';
import type {HouseDrawingDocumentPort} from '@/components/rac-editor/ports/HouseDrawingDocumentPort.ts';
import type {
  HouseDrawingCanvasDocument,
  HouseDrawingDocument,
} from '@/shared/types/house-drawing-document.ts';

interface CanvasHistoryEntry {
  canvasDocument: HouseDrawingCanvasDocument;
  houseDocument: HouseDrawingDocument | null;
}

export interface SaveCanvasHistoryOptions {
  notifyDocumentChange?: boolean;
}

interface UseCanvasHistoryArgs {
  createCanvasDocumentPort: () => CanvasDocumentPort | null;
  houseDrawingDocumentPort: HouseDrawingDocumentPort;
  updateMinimapObjects: () => void;
  onHistorySave: () => void;
  onSelectionChange: (hint: string) => void;
  onCanvasDocumentLoaded: () => void;
}

export function useCanvasHistory({
  createCanvasDocumentPort,
  houseDrawingDocumentPort,
  updateMinimapObjects,
  onHistorySave,
  onSelectionChange,
  onCanvasDocumentLoaded,
}: UseCanvasHistoryArgs) {

  const historyRef = useRef<CanvasHistoryEntry[]>([]);
  const historyIndexRef = useRef(-1);
  const historyProcessingRef = useRef(false);

  const saveHistory = (options: SaveCanvasHistoryOptions = {}) => {
    if (historyProcessingRef.current) return;

    const canvasDocument =
      createCanvasDocumentPort()?.exportCanvasDocument();
    if (!canvasDocument) return;

    const houseDocument =
      houseDrawingDocumentPort.exportHouseDrawingDocument(canvasDocument);

    historyRef.current.length = historyIndexRef.current + 1;
    if (historyRef.current.length > 50) historyRef.current.shift();
    historyRef.current.push({
      canvasDocument,
      houseDocument,
    });
    historyIndexRef.current = historyRef.current.length - 1;
    updateMinimapObjects();
    if (options.notifyDocumentChange !== false) {
      onHistorySave();
    }
  };

  const clearHistory = () => {
    historyRef.current = [];
    historyIndexRef.current = -1;
    updateMinimapObjects();
  };

  const restoreHistory = (offset: -1 | 1) => {
    if (historyProcessingRef.current) return;
    const targetIndex = historyIndexRef.current + offset;
    const entries = historyRef.current;
    const entry = entries[targetIndex];
    const canvasDocumentPort = createCanvasDocumentPort();
    if (!entry || !canvasDocumentPort) return;

    historyProcessingRef.current = true;
    canvasDocumentPort.loadCanvasDocument(entry.canvasDocument).then((loaded) => {
      if (!loaded || historyRef.current !== entries) return;
      historyIndexRef.current = targetIndex;

      onCanvasDocumentLoaded();

      if (entry.houseDocument) {
        houseDrawingDocumentPort.importHouseDrawingDocument(entry.houseDocument);
      }

      updateMinimapObjects();
      onHistorySave();
      onSelectionChange(offset === -1 ? 'Desfazer realizado.' : 'Refazer realizado.');
    }).catch(() => undefined).finally(() => {
      historyProcessingRef.current = false;
    });
  };

  return {
    historyRef,
    historyProcessingRef,
    saveHistory,
    clearHistory,
    undo: () => restoreHistory(-1),
    redo: () => restoreHistory(1),
  };
}
