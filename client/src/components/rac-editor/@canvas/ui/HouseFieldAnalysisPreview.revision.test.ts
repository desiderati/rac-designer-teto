import type {CanvasObject} from '../lib/canvas.ts';
import {createFabricCanvasDocumentPort} from './adapters/fabric-canvas-document-port.ts';
import {definedPilotis} from '@/test/defined-pilotis.ts';
import {HouseAggregate} from '@/domain/house/house.aggregate.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {describe, expect, it} from 'vitest';
import type {Canvas as FabricCanvas} from 'fabric';
import {createHouseTop} from '../lib/factory/house/house-top.strategy.ts';
import {createResilientHouseView} from '../lib/factory/house/resilient-house.strategy.ts';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import {applyFieldAnalysisContraventamentos} from '../lib/field-analysis-contraventamentos.ts';
import {layoutFieldAnalysisLabels, styleFieldAnalysisPilotis} from '../lib/field-analysis-preview-style.ts';

describe('A-008 projeção isolada da Análise de Campo', () => {
  it('separa os IDs por linha e destaca as alturas sem sobrepor os círculos', () => {
    const group = createHouseTop({width: 960, height: 600} as FabricCanvas);
    const circles = styleFieldAnalysisPilotis(group);
    const objects = group.getObjects() as CanvasObject[];
    // A prévia compacta aumenta a fonte após calcular o zoom.
    for (const label of objects.filter((object) => object.isPilotiNameLabel || object.isPilotiNivelText)) {
      const {fontSize} = label as CanvasObject & {fontSize: number};
      label.set({fontSize: fontSize * 1.8});
    }
    layoutFieldAnalysisLabels(group);
    for (const circle of circles) {
      const label = objects.find((object) => object.isPilotiNameLabel && object.pilotiId === circle.pilotiId)!;
      const height = objects.find((object) => object.isPilotiText && object.pilotiId === circle.pilotiId)!;
      const isRowA = circle.pilotiId!.endsWith('_0');
      const isMiddleCornerColumn = circle.pilotiId === 'piloti_0_1' || circle.pilotiId === 'piloti_3_1';
      if (isRowA) expect(label.top - label.height / 2).toBeGreaterThan(circle.top + Number(circle.radius));
      else if (isMiddleCornerColumn) {
        expect(label.top).toBeCloseTo(circle.top);
        expect(Math.abs(label.left - circle.left) - label.width / 2).toBeGreaterThan(Number(circle.radius));
      }
      else expect(label.top + label.height / 2).toBeLessThan(circle.top - Number(circle.radius));
      const nivel = objects.find((object) => object.isPilotiNivelText && object.pilotiId === circle.pilotiId)!;
      if (nivel.visible) {
        expect(nivel.left).toBeCloseTo(label.left);
        if (isRowA) expect(nivel.top - nivel.height / 2).toBeGreaterThan(label.top + label.height / 2);
        else expect(nivel.top + nivel.height / 2).toBeLessThan(label.top - label.height / 2);
      }
      expect(height).toHaveProperty('fontWeight', 'bold');
    }
    const rowA = objects.filter(o => o.isPilotiNameLabel && o.pilotiId!.endsWith('_0'));
    expect(rowA).toHaveLength(4);
    rowA.forEach(label => expect(label.top).toBeCloseTo(rowA[0].top));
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

  it('amplia 1,75× e preserva a tangência e a grade; o Canvas mantém o tamanho original', () => {
    const canvas = {width: 960, height: 600} as FabricCanvas;
    const original = createHouseTop(canvas);
    const projection = createHouseTop(canvas);
    const before = (original.getObjects() as CanvasObject[]).filter((object) => object.isPilotiCircle) as (CanvasObject & {radius: number})[];
    const circles = styleFieldAnalysisPilotis(projection, 'piloti_3_2');
    expect(circles).toHaveLength(12);
    for (const circle of circles) {
      const previous = before.find((entry) => entry.pilotiId === circle.pilotiId)!;
      expect(circle.radius).toBeCloseTo(previous.radius * 1.75);
      expect(circle.left).toBe(previous.left);
      if (circle.pilotiId!.endsWith('_0')) expect(circle.top - Number(circle.radius)).toBeCloseTo(previous.top - previous.radius);
      if (circle.pilotiId!.endsWith('_2')) expect(circle.top + Number(circle.radius)).toBeCloseTo(previous.top + previous.radius);
      if (circle.pilotiId!.endsWith('_1')) expect(circle.top).toBe(previous.top);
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
    const circles = styleFieldAnalysisPilotis(group, names[0]?.pilotiId);
    for (const name of names) name.set({fontSize: name.fontSize * 2});
    layoutFieldAnalysisLabels(group);

    const footprint = objects.find((object) => object.isResilientBathroomFootprint)!.getBoundingRect();
    const wallHalf = HOUSE_2D_STYLE.outlineStrokeWidth / 2;
    const tolerance = 1e-6;
    expect(names.map(({text}) => text)).toEqual(['BA1', 'BA2', 'BA3', 'BA4']);
    for (const [index, name] of names.entries()) {
      const circle = circles.find((object) => object.pilotiId === name.pilotiId)!;
      const value = objects.find((object) => object.pilotiId === name.pilotiId && object.isPilotiText)!;
      const hitArea = objects.find((object) => object.pilotiId === name.pilotiId && object.isPilotiHitArea)!;
      const {left, top, width, height} = circle.getBoundingRect();
      expect(left).toBeGreaterThanOrEqual(footprint.left + wallHalf - tolerance);
      expect(left + width).toBeLessThanOrEqual(footprint.left + footprint.width - wallHalf + tolerance);
      expect(top).toBeGreaterThanOrEqual(footprint.top + wallHalf - tolerance);
      expect(top + height).toBeLessThanOrEqual(footprint.top + footprint.height - wallHalf + tolerance);
      expect(value.getCenterPoint()).toEqual(circle.getCenterPoint());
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
      if (beam.contraventamentoOrientation === 'vertical') {
        const end = circles.find(o => o.pilotiId === 'piloti_0_2')!.getRelativeCenterPoint();
        expect(beam.left).toBeCloseTo(center.x + (beam.contraventamentoSide === 'left' ? -radius - beam.width : radius));
        expect(beam.top).toBeCloseTo(center.y);
        expect(beam.height).toBeCloseTo(end.y - center.y);
      } else {
        expect(beam.left).toBeCloseTo(center.x);
        expect(beam.top).toBeCloseTo(center.y + (beam.contraventamentoSide === 'top' ? -radius - beam.height : radius));
      }
    }
  });

});
