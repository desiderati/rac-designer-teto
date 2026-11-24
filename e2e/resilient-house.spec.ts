import {expect, test, type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {getHouseSnapshot, setupRacEditorPage, triggerHouseAction} from './helpers/rac-editor.helpers';
import {expectViews, readRenderedScene, saveAndReloadHouse} from './helpers/house-lifecycle.helpers';
import {readConstructionSiteDocument} from './helpers/construction-site-storage.helpers';

test.use({viewport: {width: 1440, height: 1000}});

test('Resiliente com banheiro lateral e porta à direita conserva painéis, níveis, vistas, 3D e PDF', async ({page}, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(12_000);
  // O serviço de ilustração devolve a captura local, mantendo a geometria do PDF verificável.
  await page.route('**/api/trpc/storage.generateHouseIllustration**', async route => {
    const request = route.request().postDataJSON();
    const input = (request['0'] ?? request).json;
    const data = {json: {dataUrl: 'data:image/png;base64,' + input.base64, url: null}};
    await route.fulfill({json: [{result: {data}}]});
  });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await setupRacEditorPage(page);
  await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
  await page.getByRole('button', {name: /Resiliente/}).click();
  await page.getByRole('radio', {name: 'Lateral esquerda', exact: true}).check();
  await expect(page.getByRole('button', {name: 'Continuar'})).toBeDisabled();
  await page.getByRole('button', {name: 'Traseira, painel 1', exact: true}).click();
  await page.getByRole('button', {name: 'Porta de entrada', exact: true}).click();
  await page.getByRole('button', {name: 'Porta de entrada, Lateral direita, painel 1', exact: true}).click();
  await page.getByRole('button', {name: 'Continuar'}).click();
  await page.getByRole('button', {name: 'Direito', exact: true}).click();
  await completeResilientLevels(page, '0,35');
  await expectViews(page, ['top:']);
  for (const label of ['Frontal', 'Posterior', 'Lateral esquerda', 'Lateral direita']) {
    await triggerHouseAction(page, label);
  }
  const views = ['top:', 'front:right', 'back:left', 'side1:bottom', 'side2:top'];
  await expectViews(page, views);
  await saveAndReloadHouse(page, views);
  const restored = await getHouseSnapshot(page);
  expect(restored?.houseDefinition).toEqual({model: 'resiliente18', doorPanel: 'right-1', bathroomDock: 'left', windows: ['front-2', 'right-4', 'rear-1']});
  expect(Object.keys(restored!.pilotis)).toHaveLength(16);
  expect(restored?.pilotis.bathroom_4.nivel).toBe(0.35);
  await page.getByRole('button', {name: 'Visualização 3D', exact: true}).click();
  const viewer = page.getByRole('dialog', {name: 'Visualizador 3D'});
  await expect(viewer.locator('button[title="Enquadrar casa"]')).toBeEnabled();
  const interior = viewer.getByRole('button', {name: 'Mostrar interior', exact: true});
  await expect.poll(async () => {
    const scene = await readRenderedScene(page);
    return {rendered: scene.drawCalls > 0 && !scene.contextLost, door: scene.resilientDoor, windows: scene.resilientWindows, fixtures: scene.bathroomFixtures};
  }).toEqual({rendered: true, door: 'right-1', windows: ['front-2', 'rear-1', 'right-4'], fixtures: ['shower', 'sink', 'toilet']});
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
});

test('Reiniciar Desenho limpa a Resiliente em uma gravação e reenquadra a nova casa', async ({page}) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await setupRacEditorPage(page);
  const insertHouse = async (orientation: 'Esquerdo' | 'Direito') => {
    await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
    await page.getByRole('button', {name: /Resiliente/}).click();
    await page.getByRole('button', {name: 'Continuar', exact: true}).click();
    await page.getByRole('button', {name: orientation, exact: true}).click();
    await completeResilientLevels(page);
    await expectViews(page, ['top:']);
  };
  const readHouse = async () => (await readConstructionSiteDocument(page))?.constructionSites[0]?.houses[0];

  await insertHouse('Esquerdo');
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

  await insertHouse('Direito');
  await expect.poll(readHouse).toMatchObject({
    id: original.id, houseType: 'resiliente18', drawingDocument: {viewer3D: {...viewerBefore, cameraPose: null}},
  });
  await openViewer();
  await expect.poll(async () => {
    const scene = await readRenderedScene(page);
    return scene.drawCalls > 0 ? Math.sign(scene.camera[0]) : 0;
  }).toBe(-Math.sign(viewerBefore.cameraPose!.position[0]));
});

async function completeResilientLevels(page: Page, lastBathroomLevel?: string) {
  await expect(page.getByText('Orientação da frente da Resiliente', {exact: true})).toBeHidden();
  const wizard = page.getByRole('dialog', {name: 'Níveis dos pilotis', exact: true});
  await expect(wizard.getByText('Piloti A1', {exact: true})).toBeVisible();
  const master = wizard.getByRole('switch', {name: 'Definir como Mestre?'});
  await expect(master).not.toBeChecked();
  await master.click();
  await expect(master).toBeChecked();

  const next = wizard.getByRole('button', {name: 'Próximo piloti', exact: true});
  for (const step of ['A4', 'C1', 'C4', 'Banheiro 1', 'Banheiro 2', 'Banheiro 3', 'Banheiro 4']) {
    await next.click();
    await expect(wizard.getByText(`Piloti ${step}`, {exact: true})).toBeVisible();
  }
  if (lastBathroomLevel !== undefined) {
    const level = wizard.getByRole('textbox', {name: 'Nível do piloti em metros'});
    await level.fill(lastBathroomLevel);
    await level.press('Enter');
  }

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
    const pages = await Promise.all(Array.from({length: pdf.numPages}, async (_, index) => {
      const content = await (await pdf.getPage(index + 1)).getTextContent();
      return content.items.map(item => 'str' in item ? item.str : '').join(' ');
    }));
    const text = pages.join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('Resiliente 18 m²');
    expect(text).toContain('passagem para o banheiro');
  } finally {
    await loading.destroy();
  }
}
