import {expect, Page} from '@playwright/test';
import {HousePiloti, HouseSide, HouseViewType} from '../../client/src/shared/types/house';
import type {AppSettings} from '../../client/src/shared/types/settings';
import {CanvasGroup, CanvasObjectSummary, CanvasPosition} from '../../client/src/components/rac-editor/@canvas/lib';
import type {HouseRuntimeSnapshot} from '../../client/src/components/rac-editor/lib/house-runtime-snapshot';
import {RacEditorUiState} from '../../client/src/components/rac-editor/lib/rac-editor';
import {readConstructionSiteDocument, seedConstructionSiteDocument} from './construction-site-storage.helpers';

interface ActiveCanvasObjectSummary {
  type: string | null;
  myType: string | null;
  labelText: string | null;
  color: string | null;
}

interface RacEditorDebugApi {
  getHouse?: () => HouseRuntimeSnapshot<CanvasGroup> | null;
  getHousePiloti?: (pilotiId: string) => HousePiloti | null;
  getPilotiScreenPosition?: (pilotiId: string) => { x: number; y: number } | null;
  updatePiloti?: (
    pilotiId: string,
    payload: { isMaster?: boolean; height?: number; nivel?: number }
  ) => void;
  openPilotiEditor?: (pilotiId: string) => boolean;
  closePilotiEditor?: () => void;
  removeView?: (houseViewType: HouseViewType, side?: HouseSide) => boolean;
  getCanvasPosition?: () => CanvasPosition | null;
  setCanvasPosition?: (x: number, y: number) => boolean;
  selectCanvasObjectByMyType?: (myType: string, fromEnd?: boolean, triggerInlineEditor?: boolean) => boolean;
  getActiveCanvasObjectSummary?: () => ActiveCanvasObjectSummary | null;
  getCanvasObjectsSummary?: () => CanvasObjectSummary[] | null;
  getUiState?: () => RacEditorUiState | null;
}

interface CreateHouseOptions {
  dismissInitialHouseTour?: boolean;
}

const pageConsoleErrors = new WeakMap<Page, string[]>();
const IGNORED_CONSOLE_ERROR_PATTERNS = [
  '`DialogContent` requires a `DialogTitle`',
  'Unable to preventDefault inside passive event listener invocation',
  'Failed to load resource: net::ERR_NETWORK_CHANGED',
  'Failed to load resource: the server responded with a status of 401 (Unauthorized)',
  'Please login (10001)',
  "Storage is disabled inside 'data:' URLs",
  'Access is denied for this document',
];

export function startConsoleErrorCapture(page: Page): void {
  const errors: string[] = [];
  pageConsoleErrors.set(page, errors);

  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`[console] ${message.text()}`);
    }
  });

  page.on('pageerror', (error) => {
    errors.push(`[pageerror] ${error.message}`);
  });
}

export function expectNoConsoleErrors(page: Page): void {
  const errors = (pageConsoleErrors.get(page) ?? []).filter(
    (message) => !IGNORED_CONSOLE_ERROR_PATTERNS.some((pattern) => message.includes(pattern))
  );
  expect(errors, errors.join('\n')).toEqual([]);
}

export async function applyRacEditorInitScript(page: Page, settingsOverrides: Partial<AppSettings> = {}) {
  await page.addInitScript((overrides) => {
    const storage = window.localStorage;
    if (!storage) return;
    try {
      storage.setItem('guided-tour:rac-editor-intro:completed', 'true');
      storage.setItem('guided-tour:rac-house-top-view:completed', 'true');
      storage.setItem('guided-tour:rac-house-top-view:completed:revision', 'piloti-target');
      storage.setItem('guided-tour:rac-house-elevation-view:completed', 'true');
      storage.setItem('guided-tour:rac-construction-add:completed', 'true');
      storage.setItem('guided-tour:rac-construction-add:completed:revision', 'construction-add-v1');
      storage.setItem('guided-tour:rac-construction-actions:completed', 'true');
      storage.setItem('guided-tour:rac-construction-actions:completed:revision', 'construction-actions-v2');
      storage.setItem('guided-tour:rac-construction-back-to-canvas:completed', 'true');
      storage.setItem('guided-tour:rac-construction-back-to-canvas:completed:revision', 'construction-back-to-canvas-v1');
      storage.setItem('guided-tour:rac-house-add:completed', 'true');
      storage.setItem('guided-tour:rac-house-add:completed:revision', 'house-add-v1');
      storage.setItem('guided-tour:rac-house-actions:completed', 'true');
      storage.setItem('guided-tour:rac-house-actions:completed:revision', 'house-actions-v3');
      storage.setItem('guided-tour:rac-house-field-analysis:completed', 'true');
      storage.setItem('guided-tour:rac-house-reset:completed', 'true');
      storage.setItem('guided-tour:rac-tip:wall', 'true');
      storage.setItem('guided-tour:rac-tip:line', 'true');
      storage.setItem('guided-tour:rac-tip:arrow', 'true');
      storage.setItem('guided-tour:rac-tip:distance', 'true');
      storage.setItem('guided-tour:rac-tip:piloti-nivel-mode', 'true');
      storage.setItem('rac-settings', JSON.stringify({
      autoNavigatePiloti: false,
      autoAdjustPilotiHeightsFromNivel: true,
      zoomEnabledByDefault: true,
      openEditorsAtFixedPosition: true,
      disableDrawModeAfterFreehand: true,
      configureCornerPilotiNiveisOnHouseInsert: true,
      allowPilotiHeightDefinitionOnHouseInsert: false,
      showStairsOnTopView: false,
      showPilotiLabelsOnTopView: true,
      ...overrides,
      }));
      storage.removeItem('rac-projects');
    } catch {
      // O helper não deve transformar a indisponibilidade do Storage em pageerror.
    }
  }, settingsOverrides);
}

export async function setupRacEditorPage(
  page: Page,
  options: {leaveMobileToolbarCollapsed?: boolean} = {},
) {
  await applyRacEditorInitScript(page);

  const houseButton = page.getByRole('button', {name: 'Casa TETO (Opções)'});
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto('/', {waitUntil: 'domcontentloaded'});
    await seedConstructionSiteDocument(page, {houseType: null, primaryContactName: 'Maria E2E'});
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.waitForLoadState('networkidle', {timeout: 8000}).catch(() => undefined);

    const mobileTools = page.getByRole('button', {name: 'Ferramentas do Canvas', exact: true});
    await expect(houseButton.or(mobileTools)).toBeVisible({timeout: 12000});
    if (await mobileTools.isVisible()) {
      if (!options.leaveMobileToolbarCollapsed) await mobileTools.click();
      return;
    }

    if (await houseButton.isVisible({timeout: 8000}).catch(() => false)) {
      return;
    }
  }

  await expect(houseButton).toBeVisible({timeout: 12000});
}

export async function ensureMainMenuOpen(page: Page) {
  await expect(page.getByRole('button', {name: 'Casa TETO (Opções)'})).toBeVisible();
}

async function completeNivelDefinition(page: Page) {
  const masterSwitch = page.getByRole('switch', {name: 'Definir como Mestre?'});
  await expect(masterSwitch).toBeVisible();
  if ((await masterSwitch.getAttribute('data-state')) !== 'checked') {
    await masterSwitch.click();
  }

  const nextCornerButton = page.locator('button.h-8.w-8.rounded-full.bg-white').nth(1);
  for (let i = 0; i < 3; i += 1) {
    await nextCornerButton.click();
  }

  await page.getByRole('button', {name: 'Inserir'}).click();
  await expect(page.getByRole('button', {name: 'Inserir'})).toBeHidden();
}

export async function dismissInitialHouseGuidedTourIfVisible(page: Page): Promise<void> {
  const topViewDialog = page.getByRole('dialog').filter({hasText: 'Vista Planta'});
  if (!(await topViewDialog.isVisible({timeout: 1500}).catch(() => false))) {
    return;
  }

  await topViewDialog.getByRole('button', {name: 'OK'}).click({force: true});
  const pilotiDialog = page.getByRole('dialog').filter({hasText: 'Na planta superior'});
  await expect(pilotiDialog).toBeVisible({timeout: 3000});
  await pilotiDialog.getByRole('button', {name: 'OK'}).click({force: true});
  await expect(pilotiDialog).toBeHidden({timeout: 3000});
}

export async function confirmEmergencyDoor(page: Page, side: HouseSide, input: 'click' | 'tap' = 'click',
  orientation?: {turns: number; doorSide: HouseSide}) {
  const selector = page.getByRole('dialog', {name: 'Configurar Emergencial', exact: true});
  const panels = {
    left: 'Quadrado da lateral esquerda',
    right: 'Quadrado da lateral direita',
    top: 'Diagonal direita da vista superior',
    bottom: 'Diagonal direita da vista inferior',
  };
  await selector.getByRole('button', {name: panels[side], exact: true})[input]();
  const rotate = selector.getByRole('button', {name: 'Girar vista', exact: true});
  for (let turn = 0; turn < (orientation?.turns ?? 0); turn++) await rotate[input]();
  await expect(selector.getByRole('button', {name: panels[orientation?.doorSide ?? side], exact: true}))
    .toHaveAttribute('aria-pressed', 'true');
  await selector.getByRole('button', {name: 'Etapa 2 de 2, Revisão Geral', exact: true})[input]();
  await selector.getByRole('button', {name: 'Confirmar', exact: true})[input]();
}

export async function createHouse(page: Page, houseType: 'tipo3' | 'tipo6', options: CreateHouseOptions = {}) {
  await ensureMainMenuOpen(page);
  await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();

  const pilotisConfirmButton = page.getByRole('button', {name: 'Confirmar'});
  if (await pilotisConfirmButton.isVisible({timeout: 1000}).catch(() => false)) {
    await pilotisConfirmButton.click();
  }

  await page.getByRole('button', {name: 'Emergencial 18 m² sem banheiro', exact: true}).click();
  await confirmEmergencyDoor(page, houseType === 'tipo6' ? 'top' : 'left');
  await completeNivelDefinition(page);
  if (options.dismissInitialHouseTour ?? true) {
    await dismissInitialHouseGuidedTourIfVisible(page);
  }
  await waitForInitialHouseViews(page, houseType);
}

async function waitForInitialHouseViews(page: Page, houseType: 'tipo3' | 'tipo6') {
  await expect
    .poll(async () => {
      const snapshot = await getHouseSnapshot(page);
      if (!snapshot || snapshot.houseType !== houseType || snapshot.views.top.length !== 1) return false;
      if (houseType === 'tipo6') {
        return snapshot.views.front.length === 0 && snapshot.preAssignedSides?.front === 'top';
      }
      if (houseType === 'tipo3') {
        return snapshot.views.side2.length === 0 && snapshot.preAssignedSides?.side2 === 'left';
      }
      return false;
    })
    .toBe(true);
}

export async function triggerHouseAction(
  page: Page,
  actionLabel: string,
  sideChoice?: 'Superior' | 'Inferior' | 'Esquerdo' | 'Direito'
) {
  await ensureMainMenuOpen(page);
  const actionButton = page.getByRole('button', {name: actionLabel});

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (await actionButton.isVisible({timeout: 500}).catch(() => false)) {
      break;
    }
    await page.getByRole('button', {name: 'Casa TETO (Opções)'}).click();
  }

  await expect(actionButton).toBeVisible({timeout: 2000});
  await actionButton.click({force: true});

  if (sideChoice) {
    const sideButton = page.getByRole('button', {name: sideChoice});
    if (await sideButton.isVisible()) {
      await sideButton.click();
    }
  }
}

export async function ensureOverflowMenuOpen(page: Page) {
  const settingsButton = page.getByRole('button', {name: 'Configurações'});
  if (await settingsButton.isVisible({timeout: 500}).catch(() => false)) {
    return;
  }

  await page.getByRole('button', {name: 'Abrir menu da conta'}).click();
  await expect(settingsButton).toBeVisible();
}

export async function triggerElementsAction(page: Page, actionLabel: string) {
  await ensureMainMenuOpen(page);
  const label = actionLabel.replace(/^Objeto \/ /, '');
  if (!(await page.getByRole('group', {name: 'Categorias de Elementos'}).isVisible().catch(() => false))) {
    await page.getByRole('button', {name: 'Elementos', exact: true}).click();
  }
  const group = ['Muro', 'Cerca', 'Entrada no Terreno', 'Portão'].includes(label) ? 'Limites e acessos'
    : ['Rua Reta', 'Estrada de Chão'].includes(label) ? 'Vias'
    : ['Árvore', 'Água / Rio', 'Fossa'].includes(label) ? 'Terreno e entorno' : 'Edificações';
  const categoryButton = page.getByRole('button', {name: group, exact: true});
  if (await categoryButton.getAttribute('aria-expanded') !== 'true') await categoryButton.click();
  const actionButton = page.getByRole('button', {name: label, exact: true});
  await expect(actionButton).toBeVisible();
  await actionButton.click();
}

export async function triggerLinesAction(page: Page, actionLabel: string) {
  await ensureMainMenuOpen(page);
  const actionButton = page.getByRole('button', {name: actionLabel});

  if (!(await actionButton.isVisible({timeout: 500}).catch(() => false))) {
    await page.getByRole('button', {name: 'Linhas'}).click();
  }

  await expect(actionButton).toBeVisible();
  await actionButton.click({force: true});
}

export async function getHouseSnapshot(page: Page): Promise<HouseRuntimeSnapshot<CanvasGroup> | null> {
  return page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getHouse?.() ?? null;
  });
}

export async function getPilotiScreenPositionByDebug(
  page: Page,
  pilotiId: string,
): Promise<{ x: number; y: number } | null> {
  return page.evaluate((targetId) => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getPilotiScreenPosition?.(targetId) ?? null;
  }, pilotiId);
}

type ContraventamentoProjectionSignature = {
  id: string | null;
  sourcePilotiId: string | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
};

export async function getContraventamentoProjectionSignatures(
  page: Page,
  viewType: HouseViewType,
  side?: HouseSide,
): Promise<ContraventamentoProjectionSignature[]> {
  return page.evaluate(
    ({targetViewType, targetSide}) => {
      const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
      const house = debug?.getHouse?.();
      const instance = house?.views[targetViewType]?.find((view) => (
        targetSide ? view.side === targetSide : true
      ));
      const group = instance?.group;
      if (!group) return [];

      const round = (value: unknown) => {
        const numericValue = Number(value ?? 0);
        return Number.isFinite(numericValue) ? Math.round(numericValue * 1000) / 1000 : 0;
      };

      return group.getObjects()
        .filter((object) => Boolean((object as unknown as Record<string, unknown>).isContraventamentoElevation))
        .map((object) => {
          const canvasObject = object as unknown as Record<string, unknown>;
          return {
            id: typeof canvasObject.contraventamentoId === 'string'
              ? canvasObject.contraventamentoId
              : null,
            sourcePilotiId: typeof canvasObject.contraventamentoSourcePilotiId === 'string'
              ? canvasObject.contraventamentoSourcePilotiId
              : null,
            x1: round(canvasObject.x1),
            y1: round(canvasObject.y1),
            x2: round(canvasObject.x2),
            y2: round(canvasObject.y2),
            strokeWidth: round(canvasObject.strokeWidth),
          };
        })
        .sort((a, b) => (
          `${a.id ?? ''}:${a.sourcePilotiId ?? ''}:${a.x1}:${a.y1}:${a.x2}:${a.y2}:${a.strokeWidth}`
            .localeCompare(`${b.id ?? ''}:${b.sourcePilotiId ?? ''}:${b.x1}:${b.y1}:${b.x2}:${b.y2}:${b.strokeWidth}`)
        ));
    },
    {targetViewType: viewType, targetSide: side}
  );
}

export async function removeViewByDebug(page: Page, HouseViewType: HouseViewType, side?: HouseSide): Promise<boolean> {
  return page.evaluate(
    ({type, targetSide}) => {
      const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
      return debug?.removeView?.(type, targetSide) ?? false;
    },
    {type: HouseViewType, targetSide: side}
  );
}

export async function getCanvasPosition(page: Page): Promise<CanvasPosition | null> {
  return page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getCanvasPosition?.() ?? null;
  });
}

export async function setCanvasPositionByDebug(page: Page, x: number, y: number): Promise<boolean> {
  return page.evaluate(
    ({targetX, targetY}) => {
      const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
      return debug?.setCanvasPosition?.(targetX, targetY) ?? false;
    },
    {targetX: x, targetY: y}
  );
}

export async function getCanvasObjectsSummary(page: Page): Promise<CanvasObjectSummary[]> {
  return page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getCanvasObjectsSummary?.() ?? [];
  });
}

/** Verificação optativa: aguarda objetos de topo no runtime e no documento da casa ativa. */
export async function expectCanvasObjectsPersisted(
  page: Page,
  expectedKinds: readonly string[],
  options: {timeout?: number} = {},
): Promise<void> {
  if (expectedKinds.length === 0) throw new Error('Informe ao menos um tipo de objeto esperado.');
  if (expectedKinds.some(kind => kind.trim().length === 0)) {
    throw new Error('Os tipos esperados não podem ser vazios.');
  }

  const expectedCounts = new Map<string, number>();
  for (const kind of expectedKinds) expectedCounts.set(kind, (expectedCounts.get(kind) ?? 0) + 1);

  const missingKinds = (actualKinds: Array<string | null>) => {
    const counts = new Map<string | null, number>();
    for (const kind of actualKinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    return [...expectedCounts]
      .filter(([kind, count]) => (counts.get(kind) ?? 0) < count)
      .map(([kind, count]) => ({tipo: kind, esperado: count, encontrado: counts.get(kind) ?? 0}));
  };

  await expect.poll(async () => {
    const [runtime, document] = await Promise.all([
      page.evaluate(() => {
        const debug = (window as unknown as {__racDebug?: RacEditorDebugApi}).__racDebug;
        return {
          houseId: debug?.getHouse?.()?.id ?? null,
          objects: debug?.getCanvasObjectsSummary?.() ?? [],
        };
      }),
      readConstructionSiteDocument(page),
    ]);
    const house = runtime.houseId
      ? document?.constructionSites.flatMap(site => site.houses).find(house => house.id === runtime.houseId)
      : undefined;

    return {
      casaPersistidaEncontrada: Boolean(house),
      canvas: missingKinds(runtime.objects.map(object => object.myType)),
      documentoPersistido: missingKinds(house?.drawingDocument.canvas.objects.map(object => object.kind) ?? []),
    };
  }, {
    message: `Objetos esperados no Canvas e no documento persistido: ${expectedKinds.join(', ')}`,
    timeout: options.timeout,
  }).toEqual({casaPersistidaEncontrada: true, canvas: [], documentoPersistido: []});
}

export async function getActiveCanvasObjectSummaryByDebug(page: Page): Promise<ActiveCanvasObjectSummary | null> {
  return page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getActiveCanvasObjectSummary?.() ?? null;
  });
}

export async function selectCanvasObjectByMyTypeByDebug(
  page: Page,
  myType: string,
  fromEnd = true,
  triggerInlineEditor = false
): Promise<boolean> {
  return page.evaluate(
    ({targetType, useFromEnd, shouldTriggerInlineEditor}) => {
      const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
      return debug?.selectCanvasObjectByMyType?.(targetType, useFromEnd, shouldTriggerInlineEditor) ?? false;
    },
    {targetType: myType, useFromEnd: fromEnd, shouldTriggerInlineEditor: triggerInlineEditor}
  );
}

export async function getUiState(page: Page): Promise<RacEditorUiState | null> {
  return page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getUiState?.() ?? null;
  });
}

export async function setPilotiMasterByDebug(page: Page, pilotiId: string) {
  await page.evaluate((targetId) => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    debug?.updatePiloti?.(targetId, {isMaster: true});
  }, pilotiId);
}

export async function getHousePilotiByDebug(page: Page, pilotiId: string): Promise<HousePiloti | null> {
  return page.evaluate((targetId) => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.getHousePiloti?.(targetId) ?? null;
  }, pilotiId);
}

export async function updatePilotiByDebug(
  page: Page,
  pilotiId: string,
  payload: { isMaster?: boolean; height?: number; nivel?: number },
): Promise<void> {
  await page.evaluate(
    ({targetId, patch}) => {
      const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
      debug?.updatePiloti?.(targetId, patch);
    },
    {targetId: pilotiId, patch: payload}
  );
}

export async function openPilotiEditorByDebug(page: Page, pilotiId: string): Promise<boolean> {
  return page.evaluate((targetId) => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    return debug?.openPilotiEditor?.(targetId) ?? false;
  }, pilotiId);
}

export async function closePilotiEditorByDebug(page: Page): Promise<void> {
  await page.evaluate(() => {
    const debug = (window as unknown as { __racDebug?: RacEditorDebugApi }).__racDebug;
    debug?.closePilotiEditor?.();
  });
}

/** A barra mobile recolhe automaticamente; reabrir pelo controle real antes de usá-la. */
export async function showCanvasTopBar(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) <= 767) {
    await expect(page.getByTestId('rac-radial-tools')).toBeVisible();
  }
  const reveal = page.getByRole('button', {name: 'Mostrar barra superior', exact: true});
  if (!await page.getByRole('button', {name: 'Abrir menu principal'}).isVisible()) await reveal.click();
  await expect(page.getByRole('button', {name: 'Abrir menu principal'})).toBeVisible();
}
