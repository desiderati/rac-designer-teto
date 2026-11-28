import {expect, test, type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {getDocument, OPS} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {getResilientBathroomPlanLabels, getSavedResilientFrontSide} from '../client/src/shared/lib/resilient-plan';
import type {CanvasGroup, CanvasObject} from '../client/src/components/rac-editor/@canvas/lib/canvas';
import type {HouseRuntimeSnapshot} from '../client/src/components/rac-editor/lib/house-runtime-snapshot';
import type {HouseDrawingElementDocument} from '../client/src/shared/types/house-drawing-document';
import {DEFAULT_HOUSE_PILOTI_HEIGHTS} from '../client/src/shared/types/house';
import {formatNivel, formatPilotiHeight} from '../client/src/shared/types/piloti';
import {
  confirmEmergencyDoor, getHouseSnapshot, getPilotiScreenPositionByDebug, openPilotiEditorByDebug, setupRacEditorPage,
  selectCanvasObjectByMyTypeByDebug, triggerElementsAction,
} from './helpers/rac-editor.helpers';
import {expectReadableViewLabels, expectViews, moveViewThroughUI, readRenderedScene, saveAndReloadHouse} from './helpers/house-lifecycle.helpers';
import {readConstructionSiteDocument} from './helpers/construction-site-storage.helpers';

test.use({viewport: {width: 1440, height: 1000}});

test('insere a Resiliente sem a etapa de níveis e abre os dois modos de edição pelo Canvas', async ({page}) => {
  await setupRacEditorPage(page);
  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await page.getByRole('button', {name: 'Configurações', exact: true}).click();
  await page.getByLabel('Configurar o nível dos pilotis dos cantos ao inserir uma casa').setChecked(false);
  await page.getByRole('button', {name: 'Confirmar', exact: true}).click();
  await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).click();
  await page.getByRole('button', {name: /Resiliente/}).click();
  const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
  await setup.getByRole('button', {name: /Etapa 6 de 6/}).click();
  await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();

  await expectViews(page, ['top:']);
  await expect(page.getByRole('dialog', {name: 'Níveis dos pilotis', exact: true})).toBeHidden();
  const house = (await getHouseSnapshot(page))!;
  expect(house.pilotis.piloti_0_0).toMatchObject({isMaster: true, nivel: 0.2});

  await expectPlanPilotiValues(page, true);
  await setPlanPilotiIdsVisibility(page, false);
  await expectPlanPilotiValues(page, false);
  await setPlanPilotiIdsVisibility(page, true);
  await expectPlanPilotiValues(page, true);

  const header = page.locator('.piloti-editor-header');
  const next = header.getByRole('button', {name: 'Próximo piloti', exact: true});
  const mainPiloti = (await getPilotiScreenPositionByDebug(page, 'piloti_0_0'))!;
  await page.mouse.dblclick(mainPiloti.x, mainPiloti.y);
  await expect(header.getByText('Piloti A1', {exact: true})).toBeVisible();
  await expect(header.locator('svg circle')).toHaveCount(12);
  await expect(page.getByRole('switch', {name: 'Definir como Mestre?'})).toBeChecked();
  for (const piloti of ['A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4']) {
    await next.click();
    await expect(header.getByText(`Piloti ${piloti}`, {exact: true})).toBeVisible();
  }
  await expect(next).toBeDisabled();
  await page.getByRole('button', {name: 'Confirmar', exact: true}).click();

  const bathroomLabels = getResilientBathroomPlanLabels(house.houseDefinition, getSavedResilientFrontSide(house));
  const firstBathroomId = Array.from(bathroomLabels!).find(([, label]) => label === 'BA1')![0];
  const firstBathroom = (await getPilotiScreenPositionByDebug(page, firstBathroomId))!;
  await page.mouse.dblclick(firstBathroom.x, firstBathroom.y);
  await expect(header.getByText('Piloti BA1', {exact: true})).toBeVisible();
  await expect(header.locator('svg circle')).toHaveCount(4);
  await expect(page.getByRole('switch', {name: 'Definir como Mestre?'})).toHaveCount(0);
  await expect(header.getByRole('button', {name: 'Piloti anterior', exact: true})).toBeDisabled();
  for (const piloti of ['BA2', 'BA3', 'BA4']) {
    await next.click();
    await expect(header.getByText(`Piloti ${piloti}`, {exact: true})).toBeVisible();
  }
  await expect(next).toBeDisabled();
});

test.describe('Elevações da Resiliente no menu compacto', () => {
  test.use({hasTouch: true});

  test('edita os pilotis da casa e do banheiro juntos e insere a vista unificada por toque em paisagem', async ({page}) => {
    const button = (name: string) => page.getByRole('button', {name, exact: true});
    await setupRacEditorPage(page);
    await button('Casa TETO (Opções)').click();
    await page.getByRole('button', {name: /Resiliente/}).click();
    const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
    await setup.getByRole('button', {name: 'Etapa 6 de 6, Revisão Geral', exact: true}).click();
    await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();
    await completeResilientLevels(page);
    await expectViews(page, ['top:']);
    await page.setViewportSize({width: 956, height: 440});

    await expect.poll(() => selectCanvasObjectByMyTypeByDebug(page, 'house', false)).toBe(true);
    const selectionBar = page.locator('[aria-label="Ações da seleção"]');
    await expect(selectionBar.getByRole('button')).toHaveCount(3);
    await expect(selectionBar.getByRole('button', {name: 'Editar pilotis do banheiro'})).toHaveCount(0);
    expect(await selectionBar.evaluate((bar) => {
      const {left, right} = bar.getBoundingClientRect();
      return [...bar.querySelectorAll('button')].every((action) => {
        const bounds = action.getBoundingClientRect();
        return bounds.left >= left && bounds.right <= right;
      });
    })).toBe(true);
    const editor = page.getByRole('dialog', {name: 'Editar pilotis da planta', exact: true});
    const piloti = (name: string) => editor.getByRole('button', {name: `Selecionar piloti ${name}`, exact: true});
    const master = editor.getByRole('switch', {name: 'Definir como Mestre?'});
    await button('Editar').tap();
    await expect(editor).toBeVisible();
    const mainPilotis = editor.getByRole('button', {name: /^Selecionar piloti [ABC][1-4]$/});
    await expect(mainPilotis).toHaveCount(12);
    await expect(editor.getByRole('button', {name: /^Selecionar piloti BA[1-4]$/})).toHaveCount(4);
    await expect(piloti('A1')).toHaveAttribute('aria-pressed', 'true');
    await expect(master).toBeVisible();
    const overlappedPilotis = () => editor.getByRole('button', {name: /^Selecionar piloti /}).evaluateAll(targets =>
      targets.filter(target => {
        const {left, top, width, height} = target.getBoundingClientRect();
        return !target.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }).map(target => target.getAttribute('aria-label')),
    );
    await expect.poll(overlappedPilotis).toEqual([]);
    await page.setViewportSize({width: 740, height: 390});
    await expect.poll(overlappedPilotis).toEqual([]);

    for (const name of ['BA1', 'BA2', 'BA3', 'BA4']) {
      await piloti(name).tap();
      await expect(piloti(name)).toHaveAttribute('aria-pressed', 'true');
      await expect(master).toHaveCount(0);
    }
    const level = editor.getByRole('textbox', {name: 'Nível do piloti em metros'});
    await editor.getByRole('button', {name: 'Aumentar nível do piloti'}).tap();
    await expect(level).toHaveText('0,21');
    await piloti('C4').tap();
    await expect(piloti('C4')).toHaveAttribute('aria-pressed', 'true');
    await expect(level).toHaveText('0,20');
    await piloti('A1').tap();
    await expect(master).toBeChecked();
    await expect(level).toHaveText('0,20');
    await piloti('BA4').tap();
    await expect(level).toHaveText('0,21');

    await page.setViewportSize({width: 1100, height: 520});
    await editor.getByRole('tab', {name: 'Tamanho', exact: true}).tap();
    const panelContent = editor.locator('[data-rac-modal-region="content"]');
    const verticalOverflow = () => panelContent.evaluate(content => content.scrollHeight - content.clientHeight);
    await expect.poll(verticalOverflow).toBe(0);
    const lastHeight = editor.getByRole('button', {name: 'Piloti de 3,0 metros', exact: true});
    await expect(lastHeight).toBeInViewport({ratio: 1});

    await page.setViewportSize({width: 740, height: 350});
    await expect.poll(verticalOverflow).toBeGreaterThan(0);
    await lastHeight.scrollIntoViewIfNeeded();
    await expect(lastHeight).toBeInViewport({ratio: 1});
    await page.keyboard.press('Escape');
    await expect(editor).toBeHidden();
    await page.setViewportSize({width: 956, height: 440});

    const openViews = async () => {
      await button('Ferramentas do Canvas').tap();
      await button('Casa TETO (Opções)').tap();
    };
    await openViews();
    const options = page.getByRole('toolbar', {name: 'Opções de Casa TETO (Opções)'});
    await expect(options.getByRole('button')).toHaveCount(4);
    await button('Lateral esquerda').tap();
    await expectViews(page, ['top:', 'front:left']);
    await openViews();
    await expect(button('Lateral esquerda')).toBeDisabled();
    await expect(button('Vista inferior')).toBeEnabled();

    await page.setViewportSize({width: 440, height: 956});
    await expect(page.getByRole('heading', {name: 'Gire seu celular', exact: true})).toBeVisible();
  });
});

for (const {label, side, mirrored, supports} of [
  {label: 'Vista superior', side: 'top', mirrored: true, supports: ['piloti_0_0', 'piloti_1_0', 'piloti_2_0', 'piloti_3_0']},
  {label: 'Vista inferior', side: 'bottom', mirrored: false, supports: ['piloti_0_2', 'piloti_1_2', 'piloti_2_2', 'piloti_3_2']},
] as const) {
  test(`${label} mostra a fachada com o banheiro destacado quando ele fica à frente`, async ({page}) => {
    const button = (name: string) => page.getByRole('button', {name, exact: true});
    await setupRacEditorPage(page);
    await button('Abrir menu da conta').click();
    await button('Configurações').click();
    await page.getByLabel('Configurar o nível dos pilotis dos cantos ao inserir uma casa').setChecked(false);
    await button('Confirmar').click();
    await button('Casa TETO (Opções)').click();
    await page.getByRole('button', {name: /Resiliente/}).click();
    const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
    await setup.getByRole('button', {name: 'Etapa 6 de 6, Revisão Geral', exact: true}).click();
    if (mirrored) await setup.getByRole('button', {name: 'Girar vista', exact: true}).click();
    await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();
    await expectViews(page, ['top:']);
    expect(await getHouseSnapshot(page)).toMatchObject({
      houseDefinition: {bathroomDock: 'right'}, preAssignedSides: {front: mirrored ? 'right' : 'left'},
    });

    await button('Casa TETO (Opções)').click();
    await page.getByRole('group', {name: 'Vistas da Resiliente'}).getByRole('button', {name: label, exact: true}).click();
    const views = ['top:', `side2:${side}`];
    await expectViews(page, views);
    const readElevation = () => page.evaluate((viewSide) => {
      const house = (window as Window & {
        __racDebug?: {getHouse(): HouseRuntimeSnapshot<CanvasGroup> | null};
      }).__racDebug?.getHouse();
      const view = house?.views.side2.find(view => view.side === viewSide);
      const objects = view?.group.getCanvasObjects() ?? [];
      const projection = objects.filter(object => object.stroke === '#1c637d');
      return {
        foundation: objects.filter(object => object.isHouseFoundation).map(object => object.houseViewPart),
        supports: objects.filter(object => object.isPilotiRect).map(object => object.pilotiId).sort(),
        projection: projection.map(object => ({
          shape: object.type, fill: typeof object.fill === 'string' ? object.fill.replaceAll(' ', '') : object.fill,
          dash: object.strokeDashArray,
        })),
        hasBathroomLevelLines: objects.some(object => object.type === 'line' && object.pilotiId?.startsWith('bathroom_')),
        passages: objects.filter(object => object.fill === '#d9edf7').length,
      };
    }, side);
    const projectionStyle = {fill: 'rgba(28,99,125,0.16)', dash: [6, 4]};
    const expected = {
      foundation: ['main', 'main'], supports: [...supports], passages: 1,
      projection: [{shape: 'polygon', ...projectionStyle}, {shape: 'rect', ...projectionStyle}, {shape: 'rect', ...projectionStyle}],
      hasBathroomLevelLines: false,
    };
    await expect.poll(readElevation).toEqual(expected);
    await saveAndReloadHouse(page, views);
    await expect.poll(readElevation).toEqual(expected);
  });
}

test('Resiliente conserva o encaixe frontal, o caimento e os painéis no desenho reaberto, no 3D e no PDF', async ({page}, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(12_000);
  const snapshots: Buffer[] = [];
  // O serviço de ilustração devolve a captura local, mantendo a geometria do PDF verificável.
  await page.route('**/api/trpc/storage.generateHouseIllustration**', async route => {
    const request = route.request().postDataJSON();
    const input = (request['0'] ?? request).json;
    snapshots.push(Buffer.from(input.base64, 'base64'));
    const data = {json: {dataUrl: 'data:image/png;base64,' + input.base64, url: null}};
    await route.fulfill({json: [{result: {data}}]});
  });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await setupRacEditorPage(page);
  await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
  await page.getByRole('button', {name: /Resiliente/}).click();
  const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
  const step = (number: number) => setup.getByRole('button', {name: new RegExp(`^Etapa ${number} de 6,`)});
  const review = setup.getByRole('button', {name: 'Confirmar', exact: true});
  await expect(review).toBeDisabled();
  const entry = setup.getByRole('button', {name: 'Porta de entrada · Lateral direita · Painel 2', exact: true});
  await entry.click();
  await expect(entry).toHaveAttribute('aria-pressed', 'true');
  await step(4).click();
  const frontBathroom = setup.getByRole('button', {name: /^Encaixe 1 para o banheiro/});
  await expect(frontBathroom).toHaveAttribute('aria-disabled', 'true');
  await step(5).click();
  await expect(setup.getByText('Caimento fixo para o lado oposto ao banheiro.', {exact: true})).toBeVisible();
  await step(2).click();
  await setup.getByRole('button', {name: 'Janela · Frente · Painel 2', exact: true}).press('Enter');
  await expect(step(6)).toBeDisabled();
  await setup.getByRole('button', {name: 'Janela · Traseira · Painel 2', exact: true}).press('Enter');
  await step(3).click();
  await setup.getByRole('button', {name: 'Ajuste · Frente · Ponta direita', exact: true}).press('Enter');
  await setup.getByRole('button', {name: 'Ajuste · Traseira · Meio', exact: true}).press('Enter');
  await step(4).click();
  await expect(frontBathroom).toHaveAttribute('aria-disabled', 'false');
  await frontBathroom.press('Enter');
  await step(5).click();
  await setup.getByRole('button', {name: /^Inverter caimento/}).press('Enter');
  await step(6).click();
  await setup.getByRole('button', {name: 'Girar vista'}).click();
  await setup.screenshot({path: testInfo.outputPath('seletor-resiliente-desktop.png')});
  await review.click();
  await completeResilientLevels(page);
  await expectViews(page, ['top:']);
  expect(await openPilotiEditorByDebug(page, 'bathroom_3')).toBe(true);
  const bathroomLevel = page.getByRole('textbox', {name: 'Nível do piloti em metros'});
  await bathroomLevel.fill('0,35');
  await bathroomLevel.press('Enter');
  await page.getByRole('button', {name: 'Confirmar', exact: true}).click();
  const directions = [
    ['Lateral esquerda', 'back', 'left', 230], ['Vista superior', 'side2', 'top', 550],
    ['Lateral direita', 'front', 'right', 930], ['Vista inferior', 'side1', 'bottom', 1190],
  ] as const;
  const views = ['top:'];
  for (const [label, type, side, x] of directions) {
    await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).click();
    const options = page.getByRole('group', {name: 'Vistas da Resiliente'});
    await expect(options.getByRole('button')).toHaveCount(4);
    await options.getByRole('button', {name: label, exact: true}).click();
    views.push(`${type}:${side}`);
    await expectViews(page, views);
    await moveViewThroughUI(page, type, side, {x, y: 740});
  }
  await expectReadableViewLabels(page, 4);
  await page.screenshot({path: testInfo.outputPath('elevacoes-unificadas.png')});
  const withoutBottom = views.filter((view) => view !== 'side1:bottom');
  await page.getByRole('button', {name: 'Excluir Item', exact: true}).click();
  await expectViews(page, withoutBottom);
  await page.keyboard.press('Control+z');
  await expectViews(page, views);
  await page.keyboard.press('Control+Shift+Z');
  await expectViews(page, withoutBottom);
  await page.keyboard.press('Control+z');
  await expectViews(page, views);
  await saveAndReloadHouse(page, views);
  await expectReadableViewLabels(page, 4);
  const restored = await getHouseSnapshot(page);
  const definition = {
    model: 'resiliente18', doorPanel: 'right-2', windows: ['left-2', 'left-4', 'rear-2'],
    bathroomDock: 'front', bathroomSlot: 0, adjustments: {front: 2, rear: 1}, roofSlope: 'right',
  };
  expect(restored?.houseDefinition).toEqual(definition);
  const persistedHouse = (await readConstructionSiteDocument(page))?.constructionSites[0]?.houses[0];
  expect(persistedHouse?.drawingDocument.house?.houseDefinition).toEqual(definition);
  expect(persistedHouse?.drawingDocument.house?.preAssignedSides.front).toBe('right');
  const savedViews = Object.entries(persistedHouse!.drawingDocument.house.views)
    .filter(([viewType]) => viewType !== 'top').flatMap(([, instances]) => instances);
  expect(savedViews).toHaveLength(4);
  const savedObjects = persistedHouse!.drawingDocument.canvas.objects;
  const plan = savedObjects.find(({metadata}) => metadata?.houseViewType === 'top');
  expect(plan?.children?.find(({metadata}) => metadata?.isResilientBathroomFootprint)?.style?.fill).toBe('#d0d8db');
  for (const view of savedViews) {
    expect(view.part).toBeUndefined();
    const group = savedObjects.find((object) => object.metadata?.houseInstanceId === view.instanceId)!;
    expect(group.metadata).toMatchObject({houseSide: view.side});
    expect(group.metadata?.houseViewPart).toBeUndefined();
    const transverse = view.side === 'top' || view.side === 'bottom';
    const parts = transverse ? ['main', 'bathroom'] : ['main'];
    expect(group.children?.filter(({metadata}) => metadata?.isHouseFoundation).map(({metadata}) => metadata?.houseViewPart))
      .toEqual(parts.flatMap((part) => [part, part]));
    const projection = group.children?.filter(({style}) => style?.stroke === '#1c637d') ?? [];
    expect(projection.map(({shape}) => shape)).toEqual(view.side === 'right' ? ['polygon', 'rect', 'rect'] : []);
    expect(group.children?.filter(({style}) => style?.fill === '#d9edf7')).toHaveLength(view.side === 'right' ? 1 : 0);
    expect(group.children?.filter(({style}) => style?.fill === '#d0d8db')).toHaveLength(transverse ? 1 : 0);
  }
  expect(Object.keys(restored!.pilotis)).toHaveLength(16);
  expect(restored?.pilotis.bathroom_3.nivel).toBe(0.35);
  await expectPlanPilotiValues(page, true);
  await page.getByRole('button', {name: 'Visualização 3D', exact: true}).click();
  const viewer = page.getByRole('dialog', {name: 'Visualizador 3D'});
  await expect(viewer.locator('button[title="Enquadrar casa"]')).toBeEnabled();
  const interior = viewer.getByRole('button', {name: 'Mostrar interior', exact: true});
  await expect.poll(async () => {
    const scene = await readRenderedScene(page);
    return {rendered: scene.drawCalls > 0 && !scene.contextLost, door: scene.resilientDoor, windows: scene.resilientWindows, fixtures: scene.bathroomFixtures};
  }).toEqual({rendered: true, door: 'right-2', windows: ['left-2', 'left-4', 'rear-2'], fixtures: ['shower', 'sink', 'toilet']});
  await viewer.screenshot({path: testInfo.outputPath('resiliente-exterior.png')});
  await interior.click();
  await expect(interior).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer.locator('canvas')).toBeVisible();
  await viewer.screenshot({path: testInfo.outputPath('resiliente-interior.png')});
  await viewer.locator('button[title="Fechar"]').click();
  await page.getByRole('button', {name: 'Exportar RAC em PDF'}).click();
  await expectResilientPdf(page);

  await page.getByRole('button', {name: 'Abrir menu principal'}).click();
  await page.getByRole('button', {name: 'Construções TETO', exact: true}).click();
  await page.getByRole('row', {name: /CC2603.*Andamento/}).click();
  await page.getByTestId('house-desktop-table').getByRole('button', {name: /^Exportar RAC PDF da casa/}).click();
  await expectResilientPdf(page);
  expect(snapshots.some((png) => png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')).toBe(true);
});

test('Reiniciar Desenho limpa a Resiliente em uma gravação e reenquadra a nova casa', async ({page}) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await setupRacEditorPage(page);
  const insertHouse = async (orientation: 'left' | 'right') => {
    await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
    await page.getByRole('button', {name: /Resiliente/}).click();
    const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
    if (orientation === 'right') await setup.getByRole('button', {name: 'Girar vista'}).click();
    await setup.getByRole('button', {name: 'Etapa 6 de 6, Revisão Geral', exact: true}).click();
    await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();
    await completeResilientLevels(page);
    await expectViews(page, ['top:']);
  };
  const readHouse = async () => (await readConstructionSiteDocument(page))?.constructionSites[0]?.houses[0];

  await insertHouse('left');
  const viewer = page.getByRole('dialog', {name: 'Visualizador 3D'});
  const openViewer = async () => {
    await page.getByRole('button', {name: 'Visualização 3D', exact: true}).click();
    await expect(viewer.locator('button[title="Enquadrar casa"]')).toBeEnabled();
  };
  await openViewer();
  await viewer.locator('button[title="Cor das Paredes"]').click();
  await page.locator('button[title="Terracota"]').click();
  await viewer.locator('button[title="Fechar"]').click();
  await expect.poll(async () => (await readHouse())?.drawingDocument.viewer3D?.cameraPose?.position).toHaveLength(3);
  const original = (await readHouse())!;
  const viewerBefore = original.drawingDocument.viewer3D!;

  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await page.getByRole('button', {name: 'Reiniciar Desenho', exact: true}).click();
  const dialog = page.getByRole('alertdialog', {name: 'Reiniciar Canvas'});
  await dialog.getByRole('button', {name: 'Reiniciar Canvas', exact: true}).click();
  await expect(dialog).toBeHidden();
  await expect.poll(readHouse).toMatchObject({
    houseType: null, version: original.version + 1,
    drawingDocument: {house: {houseType: null}, canvas: {objects: []}, viewer3D: {...viewerBefore, cameraPose: null}},
  });
  expect((await readHouse())?.drawingDocument.house?.houseDefinition).toBeUndefined();

  await page.reload();
  await expect(page.getByRole('button', {name: 'Casa TETO (Opções)'})).toBeVisible();
  await expectViews(page, []);
  expect((await getHouseSnapshot(page))?.houseType).toBeNull();

  await insertHouse('right');
  await expect.poll(readHouse).toMatchObject({
    id: original.id, houseType: 'resiliente18', drawingDocument: {viewer3D: {...viewerBefore, cameraPose: null}},
  });
  await openViewer();
  await expect.poll(async () => {
    const scene = await readRenderedScene(page);
    return scene.drawCalls > 0 ? Math.sign(scene.camera[0]) : 0;
  }).toBe(-Math.sign(viewerBefore.cameraPose!.position[0]));
});

test('Redefinir Casa reabre o seletor e preserva o desenho até terminar a nova configuração', async ({page}) => {
  test.setTimeout(60_000);
  await setupRacEditorPage(page);
  await setPilotiHeightPreference(page, true);
  const heights = page.getByRole('dialog', {name: /^Pilotis/});
  const chooseCustomHeight = async (replacement: '2,8' | '3,2') => {
    await expect(heights).toBeVisible();
    await heights.getByRole('button', {name: '1,2', exact: true}).click();
    await heights.getByRole('button', {name: replacement, exact: true}).click();
  };
  const confirmHeights = () => heights.getByRole('button', {name: 'Confirmar', exact: true}).click();
  await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
  await chooseCustomHeight('2,8');
  await confirmHeights();
  await page.getByRole('button', {name: /Resiliente/}).click();
  const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
  const review = async () => {
    await setup.getByRole('button', {name: /Etapa 6 de 6/}).click();
    await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();
  };
  await review();
  await completeResilientLevels(page);
  const readHouse = async () => (await readConstructionSiteDocument(page))?.constructionSites[0]?.houses[0];
  const original = (await readHouse())!;
  expect(original.designSettings.selectedPilotiHeights).toEqual([1, 1.5, 1.8, 2, 2.2, 2.5, 2.8, 3]);

  await openRedefineHouse(page);
  await chooseCustomHeight('3,2');
  await heights.getByRole('button', {name: 'Cancelar', exact: true}).click();
  await expect(heights).toBeHidden();
  await expect(page.getByRole('dialog', {name: 'Modelo da casa'})).toBeHidden();
  expect(await readHouse()).toEqual(original);
  expect((await getHouseSnapshot(page))?.id).toBe(original.id);

  const moveDoor = async () => {
    await page.getByRole('button', {name: /Resiliente/}).click();
    await expect(setup.getByRole('button', {name: 'Porta de entrada · Lateral direita · Painel 1'})).toHaveAttribute('aria-pressed', 'true');
    const newDoor = setup.getByRole('button', {name: 'Porta de entrada · Lateral direita · Painel 2'});
    await newDoor.press('Enter');
    await expect(newDoor).toHaveAttribute('aria-pressed', 'true');
  };
  await openRedefineHouse(page);
  await chooseCustomHeight('3,2');
  await confirmHeights();
  await moveDoor();
  await setup.getByRole('button', {name: 'Cancelar', exact: true}).click();
  await expectViews(page, ['top:']);
  expect(await readHouse()).toEqual(original);

  await openRedefineHouse(page);
  await chooseCustomHeight('3,2');
  await confirmHeights();
  await moveDoor();
  await setup.getByRole('button', {name: 'Girar vista'}).click();
  await review();
  await completeResilientLevels(page);
  await expect.poll(readHouse).toMatchObject({id: original.id, version: original.version + 1,
    designSettings: {selectedPilotiHeights: [1, 1.5, 1.8, 2, 2.2, 2.5, 3, 3.2]},
    drawingDocument: {house: {id: original.id, preAssignedSides: {front: 'right'}, houseDefinition: {doorPanel: 'right-2', bathroomSlot: 3}}}});
  expect((await getHouseSnapshot(page))?.id).toBe(original.id);
  await expectViews(page, ['top:']);

  await setPilotiHeightPreference(page, false);
  await openRedefineHouse(page);
  await expect(heights).toBeHidden();
  await page.getByRole('button', {name: /Resiliente/}).click();
  await expect(setup.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'rear');
  await review();
  await completeResilientLevels(page);
  await expect.poll(readHouse).toMatchObject({id: original.id, version: original.version + 2,
    designSettings: {selectedPilotiHeights: DEFAULT_HOUSE_PILOTI_HEIGHTS},
    drawingDocument: {house: {id: original.id, preAssignedSides: {front: 'right'}}}});
  expect((await getHouseSnapshot(page))?.id).toBe(original.id);
  await expectViews(page, ['top:']);
});

test('Redefinir Casa para Emergencial só troca a Resiliente após confirmar os níveis', async ({page}) => {
  await setupRacEditorPage(page);
  await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
  await page.getByRole('button', {name: /Resiliente/}).click();
  const setup = page.getByRole('dialog', {name: 'Configurar Resiliente'});
  await setup.getByRole('button', {name: /Etapa 6 de 6/}).click();
  await setup.getByRole('button', {name: 'Confirmar', exact: true}).click();
  await completeResilientLevels(page);
  await triggerElementsAction(page, 'Árvore');
  const readHouse = async () => (await readConstructionSiteDocument(page))?.constructionSites[0]?.houses[0];
  const readTrees = async () => (await readHouse())?.drawingDocument.canvas.objects
    .filter(object => object.kind === 'tree').map(withoutCanvasObjectId);
  await expect.poll(readTrees).toHaveLength(1);
  const original = (await readHouse())!;
  const originalTrees = await readTrees();

  const orientation = page.getByRole('dialog', {name: 'Configurar Emergencial'});
  const levels = page.getByRole('dialog', {name: 'Níveis dos pilotis'});
  const selectEmergency = async () => {
    await openRedefineHouse(page);
    await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).click();
    await expect(orientation).toBeVisible();
    expect(await readHouse()).toEqual(original);
  };

  await selectEmergency();
  await page.keyboard.press('Escape');
  await expect(orientation).toBeHidden();
  expect(await readHouse()).toEqual(original);

  await selectEmergency();
  await confirmEmergencyDoor(page, 'top');
  await expect(levels).toBeVisible();
  await levels.getByRole('button', {name: 'Cancelar', exact: true}).click();
  await expect(levels).toBeHidden();
  expect(await readHouse()).toEqual(original);
  expect((await getHouseSnapshot(page))?.houseType).toBe('resiliente18');
  await expectViews(page, ['top:']);

  await selectEmergency();
  await confirmEmergencyDoor(page, 'top');
  await completeInitialLevels(page, ['A4', 'C1', 'C4']);
  await expect.poll(readHouse).toMatchObject({id: original.id, version: original.version + 1, houseType: 'tipo6',
    drawingDocument: {house: {id: original.id}}});
  expect((await getHouseSnapshot(page))?.id).toBe(original.id);
  expect((await readHouse())?.drawingDocument.house?.houseDefinition).toBeUndefined();
  expect(await readTrees()).toEqual(originalTrees);
  await expectViews(page, ['top:']);
});

type CanvasObjectContent = Omit<HouseDrawingElementDocument, 'id' | 'children'> & {children?: CanvasObjectContent[]};

function withoutCanvasObjectId({id: _id, children, ...object}: HouseDrawingElementDocument): CanvasObjectContent {
  // O serializador gera identificadores posicionais quando o objeto não tem ID próprio.
  return {...object, children: children?.map(withoutCanvasObjectId)};
}

async function openRedefineHouse(page: Page) {
  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await page.getByRole('button', {name: 'Redefinir Casa', exact: true}).click();
  await page.getByRole('alertdialog', {name: 'Redefinir Casa?'}).getByRole('button', {name: 'Redefinir Casa'}).click();
}

async function setPilotiHeightPreference(page: Page, enabled: boolean) {
  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await page.getByRole('button', {name: 'Configurações', exact: true}).click();
  await page.getByLabel('Permitir a definição das alturas dos pilotis ao inserir uma casa').setChecked(enabled);
  await page.getByRole('button', {name: 'Confirmar', exact: true}).click();
}

async function setPlanPilotiIdsVisibility(page: Page, visible: boolean) {
  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await page.getByRole('button', {name: 'Configurações', exact: true}).click();
  const settings = page.getByRole('dialog', {name: 'Configurações', exact: true, includeHidden: true});
  await settings.getByLabel('Mostrar IDs dos pilotis na vista planta', {exact: true}).setChecked(visible);
  await settings.getByRole('button', {name: 'Confirmar', exact: true}).click();
  await expect(settings).toBeHidden();
}

async function expectPlanPilotiValues(page: Page, idsVisible: boolean) {
  const pilotis = (await getHouseSnapshot(page))!.pilotis;
  await expect.poll(() => page.evaluate(() => {
    const house = (window as Window & {
      __racDebug?: {getHouse(): HouseRuntimeSnapshot<CanvasGroup> | null};
    }).__racDebug?.getHouse();
    const objects = house?.views.top[0]?.group.getCanvasObjects() ?? [];
    return objects.filter(point => point.isPilotiCircle).map((circle) => {
      const labels = objects.filter(point => point.pilotiId === circle.pilotiId);
      const id = labels.find(point => point.isPilotiNameLabel);
      const size = labels.find(point => point.isPilotiText);
      const level = labels.find(point => point.isPilotiNivelText);
      const box = (point?: CanvasObject) => point && ({
        text: point.text, top: point.top, left: point.left,
        fontSize: (point as CanvasObject & {fontSize?: number}).fontSize,
        visible: point.visible !== false,
      });
      return {
        id: circle.pilotiId,
        idsVisible: id ? id.visible !== false : null,
        center: {top: circle.top, left: circle.left, radius: circle.radius},
        size: box(size), level: box(level),
      };
    });
  }).then((points) => {
    const valid = points.filter(({id, idsVisible: visible, center, size, level}) => {
      const data = id && pilotis[id];
      return data && size?.visible && level?.visible && visible === idsVisible
        && size.text === formatPilotiHeight(data.height) && level.text === formatNivel(data.nivel)
        && level.fontSize! < size.fontSize! && size.left === center.left && level.left === center.left
        && size.top < center.top && size.top > center.top - center.radius!
        && level.top > center.top && level.top < center.top + center.radius!;
    });
    return {count: points.length, valid: valid.length};
  })).toEqual({count: 16, valid: 16});
}

async function completeResilientLevels(page: Page) {
  await expect(page.getByText('Orientação da frente da Resiliente', {exact: true})).toBeHidden();
  await completeInitialLevels(page, ['A4', 'C1', 'C4']);
}

async function completeInitialLevels(page: Page, nextPilotis: string[]) {
  const wizard = page.getByRole('dialog', {name: 'Níveis dos pilotis', exact: true});
  await expect(wizard.getByText('Piloti A1', {exact: true})).toBeVisible();
  const master = wizard.getByRole('switch', {name: 'Definir como Mestre?'});
  await expect(master).not.toBeChecked();
  await master.click();
  await expect(master).toBeChecked();

  const next = wizard.getByRole('button', {name: 'Próximo piloti', exact: true});
  for (const step of nextPilotis) {
    await next.click();
    await expect(wizard.getByText(`Piloti ${step}`, {exact: true})).toBeVisible();
  }
  await expect(next).toBeDisabled();

  const insert = wizard.getByRole('button', {name: 'Inserir', exact: true});
  await expect(insert).toBeEnabled();
  await insert.click();
  await expect(wizard).toBeHidden();
  await expect.poll(async () => (await getHouseSnapshot(page))?.pilotis.piloti_0_0?.isMaster).toBe(true);
}

async function expectResilientPdf(page: Page) {
  await page.getByRole('button', {name: 'Gerar PDF'}).click();
  await expect(page.getByRole('dialog', {name: 'Prévia da RAC em PDF'})).toBeVisible({timeout: 30000});
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Baixar PDF'}).click();
  const download = await downloaded;
  const loading = getDocument({
    data: new Uint8Array(await readFile((await download.path())!)),
    standardFontDataUrl: resolve('node_modules/pdfjs-dist/standard_fonts') + sep,
  });
  const pdf = await loading.promise;
  try {
    const pages = await Promise.all(Array.from({length: pdf.numPages}, (_, index) => pdf.getPage(index + 1)));
    const texts = await Promise.all(pages.map(async (pdfPage) => {
      const content = await pdfPage.getTextContent();
      return content.items.map(item => 'str' in item ? item.str : '').join(' ');
    }));
    const text = texts.join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('Resiliente 18 m²');
    expect(text).toContain('passagem para o banheiro');
    const operations = await Promise.all(pages.map(pdfPage => pdfPage.getOperatorList()));
    expect(operations.some(({fnArray}) => fnArray.includes(OPS.paintImageXObject))).toBe(true);
  } finally {
    await loading.destroy();
  }
}
