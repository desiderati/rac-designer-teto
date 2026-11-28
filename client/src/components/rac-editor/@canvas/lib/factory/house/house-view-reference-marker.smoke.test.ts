import {describe, expect, it, vi} from 'vitest';

vi.mock('fabric', () => {
  class FabricObject {
    type?: string;

    constructor(props: Record<string, unknown> = {}) {
      Object.assign(this, props);
    }

    set(patch: Record<string, unknown>) {
      Object.assign(this, patch);
    }

    toObject() {
      return {...this};
    }
  }

  class Group extends FabricObject {
    private objects: FabricObject[];

    constructor(objects: FabricObject[], props: Record<string, unknown> = {}) {
      super({...props, type: 'group'});
      this.objects = objects;
    }

    getObjects() {
      return this.objects;
    }

    add(...objects: FabricObject[]) {
      this.objects.push(...objects);
    }

    remove(...objects: FabricObject[]) {
      this.objects = this.objects.filter((object) => !objects.includes(object));
    }
  }

  class Text extends FabricObject {
    constructor(text: string, props: Record<string, unknown> = {}) {
      super({...props, text});
    }
  }

  class Rect extends FabricObject {}

  class Triangle extends FabricObject {}

  return {FabricObject, Group, Rect, Text, Triangle};
});

import {
  collectHouseViewReferenceEntries,
  createHouseElevationReferenceLabel,
  createHousePlanReferenceMarker,
  refreshHouseViewReferenceMarkersInViews,
} from './house-view-reference-marker.ts';
import {toCanvasGroup} from '@/components/rac-editor/@canvas/lib';
import type {CanvasObject} from '@/components/rac-editor/@canvas/lib/canvas.ts';

function createMockGroup(objects: any[] = []) {
  const group = {
    _objects: objects,
    getCanvasObjects() {
      return this._objects;
    },
    getObjects() {
      return this._objects;
    },
    setCoords: vi.fn(),
    _clearCache: vi.fn(),
    _calcBounds: vi.fn(),
    dirty: false,
  };

  return toCanvasGroup(group);
}

describe('house-view-reference-marker.ts', () => {
  it('numera referencias pela ordem temporal das vistas elevadas', () => {
    const frontGroup = createMockGroup();
    const backGroup = createMockGroup();

    expect(
      collectHouseViewReferenceEntries({
        houseType: 'tipo6',
        elevationViews: {
          front: [{instanceId: 'front_200', side: 'bottom', group: frontGroup}],
          back: [{instanceId: 'back_100', side: 'top', group: backGroup}],
          side1: [],
          side2: [],
        },
      }).map((entry) => ({
        label: entry.label,
        sequence: entry.sequence,
        side: entry.side,
      })),
    ).toEqual([
      {label: 'Posterior', sequence: 1, side: 'top'},
      {label: 'Frontal', sequence: 2, side: 'bottom'},
    ]);
  });

  it('cria label de elevacao serializavel sem triangulo', () => {
    const marker = createHouseElevationReferenceLabel({
      label: 'Frontal',
      left: 10,
      sequence: 1,
      top: 20,
      scale: 0.5,
    }) as CanvasObject & {fontSize?: number};

    expect(marker.type).toBeUndefined();
    expect(marker.text).toBe('Frontal');
    expect(marker.originY).toBe('bottom');
    expect(marker.fontSize).toBe(14);
    expect(marker.myType).toBe('houseViewReferenceMarker');
    expect(marker.isHouseViewReferenceMarker).toBe(true);
    expect(marker.houseViewReferenceMarkerCode).toBe('1');
    expect(marker.houseViewReferenceMarkerLabel).toBe('Frontal');
    expect(marker.selectable).toBe(false);
    expect(marker.evented).toBe(false);
  });

  it('mantem numero e label paralelos a base do triangulo em cada lado da planta', () => {
    const createMarkerObjects = (side: 'top' | 'bottom' | 'left' | 'right') => {
      const marker = createHousePlanReferenceMarker({
        label: 'Frontal',
        left: 10,
        sequence: 1,
        side,
        top: 20,
        scale: 1,
      }) as any;
      const [, triangle, labelText] = marker.getObjects();
      return {marker, triangle, labelText};
    };

    const top = createMarkerObjects('top');
    const bottom = createMarkerObjects('bottom');
    const left = createMarkerObjects('left');
    const right = createMarkerObjects('right');

    expect(bottom.marker.myType).toBe('houseViewReferenceMarker');
    expect(bottom.marker.houseViewReferenceMarkerCode).toBe('1');
    expect(bottom.marker.houseViewReferenceMarkerLabel).toBe('Frontal');
    expect(bottom.marker.houseViewReferenceMarkerSide).toBe('bottom');
    expect(bottom.marker.getObjects().some((object: any) => object.text === '1')).toBe(false);
    expect(bottom.labelText.fontSize).toBe(10.5);
    expect(bottom.labelText.fill).toBe('#9ca3af');

    expect(top.triangle.angle).toBe(180);
    expect(top.labelText.angle).toBe(0);
    expect(top.labelText.top).toBeLessThan(-top.triangle.height / 2);

    expect(bottom.triangle.angle).toBe(0);
    expect(bottom.labelText.angle).toBe(0);
    expect(bottom.labelText.top).toBeGreaterThan(bottom.triangle.height / 2);

    expect(left.triangle.angle).toBe(90);
    expect(left.labelText.angle).toBe(90);
    expect(left.labelText.left).toBeLessThan(-left.triangle.height / 2);

    expect(right.triangle.angle).toBe(-90);
    expect(right.labelText.angle).toBe(90);
    expect(right.labelText.left).toBeGreaterThan(right.triangle.height / 2);
  });

  it('sincroniza triangulos na planta e labels simples proporcionais nas vistas elevadas', () => {
    const topGroup = createMockGroup([
      {isHouseBody: true, width: 366, height: 132, scaleX: 1, scaleY: 1},
      {isHouseViewReferenceMarker: true},
    ]);
    const frontElevationGroup = createMockGroup([
      {left: 0, top: 0, width: 366, height: 160},
    ]);
    const sideElevationGroup = createMockGroup([
      {left: 0, top: 0, width: 150, height: 160},
    ]);

    const changed = refreshHouseViewReferenceMarkersInViews({
      houseType: 'tipo6',
      topViews: [{instanceId: 'top_1', group: topGroup}],
      elevationViews: {
        front: [{instanceId: 'front_1', side: 'bottom', group: frontElevationGroup}],
        back: [],
        side1: [{instanceId: 'side1_2', side: 'left', group: sideElevationGroup}],
        side2: [],
      },
    });

    const topMarker = topGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;
    const frontElevationMarker =
      frontElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;
    const sideElevationMarker =
      sideElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;

    expect(changed).toBe(true);
    expect(topGroup.getCanvasObjects().filter((object) => object.isHouseViewReferenceMarker)).toHaveLength(2);
    expect(topMarker.houseViewReferenceMarkerCode).toBe('1');
    expect(topMarker.houseViewReferenceMarkerLabel).toBe('Frontal');
    expect(topMarker.houseViewReferenceMarkerSide).toBe('bottom');
    expect(topMarker.top).toBeCloseTo(75.24);
    expect(frontElevationMarker.text).toBe('Frontal');
    expect(sideElevationMarker.text).toBe('Lateral Esquerda');
    expect(frontElevationMarker.fontSize).toBeCloseTo(16.8);
    expect(frontElevationMarker.top).toBe(-6);
    expect(sideElevationMarker.top).toBeLessThan(0);
    expect(sideElevationMarker.fontSize).toBe(14);
  });

  it('dimensiona a label superior pela largura da propria vista elevada', () => {
    const smallElevationGroup = createMockGroup([
      {left: 0, top: 0, width: 305, height: 160},
    ]);
    const largeElevationGroup = createMockGroup([
      {left: 0, top: 0, width: 610, height: 320},
    ]);

    refreshHouseViewReferenceMarkersInViews({
      houseType: 'tipo6',
      topViews: [],
      elevationViews: {
        front: [{instanceId: 'front_1', side: 'bottom', group: smallElevationGroup}],
        back: [{instanceId: 'back_2', side: 'top', group: largeElevationGroup}],
        side1: [],
        side2: [],
      },
    });

    const smallMarker =
      smallElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;
    const largeMarker =
      largeElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;

    expect(smallMarker.text).toBe('Frontal');
    expect(largeMarker.text).toBe('Posterior');
    expect(smallMarker.fontSize).toBe(14);
    expect(largeMarker.fontSize).toBe(28);
    expect(smallMarker.top).toBe(-5);
    expect(largeMarker.top).toBe(-10);
  });

  it('mantem a mesma escala de label quando vistas de 3m e 6m compartilham a mesma escala visual', () => {
    const frontElevationGroup = createMockGroup([
      {left: -50, top: 150, width: 405, height: 90},
      {isHouseBody: true, left: 0, top: 0, width: 305, height: 160},
    ]);
    const sideElevationGroup = createMockGroup([
      {left: -50, top: 150, width: 250, height: 90},
      {isHouseBody: true, left: 0, top: 0, width: 150, height: 160},
    ]);

    refreshHouseViewReferenceMarkersInViews({
      houseType: 'tipo6',
      topViews: [],
      elevationViews: {
        front: [{instanceId: 'front_1', side: 'bottom', group: frontElevationGroup}],
        back: [],
        side1: [{instanceId: 'side1_2', side: 'left', group: sideElevationGroup}],
        side2: [],
      },
    });

    const frontMarker =
      frontElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;
    const sideMarker =
      sideElevationGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;

    expect(frontMarker.text).toBe('Frontal');
    expect(sideMarker.text).toBe('Lateral Esquerda');
    expect(frontMarker.fontSize).toBe(14);
    expect(sideMarker.fontSize).toBe(14);
  });

  it('usa a projeção da Resiliente nas vistas combinadas antigas', () => {
    const front = createMockGroup([{isHouseBody: true, left: 0, top: 0, width: 195, height: 160}]);
    const side = createMockGroup([{isHouseBody: true, left: 0, top: 0, width: 396.5, height: 160}]);
    refreshHouseViewReferenceMarkersInViews({
      houseType: 'resiliente18',
      topViews: [],
      elevationViews: {
        front: [{instanceId: 'front_1', side: 'left', group: front}],
        back: [],
        side1: [{instanceId: 'side1_2', side: 'top', group: side}],
        side2: [],
      },
    });

    for (const group of [front, side]) {
      const marker = group.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as
        CanvasObject & {fontSize: number};
      expect(marker.fontSize).toBeCloseTo(18.2);
    }
  });

  it('rotula laterais pela orientacao relativa da fachada ou porta na planta', () => {
    const topGroupTipo3 = createMockGroup([
      {isHouseBody: true, width: 366, height: 132, scaleX: 1, scaleY: 1},
    ]);
    const topBackGroup = createMockGroup([
      {left: 0, top: 0, width: 305, height: 160},
    ]);
    const bottomBackGroup = createMockGroup([
      {left: 0, top: 0, width: 305, height: 160},
    ]);

    refreshHouseViewReferenceMarkersInViews({
      houseType: 'tipo3',
      sideMappings: {top: 'back', bottom: 'back', left: 'side1', right: 'side2'},
      topViews: [{instanceId: 'top_1', group: topGroupTipo3}],
      elevationViews: {
        front: [],
        back: [
          {instanceId: 'back_1', side: 'bottom', group: bottomBackGroup},
          {instanceId: 'back_2', side: 'top', group: topBackGroup},
        ],
        side1: [],
        side2: [],
      },
    });

    const bottomBackMarker =
      bottomBackGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;
    const topBackMarker =
      topBackGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;

    expect(bottomBackMarker.text).toBe('Lateral Esquerda');
    expect(topBackMarker.text).toBe('Lateral Direita');

    const rightSideGroup = createMockGroup([
      {left: 0, top: 0, width: 150, height: 160},
    ]);

    refreshHouseViewReferenceMarkersInViews({
      houseType: 'tipo6',
      sideMappings: {top: 'front', bottom: 'back', left: null, right: 'side1'},
      topViews: [],
      elevationViews: {
        front: [],
        back: [],
        side1: [{instanceId: 'side1_1', side: 'right', group: rightSideGroup}],
        side2: [],
      },
    });

    const rightSideMarker =
      rightSideGroup.getCanvasObjects().find((object) => object.isHouseViewReferenceMarker) as any;

    expect(rightSideMarker.text).toBe('Lateral Esquerda');
  });

  it.each([
    {houseType: 'tipo6', doorSide: 'top', doorViewType: 'front', side: 'left', viewType: 'side1'},
    {houseType: 'tipo3', doorSide: 'right', doorViewType: 'side2', side: 'top', viewType: 'back'},
  ] as const)('conserva a lateral direita do $houseType mesmo sem a fachada da porta', ({
    houseType, doorSide, doorViewType, side, viewType,
  }) => {
    const plant = createMockGroup([{isHouseBody: true, width: 366, height: 132, scaleX: 1, scaleY: 1}]);
    const lateral = createMockGroup([{left: 0, top: 0, width: 150, height: 160}]);
    const door = createMockGroup([{left: 0, top: 0, width: 150, height: 160}]);
    const sideMappings = {top: null, bottom: null, left: null, right: null, [side]: viewType};
    const elevationViews = {front: [], back: [], side1: [], side2: [],
      [viewType]: [{instanceId: `${viewType}_1`, group: lateral, side}]};

    for (const hasDoorView of [false, true, false]) {
      refreshHouseViewReferenceMarkersInViews({
        houseType,
        preAssignedSides: {[doorViewType]: doorSide},
        sideMappings: hasDoorView ? {...sideMappings, [doorSide]: doorViewType} : sideMappings,
        topViews: [{instanceId: 'top_1', group: plant}],
        elevationViews: hasDoorView ? {
          ...elevationViews, [doorViewType]: [{instanceId: `${doorViewType}_1`, group: door, side: doorSide}],
        } : elevationViews,
      });

      const title = lateral.getCanvasObjects().find(object => object.isHouseViewReferenceMarker);
      const marker = plant.getCanvasObjects().find(object => object.houseViewReferenceMarkerSide === side);
      expect(title?.houseViewReferenceMarkerLabel).toBe('Lateral Direita');
      expect(marker?.houseViewReferenceMarkerLabel).toBe('Lateral Direita');
    }
  });
});
