import {expect, test, type Page} from '@playwright/test';
import type {CanvasGroup} from '../client/src/components/rac-editor/@canvas/lib';
import type {HouseRuntimeSnapshot} from '../client/src/components/rac-editor/lib/house-runtime-snapshot';
import type {HouseSide, HouseViewType} from '../client/src/shared/types/house';
import {confirmEmergencyDoor, expectNoConsoleErrors, setupRacEditorPage, startConsoleErrorCapture, triggerHouseAction}
  from './helpers/rac-editor.helpers';
import {expectPlantAnnotations, expectReadableViewLabels, expectViews, inspectViewer, moveViewThroughUI, removeElevationThroughUI,
  saveAndReloadHouse, type Face}
  from './helpers/house-lifecycle.helpers';

const scenarios = [
  {type: 'tipo6', panel: 'top', side: 'top', face: 'front', turns: 0, labels: [
    'Lateral direita', 'Vista frontal', 'Lateral esquerda', 'Vista posterior',
  ]},
  {type: 'tipo6', panel: 'top', side: 'bottom', face: 'back', turns: 2, labels: [
    'Lateral esquerda', 'Vista posterior', 'Lateral direita', 'Vista frontal',
  ]},
  {type: 'tipo3', panel: 'left', side: 'left', face: 'right', turns: 3, labels: [
    'Quadrado aberto', 'Lateral esquerda', 'Quadrado fechado', 'Lateral direita',
  ]},
  {type: 'tipo3', panel: 'left', side: 'right', face: 'left', turns: 1, labels: [
    'Quadrado fechado', 'Lateral direita', 'Quadrado aberto', 'Lateral esquerda',
  ]},
] as const satisfies readonly {
  type: 'tipo3' | 'tipo6'; panel: HouseSide; side: HouseSide; face: Face; turns: number;
  labels: readonly [string, string, string, string];
}[];
const sideOrder: readonly HouseSide[] = ['left', 'top', 'right', 'bottom'];
const opposite: Record<HouseSide, HouseSide> = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};

async function expectLateralTitles(page: Page, viewType: 'side1' | 'back', expected: {side: HouseSide; label: string}[]) {
  await expect.poll(() => page.evaluate(({viewType}) => {
    const debug = (window as Window & {__racDebug?: {getHouse(): HouseRuntimeSnapshot<CanvasGroup> | null}}).__racDebug;
    const house = debug?.getHouse();
    return (house?.views[viewType] ?? []).map(({group, side}) => ({
      side,
      label: group.getCanvasObjects().find(object => object.isHouseViewReferenceMarker)
        ?.houseViewReferenceMarkerLabel?.toLowerCase(),
    })).sort((a, b) => String(a.side).localeCompare(String(b.side)));
  }, {viewType})).toEqual(expected);
}

test.describe('Ciclo da casa pela interface e cena 3D', () => {
  test.use({viewport: {width: 1440, height: 1000}});
  test.beforeEach(async ({page}) => {
    startConsoleErrorCapture(page);
    await setupRacEditorPage(page);
  });
  test.afterEach(({page}) => expectNoConsoleErrors(page));

  for (const scenario of scenarios) {
    test(`${scenario.type}, porta ${scenario.side}: planta, elevações, salvar/reabrir e 3D`, async ({page}, testInfo) => {
      // Cinco ciclos reais de reload + WebGL por orientação, sem aumentar limites globais.
      test.setTimeout(120_000);
      const expected = ['top:'];
      const doorView: HouseViewType = scenario.type === 'tipo6' ? 'front' : 'side2';
      const otherView: HouseViewType = scenario.type === 'tipo6' ? 'back' : 'side1';
      const lateralView = scenario.type === 'tipo6' ? 'side1' : 'back';
      const labelFor = (side: HouseSide) => scenario.labels[sideOrder.indexOf(side)];
      const lateralSides: HouseSide[] = scenario.type === 'tipo6' ? ['left', 'right'] : ['top', 'bottom'];
      const checkpoints = async (label: string) => test.step(label, async () => {
        await expectViews(page, expected);
        const sides = expected.filter(slot => slot !== 'top:').map(slot => slot.split(':')[1] as HouseSide);
        const lateralTitles = lateralSides.filter(side => expected.includes(`${lateralView}:${side}`))
          .map(side => ({side, label: labelFor(side).toLowerCase()}))
          .sort((a, b) => a.side.localeCompare(b.side));
        await expectPlantAnnotations(page, scenario.side, sides);
        await expectReadableViewLabels(page, sides.length);
        await expectLateralTitles(page, lateralView, lateralTitles);
        await saveAndReloadHouse(page, expected);
        await expectPlantAnnotations(page, scenario.side, sides);
        await expectReadableViewLabels(page, sides.length);
        await expectLateralTitles(page, lateralView, lateralTitles);
        await page.screenshot({path: testInfo.outputPath(`${label}-planta.png`)});
        const viewer = await inspectViewer(page, scenario.face, scenario.type);
        const screenshot = testInfo.outputPath(`${label}-3d.png`);
        await viewer.screenshot({path: screenshot});
        await testInfo.attach(`${label}-3d`, {path: screenshot, contentType: 'image/png'});
        await viewer.locator('button[title="Fechar"]').click();
        await expect(viewer).toBeHidden();
      });

      await test.step('inserir planta pelo menu e definir os quatro cantos', async () => {
        await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
        const confirm = page.getByRole('button', {name: 'Confirmar', exact: true});
        if (await confirm.isVisible()) await confirm.click();
        await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).click();
        await confirmEmergencyDoor(page, scenario.panel, 'click', {turns: scenario.turns, doorSide: scenario.side});
        const master = page.getByRole('switch', {name: 'Definir como Mestre?'});
        await expect(master).toBeVisible();
        if (await master.getAttribute('data-state') !== 'checked') await master.click();
        for (let corner = 0; corner < 3; corner++) await page.locator('button.h-8.w-8.rounded-full.bg-white').nth(1).click();
        await page.getByRole('button', {name: 'Inserir', exact: true}).click();
        await expectViews(page, expected);
        await moveViewThroughUI(page, 'top', undefined, {x: 720, y: 250});
      });
      await checkpoints('01-planta-isolada');

      const houseMenu = page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true});
      const elevations = page.getByRole('group', {name: 'Vistas da Emergencial', exact: true});
      await houseMenu.click();
      await expect(elevations.getByRole('button')).toHaveCount(4);
      expect(await elevations.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))))
        .toEqual(scenario.labels);
      await houseMenu.click();

      const targets = [{x: 340, y: 430}, {x: 1100, y: 430}, {x: 480, y: 760}, {x: 960, y: 760}];
      for (const [index, elevation] of ([
        {view: lateralView, side: lateralSides[0]},
        {view: doorView, side: scenario.side},
        {view: otherView, side: opposite[scenario.side]},
        {view: lateralView, side: lateralSides[1]},
      ] as const).entries()) {
        await triggerHouseAction(page, labelFor(elevation.side));
        expected.push(`${elevation.view}:${elevation.side}`);
        await expectViews(page, expected);
        if (index === 0) {
          await expectLateralTitles(page, lateralView, [{side: elevation.side, label: labelFor(elevation.side).toLowerCase()}]);
        }
        await moveViewThroughUI(page, elevation.view, elevation.side, targets[index]);
      }
      await checkpoints('02-quatro-elevacoes');
      await removeElevationThroughUI(page, doorView, scenario.side);
      expected.splice(expected.indexOf(`${doorView}:${scenario.side}`), 1);
      await checkpoints('03-sem-fachada-porta');
      for (const slot of [...expected].filter(slot => slot !== 'top:')) {
        const [view, side] = slot.split(':') as [HouseViewType, HouseSide];
        await removeElevationThroughUI(page, view, side);
        expected.splice(expected.indexOf(slot), 1);
        await expectViews(page, expected);
      }
      await checkpoints('04-planta-restante');
      await triggerHouseAction(page, labelFor(scenario.side));
      expected.push(`${doorView}:${scenario.side}`);
      await checkpoints('05-fachada-reinserida');
    });
  }
});
