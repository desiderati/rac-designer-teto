import {expect, test, type Page} from '@playwright/test';
import type {PersistedHouseRecord} from '../client/src/shared/types/construction-site';
import type {HouseDrawingElementDocument} from '../client/src/shared/types/house-drawing-document';
import {setupMobileFirstRacEditorPage} from './helpers/construction-site.helpers';
import {readConstructionSiteDocument} from './helpers/construction-site-storage.helpers';
import {confirmEmergencyDoor, getHouseSnapshot} from './helpers/rac-editor.helpers';
import {expectPlantAnnotations, expectViews} from './helpers/house-lifecycle.helpers';

const selectedPilotiHeights = [1, 1.2, 1.5, 1.8, 2, 2.2, 2.5, 3];
const manualBrace = {
  originPilotiId: 'piloti_3_2',
  destinationPilotiId: 'piloti_0_2',
  side: 'top',
  isAuto: false,
};

test.use({isMobile: true, hasTouch: true});

for (const scenario of [
  {width: 360, houseType: 'tipo6', panel: 'bottom', doorSide: 'top', setup: true,
    orientation: {front: 'top'}, insertionLabel: 'Vista frontal', turns: 1},
  {width: 767, houseType: 'tipo3', panel: 'left', doorSide: 'right', setup: false,
    orientation: {side2: 'right'}, insertionLabel: 'Quadrado aberto', turns: 1},
] as const) {
  test.describe(`Análise de Campo ${scenario.houseType} em ${scenario.width}px`, () => {
    test.use({viewport: {width: scenario.width, height: 900}});

    test('prepara, retoma após recarregar e insere os dados confirmados no Canvas', async ({page}, testInfo) => {
      await setupMobileFirstRacEditorPage(page, {houseType: null, selectedPilotiHeights}, {
        allowPilotiHeightDefinitionOnHouseInsert: scenario.setup,
        configureCornerPilotiNiveisOnHouseInsert: scenario.setup,
      });
      await expect(page.getByRole('heading', {name: 'Construções TETO', exact: true})).toBeVisible();
      await expect(page.locator('canvas.upper-canvas')).toHaveCount(0);
      await openFieldAnalysis(page);

      await test.step('concluir apenas as etapas habilitadas sem salvar rascunho parcial', async () => {
        if (scenario.setup) {
          await expect(page.getByRole('heading', {name: 'Pilotis (8/8 selecionados)', exact: true})).toBeVisible();
          await page.getByRole('button', {name: 'Confirmar', exact: true}).tap();
        }
        await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).tap();
        await confirmEmergencyDoor(page, scenario.panel, 'tap', {turns: scenario.turns, doorSide: scenario.doorSide});
        if (scenario.setup) {
          await page.getByRole('switch', {name: 'Definir como Mestre?'}).setChecked(true);
          await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).fill('0,30');
          await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).press('Enter');
          for (let corner = 0; corner < 3; corner += 1) {
            await page.getByRole('button', {name: 'Próximo piloti', exact: true}).tap();
          }
          expect((await readHouse(page))?.fieldAnalysis).toBeUndefined();
          expect((await readHouse(page))?.houseType).toBeNull();
          await page.getByRole('button', {name: 'Inserir', exact: true}).tap();
        }
        await expectAnalysisReady(page);
        await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.status).toBe('prepared');
        expect((await readHouse(page))?.drawingDocument.house?.preAssignedSides).toMatchObject(scenario.orientation);
      });

      await test.step('confirmar mestre, altura, nível e contraventamento pelos controles', async () => {
        await page.getByRole('button', {name: 'Selecionar piloti C4', exact: true}).tap();
        await expect(page.getByRole('button', {name: 'Selecionar piloti C4', exact: true}))
          .toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('switch', {name: 'Definir como Mestre?'})).not.toBeChecked();
        await page.getByRole('switch', {name: 'Definir como Mestre?'}).setChecked(true);
        await expect.poll(async () => (await readHouse(page))?.drawingDocument.house?.pilotis.piloti_3_2.isMaster)
          .toBe(true);
        await page.getByRole('button', {name: 'Modo automático de altura dos pilotis'}).tap();
        await expect(page.getByRole('button', {name: 'Modo automático de altura dos pilotis'}))
          .toHaveAttribute('aria-pressed', 'false');
        await page.getByRole('button', {name: '1,2', exact: true}).tap();
        await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).fill('0,50');
        await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).press('Enter');
        await expect.poll(async () => (await readHouse(page))?.drawingDocument.house?.pilotis.piloti_3_2)
          .toMatchObject({height: 1.2, nivel: 0.5, isMaster: true});

        await page.getByRole('button', {name: 'Superior', exact: true}).tap();
        // O destino é escolhido diretamente na planta; origem e outras linhas ficam bloqueadas.
        await expect(page.getByRole('button', {name: 'Selecionar piloti C1', exact: true})).toBeEnabled();
        await expect(page.getByRole('button', {name: 'Selecionar piloti A1', exact: true})).toBeDisabled();
        await expect(page.getByRole('button', {name: 'Selecionar piloti C4', exact: true})).toBeDisabled();
        await page.screenshot({path: testInfo.outputPath(`destinos-${scenario.width}.png`), animations: 'disabled'});
        await page.getByRole('button', {name: 'Selecionar piloti C1', exact: true}).tap();
        await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.contraventamentos)
          .toEqual(expect.arrayContaining([manualBrace]));
        await expectAnalysisReady(page);
        await page.screenshot({path: testInfo.outputPath(`contraventamento-${scenario.width}.png`), animations: 'disabled'});
      });

      const prepared = (await readHouse(page))!;
      expect(prepared.houseType).toBe(scenario.houseType);
      expect(prepared.drawingDocument.house).not.toHaveProperty('planQuarterTurns');
      expect(prepared.designSettings.selectedPilotiHeights).toEqual(selectedPilotiHeights);
      expect(Object.values(prepared.drawingDocument.house!.pilotis).filter((piloti) => piloti.isMaster)).toHaveLength(1);
      expect(Object.values(prepared.drawingDocument.house!.views).flat()).toHaveLength(0);
      expect(prepared.drawingDocument.canvas.objects).toEqual([]);
      expect(prepared.fieldAnalysis?.contraventamentos.some((brace) => brace.isAuto)).toBe(true);

      await test.step('voltar, recarregar e retomar sem repetir as modais', async () => {
        await page.getByRole('button', {name: 'Voltar às casas', exact: true}).tap();
        await expect(page.getByTestId('house-mobile-list')).toBeVisible();
        await page.reload({waitUntil: 'domcontentloaded'});
        await openFieldAnalysis(page);
        await expectAnalysisReady(page);
        expect(configurationOf((await readHouse(page))!)).toEqual(configurationOf(prepared));
        expect((await readHouse(page))?.fieldAnalysis).toEqual(prepared.fieldAnalysis);
        expect((await readHouse(page))?.drawingDocument.canvas.objects).toEqual([]);
        await page.getByRole('button', {name: 'Selecionar piloti C4', exact: true}).tap();
        await expect(page.getByRole('textbox', {name: 'Nível do piloti em metros'})).toHaveText('0,50');
        await expect(page.getByRole('switch', {name: 'Definir como Mestre?'})).toBeChecked();
      });

      await test.step('inserir a preparação no Canvas e consumir as pendências uma única vez', async () => {
        await page.getByRole('button', {name: 'Abrir Canvas da casa', exact: true}).tap();
        await expect(page.getByText('Gire seu celular', {exact: true})).toBeVisible();
        await page.setViewportSize({width: 740, height: 420});
        await expect(page.locator('canvas.upper-canvas')).toBeVisible();
        await expect.poll(async () => (await getHouseSnapshot(page))?.views.top.length).toBe(0);
        await page.getByRole('button', {name: 'Ferramentas do Canvas', exact: true}).tap();
        await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).tap();
        await page.getByRole('button', {name: scenario.insertionLabel, exact: true}).tap();
        await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.status).toBe('inserted');
        await expectNoSetupModals(page);
        await expect.poll(async () => (await getHouseSnapshot(page))?.views.top.length).toBe(1);
        await expectInsertedPreparation(page, prepared);
        await expectPlantAnnotations(page, scenario.doorSide, []);

        // No desktop, a nova sessão deve abrir diretamente o Canvas já persistido.
        await page.setViewportSize({width: 1280, height: 900});
        await page.reload({waitUntil: 'domcontentloaded'});
        await expect(page.locator('canvas.upper-canvas')).toBeVisible();
        await expect.poll(async () => (await getHouseSnapshot(page))?.views.top.length).toBe(1);
        await expectInsertedPreparation(page, prepared);
        await expectPlantAnnotations(page, scenario.doorSide, []);
      });
    });
  });
}

test.describe('Rascunho da Análise de Campo em 420px', () => {
  test.use({viewport: {width: 420, height: 844}});

  test('usa a largura dos controles quando o banheiro aumenta a altura da planta', async ({page}) => {
    await setupMobileFirstRacEditorPage(page, {houseType: null, selectedPilotiHeights}, {
      allowPilotiHeightDefinitionOnHouseInsert: false,
      configureCornerPilotiNiveisOnHouseInsert: false,
    });
    await openFieldAnalysis(page);
    await page.getByRole('button', {name: /Resiliente/}).tap();
    await page.getByRole('button', {name: /Etapa 6 de 6/}).tap();
    await page.getByRole('dialog', {name: 'Configurar Resiliente', exact: true})
      .getByRole('button', {name: 'Confirmar', exact: true}).tap();
    await expect(page.getByRole('dialog', {name: 'Níveis dos pilotis', exact: true})).toBeHidden();
    await expect.poll(async () => (await readHouse(page))?.drawingDocument.house?.houseDefinition?.bathroomDock).toBe('right');
    const pilotis = (await readHouse(page))!.drawingDocument.house!.pilotis;
    expect(pilotis.piloti_0_0).toMatchObject({isMaster: true, nivel: 0.2});
    expect(Object.entries(pilotis).filter(([id]) => id.startsWith('bathroom_')).map(([, piloti]) => piloti))
      .toEqual(Array.from({length: 4}, () => expect.objectContaining({isMaster: false, nivel: 0.2})));
    await expect(page.getByRole('button', {name: /^Selecionar piloti BA/})).toHaveCount(4);

    await expectBalancedPlanFraming(page);
    await page.getByRole('button', {name: 'Selecionar piloti BA1', exact: true}).tap();
    await expect(page.getByRole('heading', {name: 'Piloti BA1', exact: true})).toBeVisible();
  });

  test('prepara a Resiliente em paisagem compacta e edita um dos apoios após reabrir', async ({page}, testInfo) => {
    await setupMobileFirstRacEditorPage(page, {houseType: null, selectedPilotiHeights}, {
      allowPilotiHeightDefinitionOnHouseInsert: false,
      configureCornerPilotiNiveisOnHouseInsert: true,
      allowContraventamentoWithinProportion: true,
    });
    await openFieldAnalysis(page);
    await page.getByRole('button', {name: /Resiliente/}).tap();
    await expect(page.getByRole('button', {name: /Etapa 1 de 6/})).toHaveAttribute('aria-current', 'step');
    await page.getByRole('button', {name: 'Cancelar', exact: true}).tap();
    expect((await readHouse(page))?.houseType).toBeNull();
    await page.getByRole('button', {name: 'Pilotis da casa Família E2E', exact: true}).tap();
    await page.getByRole('button', {name: /Resiliente/}).tap();
    await page.setViewportSize({width: 956, height: 440});
    await page.getByRole('button', {name: /Etapa 4 de 6/}).tap();
    await page.getByRole('button', {name: /^Encaixe 2 para o banheiro/}).tap();
    await page.getByRole('button', {name: /Etapa 5 de 6/}).tap();
    await expect(page.getByText('Clique no telhado para definir o lado do caimento.', {exact: true})).toBeHidden();
    await expect(page.getByRole('img', {name: /Topo do canvas/})).toBeVisible();
    await page.getByRole('button', {name: /Inverter caimento/}).tap();
    await page.getByRole('button', {name: /Girar vista/}).tap();
    await expect(page.getByRole('button', {name: /Etapa 5 de 6/})).toHaveAttribute('aria-current', 'step');
    await page.screenshot({path: testInfo.outputPath('seletor-resiliente-956x440.png'), animations: 'disabled'});
    await page.getByRole('button', {name: /Etapa 6 de 6/}).tap();
    await page.getByRole('dialog', {name: 'Configurar Resiliente', exact: true})
      .getByRole('button', {name: 'Confirmar', exact: true}).tap();
    await page.setViewportSize({width: 420, height: 844});
    await expect(page.getByText('Orientação da frente da Resiliente', {exact: true})).toBeHidden();
    const wizard = page.getByRole('dialog', {name: 'Níveis dos pilotis', exact: true});
    await wizard.getByRole('switch', {name: 'Definir como Mestre?'}).setChecked(true);
    const next = wizard.getByRole('button', {name: 'Próximo piloti', exact: true});
    for (const piloti of ['A4', 'C1', 'C4']) {
      await next.tap();
      await expect(wizard.getByText(`Piloti ${piloti}`, {exact: true})).toBeVisible();
    }
    await expect(next).toBeDisabled();
    await wizard.getByRole('button', {name: 'Inserir', exact: true}).tap();
    await expect(page.getByRole('button', {name: /^Selecionar piloti /})).toHaveCount(16);
    await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.status).toBe('prepared');
    await page.reload({waitUntil: 'domcontentloaded'});
    await openFieldAnalysis(page);
    await expectBalancedPlanFraming(page);
    const edgePiloti = page.getByRole('button', {name: 'Selecionar piloti BA1', exact: true});
    await page.keyboard.press('Tab');
    await edgePiloti.focus();
    await expect(edgePiloti).toBeFocused();
    const edge = await edgePiloti.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      const outline = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      let clipLeft = 0;
      for (let parent = button.parentElement; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowX !== 'visible') {
          clipLeft = Math.max(clipLeft, parent.getBoundingClientRect().left + parent.clientLeft);
        }
      }
      return {
        width: rect.width,
        focusVisible: button.matches(':focus-visible') && outline > 0,
        focusClipped: rect.left - outline < clipLeft,
        hitAtEdge: document.elementFromPoint(rect.left + .5, rect.top + rect.height / 2) === button,
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    expect(edge).toMatchObject({focusVisible: true, focusClipped: false, hitAtEdge: true});
    expect(edge.width).toBeGreaterThanOrEqual(44);
    expect(edge.pageWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole('button', {name: 'Selecionar piloti BA2', exact: true}).tap();
    await expect(page.getByRole('switch', {name: 'Definir como Mestre?'})).toHaveCount(0);
    const nivel = page.getByRole('textbox', {name: 'Nível do piloti em metros'});
    await nivel.fill('0,40');
    await nivel.press('Enter');
    await expect.poll(async () => (await readHouse(page))?.drawingDocument.house?.pilotis.bathroom_2.nivel).toBe(0.4);
    const definition = {
      bathroomDock: 'rear', bathroomSlot: 0, doorPanel: 'right-1', windows: ['front-2', 'left-2', 'left-4'],
      adjustments: {front: 0, rear: 0}, roofSlope: 'right',
    };
    await page.getByRole('button', {name: 'Selecionar piloti C4', exact: true}).tap();
    await page.getByRole('button', {name: 'Superior', exact: true}).tap();
    await page.getByRole('button', {name: 'Selecionar piloti C1', exact: true}).tap();
    await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.contraventamentos)
      .toEqual(expect.arrayContaining([manualBrace]));
    const prepared = (await readHouse(page))!;
    expect(prepared.drawingDocument.house?.houseDefinition).toMatchObject(definition);
    expect(prepared.drawingDocument.house?.preAssignedSides.front).toBe('right');

    await page.getByRole('button', {name: 'Abrir Canvas da casa', exact: true}).tap();
    await page.setViewportSize({width: 740, height: 420});
    await expect(page.locator('canvas.upper-canvas')).toBeVisible();
    await page.getByRole('button', {name: 'Ferramentas do Canvas', exact: true}).tap();
    await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).tap();
    await page.getByRole('button', {name: 'Lateral direita', exact: true}).tap();
    await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.status).toBe('inserted');
    await expectNoSetupModals(page);
    await expectViews(page, ['top:']);
    await expectInsertedPreparation(page, prepared);
    expect((await getHouseSnapshot(page))?.houseDefinition).toMatchObject(definition);

    await page.getByRole('button', {name: 'Ferramentas do Canvas', exact: true}).tap();
    await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).tap();
    await page.getByRole('button', {name: 'Lateral direita', exact: true}).tap();
    await expectViews(page, ['front:right', 'top:']);
    await expectNoSetupModals(page);
  });

  test('cancelar os níveis descarta as etapas anteriores e permite recomeçar', async ({page}) => {
    await setupMobileFirstRacEditorPage(page, {houseType: null, selectedPilotiHeights}, {
      allowPilotiHeightDefinitionOnHouseInsert: true,
      configureCornerPilotiNiveisOnHouseInsert: true,
    });
    const original = await readHouse(page);
    await openFieldAnalysis(page);
    await page.getByRole('button', {name: 'Confirmar', exact: true}).tap();
    await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).tap();
    await confirmEmergencyDoor(page, 'bottom', 'tap');
    await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).fill('0,40');
    await page.getByRole('textbox', {name: 'Nível do piloti em metros'}).press('Enter');
    await page.getByRole('button', {name: 'Cancelar', exact: true}).tap();
    await expect(page.getByTestId('house-mobile-list')).toBeVisible();
    expect(await readHouse(page)).toEqual(original);
    await page.reload({waitUntil: 'domcontentloaded'});
    await openFieldAnalysis(page);
    await expect(page.getByRole('heading', {name: 'Pilotis (8/8 selecionados)', exact: true})).toBeVisible();
    expect(await readHouse(page)).toEqual(original);
  });
});

test.describe('Limites internos do editor inline da Análise de Campo', () => {
  test.use({viewport: {width: 700, height: 900}});

  test('preserva a geometria em 407/408 e 605/606px nos dois sentidos', async ({page}, testInfo) => {
    test.setTimeout(90_000);
    await setupMobileFirstRacEditorPage(page, {
      houseType: null, selectedPilotiHeights,
    }, {
      allowPilotiHeightDefinitionOnHouseInsert: false,
      configureCornerPilotiNiveisOnHouseInsert: false,
      autoAdjustPilotiHeightsFromNivel: true,
    });
    await openFieldAnalysis(page);
    await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).tap();
    await confirmEmergencyDoor(page, 'bottom', 'tap');
    await expectAnalysisReady(page);
    await expectBalancedPlanFraming(page);
    await expect.poll(async () => (await readHouse(page))?.fieldAnalysis?.status).toBe('prepared');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const card = page.locator('.piloti-inline-card');
    const nivel = card.getByRole('textbox', {name: 'Nível do piloti em metros'});
    const slider = card.getByRole('slider');
    const measurements: unknown[] = [];

    try {
      // Os números são do content box, não da janela; o retorno cruza cada limite novamente.
      for (const [index, width] of [407, 408, 605, 606, 605, 408, 407].entries()) {
        await test.step(`passagem ${index + 1}: ${width}px internos`, async () => {
          for (let adjustment = 0; adjustment < 3; adjustment += 1) {
            const currentWidth = (await readInlineGeometry(page)).contentWidth;
            if (Math.abs(currentWidth - width) < 0.1) break;
            await page.setViewportSize({
              width: Math.round(page.viewportSize()!.width + width - currentWidth), height: 900,
            });
          }
          await expect.poll(async () => (await readInlineGeometry(page)).contentWidth).toBeCloseTo(width, 1);
          await expectAnalysisReady(page);
          await expect(page.getByRole('heading', {name: 'Piloti A1', exact: true})).toBeVisible();
          await expect(page.getByRole('button', {name: 'Selecionar piloti A1', exact: true}))
            .toHaveAttribute('aria-pressed', 'true');

          for (const value of [0.2, 0.4, 1.5]) {
            const text = value.toFixed(2).replace('.', ',');
            await nivel.fill(text);
            await nivel.press('Enter');
            await expect(nivel).toHaveText(text);
            await expect.poll(async () => (await readHouse(page))?.drawingDocument.house?.pilotis.piloti_0_0.nivel)
              .toBe(value);
            await expect(slider).toHaveAttribute('aria-valuemin', '0.2');
            await expect(slider).toHaveAttribute('aria-valuemax', '1.5');
            await expect(slider).toHaveAttribute('aria-valuenow', String(value));
            await expect(card.getByRole('button', {name: 'Diminuir nível do piloti'}))
              .toBeEnabled({enabled: value !== 0.2});
            await expect(card.getByRole('button', {name: 'Aumentar nível do piloti'}))
              .toBeEnabled({enabled: value !== 1.5});

            const geometry = await readInlineGeometry(page);
            measurements.push({passage: index + 1, width, value, geometry});
            expect(geometry.contentWidth).toBeCloseTo(width, 1);
            const {level, sizes, braces, minus, plus, number, unit, track} = geometry;
            if (width <= 407) {
              expect(sizes.top).toBeGreaterThanOrEqual(level.bottom);
              expect(braces.top).toBeGreaterThanOrEqual(sizes.bottom);
            } else if (width <= 605) {
              expect(sizes.top).toBeGreaterThanOrEqual(level.bottom);
              expect(braces.top).toBeCloseTo(sizes.top, 1);
              expect(braces.left).toBeGreaterThanOrEqual(sizes.right);
            } else {
              expect(sizes.top).toBeCloseTo(level.top, 1);
              expect(braces.top).toBeCloseTo(level.top, 1);
              expect(sizes.left).toBeGreaterThanOrEqual(level.right);
              expect(braces.left).toBeGreaterThanOrEqual(sizes.right);
              expect(level.width).toBeGreaterThanOrEqual(190);
              expect(level.width).toBeLessThanOrEqual(240);
            }
            expect(geometry.sizeButtons).toHaveLength(selectedPilotiHeights.length);
            expect(geometry.braceButtons).toHaveLength(4);
            for (const button of [...geometry.sizeButtons, ...geometry.braceButtons]) {
              expect(button.width).toBeCloseTo(60, 1);
              expect(button.height).toBeCloseTo(60, 1);
            }
            for (const button of geometry.sizeButtons.slice(0, 4)) {
              expect(button.top).toBeCloseTo(geometry.sizeButtons[0].top, 1);
            }
            const braceColumns = width <= 407 ? 4 : 2;
            for (const button of geometry.braceButtons.slice(0, braceColumns)) {
              expect(button.top).toBeCloseTo(geometry.braceButtons[0].top, 1);
            }
            if (braceColumns === 2) {
              expect(geometry.braceButtons[2].top).toBeGreaterThanOrEqual(geometry.braceButtons[0].bottom);
            }
            for (const group of [level, sizes, braces]) {
              expect(group.left).toBeGreaterThanOrEqual(geometry.contentLeft - 1);
              expect(group.right).toBeLessThanOrEqual(geometry.contentLeft + width + 1);
              expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth + 1);
            }
            expect(geometry.cardScrollWidth).toBeLessThanOrEqual(geometry.cardClientWidth + 1);
            expect(geometry.documentScrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
            if (width <= 605) {
              const expectedTrackWidth = Math.min(width, 240);
              expect(track.width).toBeCloseTo(expectedTrackWidth, 1);
              expect(track.left - geometry.contentLeft).toBeCloseTo((width - expectedTrackWidth) / 2, 1);
            }
            expect(minus.left).toBeCloseTo(track.left, 1);
            expect(plus.right).toBeCloseTo(track.right, 1);
            expect((geometry.value.left + geometry.value.right) / 2)
              .toBeCloseTo((track.left + track.right) / 2, 1);
            expect(geometry.numberLines).toBe(1);
            expect(geometry.unitLines).toBe(1);
            expect(number.left).toBeGreaterThanOrEqual(minus.right);
            expect(unit.right).toBeLessThanOrEqual(plus.left);
            expect(number.right).toBeLessThanOrEqual(unit.left);
            expect(unit.top).toBeLessThan(number.bottom);
            expect(unit.bottom).toBeGreaterThan(number.top);
          }
          await card.screenshot({
            path: testInfo.outputPath(`limite-${index + 1}-${width}px.png`), animations: 'disabled',
          });
        });
      }
    } finally {
      await testInfo.attach('geometria-limites-internos', {
        body: JSON.stringify(measurements, null, 2), contentType: 'application/json',
      });
    }
  });
});

async function readInlineGeometry(page: Page) {
  return page.locator('.piloti-inline-card').evaluate((card) => {
    const required = (selector: string) => {
      const element = card.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Controle inline ausente: ${selector}`);
      return element;
    };
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        width: rect.width, height: rect.height, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth};
    };
    const textGeometry = (element: Element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      return {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        lines: range.getClientRects().length};
    };
    const style = getComputedStyle(card);
    const cardBox = box(card);
    const insetLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const insetRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
    const number = textGeometry(required('[role="textbox"]'));
    const unit = textGeometry(required('.nivel-value > span:last-child'));
    return {
      contentWidth: cardBox.width - insetLeft - insetRight,
      contentLeft: cardBox.left + insetLeft,
      cardScrollWidth: card.scrollWidth, cardClientWidth: card.clientWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      level: box(required('.piloti-inline-level')),
      sizes: box(required('.piloti-inline-sizes')),
      braces: box(required('.piloti-inline-braces')),
      sizeButtons: [...card.querySelectorAll('.piloti-inline-size-choices > button')].map(box),
      braceButtons: [...card.querySelectorAll('.piloti-inline-brace-choices > button')].map(box),
      minus: box(required('[aria-label="Diminuir nível do piloti"]')),
      plus: box(required('[aria-label="Aumentar nível do piloti"]')),
      track: box(required('.nivel-range > span > span:first-child')),
      value: box(required('.nivel-value')),
      number, unit, numberLines: number.lines, unitLines: unit.lines,
    };
  });
}

async function openFieldAnalysis(page: Page) {
  await expect(page.getByRole('heading', {name: 'Construções TETO', exact: true})).toBeVisible();
  if (page.viewportSize()!.width < 700) {
    await page.getByTestId('construction-mobile-card').filter({hasText: 'CC2603'}).tap();
  } else {
    await page.getByRole('row', {name: 'Abrir casas da construção CC2603 Andamento', exact: true}).tap();
  }
  await page.getByRole('button', {name: 'Pilotis da casa Família E2E', exact: true}).tap();
}

async function expectNoSetupModals(page: Page) {
  await expect(page.getByRole('dialog', {name: 'Configurar Emergencial', exact: true})).toBeHidden();
  await expect(page.getByRole('heading', {name: /^Pilotis \(/})).toBeHidden();
  await expect(page.getByRole('button', {name: 'Inserir', exact: true})).toBeHidden();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function expectBalancedPlanFraming(page: Page) {
  const preview = page.getByLabel('Prévia ilustrativa da casa').locator('canvas.lower-canvas');
  await expect(preview).toBeVisible();
  const editorWidth = (await page.locator('.piloti-inline-card').boundingBox())!.width;
  await expect(async () => {
    const plan = await preview.evaluate((element: HTMLCanvasElement) => {
      const {width, height} = element;
      const pixels = element.getContext('2d')!.getImageData(0, 0, width, height).data;
      let left = width;
      let right = -1;
      let top = height;
      let bottom = -1;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] === 0 || Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]) >= 180) continue;
        const x = (offset / 4) % width;
        const y = Math.floor(offset / 4 / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      const bounds = element.getBoundingClientRect();
      return {
        width: Math.max(0, right - left + 1) * bounds.width / width,
        topInset: top * bounds.height / height,
        bottomInset: (height - bottom - 1) * bounds.height / height,
      };
    });
    expect(plan.width).toBeGreaterThan(editorWidth * .92);
    expect(plan.topInset).toBeGreaterThanOrEqual(23);
    expect(plan.bottomInset).toBeLessThanOrEqual(34);
    expect(Math.abs(plan.topInset - plan.bottomInset)).toBeLessThanOrEqual(2);
  }).toPass({timeout: 5000});
}

async function expectAnalysisReady(page: Page) {
  const analysis = page.getByRole('region', {name: 'Análise de Campo da casa Família E2E', exact: true});
  await expect(analysis).toHaveAttribute('aria-busy', 'false');
  await expect(analysis.getByRole('heading', {name: /^Piloti [ABC][1-4]$/, level: 1})).toBeVisible();
  await expect(analysis.getByRole('button', {name: /^Selecionar piloti /})).toHaveCount(12);
  await expect(page.getByLabel('Prévia ilustrativa da casa').locator('canvas.lower-canvas')).toBeVisible();
  await expectNoSetupModals(page);
  const width = page.viewportSize()!.width;
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const preview = await page.getByLabel('Prévia ilustrativa da casa').boundingBox();
  expect(preview!.x).toBeGreaterThanOrEqual(0);
  expect(preview!.x + preview!.width).toBeLessThanOrEqual(width);
}

async function readHouse(page: Page): Promise<PersistedHouseRecord | undefined> {
  const document = await readConstructionSiteDocument(page);
  return document?.constructionSites[0]?.houses[0] as PersistedHouseRecord | undefined;
}

function configurationOf(record: PersistedHouseRecord) {
  return {
    houseType: record.houseType,
    terrainType: record.terrainType,
    designSettings: record.designSettings,
    pilotis: record.drawingDocument.house?.pilotis,
    planQuarterTurns: record.drawingDocument.house?.planQuarterTurns,
    preAssignedSides: record.drawingDocument.house?.preAssignedSides,
  };
}

function flattenElements(elements: HouseDrawingElementDocument[]): HouseDrawingElementDocument[] {
  return elements.flatMap((element) => [element, ...flattenElements(element.children ?? [])]);
}

async function expectInsertedPreparation(page: Page, prepared: PersistedHouseRecord) {
  const inserted = (await readHouse(page))!;
  expect(configurationOf(inserted)).toEqual(configurationOf(prepared));
  expect(inserted.fieldAnalysis).toEqual({status: 'inserted', contraventamentos: []});
  expect(inserted.drawingDocument.house?.views.top).toHaveLength(1);
  expect(Object.values(inserted.drawingDocument.house!.views).flat()).toHaveLength(1);
  const braces = flattenElements(inserted.drawingDocument.canvas.objects)
    .filter((element) => element.metadata?.isContraventamento);
  expect(braces).toHaveLength(prepared.fieldAnalysis!.contraventamentos.length);
  expect(braces.map((element) => element.metadata)).toContainEqual(expect.objectContaining({
    contraventamentoOrientation: 'horizontal',
    contraventamentoAnchorPilotiId: 'piloti_3_2',
    contraventamentoSide: 'top',
    contraventamentoStartCol: 0,
    contraventamentoEndCol: 3,
    isAutoContraventamento: false,
  }));
  const runtime = await getHouseSnapshot(page);
  expect(runtime?.pilotis).toEqual(prepared.drawingDocument.house?.pilotis);
  expect(runtime?.preAssignedSides).toEqual(prepared.drawingDocument.house?.preAssignedSides);
}
