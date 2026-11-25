import {describe, expect, it} from 'vitest';
import {Line, Polyline, Text, util, type Canvas} from 'fabric';
import {
  BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, getResilientPanels, type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {HOUSE_DEFAULTS} from '@/shared/config.ts';
import {getPilotiIdsFromGroup} from '../../piloti.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {createFabricCanvasDocumentPort} from '../../../ui/adapters/fabric-canvas-document-port.ts';
import {getCanvasGroupObjects, type CanvasGroup, type CanvasObject} from '../../canvas.ts';
import {refreshAutoStairsInViews} from '../../house-auto-stairs.ts';
import {createConfiguredHouseViewGroup} from '../../house-view-groups.ts';
import {applyPilotiDataToGroup} from '../../piloti-visual.ts';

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
    expect(parts.some((part) => part.stroke === '#1587ab' || part.fill === '#eff9fc')).toBe(false);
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
        ['bathroom_1', 'BA1'], ['bathroom_2', 'BA2'], ['bathroom_3', 'BA3'], ['bathroom_4', 'BA4'],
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
    expect(marker.left - bodyCenter.x).toBeCloseTo(-sign * body.width / 2);
    expect(marker.top - bodyCenter.y).toBeCloseTo(-sign * 89 / 2);
    expect(Math.sign(bathroom.left - bodyCenter.x)).toBe(sign);
    expect(soil.left - bodyCenter.x).toBeCloseTo(-125);
    expect(soil.top - bodyCenter.y).toBeCloseTo(-67.5);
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
    const eaves = (group: CanvasGroup) => getCanvasGroupObjects(group).filter((part) => part instanceof Line && part.width > 100);
    expect(eaves(highSide)).toHaveLength(0);
    expect(eaves(lowSide)).toHaveLength(1);
    expect(eaves(lowSide)[0].width).toBeCloseTo(610 * scale);
  });

  it('gera a escada na entrada com apenas a planta e restaura o desenho completo', async () => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'left-1'};
    const plant = createConfiguredHouseViewGroup({...initial, houseDefinition, instanceId: 't-1', viewType: 'top'});
    const stairInputs = {
      houseType: 'resiliente18' as const, sideMappings: {top: null, bottom: null, left: null, right: null},
      pilotis, elevationViews: [],
    };
    expect(refreshAutoStairsInViews({...stairInputs, topView: [{instanceId: 't-1', group: plant}]})).toBe(true);

    const exported = createFabricCanvasDocumentPort({getObjects: () => [plant]} as never).exportCanvasDocument();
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
    const marker = parts.find((part) => part.isTopDoorMarker)!;
    const stair = parts.find((part) => part.isAutoStairs)!;
    expect(marker.doorMarkerSide).toBe('top');
    expect(stair.left).toBeCloseTo(marker.left);
    expect(stair.top).toBeLessThan(marker.top);

    const updatedPilotis = Object.fromEntries(Object.keys(pilotis).map((id) => [id, {...pilotis[id], nivel: .8}]));
    expect(refreshAutoStairsInViews({
      ...stairInputs, pilotis: updatedPilotis, topView: [{instanceId: 't-1', group: received[0]}],
    })).toBe(true);
    const updatedStair = getCanvasGroupObjects(received[0]).find((part) => part.isAutoStairs)!;
    expect(updatedStair.left).toBeCloseTo(marker.left);
    expect(updatedStair.stairsHeight).toBeGreaterThan(stair.stairsHeight!);
  });

  it('mantém a porta principal só na vista frontal, preservando o lado de terreno', () => {
    const views = (['front', 'back', 'side1', 'side2'] as const).map((viewType) =>
      createConfiguredHouseViewGroup({...initial, frontSide: 'right', instanceId: viewType, viewType}));
    expect(views.map((group) => group.houseSide)).toEqual(['right', 'left', 'bottom', 'top']);
    const doorCounts = views.map((group) => getCanvasGroupObjects(group).filter((part) => part.isHouseDoor).length);
    expect(doorCounts).toEqual([1, 0, 0, 0]);
    expect(getCanvasGroupObjects(views[0]).find((part) => part.isHouseBody)?.width).toBe(150);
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
    expect(exported.objects[0].children?.filter((part) => part.metadata?.isHouseFoundation)).toHaveLength(2);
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

      refreshAutoStairsInViews({...args, elevationViews: [{group: elevation, instanceId: viewType}]});
      const plantStair = getCanvasGroupObjects(top).find((part) => part.isAutoStairs)!;
      const elevationStair = getCanvasGroupObjects(elevation).find((part) => part.isAutoStairs)!;
      expect(plantStair.stairsHeight).toBe(initialStair.stairsHeight);
      expect(elevationStair.stairsHeight).toBe(plantStair.stairsHeight);
      expect(elevationStair.stairsStepCount).toBe(plantStair.stairsStepCount);
      expect(elevationStair.height).toBeCloseTo(vertical ? plantStair.width : plantStair.height);
      const reversedAxis = expectedSide === 'right' || expectedSide === 'top';
      expect(elevationStair.stairsNivelLeft).toBe(reversedAxis ? plantStair.stairsNivelRight : plantStair.stairsNivelLeft);
      expect(elevationStair.stairsNivelRight).toBe(reversedAxis ? plantStair.stairsNivelLeft : plantStair.stairsNivelRight);
    }
  });

});
