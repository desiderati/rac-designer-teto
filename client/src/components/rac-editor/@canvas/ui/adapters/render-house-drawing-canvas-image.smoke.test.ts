import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
import {type CanvasGroup, getCanvasGroupObjects} from '../../lib/canvas.ts';
import type {PersistedHouseRecord} from '@/shared/types/construction-site.ts';

const mocks = vi.hoisted(() => ({
  createPort: vi.fn(),
  sanitize: vi.fn(),
  FabricCanvas: vi.fn(),
}));

vi.mock('fabric', async (importOriginal) => ({
  ...(await importOriginal()),
  Canvas: mocks.FabricCanvas,
}));
vi.mock('./fabric-canvas-document-port.ts', () => ({
  createFabricCanvasDocumentPort: mocks.createPort,
  sanitizeCanvasDocumentForSafeExport: mocks.sanitize,
}));

import {
  clearHouseDrawingCanvasImageCache,
  renderHouseDrawingCanvasImageDataUrl,
} from './render-house-drawing-canvas-image.ts';

const house = {
  id: 'house-1',
  version: 1,
  updatedAt: '2026-10-15T00:00:00.000Z',
  drawingDocument: {schemaVersion: 1, canvas: {schemaVersion: 1, objects: []}},
} as PersistedHouseRecord;

function deferred<T>() {
  let resolve!: (value: T) => void;
  return {promise: new Promise<T>((done) => {resolve = done;}), resolve};
}

describe('render-house-drawing-canvas-image.ts', () => {
  beforeEach(() => {
    clearHouseDrawingCanvasImageCache();
    mocks.createPort.mockReset();
    mocks.sanitize.mockReset().mockResolvedValue({document: house.drawingDocument.canvas, hasOmittedRasterSources: false});
    mocks.FabricCanvas.mockReset().mockImplementation(() => ({dispose: vi.fn().mockResolvedValue(undefined)}));
  });

  afterEach(() => {
    clearHouseDrawingCanvasImageCache();
    document.querySelectorAll('canvas').forEach((canvas) => canvas.remove());
  });

  it('deduplica em voo e tenta novamente após captura com fontes omitidas', async () => {
    const firstCapture = deferred<{imageDataUrl: string; hasOmittedRasterSources: boolean}>();
    const exportCapture = vi.fn()
      .mockReturnValueOnce(firstCapture.promise)
      .mockResolvedValueOnce({imageDataUrl: 'data:image/png;base64,complete', hasOmittedRasterSources: false});
    mocks.createPort.mockImplementation(() => ({
      loadCanvasDocument: vi.fn().mockResolvedValue(true),
      exportSafeImageDataUrlWithStatus: exportCapture,
    }));

    const first = renderHouseDrawingCanvasImageDataUrl(house);
    const concurrent = renderHouseDrawingCanvasImageDataUrl(house);
    await vi.waitFor(() => expect(exportCapture).toHaveBeenCalledOnce());
    firstCapture.resolve({imageDataUrl: 'data:image/png;base64,partial', hasOmittedRasterSources: true});
    expect(await first).toEqual({imageDataUrl: 'data:image/png;base64,partial', hasOmittedRasterSources: true});
    expect(await concurrent).toEqual(await first);
    expect(mocks.FabricCanvas).toHaveBeenCalledTimes(1);

    expect(await renderHouseDrawingCanvasImageDataUrl(house)).toEqual({
      imageDataUrl: 'data:image/png;base64,complete', hasOmittedRasterSources: false,
    });
    expect(mocks.FabricCanvas).toHaveBeenCalledTimes(2);
    expect(await renderHouseDrawingCanvasImageDataUrl(house)).toEqual({
      imageDataUrl: 'data:image/png;base64,complete', hasOmittedRasterSources: false,
    });
    expect(mocks.FabricCanvas).toHaveBeenCalledTimes(2);
  });

  it('usa capturas distintas para o mesmo desenho com e sem IDs dos pilotis', async () => {
    const exportCapture = vi.fn(async ({showPilotiLabelsOnTopView}: {showPilotiLabelsOnTopView?: boolean}) => ({
      imageDataUrl: showPilotiLabelsOnTopView ? 'data:image/png;base64,with-id' : 'data:image/png;base64,without-id',
      hasOmittedRasterSources: false,
    }));
    mocks.createPort.mockReturnValue({
      loadCanvasDocument: vi.fn().mockResolvedValue(true), exportSafeImageDataUrlWithStatus: exportCapture,
    });
    const shown = await renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView: true});
    const hidden = await renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView: false});
    expect(shown.imageDataUrl).not.toBe(hidden.imageDataUrl);
    expect(await renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView: false})).toBe(hidden);
    expect(exportCapture).toHaveBeenCalledTimes(2);
  });

  it('não deixa a captura antiga apagar nova promessa após limpeza do cache', async () => {
    const oldCapture = deferred<{imageDataUrl: string; hasOmittedRasterSources: boolean}>();
    const newCapture = deferred<{imageDataUrl: string; hasOmittedRasterSources: boolean}>();
    const exportCapture = vi.fn().mockReturnValueOnce(oldCapture.promise).mockReturnValueOnce(newCapture.promise);
    mocks.createPort.mockImplementation(() => ({
      loadCanvasDocument: vi.fn().mockResolvedValue(true),
      exportSafeImageDataUrlWithStatus: exportCapture,
    }));

    const oldRendering = renderHouseDrawingCanvasImageDataUrl(house);
    await vi.waitFor(() => expect(exportCapture).toHaveBeenCalledTimes(1));
    clearHouseDrawingCanvasImageCache();
    const newRendering = renderHouseDrawingCanvasImageDataUrl(house);
    await vi.waitFor(() => expect(exportCapture).toHaveBeenCalledTimes(2));
    oldCapture.resolve({imageDataUrl: 'data:image/png;base64,partial', hasOmittedRasterSources: true});
    await oldRendering;
    expect(mocks.FabricCanvas).toHaveBeenCalledTimes(2);
    const reused = renderHouseDrawingCanvasImageDataUrl(house);
    newCapture.resolve({imageDataUrl: 'data:image/png;base64,new', hasOmittedRasterSources: false});
    expect(await reused).toEqual(await newRendering);
    expect(mocks.FabricCanvas).toHaveBeenCalledTimes(2);
  });
  it('reconstrói a planta preparada da Resiliente com banheiro para o PDF 2D', async () => {
    const added: CanvasGroup[] = [];
    mocks.FabricCanvas.mockImplementation(() => ({
      getWidth: () => 1200, getHeight: () => 800, getObjects: () => added,
      add: (group: CanvasGroup) => { added.push(group); },
      requestRenderAll: vi.fn(), dispose: vi.fn().mockResolvedValue(undefined),
    }));
    const pilotis = Object.fromEntries(getResilientGeometry(DEFAULT_RESILIENT_DEFINITION).supports.map(({id}, index) =>
      [id, {...DEFAULT_HOUSE_PILOTI, isMaster: index === 0}]));
    const exportCapture = vi.fn().mockResolvedValue({imageDataUrl: 'data:image/png;base64,resiliente', hasOmittedRasterSources: false});
    mocks.createPort.mockImplementation(() => ({
      loadCanvasDocument: vi.fn().mockResolvedValue(true), exportSafeImageDataUrlWithStatus: exportCapture,
    }));
    const resilient: PersistedHouseRecord = {
      ...house, id: 'resilient-prepared', houseType: 'resiliente18', terrainType: 1,
      drawingDocument: {...house.drawingDocument, house: {
        id: 'resilient-prepared', houseType: 'resiliente18', houseDefinition: {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'left-1'},
        terrainType: 1, pilotis, preAssignedSides: {front: 'right'},
        sideMappings: {top: null, bottom: null, left: null, right: null},
        views: {top: [], front: [], back: [], side1: [], side2: []},
      }},
    };

    expect(await renderHouseDrawingCanvasImageDataUrl(resilient)).toEqual({
      imageDataUrl: 'data:image/png;base64,resiliente', hasOmittedRasterSources: false,
    });
    expect(exportCapture).toHaveBeenCalledOnce();
    expect(added).toHaveLength(1);
    const objects = getCanvasGroupObjects(added[0]);
    expect(objects.find(({isResilientBathroomFootprint}) => isResilientBathroomFootprint)?.fill)
      .toBe(HOUSE_2D_STYLE.bathroomElevationBackgroundColor);
    const circles = objects.filter((object) => object.isPilotiCircle);
    expect(circles).toHaveLength(16);
    expect(circles.map(({pilotiId}) => pilotiId)).toEqual(expect.arrayContaining([...BATHROOM_PILOTI_IDS]));
    const body = objects.find((object) => object.isHouseBody)!;
    const door = objects.find((object) => object.isTopDoorMarker)!;
    const stair = objects.find((object) => object.isAutoStairs)!;
    const facade = body.getRelativeCenterPoint().y + body.height / 2;
    const markerHalf = door.getObjects!()[0].height / 2;
    expect(door.doorMarkerSide).toBe('bottom');
    expect(door.top - markerHalf).toBeCloseTo(facade);
    expect(stair.left).toBeCloseTo(door.left);
    expect(stair.top - stair.getObjects!()[0].height / 2).toBeCloseTo(facade + markerHalf);
    expect(objects.indexOf(stair)).toBeLessThan(objects.indexOf(door));
    const doorBounds = door.getBoundingRect();
    const steps = stair.getObjects!().slice(1);
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      expect(step.getBoundingRect().top).toBeGreaterThan(doorBounds.top + doorBounds.height);
    }
  });

});
