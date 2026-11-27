import {describe, expect, it, vi} from 'vitest';
import {
  calculateRenderedDoorGeometryForTopMarker,
  calculateTopDoorMarkerBodySize,
  calculateTopDoorPlacement,
  createTopDoorMarkerVisualPatch,
  refreshTopDoorMarkersInViews,
  resolveTopDoorMarkerSide,
  resolveTopDoorSourceViewType,
} from './house-top-view-door-marker.ts';
import {toCanvasGroup} from '@/components/rac-editor/@canvas/lib';
import {offsetTopDoorMarkerFromPilotis} from '@/shared/lib/house-door-geometry.ts';

describe('house-top-view-door-marker.ts', () => {
  it.each([
    {direction: 'top', x: 0, y: 7.5, width: 40, height: 10, expected: {x: 0, y: -5}},
    {direction: 'bottom', x: 0, y: -7.5, width: 40, height: 10, expected: {x: 0, y: 5}},
    {direction: 'left', x: 7.5, y: 0, width: 10, height: 40, expected: {x: -5, y: 0}},
    {direction: 'right', x: -7.5, y: 0, width: 10, height: 40, expected: {x: 5, y: 0}},
  ] as const)('encosta a borda interna do marcador na fachada $direction mesmo sobre a borda do anel', ({direction, x, y, width, height, expected}) => {
    expect(offsetTopDoorMarkerFromPilotis({x: 0, y: 0, width, height, direction}, [{x, y, radius: 8}])).toEqual(expected);
  });

  it('preserva a folga do piloti quando a escada não ocupa o mesmo vão', () => {
    const marker = {x: 0, y: 0, width: 40, height: 10, direction: 'bottom'} as const;
    expect(offsetTopDoorMarkerFromPilotis(marker, [])).toEqual({x: 0, y: 5});
    expect(offsetTopDoorMarkerFromPilotis(marker, [{x: 0, y: -10, radius: 24}])).toEqual({x: 0, y: 17});
    const neighboringStairs = [{x: 50, y: 20, width: 40, height: 30}];
    expect(offsetTopDoorMarkerFromPilotis(marker, [{x: 0, y: -10, radius: 24}], neighboringStairs)).toEqual({x: 0, y: 17});
  });

  it.each([
    {direction: 'top', width: 40, height: 10, circle: {x: 0, y: 6}, stair: {x: 0, y: -20, width: 40, height: 30}, expected: {x: 0, y: -5}},
    {direction: 'bottom', width: 40, height: 10, circle: {x: 0, y: -6}, stair: {x: 0, y: 20, width: 40, height: 30}, expected: {x: 0, y: 5}},
    {direction: 'left', width: 10, height: 40, circle: {x: 6, y: 0}, stair: {x: -20, y: 0, width: 30, height: 40}, expected: {x: -5, y: 0}},
    {direction: 'right', width: 10, height: 40, circle: {x: -6, y: 0}, stair: {x: 20, y: 0, width: 30, height: 40}, expected: {x: 5, y: 0}},
  ] as const)('mantém a borda na fachada $direction quando o piloti coincide com o acesso à escada',
    ({direction, width, height, circle, stair, expected}) => {
      const marker = {x: 0, y: 0, width, height, direction};
      expect(offsetTopDoorMarkerFromPilotis(marker, [{...circle, radius: 8}], [stair])).toEqual(expected);
      expect(offsetTopDoorMarkerFromPilotis(marker, [], [stair])).toEqual(expected);
    });

  it('faz o centro do traço interno do marcador coincidir com a fachada', () => {
    const marker = {x: 0, y: 0, width: 41.5, height: 11.5, direction: 'bottom', edgeStroke: 1.5} as const;
    expect(offsetTopDoorMarkerFromPilotis(marker, [{x: 0, y: -13.125, radius: 15.125}]))
      .toEqual({x: 0, y: 5});
  });

  it('resolves source view type from house type', () => {
    expect(resolveTopDoorSourceViewType({houseType: 'tipo6'})).toBe('front');
    expect(resolveTopDoorSourceViewType({houseType: 'tipo3'})).toBe('side2');
    expect(resolveTopDoorSourceViewType({houseType: null})).toBeNull();
  });

  it('resolves marker side using current side assignments', () => {
    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo6',
        sideMappings: {top: 'front', bottom: null, left: null, right: null},
      }),
    ).toBe('top');
    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo6',
        sideMappings: {top: null, bottom: 'front', left: null, right: null},
      }),
    ).toBe('bottom');

    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo3',
        sideMappings: {top: null, bottom: null, left: null, right: 'side2'},
      }),
    ).toBe('right');
    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo3',
        sideMappings: {top: null, bottom: null, left: 'side2', right: null},
      }),
    ).toBe('left');
  });

  it('resolves door marker side for the photographed tipo 3 and tipo 6 orientations', () => {
    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo3',
        sideMappings: {top: 'back', bottom: 'back', left: 'side1', right: 'side2'},
      }),
    ).toBe('right');

    expect(
      resolveTopDoorMarkerSide({
        houseType: 'tipo6',
        sideMappings: {top: 'front', bottom: 'back', left: 'side1', right: 'side1'},
      }),
    ).toBe('top');
  });

  it('usa o lado configurado antes de existir a vista elevada e prioriza a vista quando inserida', () => {
    expect(resolveTopDoorMarkerSide({
      houseType: 'tipo6',
      sideMappings: {top: null, bottom: null, left: null, right: null},
      preAssignedSides: {front: 'bottom'},
    })).toBe('bottom');

    expect(resolveTopDoorMarkerSide({
      houseType: 'tipo3',
      sideMappings: {top: null, bottom: null, left: null, right: null},
      preAssignedSides: {side2: 'left'},
    })).toBe('left');

    expect(resolveTopDoorMarkerSide({
      houseType: 'tipo6',
      sideMappings: {top: 'front', bottom: null, left: null, right: null},
      preAssignedSides: {front: 'bottom'},
    })).toBe('top');
  });

  it('calculates marker coordinates for all sides and clamps door center', () => {
    expect(
      calculateTopDoorPlacement({
        doorMarkerSide: 'top',
        doorX: 30,
        doorWidth: 20,
        bodyWidth: 200,
        bodyHeight: 100,
      }),
    ).toEqual({doorMarkerSide: 'top', targetLeft: 60, targetTop: -50});

    expect(
      calculateTopDoorPlacement({
        doorMarkerSide: 'bottom',
        doorX: 30,
        doorWidth: 20,
        bodyWidth: 200,
        bodyHeight: 100,
      }),
    ).toEqual({doorMarkerSide: 'bottom', targetLeft: -60, targetTop: 50});

    expect(
      calculateTopDoorPlacement({
        doorMarkerSide: 'left',
        doorX: -999,
        doorWidth: 20,
        bodyWidth: 200,
        bodyHeight: 100,
      }),
    ).toEqual({doorMarkerSide: 'left', targetLeft: -100, targetTop: -50});

    expect(
      calculateTopDoorPlacement({
        doorMarkerSide: 'right',
        doorX: 999,
        doorWidth: 20,
        bodyWidth: 200,
        bodyHeight: 100,
      }),
    ).toEqual({doorMarkerSide: 'right', targetLeft: 100, targetTop: -50});
  });

  it('centraliza o marcador na borda sem alterar a posição longitudinal', () => {
    expect(calculateTopDoorPlacement({
      doorMarkerSide: 'bottom', doorX: 195, doorWidth: 40,
      bodyWidth: 305, bodyHeight: 150,
    })).toEqual({doorMarkerSide: 'bottom', targetLeft: 62.5, targetTop: 75});

    expect(calculateTopDoorPlacement({
      doorMarkerSide: 'right', doorX: 87.5, doorWidth: 40,
      bodyWidth: 305, bodyHeight: 150,
    })).toEqual({doorMarkerSide: 'right', targetLeft: 152.5, targetTop: -32.5});

    expect(calculateTopDoorPlacement({
      doorMarkerSide: 'left', doorX: 87.5, doorWidth: 40,
      bodyWidth: 305, bodyHeight: 150,
    })).toEqual({doorMarkerSide: 'left', targetLeft: -152.5, targetTop: 32.5});
  });

  it('returns null placement when marker side is unknown', () => {
    expect(
      calculateTopDoorPlacement({
        doorMarkerSide: null,
        doorX: 10,
        doorWidth: 10,
        bodyWidth: 200,
        bodyHeight: 100,
      }),
    ).toEqual({doorMarkerSide: null});
  });

  it('calculates rendered door geometry for front/back and side axes', () => {
    expect(
      calculateRenderedDoorGeometryForTopMarker({
        doorMarkerSide: 'top',
        bodyWidth: 305,
        bodyHeight: 150,
      }),
    ).toEqual({
      doorX: 195,
      doorWidth: 40,
    });

    expect(
      calculateRenderedDoorGeometryForTopMarker({
        doorMarkerSide: 'left',
        bodyWidth: 305,
        bodyHeight: 150,
      }),
    ).toEqual({
      doorX: 87.5,
      doorWidth: 40,
    });
  });

  it('creates visual patch for active and inactive marker sides', () => {
    expect(
      createTopDoorMarkerVisualPatch({
        doorMarkerSide: 'top',
        markerCandidateSide: 'top',
        targetLeft: 10,
        targetTop: 20,
      }),
    ).toEqual({
      visible: true,
      left: 10,
      top: 20,
    });

    expect(
      createTopDoorMarkerVisualPatch({
        doorMarkerSide: 'top',
        markerCandidateSide: 'bottom',
        targetLeft: 10,
        targetTop: 20,
      }),
    ).toEqual({
      visible: false,
    });
  });

  it('calculates effective body size using scale and clamps to minimum', () => {
    expect(
      calculateTopDoorMarkerBodySize({
        width: 366,
        height: 132,
        scaleX: 0.5,
        scaleY: 2,
      }),
    ).toEqual({
      bodyWidth: 183,
      bodyHeight: 264,
    });

    expect(
      calculateTopDoorMarkerBodySize({
        width: 0,
        height: 0,
      }),
    ).toEqual({
      bodyWidth: 1,
      bodyHeight: 1,
    });
  });

  it('refreshes top-door markers in top views using resolved side mapping', () => {
    const topMarker = {
      isTopDoorMarker: true,
      doorMarkerSide: 'top',
      set: vi.fn(function (patch) {
        Object.assign(this, patch);
      }),
      setCoords: vi.fn(),
      visible: true,
      dirty: false,
    };
    const bottomMarker = {
      isTopDoorMarker: true,
      doorMarkerSide: 'bottom',
      set: vi.fn(function (patch) {
        Object.assign(this, patch);
      }),
      setCoords: vi.fn(),
      visible: false,
      dirty: false,
    };
    const houseBody = {
      isHouseBody: true,
      width: 366,
      height: 132,
      scaleX: 1,
      scaleY: 1,
    };

    const group = {
      getObjects: () => [houseBody, topMarker, bottomMarker],
      setCoords: vi.fn(),
      dirty: false,
    };

    const changed = refreshTopDoorMarkersInViews({
      houseType: 'tipo6',
      sideMappings: {top: 'front', bottom: null, left: null, right: null},
      topViews: [{group: toCanvasGroup(group), instanceId: 'top_1'}],
    });

    expect(changed).toBe(true);
    expect(topMarker.visible).toBe(true);
    expect(bottomMarker.visible).toBe(false);
    expect(group.setCoords).toHaveBeenCalledTimes(1);
  });

  it('preserva a posição longitudinal no refresh passivo e centraliza na borda', () => {
    const topMarker = {
      isTopDoorMarker: true,
      doorMarkerSide: 'top',
      left: 17,
      top: -91,
      set(patch: Record<string, unknown>) {
        Object.assign(this, patch);
      },
      setCoords: vi.fn(),
      visible: true,
      dirty: false,
    };
    const houseBody = {
      isHouseBody: true,
      width: 366,
      height: 132,
      scaleX: 1,
      scaleY: 1,
    };
    const group = {
      getObjects: () => [houseBody, topMarker],
      setCoords: vi.fn(),
    };
    const baseParams = {
      houseType: 'tipo6' as const,
      sideMappings: {top: 'front' as const, bottom: null, left: null, right: null},
      topViews: [{group: toCanvasGroup(group), instanceId: 'top_legacy'}],
    };

    refreshTopDoorMarkersInViews({...baseParams, reposition: false});
    expect(topMarker.left).toBe(17);
    expect(topMarker.top).toBe(-66);

    refreshTopDoorMarkersInViews({...baseParams, reposition: true});
    expect(topMarker.left).not.toBe(17);
    expect(topMarker.top).not.toBe(-91);
  });
});
