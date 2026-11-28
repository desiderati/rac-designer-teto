import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {EditorPortsContext, EditorStoreContext, createEditorStore, type EditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {APP_SETTINGS_DEFAULTS} from '@/shared/config.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {DEFAULT_HOUSE_PILOTI_HEIGHTS} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import type {AppSettings} from '@/shared/types/settings.ts';
import type {ConstructionSiteState, PersistedHouseRecord} from '@/shared/types/construction-site.ts';
import {configureHouseFieldAnalysis, createHouseFieldAnalysisDraft} from '@/components/construction-site/lib/house-field-analysis.ts';
import {HouseFieldAnalysisScreen} from './HouseFieldAnalysisScreen.tsx';
import {toast} from '@/components/ui/sonner.tsx';

vi.mock('@/components/rac-editor/@canvas/ui/HouseFieldAnalysisPreview.tsx', () => ({
  HouseFieldAnalysisPreview: ({draft, onSelectPiloti, destinationPilotiIds}: {
    draft: ReturnType<typeof createHouseFieldAnalysisDraft>;
    onSelectPiloti(id: string): void;
    destinationPilotiIds?: readonly string[];
  }) => <div data-testid='field-analysis-preview'>
    {[...getAllPilotiIds(), ...Object.keys(draft.house.pilotis).filter(id => id.startsWith('bathroom_'))]
      .map(id => <button key={id} aria-label={id} disabled={destinationPilotiIds !== undefined && !destinationPilotiIds.includes(id)} onClick={() => onSelectPiloti(id)}>{id}</button>)}
  </div>,
}));
vi.mock('@/components/ui/sonner.tsx', () => ({toast: {success: vi.fn()}}));

function fixture(prepared: boolean, resumeResilient: boolean, resumeEmergency?: 'tipo3' | 'tipo6') {
  const house = {
    id: 'house_1', familyId: 'family_1', constructionSiteId: 'site_1', houseType: null, terrainType: 1,
    status: 'draft', designSettings: {selectedPilotiHeights: [...DEFAULT_HOUSE_PILOTI_HEIGHTS]},
    drawingDocument: {house: null, canvas: {objects: []}},
    ...(prepared ? {fieldAnalysis: {status: 'prepared', contraventamentos: []}} : {}),
  } as PersistedHouseRecord;
  const constructionSite = {
    constructionSite: {id: 'site_1', status: 'in_progress'},
    families: [{id: 'family_1', name: 'Família Souza'}],
    houses: [house],
  } as ConstructionSiteState;
  const initialDraft = createHouseFieldAnalysisDraft(house);
  const draft = prepared ? configureHouseFieldAnalysis(initialDraft, {
    houseType: 'tipo6', initialSide: 'top', selectedPilotiHeights: [...DEFAULT_HOUSE_PILOTI_HEIGHTS],
  }) : initialDraft;
  if (resumeResilient) {
    house.houseType = 'resiliente18';
    draft.house.houseType = 'resiliente18';
    draft.house.houseDefinition = DEFAULT_RESILIENT_DEFINITION;
    draft.house.preAssignedSides = {front: 'right'};
  } else if (resumeEmergency) {
    house.houseType = resumeEmergency;
    draft.house.houseType = resumeEmergency;
  }
  return {house, constructionSite, draft};
}

function renderScreen({prepared = true, resumeResilient = false, resumeEmergency, onSave = vi.fn().mockResolvedValue(undefined),
  onBack = vi.fn().mockResolvedValue(undefined), settings = APP_SETTINGS_DEFAULTS}: {
  prepared?: boolean;
  resumeResilient?: boolean;
  resumeEmergency?: 'tipo3' | 'tipo6';
  onSave?: (draft: ReturnType<typeof createHouseFieldAnalysisDraft>) => Promise<void>;
  onBack?: () => Promise<void>;
  settings?: AppSettings;
} = {}) {
  const {house, constructionSite, draft} = fixture(prepared, resumeResilient, resumeEmergency);
  const ports = {settingsPort: {getSettings: () => settings, updateSetting: vi.fn()}} as unknown as EditorPorts;
  const rendered = render(
    <EditorStoreContext.Provider value={createEditorStore()}>
      <EditorPortsContext.Provider value={ports}>
        <HouseFieldAnalysisScreen constructionSite={constructionSite} house={house}
          initialDraft={draft} onSave={onSave} onBack={onBack}/>
      </EditorPortsContext.Provider>
    </EditorStoreContext.Provider>,
  );
  return {onSave, onBack, unmount: rendered.unmount};
}

function confirmResilientSetup() {
  fireEvent.click(screen.getByRole('button', {name: /Resiliente/}));
  const step = (id: number) => screen.getByRole('button', {name: new RegExp(`^Etapa ${id} de 6,`)});
  fireEvent.click(step(2));
  fireEvent.click(screen.getByRole('button', {name: 'Janela · Frente · Painel 2'}));
  expect(step(6)).toBeDisabled();
  expect(step(2)).toHaveAccessibleName(/2\/3/);
  fireEvent.click(screen.getByRole('button', {name: 'Janela · Lateral direita · Painel 2'}));
  fireEvent.click(step(1));
  fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada · Frente · Painel 1'}));
  fireEvent.click(step(4));
  fireEvent.click(screen.getByRole('button', {name: /^Encaixe 2 para o banheiro/}));
  fireEvent.click(step(5));
  fireEvent.click(screen.getByRole('button', {name: /Inverter caimento/}));
  fireEvent.click(step(6));
  fireEvent.click(screen.getByRole('button', {name: 'Girar vista'}));
  fireEvent.click(screen.getByRole('button', {name: /^Confirmar$/}));
}

describe('HouseFieldAnalysisScreen', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it('retoma a preparação com prévia, controles embutidos e retorno à lista', async () => {
    const {onBack, onSave} = renderScreen();
    expect(screen.getByRole('heading', {level: 1, name: 'Piloti A1'})).toBeVisible();
    expect(screen.getAllByText('Piloti A1')).toHaveLength(1);
    expect(screen.getByRole('region', {name: 'Análise de Campo da casa Família Souza'})).toBeVisible();
    expect(screen.queryByRole('heading', {name: 'Análise de Campo'})).not.toBeInTheDocument();
    expect(screen.queryByText('Casa de Família Souza')).not.toBeInTheDocument();
    expect(screen.getByTestId('field-analysis-preview')).toBeVisible();
    expect(screen.getByRole('region', {name: 'Editor do item selecionado'})).toBeVisible();
    expect(screen.queryByRole('button', {name: 'Piloti anterior'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Confirmar'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Cancelar'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Próximo piloti'})).not.toBeInTheDocument();
    for (const copy of ['Vista superior', 'Alterações salvas', 'Prévia ilustrativa. Ajuste os pilotis nos controles abaixo.',
      'Configuração de pilotis', 'Navegue entre os pilotis e confirme os ajustes para a futura inserção no Canvas.']) {
      expect(screen.queryByText(copy)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Piloti selecionado:/)).not.toBeInTheDocument();
    expect(screen.queryByText('Escolha o Tipo de Casa')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Voltar às casas'}));
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    expect(onSave).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('mantém a edição visível quando salvar falha e permite tentar novamente', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Falha ao salvar.')).mockResolvedValue(undefined);
    renderScreen({onSave});
    fireEvent.click(screen.getByRole('button', {name: '1,2'}));

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao salvar.');
    expect(screen.getByTestId('field-analysis-preview')).toBeVisible();
    expect(toast.success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Tentar salvar novamente'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('agrupa confirmações por janela fixa de 10 segundos sem prolongá-la', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const {unmount} = renderScreen({onSave});
    vi.useFakeTimers();

    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,2'})); });
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(6_000); });
    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,5'})); });
    expect(onSave).toHaveBeenCalledTimes(2);
    await act(async () => { vi.advanceTimersByTime(3_999); });
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('Análise de Campo salva.', {
      id: 'field-analysis-save-site_1-house_1',
    });

    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,8'})); });
    expect(onSave).toHaveBeenCalledTimes(3);
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(toast.success).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('cancela o aviso pendente se uma gravação posterior falhar', async () => {
    const onSave = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Falha ao salvar.'));
    const {unmount} = renderScreen({onSave});
    vi.useFakeTimers();

    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,2'})); });
    await act(async () => { vi.advanceTimersByTime(5_000); });
    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,5'})); });
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao salvar.');
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(toast.success).not.toHaveBeenCalled();
    unmount();
  });

  it('cancela o aviso pendente ao desmontar a tela', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const {unmount} = renderScreen({onSave});
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(screen.getByRole('button', {name: '1,2'})); });
    expect(onSave).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('conclui as escolhas iniciais antes de gravar e apresentar a planta', async () => {
    const settings = {...APP_SETTINGS_DEFAULTS, configureCornerPilotiNiveisOnHouseInsert: false};
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderScreen({prepared: false, settings, onSave});

    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Emergencial 18 m² sem banheiro'}));
    fireEvent.click(screen.getByRole('button', {name: 'Diagonal direita da vista superior'}));
    fireEvent.click(screen.getByRole('button', {name: 'Etapa 2 de 2, Revisão Geral'}));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: /^Confirmar$/}));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('field-analysis-preview')).toBeVisible();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('não grava o setup interrompido após as etapas opcionais', async () => {
    const settings = {...APP_SETTINGS_DEFAULTS, allowPilotiHeightDefinitionOnHouseInsert: true, configureCornerPilotiNiveisOnHouseInsert: true};
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onBack = vi.fn().mockResolvedValue(undefined);
    renderScreen({prepared: false, settings, onSave, onBack});

    expect(screen.getByText('Pilotis')).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name: 'Confirmar'}));
    fireEvent.click(screen.getByRole('button', {name: 'Emergencial 18 m² sem banheiro'}));
    fireEvent.click(screen.getByRole('button', {name: 'Quadrado da lateral esquerda'}));
    fireEvent.click(screen.getByRole('button', {name: 'Etapa 2 de 2, Revisão Geral'}));
    fireEvent.click(screen.getByRole('button', {name: /^Confirmar$/}));
    expect(await screen.findByText('Piloti A1')).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Cancelar'}));
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    expect(onSave).not.toHaveBeenCalled();
  });
  it('salva a Resiliente com os níveis padrão sem abrir a modal de pilotis', async () => {
    const onSave = vi.fn<(draft: ReturnType<typeof createHouseFieldAnalysisDraft>) => Promise<void>>().mockResolvedValue(undefined);
    renderScreen({prepared: false, onSave});
    confirmResilientSetup();

    expect(screen.queryByRole('dialog', {name: 'Níveis dos pilotis'})).not.toBeInTheDocument();
    expect(await screen.findByTestId('field-analysis-preview')).toBeVisible();
    expect(onSave).toHaveBeenCalledOnce();
    const {pilotis} = onSave.mock.calls[0][0].house;
    expect(Object.keys(pilotis)).toHaveLength(16);
    expect(Object.entries(pilotis).filter(([, piloti]) => piloti.isMaster).map(([id]) => id)).toEqual(['piloti_0_0']);
    expect(pilotis.bathroom_1).toEqual({nivel: 0.2, height: 1, isMaster: false});
  });

  it.each([
    {houseType: 'tipo3', title: 'Lado Porta Casa Tipo 3', option: 'Direito', doorView: 'side2', side: 'right'},
    {houseType: 'tipo6', title: 'Lado Porta Casa Tipo 6', option: 'Inferior', doorView: 'front', side: 'bottom'},
  ] as const)('retoma a escolha manual de porta de um rascunho $houseType sem lado', async ({
    houseType, title, option, doorView, side,
  }) => {
    const onSave = vi.fn<(draft: ReturnType<typeof createHouseFieldAnalysisDraft>) => Promise<void>>().mockResolvedValue(undefined);
    renderScreen({prepared: false, resumeEmergency: houseType, onSave});

    expect(screen.getByText(title)).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name: option}));
    expect(await screen.findByTestId('field-analysis-preview')).toBeVisible();
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave.mock.calls[0][0].house.preAssignedSides[doorView]).toBe(side);
  });

  it('retoma uma seleção Resiliente incompleta com níveis padrão e permite repetir a gravação', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Falha ao salvar.')).mockResolvedValue(undefined);
    renderScreen({prepared: false, resumeResilient: true, onSave});

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao salvar.');
    expect(screen.queryByRole('dialog', {name: 'Níveis dos pilotis'})).not.toBeInTheDocument();
    expect(screen.queryByTestId('field-analysis-preview')).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledOnce();
    const draft = onSave.mock.calls[0][0];
    expect(draft.house.preAssignedSides.front).toBe('right');
    expect(draft.house.pilotis.piloti_0_0).toEqual({nivel: 0.2, height: 1, isMaster: true});

    fireEvent.click(screen.getByRole('button', {name: 'Tentar salvar novamente'}));
    expect(await screen.findByTestId('field-analysis-preview')).toBeVisible();
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith(draft);
  });

  it('retoma a seleção da Resiliente depois de escolher as alturas sem abrir os níveis', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const settings = {...APP_SETTINGS_DEFAULTS, allowPilotiHeightDefinitionOnHouseInsert: true};
    renderScreen({prepared: false, resumeResilient: true, settings, onSave});

    fireEvent.click(screen.getByRole('button', {name: '1,0'}));
    fireEvent.click(screen.getByRole('button', {name: '2,8'}));
    fireEvent.click(screen.getByRole('button', {name: 'Confirmar'}));

    expect(await screen.findByTestId('field-analysis-preview')).toBeVisible();
    expect(onSave).toHaveBeenCalledOnce();
    const draft = onSave.mock.calls[0][0];
    expect(draft.house.preAssignedSides.front).toBe('right');
    expect(draft.house.pilotis.bathroom_1).toEqual({nivel: 0.2, height: 1.2, isMaster: false});
  });

  it.each([true, false])('salva a Resiliente e edita os níveis independentes do banheiro (automático=%s)', async (autoMode) => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderScreen({prepared: false, onSave, settings: {...APP_SETTINGS_DEFAULTS, configureCornerPilotiNiveisOnHouseInsert: true, autoAdjustPilotiHeightsFromNivel: autoMode}});
    confirmResilientSetup();
    expect(screen.queryByText('Orientação da frente da Resiliente')).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    const nivelMestre = screen.getByRole('textbox', {name: 'Nível do piloti em metros'});
    nivelMestre.textContent = '040';
    fireEvent.input(nivelMestre);
    fireEvent.blur(nivelMestre);
    fireEvent.click(screen.getByRole('switch', {name: 'Definir como Mestre?'}));
    for (const label of ['Piloti A4', 'Piloti C1', 'Piloti C4']) {
      fireEvent.click(screen.getByRole('button', {name: 'Próximo piloti'}));
      expect(screen.getByText(label)).toBeVisible();
    }
    expect(screen.getByRole('button', {name: 'Próximo piloti'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button', {name: 'Inserir'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const saved = onSave.mock.calls[0][0];
    expect(saved.house.preAssignedSides.front).toBe('right');
    expect(saved.house.houseDefinition).toEqual({
      model: 'resiliente18', bathroomDock: 'rear', bathroomSlot: 0, doorPanel: 'front-1',
      windows: ['left-2', 'left-4', 'right-2'], adjustments: {front: 0, rear: 0}, roofSlope: 'right',
    });
    expect(Object.keys(saved.house.pilotis)).toHaveLength(16);
    expect(saved.house.pilotis.piloti_0_0.nivel).toBe(0.4);
    expect(saved.house.pilotis.bathroom_1.nivel).toBe(0.2);
    expect(saved.house.pilotis.bathroom_2.nivel).toBe(0.2);

    fireEvent.click(await screen.findByRole('button', {name: 'bathroom_2'}));
    expect(screen.queryByRole('switch', {name: 'Definir como Mestre?'})).not.toBeInTheDocument();
    const nivel = screen.getByRole('textbox', {name: 'Nível do piloti em metros'});
    expect(nivel).toHaveAttribute('aria-disabled', 'false');
    nivel.textContent = '055';
    fireEvent.input(nivel);
    fireEvent.blur(nivel);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));

    const updated = onSave.mock.calls[1][0];
    expect(updated.house.pilotis).toEqual({
      ...saved.house.pilotis,
      bathroom_2: {nivel: autoMode ? 0.55 : 0.5, height: autoMode ? 1.8 : 1, isMaster: false},
    });
    expect(updated.contraventamentos).toEqual(saved.contraventamentos);
  });

  it('escolhe destino na planta, cancela sem salvar e remove lado existente sem seletor legado', async () => {
    const {onSave} = renderScreen({settings: {...APP_SETTINGS_DEFAULTS, allowContraventamentoWithinProportion: true}});
    fireEvent.click(screen.getByRole('button', {name: 'Inferior'}));
    expect(screen.getByText('Selecione na planta o piloti de destino do contraventamento.')).toBeVisible();
    expect(screen.getByRole('button', {name: 'piloti_3_0'})).toBeEnabled();
    expect(screen.getByRole('button', {name: 'piloti_0_2'})).toBeDisabled();
    const saves = vi.mocked(onSave).mock.calls.length;
    fireEvent.click(screen.getByRole('button', {name: 'Cancelar seleção do contraventamento'}));
    expect(vi.mocked(onSave).mock.calls).toHaveLength(saves);
    fireEvent.click(screen.getByRole('button', {name: 'Inferior'}));
    fireEvent.keyDown(screen.getByRole('region', {name: 'Análise de Campo da casa Família Souza'}), {key: 'Escape'});
    expect(screen.queryByText('Selecione na planta o piloti de destino do contraventamento.')).not.toBeInTheDocument();
    expect(vi.mocked(onSave).mock.calls).toHaveLength(saves);
    fireEvent.click(screen.getByRole('button', {name: 'Inferior'}));
    fireEvent.click(screen.getByRole('button', {name: 'piloti_3_0'}));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const last = vi.mocked(onSave).mock.calls.at(-1)![0];
    expect(last.contraventamentos).toEqual(expect.arrayContaining([expect.objectContaining({originPilotiId: 'piloti_0_0', destinationPilotiId: 'piloti_3_0', side: 'bottom', isAuto: false})]));
    expect(screen.getByRole('heading', {name: 'Piloti A1'})).toBeVisible();
    expect(screen.queryByRole('button', {name: 'Piloti de destino do contraventamento'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Adicionar contraventamento'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Inferior'}));
    await waitFor(() => expect(vi.mocked(onSave).mock.calls.at(-1)![0].contraventamentos).toEqual([]));
  });

});
