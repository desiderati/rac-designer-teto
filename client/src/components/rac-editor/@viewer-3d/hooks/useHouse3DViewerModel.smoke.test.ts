import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {House3DProjection} from '@/components/rac-editor/ports/House3DProjectionPort.ts';
import {createHouse3DProjectionFromDocument} from '@/components/rac-editor/@viewer-3d/lib/projection-from-document.ts';
import {createHouse3DProjectionFromCanvasHouse} from '@/components/rac-editor/@canvas/lib/house-3d-projection.ts';
import type {HouseDrawingDocument} from '@/shared/types/house-drawing-document.ts';
import {buildHouse3DViewerModel, useHouse3DViewerModel} from './useHouse3DViewerModel.ts';

const source = vi.hoisted(() => ({
  version: 0,
  port: {getProjection: vi.fn<() => House3DProjection | null>()},
}));

vi.mock('@/bootstrap/editor-bootstrap.ts', () => ({
  useEditorPorts: () => ({house3DProjectionPort: source.port}),
}));
vi.mock('@/components/rac-editor/lib/house-store.ts', () => ({
  useHouseStoreVersion: () => source.version,
}));

function projection(height = 1.5): House3DProjection {
  return {
    houseType: 'tipo6', hasHouseViews: false,
    pilotis: {piloti_0_0: {height, nivel: .4, isMaster: true}},
    sideMappings: {top: null, bottom: null, left: null, right: null},
    topView: null, elevationViews: [],
  };
}

describe('useHouse3DViewerModel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    source.version = 0;
    source.port.getProjection.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('relê os pilotis quando a revisão da casa muda com a mesma porta', () => {
    source.port.getProjection.mockReturnValue(projection());
    const {result, rerender} = renderHook(() => useHouse3DViewerModel());
    expect(result.current.pilotis.piloti_0_0.height).toBe(1.5);

    source.port.getProjection.mockReturnValue(projection(2));
    source.version += 1;
    rerender();

    expect(result.current.pilotis.piloti_0_0.height).toBe(2);
  });

  it('preserva a geometria configurada e a orientação ao reabrir o 3D de uma Resiliente salva', () => {
    const document = {
      house: {
        id: 'resilient_1',
        houseType: 'resiliente18',
        houseDefinition: {
          model: 'resiliente18', bathroomDock: 'right', windows: ['front-2', 'left-4', 'rear-1'],
        },
        pilotis: {bathroom_1: {height: 1.2, nivel: 0.32, isMaster: false}},
        sideMappings: {top: null, bottom: null, left: null, right: null},
        preAssignedSides: {front: 'right'},
        views: {top: [{instanceId: 'top_resilient', group: {}}], front: [], back: [], side1: [], side2: []},
      },
      canvas: {objects: [{kind: 'house', metadata: {houseInstanceId: 'top_resilient'}}]},
    } as unknown as HouseDrawingDocument;

    const runtimeHouse = document.house as unknown as Parameters<typeof createHouse3DProjectionFromCanvasHouse>[0];
    const live = buildHouse3DViewerModel(createHouse3DProjectionFromCanvasHouse(runtimeHouse));
    const saved = buildHouse3DViewerModel(createHouse3DProjectionFromDocument(document));
    expect(saved).toEqual(live);
    expect(saved).toMatchObject({
      canRenderHouse: true,
      houseDefinition: document.house.houseDefinition,
      resilientMirrored: true,
      resilientDoorFace: 'right',
      resilientFraming: {center: [0, -15.25]},
      stairs: {face: 'right', stepCount: 3},
    });
  });

  it('usa a porta traseira configurada também na projeção de um documento salvo e girado', () => {
    const document = {
      house: {
        id: 'resilient_2',
        houseType: 'resiliente18',
        houseDefinition: {
          model: 'resiliente18', bathroomDock: 'left', doorPanel: 'rear-2', windows: ['front-2', 'right-4', 'rear-1'],
        },
        pilotis: {},
        sideMappings: {top: null, bottom: null, left: null, right: null},
        preAssignedSides: {front: 'right'},
        views: {top: [{instanceId: 'top_resilient'}], front: [], back: [], side1: [], side2: []},
      },
      canvas: {objects: []},
    } as unknown as HouseDrawingDocument;

    const saved = buildHouse3DViewerModel(createHouse3DProjectionFromDocument(document));
    expect(saved).toMatchObject({
      canRenderHouse: true,
      resilientMirrored: true,
      resilientDoorFace: 'left',
      resilientFraming: {entrance: [-76.25, -22.25]},
      stairs: {face: 'left', stepCount: 3},
    });
  });

  it('aguarda a projeção e encerra as tentativas assim que ela fica disponível', () => {
    source.port.getProjection.mockReturnValueOnce(null).mockReturnValue(projection());
    const {result} = renderHook(() => useHouse3DViewerModel({retryProjection: true}));
    expect(result.current.isProjectionLoading).toBe(true);

    act(() => vi.advanceTimersByTime(0));

    expect(result.current.isProjectionLoading).toBe(false);
    expect(result.current.pilotis.piloti_0_0.height).toBe(1.5);
    const reads = source.port.getProjection.mock.calls.length;
    act(() => vi.advanceTimersByTime(4000));
    expect(source.port.getProjection).toHaveBeenCalledTimes(reads);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancela as tentativas ao desmontar o visualizador', () => {
    source.port.getProjection.mockReturnValue(null);
    const {unmount} = renderHook(() => useHouse3DViewerModel({retryProjection: true}));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    act(() => vi.advanceTimersByTime(4000));
    expect(source.port.getProjection).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('não inicia tentativas quando o chamador não as solicita', () => {
    source.port.getProjection.mockReturnValue(null);
    const {result} = renderHook(() => useHouse3DViewerModel());
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.isProjectionLoading).toBe(false);
    expect(source.port.getProjection).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
