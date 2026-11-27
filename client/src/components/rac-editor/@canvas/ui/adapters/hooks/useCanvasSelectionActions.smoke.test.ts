import {describe, expect, it, vi} from 'vitest';
import {act, renderHook} from '@testing-library/react';
import {createElement, type ReactNode} from 'react';
import {useCanvasSelectionActions} from './useCanvasSelectionActions.ts';
import {PILOTI_STYLE, TERRAIN_STYLE} from '@/shared/config.ts';
import {createEditorPorts, type EditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {RacEditorStoreProvider} from '@/bootstrap/editor-context.tsx';
import {ActiveSelection, Circle, Group, Rect, type Canvas as FabricCanvas} from 'fabric';
import {toCanvasGroup, toCanvasObject} from '@/components/rac-editor/@canvas/lib/canvas.ts';

type MockCanvasObject = {
  type?: string;
  myType?: string;
  houseView?: string;
  fill?: string;
  stroke?: string;
  isGroundFill?: boolean;
  isGroundLine?: boolean;
  isNivelMarker?: boolean;
  isNivelLabel?: boolean;
  isTerrainRachao?: boolean;
  isTerrainSideGravel?: boolean;
  dirty?: boolean;
  set: (patch: Record<string, unknown>) => void;
  getObjects?: () => MockCanvasObject[];
  setCoords?: () => void;
};

function createCanvasObject(initial: Partial<MockCanvasObject>): MockCanvasObject {
  const state: MockCanvasObject = {
    ...initial,
    set(patch: Record<string, unknown>) {
      Object.assign(state, patch);
    },
  };

  return state;
}

function createWrapper(ports: EditorPorts) {
  return function wrapper({children}: { children: ReactNode }) {
    return createElement(RacEditorStoreProvider, {ports, children});
  };
}

function createSelectionTestPorts(): EditorPorts {
  return {
    ...createEditorPorts(),
    houseRuntimeSnapshotPort: {
      subscribe: () => () => undefined,
      getRuntimeSnapshot: () => null,
    },
  };
}

describe('useCanvasSelectionActions.ts', () => {
  it('protege o miolo do piloti ao selecionar e limpar a seleção da planta', () => {
    const body = toCanvasObject(new Rect({
      width: 200, height: 100, originX: 'center', originY: 'center',
    }));
    body.isHouseBody = true;
    const circle = toCanvasObject(new Circle({
      radius: 8, top: 50, originX: 'center', originY: 'center',
      strokeWidth: PILOTI_STYLE.strokeWidthTopView, strokeUniform: true,
    }));
    circle.isPilotiCircle = true;
    const marker = toCanvasObject(new Group([
      new Rect({width: 20, height: 10, strokeWidth: 1.5, originX: 'center', originY: 'center'}),
    ], {top: 50, originX: 'center', originY: 'center'}));
    marker.isTopDoorMarker = true;
    marker.doorMarkerSide = 'bottom';
    const stair = toCanvasObject(new Rect({
      width: 20, height: 10, left: 70, top: 60, originX: 'center', originY: 'center',
    }));
    stair.isAutoStairs = true;
    const group = toCanvasGroup(new Group([body, circle, marker, stair], {left: 30, top: 40, angle: 17}));
    group.myType = 'house';
    group.houseView = 'top';
    const initialBodyCenter = body.getCenterPoint();
    const initialStairCenter = stair.getCenterPoint();
    let active: Group | undefined = group;
    const handlers: Record<string, (() => void) | undefined> = {};
    const canvas = {
      getActiveObject: () => active,
      getObjects: () => [group],
      on: (event: string, handler: () => void) => {handlers[event] = handler;},
      off: vi.fn(),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    } as unknown as FabricCanvas;
    const {result} = renderHook(() => useCanvasSelectionActions(), {
      wrapper: createWrapper(createSelectionTestPorts()),
    });
    const unbind = result.current.bindSelectionActions({canvas, onSelectionChange: vi.fn(),
      clearPilotiSelection: vi.fn(), isAnyEditorOpen: () => false, isContraventamentoMode: () => false});

    const expectProtectedRadius = (strokeWidth: number, expectedGap: number) => {
      expect(circle.strokeWidth).toBe(strokeWidth);
      expect(marker.top - circle.top - marker.getObjects!()[0].height / 2).toBeCloseTo(expectedGap, 6);
      expect(marker.left).toBeCloseTo(circle.left, 6);
      expect(body.getCenterPoint().distanceFrom(initialBodyCenter)).toBeCloseTo(0, 6);
      expect(stair.getCenterPoint().distanceFrom(initialStairCenter)).toBeCloseTo(0, 6);
    };

    act(() => handlers['selection:created']?.());
    expectProtectedRadius(PILOTI_STYLE.selectedStrokeWidthTopView, 7.6);
    active = undefined;
    act(() => handlers['selection:cleared']?.());
    expectProtectedRadius(PILOTI_STYLE.strokeWidthTopView, 7);
    unbind();
  });

  it('oculta e bloqueia a rotação coletiva sem bloquear escala ou rotação individual', () => {
    const first = new Rect({width: 50, height: 50});
    const second = new Rect({width: 50, height: 50, left: 100});
    const selection = new ActiveSelection([first, second]);
    let active = selection as typeof selection | Rect;
    const handlers: Record<string, (() => void) | undefined> = {};
    const canvas = {
      getActiveObject: () => active,
      getObjects: () => [first, second],
      on: (event: string, handler: () => void) => {handlers[event] = handler;},
      off: vi.fn(),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    } as unknown as FabricCanvas;
    const {result} = renderHook(() => useCanvasSelectionActions(), {
      wrapper: createWrapper(createSelectionTestPorts()),
    });
    const unbind = result.current.bindSelectionActions({canvas, onSelectionChange: vi.fn(),
      clearPilotiSelection: vi.fn(), isAnyEditorOpen: () => false, isContraventamentoMode: () => false});
    act(() => handlers['selection:created']?.());
    expect(selection.lockRotation).toBe(true);
    expect(selection.isControlVisible('mtr')).toBe(false);
    expect(selection.isControlVisible('br')).toBe(true);
    expect(selection.lockScalingX).toBe(false);
    expect(selection.lockScalingY).toBe(false);
    expect(first.lockRotation).toBe(false);
    expect(second.lockRotation).toBe(false);
    active = first;
    act(() => handlers['selection:updated']?.());
    expect(first.lockRotation).toBe(false);
    expect(first.isControlVisible('mtr')).toBe(true);
    unbind();
  });

  it('mantém o binding estável quando o snapshot da casa muda', () => {
    let listener: (() => void) | null = null;
    let snapshot: ReturnType<EditorPorts['houseRuntimeSnapshotPort']['getRuntimeSnapshot']> = null;
    const ports = {
      ...createSelectionTestPorts(),
      houseRuntimeSnapshotPort: {
        subscribe: (nextListener: () => void) => {
          listener = nextListener;
          return () => {
            listener = null;
          };
        },
        getRuntimeSnapshot: () => snapshot,
      },
    };

    const {result} = renderHook(
      () => useCanvasSelectionActions(),
      {wrapper: createWrapper(ports)},
    );

    const initialBinding = result.current.bindSelectionActions;

    act(() => {
      snapshot = {
        id: 'house_test',
        houseType: 'tipo6',
        pilotis: {},
        terrainType: 1,
        views: {top: [], front: [], back: [], side1: [], side2: []},
        sideMappings: {top: null, bottom: null, left: null, right: null},
        preAssignedSides: {},
      };
      listener?.();
    });

    expect(result.current.bindSelectionActions).toBe(initialBinding);
  });

  it('highlights terrain when an elevation house group is selected', () => {
    const groundFill = createCanvasObject({
      isGroundFill: true,
      isTerrainRachao: false,
      isTerrainSideGravel: false,
    });
    const groundLine = createCanvasObject({isGroundLine: true});
    const nivelMarker = createCanvasObject({isNivelMarker: true});
    const nivelLabel = createCanvasObject({isNivelLabel: true});

    const selectedHouseGroup = createCanvasObject({
      type: 'group',
      myType: 'house',
      houseView: 'front',
      getObjects: () => [groundFill, groundLine, nivelMarker, nivelLabel],
      setCoords: () => undefined,
    });

    const handlers: Record<string, (() => void) | undefined> = {};
    const onSelectionChange = vi.fn();
    const clearPilotiSelection = vi.fn();

    const canvas = {
      getObjects: () => [selectedHouseGroup],
      on: (event: string, handler: () => void) => {
        handlers[event] = handler;
      },
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const {result} = renderHook(
      () => useCanvasSelectionActions(),
      {wrapper: createWrapper(createSelectionTestPorts())},
    );
    result.current.bindSelectionActions({
      canvas: canvas as any,
      onSelectionChange,
      clearPilotiSelection,
      isAnyEditorOpen: () => false,
      isContraventamentoMode: () => false,
    });

    act(() => {
      handlers['selection:created']?.();
    });

    expect(groundFill.fill).toBe(TERRAIN_STYLE.selectedFillColor);
    expect(groundLine.stroke).toBe(TERRAIN_STYLE.selectedStrokeColor);
    expect(nivelMarker.stroke).toBe(TERRAIN_STYLE.selectedStrokeColor);
    expect(nivelLabel.fill).toBe(TERRAIN_STYLE.selectedStrokeColor);
    expect(clearPilotiSelection).toHaveBeenCalled();
    expect(onSelectionChange).toHaveBeenCalled();
  });
});


