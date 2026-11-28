import {expect, test} from '@playwright/test';
import {
  createHouse,
  ensureMainMenuOpen,
  expectNoConsoleErrors,
  getHouseSnapshot,
  removeViewByDebug,
  setupRacEditorPage,
  startConsoleErrorCapture,
  triggerHouseAction,
} from './helpers/rac-editor.helpers';

test.describe('RAC views and limits', () => {
  test.describe.configure({mode: 'serial'});

  test.beforeEach(async ({page}) => {
    startConsoleErrorCapture(page);
    await setupRacEditorPage(page);
  });

  test.afterEach(async ({page}) => {
    expectNoConsoleErrors(page);
  });

  test('tipo6: bloqueia adicionar visão frontal além do limite', async ({page}) => {
    await createHouse(page, 'tipo6');

    await triggerHouseAction(page, 'Vista frontal');
    const menu = await openEmergencyElevations(page);
    await expect(menu.getByRole('button', {name: 'Vista frontal'})).toBeDisabled();
    await expect(menu.getByRole('button', {name: 'Vista posterior'})).toBeEnabled();
  });

  test('M4: mantém apenas planta e pré-atribui posição superior da frontal (tipo6)', async ({page}) => {
    await createHouse(page, 'tipo6');

    const snapshot = await getHouseSnapshot(page);

    expect(snapshot?.views.top.length).toBe(1);
    expect(snapshot?.views.front.length).toBe(0);
    expect(snapshot?.preAssignedSides.front).toBe('top');
    expect(snapshot?.sideMappings.top).toBeNull();
  });

  test('tipo3: bloqueia adicionar quadrado aberto além do limite', async ({page}) => {
    await createHouse(page, 'tipo3');

    await triggerHouseAction(page, 'Quadrado aberto');
    const menu = await openEmergencyElevations(page);
    await expect(menu.getByRole('button', {name: 'Quadrado aberto'})).toBeDisabled();
    await expect(menu.getByRole('button', {name: 'Quadrado fechado'})).toBeEnabled();
  });

  test('M6: insere as duas laterais e bloqueia somente as bordas ocupadas (tipo3)', async ({page}) => {
    await createHouse(page, 'tipo3');

    await triggerHouseAction(page, 'Lateral esquerda');
    let menu = await openEmergencyElevations(page);
    await expect(menu.getByRole('button', {name: 'Lateral esquerda'})).toBeDisabled();
    await menu.getByRole('button', {name: 'Lateral direita'}).click();
    await expect(page.getByRole('heading', {name: 'Qual das laterais deseja mostrar?'})).toBeHidden();

    await expect
      .poll(async () => (await getHouseSnapshot(page))?.views.back.length ?? 0)
      .toBe(2);

    const snapshot = await getHouseSnapshot(page);
    expect(snapshot?.sideMappings.top).toBe('back');
    expect(snapshot?.sideMappings.bottom).toBe('back');

    menu = await openEmergencyElevations(page);
    await expect(menu.getByRole('button', {name: 'Lateral direita'})).toBeDisabled();
    await expect(menu.getByRole('button', {name: 'Quadrado fechado'})).toBeEnabled();
  });

  test('vistas tipo6: remove e reinsere visão traseira', async ({page}) => {
    await createHouse(page, 'tipo6');

    await triggerHouseAction(page, 'Vista posterior');
    await expectViewCount(page, 'back', 1);
    let snapshot = await getHouseSnapshot(page);

    const removed = await removeViewByDebug(page, 'back');
    expect(removed).toBe(true);
    await expectViewCount(page, 'back', 0);
    snapshot = await getHouseSnapshot(page);
    expect(Object.values(snapshot?.sideMappings ?? {})).not.toContain('back');

    await triggerHouseAction(page, 'Vista posterior');
    await expectViewCount(page, 'back', 1);
    snapshot = await getHouseSnapshot(page);
  });

  test('vistas tipo6: lateral libera novamente após remoção', async ({page}) => {
    await createHouse(page, 'tipo6');

    await triggerHouseAction(page, 'Lateral esquerda');
    await triggerHouseAction(page, 'Lateral direita');

    await expectViewCount(page, 'side1', 2);
    let snapshot = await getHouseSnapshot(page);

    const removed = await removeViewByDebug(page, 'side1', 'right');
    expect(removed).toBe(true);
    await expectViewCount(page, 'side1', 1);
    snapshot = await getHouseSnapshot(page);

    await triggerHouseAction(page, 'Lateral esquerda');
    await expectViewCount(page, 'side1', 2);
    snapshot = await getHouseSnapshot(page);
  });

  test('vistas tipo3: lateral libera novamente após remoção', async ({page}) => {
    await createHouse(page, 'tipo3');

    await triggerHouseAction(page, 'Lateral esquerda');
    await triggerHouseAction(page, 'Lateral direita');

    await expectViewCount(page, 'back', 2);
    let snapshot = await getHouseSnapshot(page);

    const removed = await removeViewByDebug(page, 'back', 'top');
    expect(removed).toBe(true);
    await expectViewCount(page, 'back', 1);
    snapshot = await getHouseSnapshot(page);
    expect(snapshot?.sideMappings.top).toBeNull();

    await triggerHouseAction(page, 'Lateral esquerda');
    await expectViewCount(page, 'back', 2);
    snapshot = await getHouseSnapshot(page);
    expect(snapshot?.sideMappings.top).toBe('back');
  });

  test('vistas tipo3: quadrado aberto libera novamente após remoção', async ({page}) => {
    await createHouse(page, 'tipo3');

    await triggerHouseAction(page, 'Quadrado aberto');
    await expectViewCount(page, 'side2', 1);

    const removed = await removeViewByDebug(page, 'side2');
    expect(removed).toBe(true);

    await expectViewCount(page, 'side2', 0);
    let snapshot = await getHouseSnapshot(page);

    await triggerHouseAction(page, 'Quadrado aberto');
    await expectViewCount(page, 'side2', 1);
    snapshot = await getHouseSnapshot(page);
  });
});

async function openEmergencyElevations(page: Parameters<typeof getHouseSnapshot>[0]) {
  await ensureMainMenuOpen(page);
  await page.getByRole('button', {name: 'Casa TETO (Opções)', exact: true}).click();
  return page.getByRole('group', {name: 'Vistas da Emergencial', exact: true});
}

async function expectViewCount(
  page: Parameters<typeof getHouseSnapshot>[0],
  viewType: 'top' | 'front' | 'back' | 'side1' | 'side2',
  expectedCount: number,
) {
  await expect
    .poll(async () => (await getHouseSnapshot(page))?.views[viewType].length ?? 0)
    .toBe(expectedCount);
}

