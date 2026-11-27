import {describe, expect, it} from 'vitest';
import type {Canvas as FabricCanvas} from 'fabric';
import {createHouseTop} from './house-top.strategy.ts';
import {createResilientHouseView} from './resilient-house.strategy.ts';
import type {CanvasObject} from '../../canvas.ts';
import {updatePilotiHeight, updatePilotiMaster} from '../../piloti.ts';
import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_MASTER_STYLE} from '@/shared/config.ts';
import {applyPilotiDataToGroup} from '@/components/rac-editor/@canvas/lib/piloti-visual.ts';
import {applyFieldAnalysisContraventamentos} from '@/components/rac-editor/@canvas/lib/field-analysis-contraventamentos.ts';
import {styleFieldAnalysisPilotis} from '@/components/rac-editor/@canvas/lib/field-analysis-preview-style.ts';
import {
  calculateTopSlopeIndicatorGeometry,
  createTopSlopeIndicatorObjects,
  normalizeSlopeLabelAngle,
} from '@/components/rac-editor/@canvas/lib/house-top-slope-indicator.ts';
import {DEFAULT_HOUSE_PILOTI, type HousePiloti} from '@/shared/types/house.ts';

type PilotiNameLabelObject = CanvasObject & {
  isPilotiNameLabel?: boolean;
};

type TopSlopeIndicatorObject = CanvasObject & {
  isTopSlopeIndicator?: boolean;
  isTopSlopeIndicatorText?: boolean;
};

describe('house-top.strategy.ts', () => {
  it('exports createHouseTop function', () => {
    expect(typeof createHouseTop).toBe('function');
  });

  it('identifica todos os pilotis da planta por código com posição por linha', () => {
    const group = createHouseTop({width: 1000, height: 800} as FabricCanvas);
    const objects = group.getObjects() as PilotiNameLabelObject[];
    const nameLabels = objects.filter((object) => object.isPilotiNameLabel);

    expect(nameLabels.map((label) => String(label.text)).sort()).toEqual([
      'A1', 'B1', 'C1',
      'A2', 'B2', 'C2',
      'A3', 'B3', 'C3',
      'A4', 'B4', 'C4',
    ].sort());

    expect(nameLabels).toHaveLength(12);
    for (const label of nameLabels) {
      const circle = objects.find((object) => object.isPilotiCircle && object.pilotiId === label.pilotiId);
      expect(circle).toBeDefined();
      expect(circle?.strokeWidth).toBe(HOUSE_2D_STYLE.outlineStrokeWidth);
      expect(circle?.strokeUniform).toBe(true);
      expect(label.selectable).toBe(false);
      expect(label.evented).toBe(false);

      const labelTop = Number(label.top ?? 0);
      const circleTop = Number(circle?.top ?? 0);
      const circleRadius = Number(circle?.radius ?? 0);
      const text = String(label.text);
      const direction = text.startsWith('C') ? -1 : 1;
      const gap = (labelTop - circleTop) * direction - circleRadius - label.height / 2;
      expect(label.left).toBeCloseTo(circle!.left);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(label.height / 2);
    }
  }, 30_000);

  it('mantém a identificação do piloti estável ao alterar altura e nível', () => {
    const group = createHouseTop({width: 1000, height: 800} as FabricCanvas);
    const objects = group.getObjects() as PilotiNameLabelObject[];
    const label = objects.find((object) => object.isPilotiNameLabel && object.pilotiId === 'piloti_0_0');

    expect(label).toBeDefined();
    const initialPosition = {left: label?.left, top: label?.top};

    updatePilotiHeight(group, 'piloti_0_0', 3);
    updatePilotiMaster(group, 'piloti_0_0', true, 0.6);
    const masterCircle = objects.find((object) => object.isPilotiCircle && object.pilotiId === 'piloti_0_0');

    expect(label?.text).toBe('A1');
    expect(label?.left).toBe(initialPosition.left);
    expect(label?.top).toBe(initialPosition.top);
    expect(masterCircle?.strokeWidth).toBe(HOUSE_2D_STYLE.outlineStrokeWidth);
    expect(masterCircle?.strokeUniform).toBe(true);
  });

  const floorPlans = [
    {model: 'Emergencial', create: () => createHouseTop({width: 1000, height: 800} as FabricCanvas)},
    {
      model: 'Resiliente',
      create: () => createResilientHouseView({
        canvas: {getWidth: () => 1000, getHeight: () => 800} as FabricCanvas, viewType: 'top', frontSide: 'right',
      }),
    },
  ];

  it.each(floorPlans)('encosta as linhas A e C na borda da planta $model e da prévia sem deslocar a seleção', ({create}) => {
    const geometry = (group: ReturnType<typeof create>) => {
      const objects = group.getCanvasObjects();
      const footprint = objects.find(({isHouseBody}) => isHouseBody)!;
      const centerY = footprint.getRelativeCenterPoint().y;
      return objects.filter(({isPilotiCircle, pilotiId}) => isPilotiCircle && pilotiId?.startsWith('piloti_'))
        .map((circle) => ({
          id: circle.pilotiId!, radius: Number(circle.radius), strokeWidth: circle.strokeWidth,
          y: circle.getRelativeCenterPoint().y - centerY, halfHeight: footprint.height / 2,
        }));
    };
    const plan = create();
    const preview = create();
    const selectedPreview = create();
    styleFieldAnalysisPilotis(preview);
    styleFieldAnalysisPilotis(selectedPreview, 'piloti_0_0');
    for (const group of [plan, preview]) {
      for (const {id, radius, strokeWidth, y, halfHeight} of geometry(group)) {
        const inset = radius + (strokeWidth + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
        expect(y).toBeCloseTo(id.endsWith('_0') ? -halfHeight + inset : id.endsWith('_2') ? halfHeight - inset : 0);
      }
    }
    expect(geometry(selectedPreview).map(({y}) => y)).toEqual(geometry(preview).map(({y}) => y));
    const selected = geometry(selectedPreview).find(({id}) => id === 'piloti_0_0')!;
    expect(Math.abs(selected.y) + selected.radius + selected.strokeWidth / 2)
      .toBeLessThanOrEqual(selected.halfHeight + HOUSE_2D_STYLE.outlineStrokeWidth / 2);
  });

  it.each(floorPlans)('posiciona altura e nível dentro de todos os pilotis da planta $model', ({create}) => {
    const group = create();
    const assertPlacement = (expectedNivel: string) => {
      const objects = group.getCanvasObjects();
      const levels = objects.filter(({isPilotiNivelText, visible}) => isPilotiNivelText && visible);
      expect(levels).toHaveLength(objects.filter(({isPilotiCircle}) => isPilotiCircle).length);
      for (const level of levels) {
        const circle = objects.find(({isPilotiCircle, pilotiId}) => isPilotiCircle && pilotiId === level.pilotiId)!;
        const size = objects.find(({isPilotiText, pilotiId}) => isPilotiText && pilotiId === level.pilotiId)!;
        const footprint = objects.find((object) => level.pilotiId?.startsWith('bathroom_')
          ? object.isResilientBathroomFootprint : object.isHouseBody)!.getBoundingRect();
        const radius = Number(circle.radius);
        expect(radius).toBeCloseTo(HOUSE_DEFAULTS.pilotiRadius * HOUSE_DEFAULTS.viewScale * 1.24);
        expect(level.left).toBeCloseTo(circle.left);
        expect(size.left).toBeCloseTo(circle.left);
        expect(size.top).toBeCloseTo(circle.top - .34 * radius);
        expect(level.top).toBeCloseTo(circle.top + .39 * radius);
        expect((level as CanvasObject & {fontSize: number}).fontSize).toBeCloseTo(5.3 * .6875);
        expect(level.fill).toBe(PILOTI_MASTER_STYLE.strokeColor);
        expect(level.text).toMatch(/^\d+,\d{2}$/);
        const bounds = circle.getBoundingRect();
        expect(bounds.left).toBeGreaterThan(footprint.left);
        expect(bounds.left + bounds.width).toBeLessThan(footprint.left + footprint.width);
        expect(bounds.top).toBeGreaterThan(footprint.top);
        expect(bounds.top + bounds.height).toBeLessThan(footprint.top + footprint.height);
        for (const value of [size, level]) {
          expect(value.top - value.height / 2).toBeGreaterThan(circle.top - radius);
          expect(value.top + value.height / 2).toBeLessThan(circle.top + radius);
        }
      }
      expect(levels.find(({pilotiId}) => pilotiId === 'piloti_0_0')?.text).toBe(expectedNivel);
    };
    assertPlacement('0,20');
    const legacyLevel = group.getCanvasObjects().find(({isPilotiNivelText, pilotiId}) =>
      isPilotiNivelText && pilotiId === 'piloti_0_0')!;
    legacyLevel.set('top', legacyLevel.top - 80);
    const pilotis = Object.fromEntries(group.getCanvasObjects()
      .filter(({isPilotiCircle}) => isPilotiCircle)
      .map(({pilotiId}) => [pilotiId!, DEFAULT_HOUSE_PILOTI]));
    applyPilotiDataToGroup(group, {...pilotis, piloti_0_0: {...DEFAULT_HOUSE_PILOTI, nivel: 0.3}});
    assertPlacement('0,30');
    updatePilotiMaster(group, 'piloti_0_0', true, 0.6);
    assertPlacement('0,60');
  });

  it.each(floorPlans)('protege os IDs dos pilotis sobre as vigas na planta $model e na prévia', ({create}) => {
    for (const preview of [false, true]) {
      const group = create();
      if (preview) styleFieldAnalysisPilotis(group, 'piloti_0_1');
      applyFieldAnalysisContraventamentos(group, [
        {originPilotiId: 'piloti_0_1', destinationPilotiId: 'piloti_2_1', side: 'bottom', isAuto: false},
        {originPilotiId: 'piloti_1_0', destinationPilotiId: 'piloti_1_2', side: 'left', isAuto: false},
      ]);
      const objects = group.getCanvasObjects();
      expect(objects.filter(({isContraventamento}) => isContraventamento)).toHaveLength(2);
      const firstBrace = objects.findIndex(({isContraventamento}) => isContraventamento);
      const lastBrace = objects.map(({isContraventamento}) => isContraventamento).lastIndexOf(true);
      expect(objects.slice(firstBrace).some(({isPilotiHitArea}) => isPilotiHitArea)).toBe(false);
      const labels = objects.filter(({isPilotiNameLabel, visible}) => visible && isPilotiNameLabel);
      expect(labels).toHaveLength(objects.filter(({isPilotiCircle}) => isPilotiCircle).length);
      for (const label of labels) {
        expect(label.backgroundColor).toBe(label.pilotiId?.startsWith('bathroom_')
          ? HOUSE_2D_STYLE.bathroomPlanBackgroundColor : HOUSE_2D_STYLE.surfaceBackgroundColor);
      }
      const markers = objects.filter(({isPilotiCircle, isPilotiText, isPilotiNivelText, isPilotiNameLabel, visible}) =>
        visible && (isPilotiCircle || isPilotiText || isPilotiNivelText || isPilotiNameLabel));
      expect(markers).toHaveLength(labels.length * 4);
      for (const marker of markers) {
        expect(objects.indexOf(marker)).toBeGreaterThan(lastBrace);
      }
    }
  });

  it('renderiza a seta de desnível atrás da vista planta quando os níveis variam', () => {
    const group = createHouseTop({width: 1000, height: 800} as FabricCanvas);

    expect((group.getObjects() as TopSlopeIndicatorObject[])
      .filter((object) => object.isTopSlopeIndicator)).toHaveLength(0);

    applyPilotiDataToGroup(group, createPilotisWithSlope());

    const objects = group.getObjects() as TopSlopeIndicatorObject[];
    const houseBodyIndex = objects.findIndex((object) => object.isHouseBody);
    const houseBody = objects.find((object) => object.isHouseBody);
    const geometry = calculateTopSlopeIndicatorGeometry(group);
    const slopeObjects = objects.filter((object) => object.isTopSlopeIndicator);
    const slopeArrow = slopeObjects.find((object) => !object.isTopSlopeIndicatorText);
    const slopeText = slopeObjects.find((object) => object.isTopSlopeIndicatorText);

    expect(slopeObjects).toHaveLength(2);
    expect(objects.indexOf(slopeArrow!)).toBe(houseBodyIndex + 1);
    expect(objects.indexOf(slopeText!)).toBe(houseBodyIndex + 2);
    expect(slopeArrow?.selectable).toBe(false);
    expect(slopeArrow?.evented).toBe(false);
    expect(slopeArrow?.opacity).toBe(0.07);
    expect(geometry?.width).toBeCloseTo(
      Math.min(Number(houseBody?.width), Number(houseBody?.height)) * 0.051,
      5,
    );
    expect(slopeText?.text).toBe('Desnível 0,70 m');
    expect(slopeText?.opacity).toBe(slopeArrow?.opacity);
  });

  it('mantém a cabeça da seta de desnível estável quando só o comprimento muda', () => {
    const [shortArrow] = createTopSlopeIndicatorObjects({
      angle: 0,
      length: 120,
      width: 16,
      desnivel: 0.7,
    }) as Array<CanvasObject & {points?: Array<{ x: number; y: number }> }>;
    const [longArrow] = createTopSlopeIndicatorObjects({
      angle: 0,
      length: 240,
      width: 16,
      desnivel: 0.7,
    }) as Array<CanvasObject & {points?: Array<{ x: number; y: number }> }>;

    const getHeadLength = (points: Array<{ x: number; y: number }>) => points[3].x - points[1].x;
    const getHeadWidth = (points: Array<{ x: number; y: number }>) => points[4].y - points[2].y;

    expect(shortArrow.points).toBeDefined();
    expect(longArrow.points).toBeDefined();
    expect(getHeadLength(shortArrow.points!)).toBeCloseTo(getHeadLength(longArrow.points!), 5);
    expect(getHeadLength(shortArrow.points!)).toBeCloseTo(31.2, 5);
    expect(getHeadWidth(shortArrow.points!)).toBeCloseTo(42, 5);
  });

  it('inverte a leitura do texto quando a seta de desnível aponta para trás', () => {
    expect(normalizeSlopeLabelAngle(45)).toBe(45);
    expect(normalizeSlopeLabelAngle(170)).toBe(-10);
    expect(normalizeSlopeLabelAngle(-170)).toBe(10);
  });
});

function createPilotisWithSlope(): Record<string, HousePiloti> {
  const pilotis: Record<string, HousePiloti> = {};

  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 3; row++) {
      pilotis[`piloti_${col}_${row}`] = {
        ...DEFAULT_HOUSE_PILOTI,
        nivel: 0.2 + (col * 0.1) + (row * 0.2),
      };
    }
  }

  return pilotis;
}

