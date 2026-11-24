import type {RefObject} from 'react';
import type {CanvasHandle} from '@/components/rac-editor/@canvas/ports/CanvasHandle.ts';
import type {HouseWritePort} from '@/components/rac-editor/ports/HouseWritePort.ts';
import type {HouseDrawingDocumentPort} from '@/components/rac-editor/ports/HouseDrawingDocumentPort.ts';
import {
  getHouse3DViewerPreferencesStorageKey,
  readHouse3DViewerPreferences,
} from '@/components/rac-editor/@viewer-3d/lib/viewer-preferences.ts';

interface RestartActiveHouseDrawingArgs {
  canvasRef: RefObject<CanvasHandle | null>;
  activeHouseId: string | null;
  houseDrawingDocumentPort: Pick<HouseDrawingDocumentPort, 'getViewer3D' | 'setViewer3D'>;
  houseWritePort: Pick<HouseWritePort, 'resetHouse' | 'setHouseType'>;
  resetInsertionFlow?: () => void;
}

export function restartActiveHouseDrawing({
  canvasRef,
  activeHouseId,
  houseDrawingDocumentPort,
  houseWritePort,
  resetInsertionFlow,
}: RestartActiveHouseDrawingArgs): void {
  const viewerPreferences = houseDrawingDocumentPort.getViewer3D?.()
    ?? readHouse3DViewerPreferences(getHouse3DViewerPreferencesStorageKey(activeHouseId));
  houseWritePort.resetHouse();
  houseWritePort.setHouseType(null);
  // O valor explícito evita restaurar a pose antiga do navegador após reinserir a casa.
  houseDrawingDocumentPort.setViewer3D?.({...viewerPreferences, cameraPose: null});
  resetInsertionFlow?.();
  canvasRef.current?.resetSurface();
}
