import {createConfiguredHouseViewGroup} from '../../lib/house-view-groups.ts';
import {refreshAutoStairsInViews} from '../../lib/house-auto-stairs.ts';
import {refreshTopDoorMarkersInViews} from '../../lib/house-top-view-door-marker.ts';
import {applyFieldAnalysisContraventamentos} from '../../lib/field-analysis-contraventamentos.ts';
import {Canvas as FabricCanvas} from 'fabric';
import type {PersistedHouseRecord} from '@/shared/types/construction-site.ts';
import {CANVAS_STYLE} from '@/shared/config.ts';
import {CANVAS_HEIGHT, CANVAS_WIDTH} from '@/shared/constants.ts';
import type {CanvasImageExportOptions} from '@/components/rac-editor/@canvas/ports/CanvasDocumentPort.ts';
import {
  createFabricCanvasDocumentPort,
  sanitizeCanvasDocumentForSafeExport,
} from '@/components/rac-editor/@canvas/ui/adapters/fabric-canvas-document-port.ts';

export interface HouseDrawingCanvasImageCapture {
  imageDataUrl: string;
  hasOmittedRasterSources: boolean;
}

const houseDrawingImageCache = new Map<string, Promise<HouseDrawingCanvasImageCapture>>();
const MAX_HOUSE_DRAWING_CACHE_ENTRIES = 24;

function fingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function getHouseDrawingImageCacheKey(house: PersistedHouseRecord, options?: CanvasImageExportOptions): string {
  return [
    house.id,
    house.version,
    house.updatedAt,
    house.drawingDocument.schemaVersion,
    house.drawingDocument.canvas.schemaVersion,
    fingerprint(JSON.stringify(house.drawingDocument.canvas)),
    fingerprint(JSON.stringify(house.drawingDocument.house ?? null)),
    options?.showPilotiLabelsOnTopView,
  ].join(':');
}

export function clearHouseDrawingCanvasImageCache(): void {
  houseDrawingImageCache.clear();
}

export async function renderHouseDrawingCanvasImageDataUrl(house: PersistedHouseRecord, options?: CanvasImageExportOptions): Promise<HouseDrawingCanvasImageCapture> {
  const cacheKey = getHouseDrawingImageCacheKey(house, options);
  const cached = houseDrawingImageCache.get(cacheKey);
  if (cached) return cached;

  const rendering = renderHouseDrawingCanvasImageDataUrlUncached(house, options).then(
    (capture) => {
      if (capture.hasOmittedRasterSources && houseDrawingImageCache.get(cacheKey) === rendering) {
        houseDrawingImageCache.delete(cacheKey);
      }
      return capture;
    },
    (error: unknown) => {
      if (houseDrawingImageCache.get(cacheKey) === rendering) {
        houseDrawingImageCache.delete(cacheKey);
      }
      throw error;
    },
  );
  if (houseDrawingImageCache.size >= MAX_HOUSE_DRAWING_CACHE_ENTRIES) {
    const oldestKey = houseDrawingImageCache.keys().next().value;
    if (oldestKey) houseDrawingImageCache.delete(oldestKey);
  }
  houseDrawingImageCache.set(cacheKey, rendering);
  return rendering;
}

async function renderHouseDrawingCanvasImageDataUrlUncached(house: PersistedHouseRecord, options?: CanvasImageExportOptions): Promise<HouseDrawingCanvasImageCapture> {
  const canvasElement = document.createElement('canvas');
  canvasElement.width = CANVAS_WIDTH;
  canvasElement.height = CANVAS_HEIGHT;
  canvasElement.style.position = 'fixed';
  canvasElement.style.left = '-10000px';
  canvasElement.style.top = '0';
  document.body.appendChild(canvasElement);

  const canvas = new FabricCanvas(canvasElement, {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    backgroundColor: CANVAS_STYLE.backgroundColor,
  });

  try {
    const port = createFabricCanvasDocumentPort(canvas);
    // A fonte persistida precisa ser examinada antes de o Fabric reidratá-la:
    // uma falha de carregamento pode remover o objeto do runtime sem deixar
    // vestígios na captura posterior.
    const sanitized = await sanitizeCanvasDocumentForSafeExport(house.drawingDocument.canvas);
    const loaded = await port.loadCanvasDocument(sanitized.document);
    if (!loaded) {
      throw new Error('Documento visual da casa inválido.');
    }
    if (house.drawingDocument.house) port.applyHouseDefinition?.(house.drawingDocument.house, house.fieldAnalysis?.status === 'prepared' ? house.fieldAnalysis.contraventamentos : undefined);

    if (house.houseType && Object.values(house.drawingDocument.house?.pilotis ?? {}).some((point) => point.isMaster) && !canvas.getObjects().some((object) => (object as {myType?: string}).myType === 'house')) {
      const group = createConfiguredHouseViewGroup({
        canvas, viewType: 'top', instanceId: 'prepared-rac-top', houseType: house.houseType,
        houseDefinition: house.drawingDocument.house.houseDefinition,
        frontSide: house.drawingDocument.house.sideMappings.right === 'front' ? 'right' : house.drawingDocument.house.preAssignedSides.front,
        pilotis: house.drawingDocument.house.pilotis, terrainType: house.terrainType,
      });
      refreshTopDoorMarkersInViews({houseType: house.houseType, sideMappings: house.drawingDocument.house.sideMappings, preAssignedSides: house.drawingDocument.house.preAssignedSides, topViews: [{instanceId: 'prepared-rac-top', group}]});
      applyFieldAnalysisContraventamentos(group, house.fieldAnalysis?.contraventamentos ?? []);
      if (house.houseType === 'resiliente18') {
        refreshAutoStairsInViews({
          houseType: house.houseType, sideMappings: house.drawingDocument.house.sideMappings,
          pilotis: house.drawingDocument.house.pilotis,
          topView: [{instanceId: 'prepared-rac-top', group}], elevationViews: [],
        });
      }
      group.set({left: CANVAS_WIDTH / 2, top: CANVAS_HEIGHT / 2});
      canvas.add(group);
      canvas.requestRenderAll();
    }

    const capture = port.exportSafeImageDataUrlWithStatus
      ? await port.exportSafeImageDataUrlWithStatus(options)
      : {imageDataUrl: port.exportSafeImageDataUrl
        ? await port.exportSafeImageDataUrl(options)
        : port.exportImageDataUrl(options), hasOmittedRasterSources: false};
    if (!capture.imageDataUrl) {
      throw new Error('Não foi possível capturar a imagem do canvas.');
    }

    return {
      imageDataUrl: capture.imageDataUrl,
      hasOmittedRasterSources: sanitized.hasOmittedRasterSources || capture.hasOmittedRasterSources,
    };
  } finally {
    await canvas.dispose();
    canvasElement.remove();
  }
}
