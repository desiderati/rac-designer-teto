import {describe, expect, it} from 'vitest';
import {Line, Point, Polygon, Polyline, Rect, Text, util, type Canvas} from 'fabric';
import {
  BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, getResilientPanels, RESILIENT_WALL_HEIGHT,
  type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {orientResilientPlanPoint} from '@/shared/lib/resilient-plan.ts';
import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_STYLE} from '@/shared/config.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {getPilotiIdsFromGroup} from '../../piloti.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {createFabricCanvasDocumentPort} from '../../../ui/adapters/fabric-canvas-document-port.ts';
import {getCanvasGroupObjects, type CanvasGroup, type CanvasObject} from '../../canvas.ts';
import {refreshAutoStairsInViews} from '../../house-auto-stairs.ts';
import {createConfiguredHouseViewGroup} from '../../house-view-groups.ts';
import {applyPilotiDataToGroup, syncPilotiUpdateAcrossViews} from '../../piloti-visual.ts';
import {styleFieldAnalysisPilotis} from '../../field-analysis-preview-style.ts';
import {refreshHouseViewReferenceMarkersInViews} from './house-view-reference-marker.ts';
import {createResilientHouseView} from './resilient-house.strategy.ts';

const canvas = {getWidth: () => 1000, getHeight: () => 800, getObjects: () => []} as unknown as Canvas;
const geometry = getResilientGeometry(DEFAULT_RESILIENT_DEFINITION);
const pilotis = Object.fromEntries(geometry.supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
const initial = {canvas, houseType: 'resiliente18', houseDefinition: DEFAULT_RESILIENT_DEFINITION, pilotis, terrainType: 1} as const;

describe('vistas Fabric da Casa Resiliente', () => {
  it('mostra somente a porta e a passagem na planta com os pilotis do banheiro rotulados BA1 a BA4', () => {
    const params = {...initial, frontSide: 'left', instanceId: 'top', viewType: 'top'} as const;
    const group = createConfiguredHouseViewGroup(params);
    const alternate = createConfiguredHouseViewGroup({
      ...params, houseDefinition: {...DEFAULT_RESILIENT_DEFINITION, windows: ['left-1', 'left-3', 'right-5']},
    });
    const parts = getCanvasGroupObjects(group);
    expect(group.toObject()).toEqual(alternate.toObject());
    expect(parts.some((part) => part.stroke === '#1587ab')).toBe(false);
    expect(parts.filter(({fill}) => fill === HOUSE_2D_STYLE.bathroomPlanBackgroundColor))
      .toEqual([expect.objectContaining({isResilientBathroomFootprint: true})]);
    expect(parts.find(({isHouseBody}) => isHouseBody)?.fill).toBe(HOUSE_2D_STYLE.surfaceBackgroundColor);
    expect(parts.filter((part) => part instanceof Text && ['Pia', 'Vaso', 'Box'].includes(part.text))).toHaveLength(0);
    expect(parts.filter((part) => part.isTopDoorMarker)).toHaveLength(1);

    const bodyCenter = parts.find((part) => part.isHouseBody)!.getRelativeCenterPoint();
    const dockingWallX = bodyCenter.x + geometry.body.width * HOUSE_DEFAULTS.viewScale / 2;
    const dockingWallParts = parts.filter((part) => part instanceof Line && Math.abs(part.getRelativeCenterPoint().x - dockingWallX) < 0.01);
    expect(dockingWallParts.length).toBeGreaterThan(0);
    expect(dockingWallParts.every((part) => {
      const distanceFromPassageCenter = Math.abs(part.getRelativeCenterPoint().y - bodyCenter.y);
      return distanceFromPassageCenter - part.height / 2 >= 40 * HOUSE_DEFAULTS.viewScale - 0.01;
    })).toBe(true);

    expect(parts.filter((part) => part.isPilotiNameLabel).map((part) => [part.pilotiId, part instanceof Text ? part.text : null]))
      .toEqual(expect.arrayContaining([
        ['piloti_0_0', 'A1'],
        ['bathroom_1', 'BA1'], ['bathroom_3', 'BA2'], ['bathroom_2', 'BA3'], ['bathroom_4', 'BA4'],
      ]));
  });

  it.each(['left', 'right'] as const)('orienta entrada e banheiro para %s sem mover IDs do terreno', (frontSide) => {
    const group = createConfiguredHouseViewGroup({...initial, frontSide, instanceId: 't-1', viewType: 'top'});
    const parts = getCanvasGroupObjects(group);
    const body = parts.find((part) => part.isHouseBody)!;
    const marker = parts.find((part) => part.isTopDoorMarker)!;
    const circles = parts.filter((part) => part.isPilotiCircle);
    expect(circles).toHaveLength(16);
    expect(getPilotiIdsFromGroup(group)).toEqual(getAllPilotiIds('resiliente18'));
    const bathroom = circles.find(({pilotiId}) => pilotiId === BATHROOM_PILOTI_IDS[0])!;
    const soil = circles.find(({pilotiId}) => pilotiId === 'piloti_0_0')!;
    const bodyCenter = body.getRelativeCenterPoint();
    const sign = frontSide === 'left' ? 1 : -1;
    expect(marker.doorMarkerSide).toBe(frontSide);
    expect(marker.left - bodyCenter.x).toBeCloseTo(-sign * (body.width + marker.getObjects!()[0].width) / 2);
    expect(marker.top - bodyCenter.y).toBeCloseTo(-sign * 89 / 2);
    expect(Math.sign(bathroom.left - bodyCenter.x)).toBe(sign);
    expect(soil.left - bodyCenter.x).toBeCloseTo(-125);
    const outlineInset = Number(soil.radius) + (PILOTI_STYLE.strokeWidthTopView + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
    expect(soil.top - bodyCenter.y).toBeCloseTo(-body.height / 2 + outlineInset);
  });

  it.each([
    {bathroomDock: 'front', left: [3, 1, 4, 2], right: [2, 4, 1, 3]},
    {bathroomDock: 'rear', left: [1, 3, 2, 4], right: [4, 2, 3, 1]},
    {bathroomDock: 'left', left: [3, 4, 1, 2], right: [2, 1, 4, 3]},
    {bathroomDock: 'right', left: [1, 2, 3, 4], right: [4, 3, 2, 1]},
  ] as const)('numera os BA por linha e posiciona os rótulos dentro do banheiro em $bathroomDock', ({bathroomDock, ...expected}) => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock};
    for (const frontSide of ['left', 'right'] as const) {
      const group = createConfiguredHouseViewGroup({
        ...initial, houseDefinition, frontSide, instanceId: 'top', viewType: 'top',
      });
      const objects = getCanvasGroupObjects(group);
      const labels = objects.filter(({isPilotiNameLabel, pilotiId}) => isPilotiNameLabel && pilotiId?.startsWith('bathroom_'));
      expect(labels).toHaveLength(4);
      const bathroom = objects.find(({isResilientBathroomFootprint}) => isResilientBathroomFootprint)!;
      const footprint = bathroom.getBoundingRect();
      const bathroomCenter = bathroom.getRelativeCenterPoint();
      const across = bathroom.width < bathroom.height ? 'x' : 'y';
      const along = across === 'x' ? 'y' : 'x';
      const crossHalfSpan = (across === 'x' ? bathroom.width : bathroom.height) / 2;
      const {bathroom: nominalBathroom, supports} = getResilientGeometry({...DEFAULT_RESILIENT_DEFINITION, bathroomDock});
      const nominalCenter = orientResilientPlanPoint(nominalBathroom, frontSide);
      const nominalAxis = along === 'x' ? 'x' : 'z';
      for (const [index, id] of expected[frontSide].entries()) {
        const label = labels.find(({pilotiId}) => pilotiId === `bathroom_${id}`)!;
        const circle = objects.find(({pilotiId, isPilotiCircle}) => isPilotiCircle && pilotiId === label.pilotiId)!;
        const nominalSupport = orientResilientPlanPoint(supports.find(({id}) => id === label.pilotiId)!, frontSide);
        const point = circle.getRelativeCenterPoint();
        expect(label.text).toBe(`BA${index + 1}`);
        expect(label.left).toBeCloseTo(circle.left);
        expect(point[along] - bathroomCenter[along])
          .toBeCloseTo((nominalSupport[nominalAxis] - nominalCenter[nominalAxis]) * HOUSE_DEFAULTS.viewScale);
        const edgeDistance = Math.abs(point[across] - bathroomCenter[across]);
        expect(edgeDistance + Number(circle.radius) + (circle.strokeWidth + HOUSE_2D_STYLE.outlineStrokeWidth) / 2)
          .toBeCloseTo(crossHalfSpan);
        const gap = index < 2 ? label.top - circle.top : circle.top - label.top;
        expect(gap - label.height / 2 - Number(circle.radius)).toBeCloseTo(label.height * .3);
        const bounds = label.getBoundingRect();
        expect(bounds.left).toBeGreaterThan(footprint.left);
        expect(bounds.left + bounds.width).toBeLessThan(footprint.left + footprint.width);
        expect(bounds.top).toBeGreaterThan(footprint.top);
        expect(bounds.top + bounds.height).toBeLessThan(footprint.top + footprint.height);
      }
      const lastNameInTopRow = Math.max(...labels.filter(({text}) => text === 'BA1' || text === 'BA2')
        .map((label) => label.top + label.height / 2));
      const firstNameInBottomRow = Math.min(...labels.filter(({text}) => text === 'BA3' || text === 'BA4')
        .map((label) => label.top - label.height / 2));
      expect(lastNameInTopRow).toBeLessThan(firstNameInBottomRow);

      const preview = styleFieldAnalysisPilotis(group, `bathroom_${expected[frontSide][0]}`);
      const previewCenter = bathroom.getRelativeCenterPoint();
      for (const circle of preview.filter(({pilotiId}) => pilotiId?.startsWith('bathroom_'))) {
        const center = circle.getRelativeCenterPoint();
        const hitArea = objects.find(({isPilotiHitArea, pilotiId}) => isPilotiHitArea && pilotiId === circle.pilotiId)!;
        expect(hitArea.getRelativeCenterPoint()).toEqual(center);
        const edgeDistance = Math.abs(center[across] - previewCenter[across]);
        const radius = Number(circle.radius);
        expect(edgeDistance + radius + (PILOTI_STYLE.strokeWidthTopView + HOUSE_2D_STYLE.outlineStrokeWidth) / 2)
          .toBeCloseTo(crossHalfSpan);
        expect(edgeDistance + radius + circle.strokeWidth / 2)
          .toBeLessThanOrEqual(crossHalfSpan + HOUSE_2D_STYLE.outlineStrokeWidth / 2);
      }
    }
  });

  it('mantém a passagem frontal na posição escolhida e representa o caimento nas elevações', () => {
    const houseDefinition: ResilientDefinition = {
      ...DEFAULT_RESILIENT_DEFINITION,
      bathroomDock: 'front', bathroomSlot: 0, adjustments: {front: 0, rear: 2},
      doorPanel: 'rear-1', windows: ['left-1', 'right-2', 'right-5'], roofSlope: 'right',
    };
    const params = {...initial, frontSide: 'left', houseDefinition} as const;
    const top = createConfiguredHouseViewGroup({...params, instanceId: 'top', viewType: 'top'});
    const parts = getCanvasGroupObjects(top);
    const body = parts.find((part) => part.isHouseBody)!.getRelativeCenterPoint();
    const scale = HOUSE_DEFAULTS.viewScale;
    const wallX = body.x - 305 * scale;
    const passageY = body.y - 28 * scale;
    const dockingWall = parts.filter((part) => part instanceof Line && Math.abs(part.getRelativeCenterPoint().x - wallX) < 0.01);
    expect(dockingWall.length).toBeGreaterThan(0);
    for (const part of dockingWall) {
      const center = part.getRelativeCenterPoint();
      expect(Math.abs(center.y - passageY) - part.height / 2).toBeGreaterThanOrEqual(40 * scale - 0.01);
    }

    const elevationParams = {...params, instanceId: 'side2', viewType: 'side2'} as const;
    const lowSide = createConfiguredHouseViewGroup(elevationParams);
    const highSide = createConfiguredHouseViewGroup({...elevationParams, houseDefinition: {...houseDefinition, roofSlope: 'left'}});
    const roofBand = (group: CanvasGroup) => getCanvasGroupObjects(group)
      .find((part) => !part.isGroundElement && part instanceof Polygon && part.width > 100)!;
    expect(roofBand(lowSide).width).toBeCloseTo(610 * scale);
    expect(roofBand(highSide).height - roofBand(lowSide).height).toBeCloseTo(43 * scale);
  });

  it('gera a escada na entrada com apenas a planta e restaura o desenho completo', async () => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'left-1'};
    const plant = createConfiguredHouseViewGroup({...initial, houseDefinition, instanceId: 't-1', viewType: 'top'});
    const stairInputs = {
      houseType: 'resiliente18' as const, sideMappings: {top: null, bottom: null, left: null, right: null},
      pilotis, elevationViews: [],
    };
    expect(refreshAutoStairsInViews({...stairInputs, topView: [{instanceId: 't-1', group: plant}]})).toBe(true);
    const originalParts = getCanvasGroupObjects(plant);
    const originalBody = originalParts.find(({isHouseBody}) => isHouseBody)!;
    const originalStair = originalParts.find(({isAutoStairs}) => isAutoStairs)!;
    const offsetFromBody = originalStair.top - originalBody.top;

    const exported = createFabricCanvasDocumentPort({getObjects: () => [plant]} as never).exportCanvasDocument();
    const legacyParts = exported.objects[0].children!;
    const legacyBody = legacyParts.find(({metadata}) => metadata?.isHouseBody)!.geometry!;
    const legacyMarker = legacyParts.find(({metadata}) => metadata?.isTopDoorMarker)!.geometry!;
    legacyMarker.top = legacyBody.top! - legacyBody.height! / 2;
    const received: CanvasGroup[] = [];
    const destination = createFabricCanvasDocumentPort({
      getObjects: () => received,
      clear: () => { received.length = 0; },
      loadFromJSON: async ({objects}: {objects: Record<string, unknown>[]}) => {
        received.push(...await util.enlivenObjects<CanvasGroup>(objects));
      },
      renderAll: () => undefined, requestRenderAll: () => undefined,
    } as never);
    expect(await destination.loadCanvasDocument(JSON.parse(JSON.stringify(exported)))).toBe(true);
    expect(received[0].houseInstanceId).toBe('t-1');
    const parts = getCanvasGroupObjects(received[0]);
    expect(parts.filter((part) => part.isPilotiCircle)).toHaveLength(16);
    const body = parts.find(({isHouseBody}) => isHouseBody)!;
    const marker = parts.find((part) => part.isTopDoorMarker)!;
    const stair = parts.find((part) => part.isAutoStairs)!;
    expect(marker.doorMarkerSide).toBe('top');
    expect(stair.left).toBeCloseTo(marker.left);
    expect(stair.top - body.top).toBeCloseTo(offsetFromBody);
    expect(marker.top + marker.getObjects!()[0].height / 2).toBeCloseTo(body.top - body.height / 2);
    expect(parts.indexOf(stair)).toBeLessThan(parts.indexOf(marker));
    const markerBounds = marker.getBoundingRect();
    const steps = stair.getObjects!().slice(1);
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      const stepBounds = step.getBoundingRect();
      expect(stepBounds.top + stepBounds.height).toBeLessThan(markerBounds.top);
    }

    const updatedPilotis = Object.fromEntries(Object.keys(pilotis).map((id) => [id, {...pilotis[id], nivel: .8}]));
    expect(refreshAutoStairsInViews({
      ...stairInputs, pilotis: updatedPilotis, topView: [{instanceId: 't-1', group: received[0]}],
    })).toBe(true);
    const updatedStair = getCanvasGroupObjects(received[0]).find((part) => part.isAutoStairs)!;
    expect(updatedStair.left).toBeCloseTo(marker.left);
    expect(updatedStair.stairsHeight).toBeGreaterThan(stair.stairsHeight!);
  });

  it.each(['left', 'right'] as const)('alinha a porta à fachada e limita o contato com o anel na prévia ampliada, orientação %s', (frontSide) => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'right-1'};
    const group = createConfiguredHouseViewGroup({...initial, houseDefinition, frontSide, viewType: 'top', instanceId: 'top'});
    const assertClearance = () => {
      const objects = getCanvasGroupObjects(group);
      const marker = objects.find(({isTopDoorMarker}) => isTopDoorMarker)!;
      const body = objects.find(({isHouseBody}) => isHouseBody)!;
      const rectangle = marker.getBoundingRect();
      const normalSign = frontSide === 'left' ? 1 : -1;
      const contour = marker.getObjects!()[0];
      const offset = normalSign * (marker.top - body.top) - (body.height + contour.height) / 2;
      expect(offset).toBeCloseTo(0, 6);
      expect(marker.left - body.left).toBeCloseTo(-normalSign * 122);
      const gaps = objects.filter(({isPilotiCircle}) => isPilotiCircle).map((circle) => {
        const {x, y} = circle.getCenterPoint();
        const dx = Math.max(0, rectangle.left - x, x - rectangle.left - rectangle.width);
        const dy = Math.max(0, rectangle.top - y, y - rectangle.top - rectangle.height);
        return Math.hypot(dx, dy) - Number(circle.radius) - circle.strokeWidth / 2;
      });
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-2.75);
    };
    assertClearance();
    styleFieldAnalysisPilotis(group, frontSide === 'left' ? 'piloti_0_2' : 'piloti_3_0');
    assertClearance();
  });

  it('mantém a porta principal só na vista frontal, preservando o lado de terreno', () => {
    const views = (['front', 'back', 'side1', 'side2'] as const).map((viewType) =>
      createConfiguredHouseViewGroup({...initial, frontSide: 'right', instanceId: viewType, viewType}));
    expect(views.map((group) => group.houseSide)).toEqual(['right', 'left', 'bottom', 'top']);
    const doorCounts = views.map((group) => getCanvasGroupObjects(group).filter((part) => part.isHouseDoor).length);
    expect(doorCounts).toEqual([1, 0, 0, 0]);
    expect(getCanvasGroupObjects(views[0]).find((part) => part.isHouseBody)?.width).toBe(150);
  });

  it.each(['left', 'right'] as const)('desenha a altura real de cada face e as faixas de piso e viga para %s', (frontSide) => {
    const scale = HOUSE_DEFAULTS.viewScale;
    const parts = {
      main: {highBandHeight: 65, lowBandHeight: 22},
      bathroom: {highBandHeight: 19, lowBandHeight: 0},
    } as const;
    for (const part of ['main', 'bathroom'] as const) {
      const {highBandHeight, lowBandHeight} = parts[part];
      for (const [viewType, bandHeight] of [['side1', highBandHeight], ['side2', lowBandHeight]] as const) {
        const group = createResilientHouseView({...initial, frontSide, viewType, part});
        const objects = getCanvasGroupObjects(group);
        const band = objects.find((object) => object instanceof Polygon)!;
        expect(band.fill).toBe('#B6D7EC');
        expect(band.height).toBeCloseTo(bandHeight * scale + 2 * Number(band.strokeWidth));
        const walls = objects.filter((object) => object instanceof Polyline && !(object instanceof Polygon));
        expect(walls).toHaveLength(1);
        const [wall] = walls;
        expect(wall.height).toBeCloseTo(RESILIENT_WALL_HEIGHT * scale);
        expect(band.top + band.height).toBeCloseTo(wall.top);
        expect(band.left).toBeCloseTo(wall.left);
        expect(band.width).toBeCloseTo(wall.width);
        const [floor, beam] = objects.filter(({isHouseFoundation}) => isHouseFoundation);
        expect(floor.height).toBeCloseTo(HOUSE_DIMENSIONS.structure.floorHeight * scale);
        expect(beam.height).toBeCloseTo(HOUSE_DIMENSIONS.structure.floorBeamHeight * scale);
        expect(floor.top + floor.height).toBeCloseTo(beam.top);
        expect(beam.top + beam.height).toBeCloseTo(objects.find(({isPilotiRect}) => isPilotiRect)!.top);
      }
    }
  });

  it.each([
    {bathroomDock: 'rear', frontSide: 'left', viewType: 'back', leftId: 'bathroom_4', rightId: 'bathroom_3'},
    {bathroomDock: 'rear', frontSide: 'right', viewType: 'back', leftId: 'bathroom_4', rightId: 'bathroom_3'},
    {bathroomDock: 'left', frontSide: 'left', viewType: 'front', leftId: 'bathroom_3', rightId: 'bathroom_1'},
    {bathroomDock: 'left', frontSide: 'right', viewType: 'side1', leftId: 'bathroom_4', rightId: 'bathroom_3'},
  ] as const)('desenha o terreno do banheiro em $bathroomDock, vista $viewType e orientação $frontSide', ({
    bathroomDock, frontSide, viewType, leftId, rightId,
  }) => {
    const levels = {
      ...pilotis,
      [leftId]: {...DEFAULT_HOUSE_PILOTI, nivel: 0.15},
      [rightId]: {...DEFAULT_HOUSE_PILOTI, nivel: 0.65},
    };
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock};
    const group = createConfiguredHouseViewGroup({
      ...initial, frontSide, viewType, part: 'bathroom', houseDefinition, instanceId: 'bathroom', pilotis: levels,
    });
    const assertTerrain = (levelDifference: number) => {
      const objects = getCanvasGroupObjects(group);
      const ground = objects.find((object) => object.isGroundLine && object instanceof Polyline) as Polyline | undefined;
      expect(ground).toBeDefined();
      expect(objects.some(({isGroundFill}) => isGroundFill)).toBe(true);
      expect(objects.filter(({isNivelLabel}) => isNivelLabel)).toHaveLength(2);
      expect(ground!.points.at(-1)!.y - ground!.points[0].y)
        .toBeCloseTo(levelDifference * 100 * HOUSE_DEFAULTS.viewScale);
    };
    assertTerrain(0.5);
    applyPilotiDataToGroup(group, {...levels, [leftId]: {...DEFAULT_HOUSE_PILOTI, nivel: 0.4}});
    assertTerrain(0.25);
  });

  it.each([
    {
      bathroomDock: 'rear', frontSide: 'left', dockingView: 'back', passageView: 'front',
      visibleBathroomPilotis: [[1, 2], [3, 4], [1, 3], [2, 4]],
    },
    {
      bathroomDock: 'left', frontSide: 'right', dockingView: 'side1', passageView: 'side2',
      visibleBathroomPilotis: [[1, 3], [2, 4], [3, 4], [1, 2]],
    },
  ] as const)('separa as elevações com banheiro em $bathroomDock na orientação $frontSide', ({
    bathroomDock, frontSide, dockingView, passageView, visibleBathroomPilotis,
  }) => {
    const definition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock};
    const viewTypes = ['front', 'back', 'side1', 'side2'] as const;
    for (const [index, viewType] of viewTypes.entries()) {
      const params = {...initial, viewType, houseDefinition: definition, frontSide};
      const main = getCanvasGroupObjects(createResilientHouseView({...params, part: 'main'}));
      const bathroom = getCanvasGroupObjects(createResilientHouseView({...params, part: 'bathroom'}));
      const mainSupports = main.filter(({isPilotiRect}) => isPilotiRect);
      const bathroomSupports = bathroom.filter(({isPilotiRect}) => isPilotiRect);

      expect(main.filter(({isHouseFoundation}) => isHouseFoundation)).toHaveLength(2);
      expect(bathroom.filter(({isHouseFoundation}) => isHouseFoundation)).toHaveLength(2);
      expect(main.filter((part) => part instanceof Polygon)).toHaveLength(1);
      expect(mainSupports).toHaveLength(viewType === 'front' || viewType === 'back' ? 3 : 4);
      expect(mainSupports.every(({pilotiId}) => pilotiId?.startsWith('piloti_'))).toBe(true);
      expect(bathroomSupports.map(({pilotiId}) => pilotiId))
        .toEqual(visibleBathroomPilotis[index].map((id) => `bathroom_${id}`));
      expect(main.filter(({isHouseDoor}) => isHouseDoor)).toHaveLength(viewType === 'front' ? 1 : 0);
      const mainWindows = main.filter((object) => object instanceof Rect && object.height === 70 * HOUSE_DEFAULTS.viewScale);
      expect(mainWindows.map(({fill}) => fill)).toEqual(viewType === 'back' ? [] : ['#fff']);
      expect(bathroom.some(({isHouseDoor}) => isHouseDoor)).toBe(false);
      const bathroomWindows = bathroom.filter((object) => object instanceof Rect && object.height === 45 * HOUSE_DEFAULTS.viewScale);
      expect(bathroomWindows.map(({fill}) => fill)).toEqual(viewType === dockingView ? ['#fff'] : []);
      const mainJoints = main.filter((object) => object instanceof Line);
      const bathroomJoints = bathroom.filter((object) => object instanceof Line);
      expect(mainJoints).toHaveLength(viewType === 'front' || viewType === 'back' ? 2 : 4);
      expect(bathroomJoints).toHaveLength(viewType === dockingView || viewType === passageView ? 1 : 0);
      const opening = bathroom.find((part) => part instanceof Rect && Math.abs(part.height - 191 * HOUSE_DEFAULTS.viewScale) < 0.01);
      expect(Boolean(opening)).toBe(viewType === passageView);
      const elevationBounds = bathroom.find(({isHouseBody}) => isHouseBody)!;
      const floor = bathroom.find(({isHouseFoundation}) => isHouseFoundation)!;
      expect(elevationBounds.width).toBeCloseTo(floor.width);
      expect(elevationBounds.left).toBeCloseTo(floor.left);
    }
  });

  it('mantém o vão da passagem inteiro nas fachadas que intersectam juntas', () => {
    const group = createResilientHouseView({...initial, viewType: 'back', part: 'main'});
    const objects = getCanvasGroupObjects(group);
    const joints = objects.filter((object) => object instanceof Line);
    const openings = objects.filter((object) => object instanceof Rect && object.height === 191 * HOUSE_DEFAULTS.viewScale);
    expect(joints).toHaveLength(2);
    expect(openings).toHaveLength(1);
    const [passage] = openings;
    expect(passage.width).toBe(80 * HOUSE_DEFAULTS.viewScale);
    expect(joints.every((joint) => {
      return joint.left > passage.left && joint.left < passage.left + passage.width
        && objects.indexOf(joint) < objects.indexOf(passage);
    })).toBe(true);
  });

  it('mostra uma referência por direção na planta e ancora o lado exposto no banheiro', () => {
    const plant = createResilientHouseView({...initial, viewType: 'top', frontSide: 'left'});
    const makeView = (viewType: 'front' | 'back' | 'side1' | 'side2') => {
      const group = createResilientHouseView({...initial, viewType, frontSide: 'left'});
      return [{instanceId: `${viewType}_1`, group, side: group.houseSide}];
    };
    const inputs = {
      houseType: 'resiliente18' as const,
      topViews: [{instanceId: 'top_1', group: plant}],
      elevationViews: {front: makeView('front'), back: makeView('back'), side1: makeView('side1'), side2: makeView('side2')},
    };

    refreshHouseViewReferenceMarkersInViews(inputs);

    const views = Object.values(inputs.elevationViews).flat();
    const title = (group: CanvasGroup) =>
      getCanvasGroupObjects(group).find(({isHouseViewReferenceMarker}) => isHouseViewReferenceMarker)?.text;
    expect(views.map(({group}) => title(group))).toEqual(['Lateral esquerda', 'Lateral direita', 'Vista superior', 'Vista inferior']);

    const planMarkers = () => getCanvasGroupObjects(plant).filter(({isHouseViewReferenceMarker}) => isHouseViewReferenceMarker);
    const markers = planMarkers();
    expect(markers).toHaveLength(4);
    const boxes = markers.map((marker) => marker.getBoundingRect());
    for (const [index, box] of boxes.entries()) {
      for (const other of boxes.slice(index + 1)) {
        const overlap = box.left < other.left + other.width && other.left < box.left + box.width
          && box.top < other.top + other.height && other.top < box.top + box.height;
        expect(overlap).toBe(false);
      }
    }
    const footprint = getCanvasGroupObjects(plant).find((object) => object.isResilientBathroomFootprint)!;
    const center = footprint.getRelativeCenterPoint();
    const right = markers.find((object) => object.houseViewReferenceMarkerLabel === 'Lateral direita')!.getRelativeCenterPoint();
    expect(right.y).toBeCloseTo(center.y);
    expect(right.x).toBeGreaterThan(center.x + footprint.width / 2);

    refreshHouseViewReferenceMarkersInViews({
      ...inputs,
      elevationViews: {...inputs.elevationViews, side1: inputs.elevationViews.side1.slice(1)},
    });
    expect(planMarkers()).toHaveLength(3);
    expect(planMarkers().some(({houseViewReferenceMarkerLabel}) => houseViewReferenceMarkerLabel === 'Vista superior')).toBe(false);
  });

  it.each(['front', 'rear', 'left', 'right'] as const)(
    'projeta as quatro direções e dimensiona seus títulos com o banheiro em %s', (bathroomDock) => {
      const houseDefinition = {
        ...DEFAULT_RESILIENT_DEFINITION, bathroomDock, doorPanel: bathroomDock === 'front' ? 'rear-1' : 'front-1', windows: [],
      };
      const physical = getResilientGeometry(houseDefinition);
      for (const frontSide of ['left', 'right'] as const) {
        const params = {...initial, houseDefinition, frontSide};
        const resilientPlan = {
          houseDefinition, preAssignedSides: {front: frontSide},
          sideMappings: {top: null, bottom: null, left: null, right: null},
          views: {top: [], front: [], back: [], side1: [], side2: []},
        };
        const makeView = (viewType: 'front' | 'back' | 'side1' | 'side2') => {
          const instanceId = `${viewType}_1`;
          const group = createConfiguredHouseViewGroup({...params, instanceId, viewType, elevationScale: 0.65});
          return [{instanceId, group, side: group.houseSide}];
        };
        const top = createConfiguredHouseViewGroup({...params, instanceId: 'top', viewType: 'top'});
        const elevationViews = {front: makeView('front'), back: makeView('back'), side1: makeView('side1'), side2: makeView('side2')};
        refreshHouseViewReferenceMarkersInViews({
          houseType: 'resiliente18', resilientPlan, topViews: [{group: top, instanceId: 'top'}], elevationViews,
        });

        const opposite = {front: 'rear', rear: 'front', left: 'right', right: 'left'}[bathroomDock];
        const faces = {front: 'front', back: 'rear', side1: 'left', side2: 'right'} as const;
        for (const [viewType, [{group}]] of Object.entries(elevationViews)) {
          const face = faces[viewType as keyof typeof faces];
          const objects = getCanvasGroupObjects(group);
          const supports = objects.filter(({isPilotiRect}) => isPilotiRect).map(({pilotiId}) => pilotiId!);
          const floors = objects.filter(({isHouseFoundation}) => isHouseFoundation);
          const longFace = face === 'left' || face === 'right';
          const contact = face === bathroomDock;
          const parts = contact || face === opposite ? ['main'] : ['main', 'bathroom'];
          expect(floors.map(({houseViewPart}) => houseViewPart)).toEqual(parts.flatMap((part) => [part, part]));
          expect(supports.some((id) => id.startsWith('bathroom_'))).toBe(parts.includes('bathroom'));
          expect(supports.some((id) => id.startsWith('piloti_'))).toBe(parts.includes('main'));
          expect(objects.filter(({isGroundLine}) => isGroundLine)).toHaveLength(1);
          const walls = objects.filter((object) => !object.isGroundElement && object instanceof Polyline && !(object instanceof Polygon));
          expect(walls.map(({fill}) => fill)).toEqual(parts.map((part) => part === 'main'
            ? HOUSE_2D_STYLE.panelBackgroundColor : '#d0d8db'));
          const projections = objects.filter(({stroke}) => stroke === '#1c637d');
          const passages = objects.filter(({fill}) => fill === '#d9edf7');
          expect(projections).toHaveLength(contact ? 3 : 0);
          expect(objects.some((object) => object.pilotiId?.startsWith('bathroom_') && object instanceof Line)).toBe(false);
          expect(passages).toHaveLength(contact ? 1 : 0);
          if (contact) {
            expect(supports).toHaveLength(longFace ? 4 : 3);
            const [outline, ...overlaidSupports] = projections;
            expect(outline).toBeInstanceOf(Polygon);
            const {points} = outline as Polygon;
            expect(points).toHaveLength(4);
            expect(Math.abs(points[0].y - points[1].y)).toBeCloseTo(19 * 0.65);
            expect(outline.width).toBeCloseTo(244 * 0.65);
            expect(objects.indexOf(outline)).toBeLessThan(objects.indexOf(passages[0]));
            expect(passages[0].width).toBeCloseTo(80 * 0.65);
            const axis = longFace ? 'z' : 'x';
            const side = group.houseSide!;
            const worldSupports = physical.supports.filter(({id}) => id.startsWith('bathroom_'))
              .map((point) => orientResilientPlanPoint(point, frontSide));
            const edge = (side === 'top' || side === 'left' ? Math.min : Math.max)(...worldSupports.map((point) => point[axis]));
            const visible = worldSupports.filter((point) => point[axis] === edge);
            const bodyX = objects.find(({isHouseBody}) => isHouseBody)!.getRelativeCenterPoint().x;
            expect(overlaidSupports.map(({pilotiId}) => pilotiId)).toEqual(visible.map(({id}) => id));
            for (const [index, support] of overlaidSupports.entries()) {
              expect(support).toBeInstanceOf(Rect);
              expect(support.width).toBeCloseTo(HOUSE_DIMENSIONS.piloti.width * 0.65);
              const screenAxis = longFace ? 'x' : 'z';
              const direction = side === 'top' || side === 'right' ? -1 : 1;
              expect(support.getRelativeCenterPoint().x - bodyX).toBeCloseTo(direction * visible[index][screenAxis] * 0.65);
            }
            for (const projection of projections) {
              expect(projection).toMatchObject({fill: 'rgba(28, 99, 125, 0.16)', strokeDashArray: [6, 4], selectable: false, evented: false});
              expect(projection.isHouseFoundation || projection.isPilotiRect || projection.isGroundElement).toBeFalsy();
            }
          }
          if (parts.length === 2) {
            const [left, right] = [floors[0], floors[2]].sort((a, b) => a.left - b.left);
            expect(left.left + left.width).toBeCloseTo(right.left);
            expect(left.top).toBeCloseTo(right.top);
          }
          const caption = objects.find(({isHouseViewReferenceMarker}) => isHouseViewReferenceMarker) as Text;
          const firstY = Math.min(...objects.filter((object) => object !== caption).map((object) => object.getBoundingRect().top));
          const {top, height} = caption.getBoundingRect();
          expect(caption.fontSize).toBeCloseTo(18.2);
          expect(firstY - top - height).toBeGreaterThan(4);
        }
        {
          const contact = elevationViews[{front: 'front', rear: 'back', left: 'side1', right: 'side2'}[bathroomDock] as keyof typeof elevationViews][0];
          const planObjects = getCanvasGroupObjects(top);
          const marker = planObjects.find(({isHouseViewReferenceMarker, houseViewReferenceMarkerSide}) =>
            isHouseViewReferenceMarker && houseViewReferenceMarkerSide === contact.side)!;
          const body = planObjects.find(({isHouseBody}) => isHouseBody)!;
          const bathroom = planObjects.find(({isResilientBathroomFootprint}) => isResilientBathroomFootprint)!.getBoundingRect();
          const vertical = contact.side === 'top' || contact.side === 'bottom';
          const tangentAxis = vertical ? 'x' : 'y';
          expect(marker.getRelativeCenterPoint()[tangentAxis]).toBeCloseTo(body.getRelativeCenterPoint()[tangentAxis]);
          const paintedMarker = getCanvasGroupObjects(marker).filter(({fill}) => fill !== 'transparent');
          expect(paintedMarker).toHaveLength(2);
          for (const part of paintedMarker) {
            const markerBounds = part.getBoundingRect();
            const start = vertical ? 'top' : 'left';
            const size = vertical ? 'height' : 'width';
            if (contact.side === 'top' || contact.side === 'left') {
              expect(markerBounds[start] + markerBounds[size]).toBeLessThan(bathroom[start]);
            } else {
              expect(markerBounds[start]).toBeGreaterThan(bathroom[start] + bathroom[size]);
            }
          }
        }
      }
    },
  );

  it('acompanha a altura dos pilotis projetados sem mudar o terreno da casa', () => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: 'left'} as const;
    const params = {...initial, houseDefinition, frontSide: 'left'} as const;
    const elevation = createConfiguredHouseViewGroup({...params, instanceId: 'elevacao', viewType: 'side1'});
    const plant = createConfiguredHouseViewGroup({...params, instanceId: 'planta', viewType: 'top'});
    const projections = () => getCanvasGroupObjects(elevation).filter(({stroke, pilotiId}) => stroke === '#1c637d' && pilotiId);
    const groundPoints = () => {
      const line = getCanvasGroupObjects(elevation).find(({isGroundLine}) => isGroundLine) as Polyline;
      return line.points.map((point) => new Point(point).subtract(line.pathOffset).transform(line.calcTransformMatrix()));
    };
    const [{pilotiId: id, height: defaultHeight}] = projections();
    const edited = {height: 2, nivel: .5, isMaster: false};
    const views = {
      top: [{instanceId: 'planta', group: plant}], side1: [{instanceId: 'elevacao', group: elevation}],
      front: [], back: [], side2: [],
    };
    const topOf = (object: CanvasObject) => object.getCenterPoint().y - object.height / 2;
    const originalTop = topOf(projections()[0]);
    const originalGround = groundPoints();
    const recorded = {...pilotis, [id!]: {...DEFAULT_HOUSE_PILOTI, height: 1.5, nivel: .35}};
    applyPilotiDataToGroup(elevation, recorded);
    expect(projections()[0].height).toBeCloseTo(defaultHeight * 1.5);
    expect(topOf(projections()[0])).toBeCloseTo(originalTop);

    syncPilotiUpdateAcrossViews(id!, {...recorded, [id!]: edited}, edited, views, []);
    expect(projections()[0].height).toBeCloseTo(defaultHeight * 2);
    expect(topOf(projections()[0])).toBeCloseTo(originalTop);
    expect(projections()[1].height).toBeCloseTo(defaultHeight);
    expect(getCanvasGroupObjects(elevation).some((object) => object.pilotiId === id && object instanceof Line)).toBe(false);
    for (const [index, point] of groundPoints().entries()) {
      expect(point.x).toBeCloseTo(originalGround[index].x);
      expect(point.y).toBeCloseTo(originalGround[index].y);
    }
    expect(getPilotiIdsFromGroup(elevation).every((pilotiId) => !pilotiId.startsWith('bathroom_'))).toBe(true);
    expect(getPilotiIdsFromGroup(plant)).toContain(id);
  });

  it.each([
    {bathroomDock: 'left', frontSide: 'left', viewType: 'front', extendsLeft: true},
    {bathroomDock: 'left', frontSide: 'right', viewType: 'back', extendsLeft: false},
    {bathroomDock: 'right', frontSide: 'left', viewType: 'back', extendsLeft: true},
    {bathroomDock: 'right', frontSide: 'right', viewType: 'front', extendsLeft: false},
  ] as const)('estende o terreno além do banheiro $bathroomDock na elevação $viewType, orientação $frontSide', ({
    bathroomDock, frontSide, viewType, extendsLeft,
  }) => {
    const houseDefinition: ResilientDefinition = {
      ...DEFAULT_RESILIENT_DEFINITION, bathroomDock,
      windows: getResilientPanels(bathroomDock).filter((panel) => panel.available).slice(0, 3).map(({id}) => id),
    };
    const group = createConfiguredHouseViewGroup({...initial, houseDefinition, frontSide, instanceId: viewType, viewType});
    const groundPoints = (drawing: CanvasGroup) => {
      const parts = getCanvasGroupObjects(drawing);
      const line = parts.find((part): part is CanvasObject & Polyline => part.isGroundLine === true && part instanceof Polyline)!;
      const fill = parts.find((part): part is CanvasObject & Polyline => part.isGroundFill === true && part instanceof Polyline)!;
      expect(line.points.every((point, index) => index === 0 || point.x > line.points[index - 1].x)).toBe(true);
      expect(fill.points.slice(-2).map(({x}) => x)).toEqual([line.points.at(-1)!.x, line.points[0].x]);
      const padding = HOUSE_DEFAULTS.viewPadding * HOUSE_DEFAULTS.viewScale;
      expect(line.points[0].x).toBeCloseTo(drawing.groundViewLeftX! - padding);
      expect(line.points.at(-1)!.x).toBeCloseTo(drawing.groundViewRightX! + padding);
      return line.points;
    };
    const before = groundPoints(group);
    expect(before.at(-1)!.x - before[0].x).toBeCloseTo(261);

    const exported = createFabricCanvasDocumentPort({getObjects: () => [group]} as never).exportCanvasDocument();
    expect(exported.objects[0].children?.filter((part) => part.metadata?.isHouseFoundation)).toHaveLength(4);
    const exteriorPiloti = getCanvasGroupObjects(group)
      .filter((part) => part.isPilotiRect && BATHROOM_PILOTI_IDS.some((id) => part.pilotiId === id))
      .reduce((outer, piloti) => ((piloti.left < outer.left) === extendsLeft ? piloti : outer));
    const editedPilotis = {...pilotis, [exteriorPiloti.pilotiId!]: {...DEFAULT_HOUSE_PILOTI, nivel: 0.82}};
    applyPilotiDataToGroup(group, editedPilotis, {showAllElevationNivelLabels: true});

    const after = groundPoints(group);
    expect(after.at(-1)!.x - after[0].x).toBeCloseTo(261);
    const [left, right] = [after[0], after.at(-1)!];
    expect((extendsLeft ? left.y - right.y : right.y - left.y)).toBeCloseTo((0.82 - DEFAULT_HOUSE_PILOTI.nivel) * 50);
  });
  it.each([
    {doorPanel: 'front-1', bathroomDock: 'rear', viewType: 'front', left: 'left', right: 'right'},
    {doorPanel: 'rear-1', bathroomDock: 'left', viewType: 'back', left: 'right', right: 'left'},
    {doorPanel: 'left-1', bathroomDock: 'rear', viewType: 'side1', left: 'top', right: 'bottom'},
    {doorPanel: 'right-5', bathroomDock: 'rear', viewType: 'side2', left: 'bottom', right: 'top'},
  ] as const)('mantém escadas e níveis coerentes para $doorPanel em ambas as orientações', ({
    doorPanel, bathroomDock, viewType, left, right,
  }) => {
    const definition: ResilientDefinition = {
      ...DEFAULT_RESILIENT_DEFINITION, doorPanel, bathroomDock,
      windows: getResilientPanels(bathroomDock, doorPanel).filter((panel) => panel.available).slice(0, 3).map(({id}) => id),
    };
    const unevenPilotis = Object.fromEntries(geometry.supports.map(({id, x, z}) =>
      [id, {...DEFAULT_HOUSE_PILOTI, nivel: 0.5 + (x + z) / 1000}]));
    for (const frontSide of ['left', 'right'] as const) {
      const common = {...initial, frontSide, houseDefinition: definition, pilotis: unevenPilotis};
      const top = createConfiguredHouseViewGroup({...common, instanceId: 'top', viewType: 'top'});
      const elevation = createConfiguredHouseViewGroup({...common, instanceId: viewType, viewType});
      const expectedSide = frontSide === 'left' ? left : right;
      const otherViews = (['front', 'back', 'side1', 'side2'] as const)
        .filter((otherView) => viewType !== otherView)
        .map((otherView) => createConfiguredHouseViewGroup({...common, instanceId: otherView, viewType: otherView}));
      const args = {
        houseType: 'resiliente18' as const, pilotis: unevenPilotis,
        sideMappings: {top: null, bottom: null, left: null, right: null},
        topView: [{group: top, instanceId: 'top'}], elevationViews: [],
      };
      const marker = getCanvasGroupObjects(top).find((part) => part.isTopDoorMarker)!;
      expect(marker.doorMarkerSide).toBe(expectedSide);
      expect(elevation.houseSide).toBe(expectedSide);
      expect(otherViews.every((view) => !getCanvasGroupObjects(view).find((part) => part.isHouseDoor))).toBe(true);
      expect(refreshAutoStairsInViews(args)).toBe(true);
      const initialStair = getCanvasGroupObjects(top).find((part) => part.isAutoStairs)!;
      const vertical = expectedSide === 'left' || expectedSide === 'right';
      expect(vertical ? initialStair.top : initialStair.left).toBeCloseTo(vertical ? marker.top : marker.left);

      const axis = vertical ? 'top' : 'left';
      getCanvasGroupObjects(top).filter(({isPilotiCircle}) => isPilotiCircle).forEach((circle) => {
        circle.set(axis, circle[axis] + 5);
      });
      refreshAutoStairsInViews({...args, elevationViews: [{group: elevation, instanceId: viewType}]});
      const plantStair = getCanvasGroupObjects(top).find((part) => part.isAutoStairs)!;
      const elevationStair = getCanvasGroupObjects(elevation).find((part) => part.isAutoStairs)!;
      expect(plantStair.stairsHeight).toBe(initialStair.stairsHeight);
      expect(plantStair.stairsNivelLeft).toBe(initialStair.stairsNivelLeft);
      expect(plantStair.stairsNivelRight).toBe(initialStair.stairsNivelRight);
      expect(elevationStair.stairsHeight).toBe(plantStair.stairsHeight);
      expect(elevationStair.stairsStepCount).toBe(plantStair.stairsStepCount);
      expect(elevationStair.height).toBeCloseTo(vertical ? plantStair.width : plantStair.height);
      const reversedAxis = expectedSide === 'right' || expectedSide === 'top';
      expect(elevationStair.stairsNivelLeft).toBe(reversedAxis ? plantStair.stairsNivelRight : plantStair.stairsNivelLeft);
      expect(elevationStair.stairsNivelRight).toBe(reversedAxis ? plantStair.stairsNivelLeft : plantStair.stairsNivelRight);
    }
  });

});
