import type {CanvasObject} from '../lib/canvas.ts';
import {createFabricCanvasDocumentPort} from './adapters/fabric-canvas-document-port.ts';
import {definedPilotis} from '@/test/defined-pilotis.ts';
import {HouseAggregate} from '@/domain/house/house.aggregate.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_MASTER_STYLE, PILOTI_STYLE} from '@/shared/config.ts';
import {describe, expect, it, vi} from 'vitest';
import {Canvas as FabricCanvas, type Group} from 'fabric';
import {createElement} from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {EditorPortsContext, type EditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {createDefaultSettingsPort} from '@/bootstrap/editor-infra-ports.ts';
import {createHouseTop} from '../lib/factory/house/house-top.strategy.ts';
import {createResilientHouseView} from '../lib/factory/house/resilient-house.strategy.ts';
import {DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
import {applyFieldAnalysisContraventamentos} from '../lib/field-analysis-contraventamentos.ts';
import {layoutFieldAnalysisLabels, styleFieldAnalysisPilotis} from '../lib/field-analysis-preview-style.ts';
import {getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '@/shared/lib/piloti-plan-layout.ts';
import {HouseFieldAnalysisPreview} from './HouseFieldAnalysisPreview.tsx';

describe('A-008 projeção isolada da Análise de Campo', () => {
  it.each([false, true])('mantém círculos proporcionais e alvos de toque na edição (compacta: %s)', (compact) => {
    const definition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: 'front' as const};
    const pilotiIds = getResilientGeometry(definition).supports.map(({id}) => id);
    const house = HouseAggregate.createInitialHouseState({id: 'test', pilotiIds, defaultPiloti: DEFAULT_HOUSE_PILOTI, defaultTerrainType: 1});
    house.houseType = 'resiliente18';
    house.houseDefinition = definition;
    const draft = {house, selectedPilotiHeights: [1], contraventamentos: []};
    const onSelectPiloti = vi.fn();
    const add = vi.spyOn(FabricCanvas.prototype, 'add');
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(480);
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(340);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    try {
      const preview = render(createElement(HouseFieldAnalysisPreview, {draft, compact, onSelectPiloti}));
      const group = add.mock.lastCall![0] as Group;
      const objects = group.getObjects() as CanvasObject[];
      const circles = objects.filter(({isPilotiCircle}) => isPilotiCircle);
      expect(circles).toHaveLength(pilotiIds.length);
      for (const circle of circles) {
        const factor = circle.pilotiId?.startsWith('bathroom_') ? 1.25 : 1.75;
        expect(circle.radius).toBeCloseTo(HOUSE_DEFAULTS.pilotiRadius * HOUSE_DEFAULTS.viewScale * factor);
        for (const isValue of ['isPilotiText', 'isPilotiNivelText'] as const) {
          const value = objects.find((object) => object[isValue] && object.pilotiId === circle.pilotiId)!;
          expect(value.visible).toBe(true);
          expect(value.left).toBeCloseTo(circle.left);
          expect(value.width).toBeLessThan(Number(circle.radius) * 2);
          expect(Math.abs(value.top - circle.top) + value.height / 2).toBeLessThan(Number(circle.radius));
        }
      }
      const target = screen.getByRole('button', {name: 'Selecionar piloti B2'});
      const buttonWidth = Number.parseFloat(target.style.width);
      const circleWidth = Number(circles.find(({pilotiId}) => pilotiId === 'piloti_1_1')!.radius) * 4;
      const zoom = group.canvas!.getZoom();
      expect(buttonWidth).toBeGreaterThan(circleWidth * zoom);
      expect(buttonWidth).toBeGreaterThanOrEqual(44);
      fireEvent.click(target);
      expect(onSelectPiloti).toHaveBeenCalledExactlyOnceWith('piloti_1_1');
      preview.unmount();
    } finally {
      add.mockRestore();
      width.mockRestore();
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it.each(['tipo6', 'resiliente18'] as const)('lê a preferência salva ao reabrir $0 e preserva as medidas a 360 px', (houseType) => {
    const resilient = houseType === 'resiliente18';
    const definition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: 'front' as const};
    const pilotiIds = resilient ? getResilientGeometry(definition).supports.map(({id}) => id) : getAllPilotiIds();
    const house = HouseAggregate.createInitialHouseState({id: 'test', pilotiIds, defaultPiloti: DEFAULT_HOUSE_PILOTI, defaultTerrainType: 1});
    house.houseType = houseType;
    if (resilient) house.houseDefinition = definition;
    const draft = {house, selectedPilotiHeights: [1], contraventamentos: []};
    const settingsPort = createDefaultSettingsPort();
    const previous = settingsPort.getSettings().showPilotiLabelsOnTopView;
    const ports = {settingsPort} as EditorPorts;
    const plan = createElement(EditorPortsContext.Provider, {value: ports}, createElement(HouseFieldAnalysisPreview, {draft}));
    const add = vi.spyOn(FabricCanvas.prototype, 'add');
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const paint = () => (add.mock.lastCall![0] as Group).getObjects() as CanvasObject[];
    try {
      settingsPort.updateSetting('showPilotiLabelsOnTopView', true);
      const opened = render(plan);
      expect(paint().filter((object) => object.isPilotiNameLabel && object.visible)).toHaveLength(pilotiIds.length);
      opened.unmount();
      settingsPort.updateSetting('showPilotiLabelsOnTopView', false);
      const reopened = render(plan);
      expect(paint().filter((object) => object.isPilotiNameLabel && object.visible)).toHaveLength(0);
      expect(paint().filter((object) => object.isPilotiText && object.visible)).toHaveLength(pilotiIds.length);
      expect(paint().filter((object) => object.isPilotiNivelText && object.visible)).toHaveLength(pilotiIds.length);
      for (const button of screen.getAllByRole('button', {name: /^Selecionar piloti /})) {
        expect(button).toBeEnabled();
        expect(Number.parseFloat(button.style.width)).toBeGreaterThanOrEqual(44);
      }
      for (const circle of paint().filter((object) => object.isPilotiCircle && object.pilotiId?.startsWith('bathroom_'))) {
        const level = paint().find((object) => object.isPilotiNivelText && object.pilotiId === circle.pilotiId)!;
        expect(Math.hypot(level.width / 2, level.top + level.height / 2 - circle.top)).toBeLessThan(Number(circle.radius));
      }
      reopened.unmount();
    } finally {
      settingsPort.updateSetting('showPilotiLabelsOnTopView', previous);
      add.mockRestore();
      width.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('mantém tamanho e nível dentro do círculo e dispõe os IDs ao lado em largura compacta', () => {
    const group = createHouseTop({width: 960, height: 600} as FabricCanvas);
    const circles = styleFieldAnalysisPilotis(group);
    const objects = group.getObjects() as CanvasObject[];
    // A prévia compacta aumenta a fonte após calcular o zoom.
    for (const label of objects.filter((object) => object.isPilotiNameLabel)) {
      const {fontSize} = label as CanvasObject & {fontSize: number};
      label.set({fontSize: fontSize * 1.8});
    }
    layoutFieldAnalysisLabels(group, {scale: 1.5, useSideLabels: true});
    for (const circle of circles) {
      const label = objects.find((object) => object.isPilotiNameLabel && object.pilotiId === circle.pilotiId)!;
      const height = objects.find((object) => object.isPilotiText && object.pilotiId === circle.pilotiId)!;
      const nivel = objects.find((object) => object.isPilotiNivelText && object.pilotiId === circle.pilotiId)!;
      const radius = Number(circle.radius);
      const {sizeOffsetY, levelOffsetY, sizeFontSize} = getPlanPilotiValueLayout(radius);
      const direction = circle.pilotiId!.startsWith('piloti_3_') ? -1 : 1;
      expect((label.left - circle.left) * direction - label.width / 2).toBeGreaterThan(radius);
      expect((label.top - circle.top) * direction).toBeGreaterThan(0);
      expect(height.left).toBeCloseTo(circle.left);
      expect(height.top).toBeCloseTo(circle.top + sizeOffsetY);
      expect(height).toHaveProperty('fontSize', sizeFontSize);
      expect(height).toHaveProperty('fontWeight', 'bold');
      expect(nivel.visible).toBe(true);
      expect(nivel.left).toBeCloseTo(circle.left);
      expect(nivel.top).toBeCloseTo(circle.top + levelOffsetY);
      expect((nivel as CanvasObject & {fontSize: number}).fontSize).toBeLessThan(sizeFontSize);
      expect(nivel).toHaveProperty('text', '0,20');
      expect(nivel.fill).toBe(PILOTI_MASTER_STYLE.strokeColor);
    }
  });

  it('A-002/A-010 atualiza os pilotis de vistas existentes sem mover o grupo ou objetos externos', () => {
    const group = createHouseTop({width: 960, height: 600} as FabricCanvas);
    Object.assign(group, {myType: 'house', houseViewType: 'top', houseInstanceId: 'top'});
    const position = {left: group.left, top: group.top};
    const other = {myType: 'tree', left: 44};
    const port = createFabricCanvasDocumentPort({getObjects: () => [group, other], requestRenderAll() {}} as unknown as FabricCanvas);
    const house = HouseAggregate.createInitialHouseState({id: 'test', pilotiIds: getAllPilotiIds(), defaultPiloti: DEFAULT_HOUSE_PILOTI, defaultTerrainType: 1});
    house.pilotis = definedPilotis(); house.pilotis.piloti_3_2 = {height: 2.5, nivel: 1, isMaster: true};
    port.applyHouseDefinition!(house, []);
    expect(group.left).toBe(position.left); expect(group.top).toBe(position.top);
    expect(other).toEqual({myType: 'tree', left: 44});
    expect((group.getObjects() as CanvasObject[]).find((object) => object.isPilotiCircle && object.pilotiId === 'piloti_3_2')!.pilotiHeight).toBe(2.5);
  });

  it('amplia 1,75× dentro da casa, mantendo os centros na respectiva coluna', () => {
    const canvas = {width: 960, height: 600} as FabricCanvas;
    const original = createHouseTop(canvas);
    const projection = createHouseTop(canvas);
    const before = (original.getObjects() as CanvasObject[]).filter((object) => object.isPilotiCircle) as (CanvasObject & {radius: number})[];
    const circles = styleFieldAnalysisPilotis(projection, 'piloti_3_2');
    const house = (projection.getObjects() as CanvasObject[]).find((object) => object.isHouseBody)!;
    const {y: centerY} = house.getRelativeCenterPoint();
    expect(circles).toHaveLength(12);
    for (const circle of circles) {
      const previous = before.find((entry) => entry.pilotiId === circle.pilotiId)!;
      expect(circle.radius).toBeCloseTo(previous.radius / PLAN_PILOTI_RADIUS_FACTOR * 1.75);
      expect(circle.left).toBe(previous.left);
      const distance = Math.abs(circle.top - centerY) + Number(circle.radius);
      const wallHalf = HOUSE_2D_STYLE.outlineStrokeWidth / 2;
      expect(distance + circle.strokeWidth / 2).toBeLessThanOrEqual(house.height / 2 + wallHalf);
      if (circle.pilotiId!.endsWith('_1')) {
        expect(circle.top).toBe(previous.top);
      } else {
        expect(distance + PILOTI_STYLE.strokeWidthTopView / 2).toBeCloseTo(house.height / 2 - wallHalf);
      }
    }
    expect(circles.find((circle) => circle.pilotiId === 'piloti_3_2')!.stroke).toBe('#3b82f6');
    expect(before.every((circle) => circle.radius === before[0].radius)).toBe(true);
  });

  it.each((['left', 'right', 'front', 'rear'] as const).flatMap((bathroomDock) =>
    (['left', 'right'] as const).map((frontSide) => ({bathroomDock, frontSide})),
  ))('contém os pilotis do banheiro no encaixe $bathroomDock com a frente à $frontSide', ({bathroomDock, frontSide}) => {
    const canvas = {getWidth: () => 360, getHeight: () => 220} as FabricCanvas;
    const group = createResilientHouseView({
      canvas, viewType: 'top', frontSide, houseDefinition: {...DEFAULT_RESILIENT_DEFINITION, bathroomDock},
    });
    const objects = group.getObjects() as CanvasObject[];
    const names = objects
      .filter((object) => object.isPilotiNameLabel && object.pilotiId?.startsWith('bathroom_'))
      .map((object) => object as CanvasObject & {text: string; fontSize: number})
      .sort((a, b) => a.text.localeCompare(b.text));
    const oldCenters = new Map(objects.filter(({isPilotiCircle}) => isPilotiCircle)
      .map((object) => [object.pilotiId, object.getRelativeCenterPoint()]));
    const circles = styleFieldAnalysisPilotis(group, names[0]?.pilotiId);
    for (const name of names) name.set({fontSize: name.fontSize * 2});
    layoutFieldAnalysisLabels(group, {scale: .7, useSideLabels: true});

    const bathroom = objects.find((object) => object.isResilientBathroomFootprint)!;
    const footprint = bathroom.getBoundingRect();
    const across = bathroom.width < bathroom.height ? 'x' : 'y';
    const along = across === 'x' ? 'y' : 'x';
    const wallHalf = HOUSE_2D_STYLE.outlineStrokeWidth / 2;
    const tolerance = 1e-6;
    expect(names.map(({text}) => text)).toEqual(['BA1', 'BA2', 'BA3', 'BA4']);
    for (const [index, name] of names.entries()) {
      const circle = circles.find((object) => object.pilotiId === name.pilotiId)!;
      const value = objects.find((object) => object.pilotiId === name.pilotiId && object.isPilotiText)!;
      const level = objects.find((object) => object.pilotiId === name.pilotiId && object.isPilotiNivelText)!;
      const hitArea = objects.find((object) => object.pilotiId === name.pilotiId && object.isPilotiHitArea)!;
      const {left, top, width, height} = circle.getBoundingRect();
      expect(left).toBeGreaterThanOrEqual(footprint.left - wallHalf - tolerance);
      expect(left + width).toBeLessThanOrEqual(footprint.left + footprint.width + wallHalf + tolerance);
      expect(top).toBeGreaterThanOrEqual(footprint.top - wallHalf - tolerance);
      expect(top + height).toBeLessThanOrEqual(footprint.top + footprint.height + wallHalf + tolerance);
      const point = circle.getRelativeCenterPoint();
      const distance = Math.abs(point[across] - bathroom.getRelativeCenterPoint()[across]) + Number(circle.radius);
      const span = across === 'x' ? bathroom.width : bathroom.height;
      expect(point[along]).toBeCloseTo(oldCenters.get(circle.pilotiId)![along]);
      expect(distance + PILOTI_STYLE.strokeWidthTopView / 2 + wallHalf).toBeCloseTo(span / 2);
      expect(value.left).toBeCloseTo(circle.left);
      expect(value.top).toBeCloseTo(circle.top + getPlanPilotiValueLayout(Number(circle.radius)).sizeOffsetY);
      expect(level.visible).toBe(true);
      expect(level.left).toBeCloseTo(circle.left);
      expect(Math.hypot(level.width / 2, level.top + level.height / 2 - circle.top)).toBeLessThan(Number(circle.radius));
      expect(hitArea.getCenterPoint()).toEqual(circle.getCenterPoint());
      const offset = index < 2 ? name.top - circle.top : circle.top - name.top;
      expect(name.left).toBeCloseTo(circle.left);
      expect(offset - name.height / 2 - Number(circle.radius)).toBeGreaterThan(0);
    }
    expect(circles.find((circle) => circle.pilotiId === names[0].pilotiId)).toHaveProperty('strokeWidth', 4);
    expect(names[0].left).toBeLessThan(names[1].left);
    expect(names[2].left).toBeLessThan(names[3].left);
    expect(Math.max(...names.slice(0, 2).map((name) => name.top + name.height / 2)))
      .toBeLessThan(Math.min(...names.slice(2).map((name) => name.top - name.height / 2)));
  });

  it('desenha as vigas tangentes aos círculos ampliados e deslocados da prévia', () => {
    const group = createHouseTop({width: 960, height: 600} as FabricCanvas);
    const circles = styleFieldAnalysisPilotis(group, 'piloti_0_0');
    applyFieldAnalysisContraventamentos(group, [
      {originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_0_2', side: 'left', isAuto: false},
      {originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_0_2', side: 'right', isAuto: true},
      {originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_3_0', side: 'bottom', isAuto: false},
      {originPilotiId: 'piloti_0_2', destinationPilotiId: 'piloti_3_2', side: 'top', isAuto: false},
    ]);
    const objects = group.getObjects() as CanvasObject[];
    const beams = objects.filter(o => o.isContraventamento);
    expect(beams).toHaveLength(4);
    const firstLevelIndex = objects.findIndex(o => o.isPilotiNivelText && o.visible);
    expect(firstLevelIndex).toBeGreaterThan(Math.max(...beams.map(beam => objects.indexOf(beam))));
    for (const beam of beams) {
      const origin = circles.find(o => o.pilotiId === beam.contraventamentoAnchorPilotiId)!;
      const center = origin.getRelativeCenterPoint();
      const radius = Number(origin.radius);
      const x = beam.left + beam.strokeWidth / 2;
      const y = beam.top + beam.strokeWidth / 2;
      if (beam.contraventamentoOrientation === 'vertical') {
        const end = circles.find(o => o.pilotiId === 'piloti_0_2')!.getRelativeCenterPoint();
        expect(x).toBeCloseTo(center.x + (beam.contraventamentoSide === 'left' ? -radius - beam.width : radius));
        expect(y).toBeCloseTo(center.y);
        expect(beam.height).toBeCloseTo(end.y - center.y);
      } else {
        expect(x).toBeCloseTo(center.x);
        expect(y).toBeCloseTo(center.y + (beam.contraventamentoSide === 'top' ? -radius - beam.height : radius));
      }
    }
  });

});
