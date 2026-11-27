import {ReactNode} from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {
  EditorPortsContext,
  type EditorPorts,
} from '@/bootstrap/editor-bootstrap.ts';
import {PilotiEditor} from './PilotiEditor.tsx';
import type {HousePiloti} from '@/shared/types/house.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import type {AppSettings} from '@/shared/types/settings.ts';

const defaultSettings: AppSettings = {
  allowContraventamentoWithinProportion: false,
  autoNavigatePiloti: false,
  autoAdjustPilotiHeightsFromNivel: true,
  zoomEnabledByDefault: true,
  openEditorsAtFixedPosition: true,
  disableDrawModeAfterFreehand: false,
  configureCornerPilotiNiveisOnHouseInsert: true,
  allowPilotiHeightDefinitionOnHouseInsert: false,
  showStairsOnTopView: true,
  showPilotiLabelsOnTopView: true,
  showToolMenuLabels: false,
};

const pilotis: Record<string, HousePiloti> = {
  piloti_0_0: {height: 1, isMaster: true, nivel: 0.2},
  piloti_1_0: {height: 1, isMaster: false, nivel: 0.2},
};

function createEditorPorts(input: {
  settings?: Partial<AppSettings>;
  updatePiloti?: ReturnType<typeof vi.fn>;
  updateSetting?: ReturnType<typeof vi.fn>;
  refreshElevationNivelLabelsForCurrentSettings?: ReturnType<typeof vi.fn>;
  pilotiData?: Record<string, HousePiloti>;
} = {}): EditorPorts {
  const settings = {
    ...defaultSettings,
    ...input.settings,
  };
  const updatePiloti = input.updatePiloti ?? vi.fn((pilotiId: string, patch: Partial<HousePiloti>) => ({
    ...pilotis[pilotiId],
    ...patch,
  }));
  const currentPilotis = input.pilotiData ?? pilotis;

  return {
    houseReadPort: {
      getPilotis: vi.fn(() => currentPilotis),
      getSelectedPilotiHeights: vi.fn(() => [1, 1.5, 2]),
      getPilotiData: vi.fn((pilotiId: string) => currentPilotis[pilotiId] ?? currentPilotis.piloti_0_0),
    },
    houseWritePort: {
      updatePiloti,
      applyInitialPilotiNiveis: vi.fn(),
      calculateAndApplyRecommendedHeights: vi.fn(),
      refreshElevationNivelLabelsForCurrentSettings:
        input.refreshElevationNivelLabelsForCurrentSettings ?? vi.fn(),
    },
    settingsPort: {
      getSettings: vi.fn(() => settings),
      updateSetting: input.updateSetting ?? vi.fn(),
    },
  } as unknown as EditorPorts;
}

function createWrapper(input: Parameters<typeof createEditorPorts>[0] = {}) {
  return function Wrapper({children}: { children: ReactNode }) {
    return (
      <EditorPortsContext.Provider value={createEditorPorts(input)}>
        {children}
      </EditorPortsContext.Provider>
    );
  };
}

function Wrapper({children}: { children: ReactNode }) {
  return (
    <EditorPortsContext.Provider value={createEditorPorts()}>
      {children}
    </EditorPortsContext.Provider>
  );
}

describe('PilotiEditor.tsx', () => {
  it('percorre BA1 a BA4 na ordem visual com quatro pontos e sem opção de mestre', () => {
    const bathroomLabels = new Map([
      ['bathroom_3', 'BA1'], ['bathroom_4', 'BA2'],
      ['bathroom_1', 'BA3'], ['bathroom_2', 'BA4'],
    ]);
    const pilotiIds = getAllPilotiIds('resiliente18');
    const pilotiData = {...pilotis, ...Object.fromEntries(
      [...bathroomLabels.keys()].map((id) => [id, {height: 1, isMaster: false, nivel: 0.2}]),
    )};
    const onNavigate = vi.fn();
    const props = {isOpen: true, isMobile: false, selectedPilotiHeights: [1, 1.5, 2],
      currentHeight: 1, currentNivel: 0.2, pilotiIds, bathroomLabels, onNavigate,
      onClose: vi.fn(), onHeightChange: vi.fn()};
    const ids = [...bathroomLabels.keys()];
    const {rerender} = render(<PilotiEditor {...props} pilotiId={ids[0]}/>, {wrapper: createWrapper({pilotiData})});
    const dialog = screen.getByRole('dialog');
    const previous = screen.getByRole('button', {name: 'Piloti anterior'});
    const next = screen.getByRole('button', {name: 'Próximo piloti'});
    expect(dialog.querySelectorAll('.piloti-editor-header svg circle')).toHaveLength(4);
    expect(screen.getByText('Piloti BA1')).toBeVisible();
    expect(previous).toBeDisabled();
    expect(screen.queryByRole('switch', {name: 'Definir como Mestre?'})).not.toBeInTheDocument();
    ids.slice(1).forEach((id) => {
      fireEvent.click(next);
      expect(onNavigate).toHaveBeenLastCalledWith(id, 1, false, 0.2);
      rerender(<PilotiEditor {...props} pilotiId={id}/>);
      expect(screen.getByText(`Piloti ${bathroomLabels.get(id)}`)).toBeVisible();
    });
    expect(next).toBeDisabled();
    fireEvent.click(previous);
    expect(onNavigate).toHaveBeenLastCalledWith(ids[2], 1, false, 0.2);
  });

  it('mantém doze pontos no minimapa da casa e termina a navegação em C4', () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<PilotiEditor isOpen isMobile={false} onClose={onClose}
      pilotiId='piloti_3_2' currentHeight={1} currentNivel={0.2}
      pilotiIds={getAllPilotiIds('resiliente18')} selectedPilotiHeights={[1, 1.5, 2]}
      onHeightChange={vi.fn()} onNavigate={onNavigate}/>,
    {wrapper: createWrapper({settings: {autoNavigatePiloti: true}})});
    expect(screen.getByRole('dialog').querySelectorAll('.piloti-editor-header svg circle')).toHaveLength(12);
    expect(screen.getByRole('switch', {name: 'Definir como Mestre?'})).toBeEnabled();
    const next = screen.getByRole('button', {name: 'Próximo piloti'});
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(onNavigate).not.toHaveBeenCalled();

    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', {name: '1,5'}));
      act(() => vi.runOnlyPendingTimers());
      expect(onNavigate).toHaveBeenCalledExactlyOnceWith('piloti_3_2', 1.5, false, 0.2);
      expect(onClose).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('mostra a orientação de destino somente em Contraventar e preserva o cancelamento', () => {
    const onCancelDestination = vi.fn();
    render(<PilotiEditor presentation='mobile-panel' isOpen isMobile onClose={vi.fn()}
      pilotiId='piloti_0_0' currentHeight={1} currentNivel={0.2} currentIsMaster
      pilotiIds={['piloti_0_0', 'piloti_1_0']} selectedPilotiHeights={[1, 1.5, 2]}
      destinationPilotiIds={['piloti_1_0']} onCancelDestination={onCancelDestination}
      onHeightChange={vi.fn()}/>, {wrapper: Wrapper});
    const message = 'Selecione o piloti onde o contraventamento termina.';
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Cancelar seleção'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', {name: 'Contraventar'}));
    expect(screen.getByText(message)).toBeVisible();
    fireEvent.click(screen.getByRole('tab', {name: 'Tamanho'}));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', {name: 'Nível'}));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(onCancelDestination).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', {name: 'Contraventar'}));
    fireEvent.click(screen.getByRole('button', {name: 'Cancelar seleção'}));
    expect(onCancelDestination).toHaveBeenCalledOnce();
  });

  it('mantém o painel mobile aberto ao editar altura e trocar de aba', () => {
    const updatePiloti = vi.fn((id: string, patch: Partial<HousePiloti>) => ({...pilotis[id], ...patch}));
    const onClose = vi.fn();
    render(<PilotiEditor presentation='mobile-panel' isOpen isMobile onClose={onClose}
      pilotiId='piloti_0_0' currentHeight={1} currentNivel={0.2} currentIsMaster
      pilotiIds={['piloti_0_0', 'piloti_1_0']} selectedPilotiHeights={[1, 1.5, 2]}
      onHeightChange={vi.fn()}/>, {wrapper: createWrapper({settings: {autoNavigatePiloti: true}, updatePiloti})});

    expect(screen.getByRole('dialog', {name: 'Editar pilotis da planta'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', {name: 'Tamanho'}));
    fireEvent.click(screen.getByRole('button', {name: 'Piloti de 1,5 metros'}));
    expect(updatePiloti).toHaveBeenCalledWith('piloti_0_0', expect.objectContaining({height: 1.5}));
    expect(screen.getByRole('dialog', {name: 'Editar pilotis da planta'})).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', {name: 'Contraventar'}));
    expect(screen.getByRole('tab', {name: 'Contraventar'})).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('preserva nível digitado e seleção ao trocar o encaixe, inclusive com destino pendente', () => {
    const updatePiloti = vi.fn((id: string, patch: Partial<HousePiloti>) => ({...pilotis[id], ...patch}));
    const ports = createEditorPorts({updatePiloti, settings: {autoAdjustPilotiHeightsFromNivel: false}});
    const wrapper = ({children}: {children: ReactNode}) => <EditorPortsContext.Provider value={ports}>{children}</EditorPortsContext.Provider>;
    const onClose = vi.fn(), onCancelDestination = vi.fn(), onBrace = vi.fn();
    const props = {isOpen: true, isMobile: false, onClose, pilotiId: 'piloti_0_0', currentHeight: 1,
      currentNivel: 0.2, currentIsMaster: true, pilotiIds: ['piloti_0_0', 'piloti_1_0'],
      selectedPilotiHeights: [1, 1.5, 2], onHeightChange: vi.fn(), onCancelDestination,
      destinationPilotiIds: ['piloti_1_0'], onContraventamentoSelect: onBrace, contraventamentoRightDisabled: false};
    const {rerender} = render(<PilotiEditor {...props}/>, {wrapper});
    const input = screen.getByRole('textbox', {name: 'Nível do piloti em metros'});
    input.textContent = '040';
    fireEvent.input(input);
    rerender(<PilotiEditor {...props} presentation='mobile-panel'/>);
    expect(screen.getByRole('textbox', {name: 'Nível do piloti em metros'})).toHaveTextContent('0,40');
    fireEvent.click(screen.getByRole('tab', {name: 'Contraventar'}));
    expect(screen.getByText('Selecione o piloti onde o contraventamento termina.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name: 'Direito'}));
    expect(onBrace).toHaveBeenCalledExactlyOnceWith('right', 'piloti_0_0');
    rerender(<PilotiEditor {...props} presentation='floating'/>);
    expect(screen.getByRole('textbox', {name: 'Nível do piloti em metros'})).toHaveTextContent('0,40');
    expect(onClose).not.toHaveBeenCalled();
    expect(onCancelDestination).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Confirmar'}));
    expect(updatePiloti).toHaveBeenLastCalledWith('piloti_0_0', expect.objectContaining({nivel: 0.4}));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('preserva altura e nível manuais de A2 ao confirmar', () => {
    const currentPilotis: Record<string, HousePiloti> = {
      ...pilotis,
      piloti_1_0: {height: 1.8, isMaster: false, nivel: 0.4},
    };
    const updatePiloti = vi.fn((pilotiId: string, patch: Partial<HousePiloti>) => {
      currentPilotis[pilotiId] = {...currentPilotis[pilotiId], ...patch};
      return currentPilotis[pilotiId];
    });

    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_1_0'
        currentHeight={1.8}
        currentIsMaster={false}
        currentNivel={0.4}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 1.8]}
        isMobile={false}
        onHeightChange={vi.fn()}
      />,
      {wrapper: createWrapper({
        settings: {autoAdjustPilotiHeightsFromNivel: false},
        updatePiloti,
        pilotiData: currentPilotis,
      })},
    );

    fireEvent.click(screen.getByRole('button', {name: '1,5'}));
    const nivelEditor = screen.getByLabelText('Nível do piloti em metros');
    nivelEditor.textContent = '035';
    fireEvent.input(nivelEditor);
    fireEvent.blur(nivelEditor);
    fireEvent.click(screen.getByRole('button', {name: 'Confirmar'}));

    expect(currentPilotis.piloti_1_0).toMatchObject({height: 1.5, nivel: 0.35});
  });

  it('permite editar o nível de piloti não extremo no modo manual', () => {
    const updatePiloti = vi.fn((pilotiId: string, patch: Partial<HousePiloti>) => ({
      ...pilotis[pilotiId],
      ...patch,
    }));

    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_1_0'
        currentHeight={1}
        currentIsMaster={false}
        currentNivel={0.2}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]}
        isMobile={false}
        onHeightChange={vi.fn()}
      />,
      {
        wrapper: createWrapper({
          settings: {autoAdjustPilotiHeightsFromNivel: false},
          updatePiloti,
        }),
      },
    );

    expect(screen.getByText('Nível do Piloti')).toBeVisible();
    expect(screen.queryByText('Nível do Piloti (Manual)')).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: /modo automático de altura dos pilotis/i}))
      .toHaveAttribute('data-guided-tour-id', 'rac-piloti-nivel-mode-toggle');

    const nivelEditor = screen.getByLabelText('Nível do piloti em metros');
    nivelEditor.textContent = '040';
    fireEvent.input(nivelEditor);
    fireEvent.blur(nivelEditor);

    expect(updatePiloti).toHaveBeenCalledWith('piloti_1_0', expect.objectContaining({
      height: 1,
      isMaster: false,
      nivel: 0.4,
    }));
  });

  it('permite editar o nível digitando no modo mobile', () => {
    const updatePiloti = vi.fn((pilotiId: string, patch: Partial<HousePiloti>) => ({
      ...pilotis[pilotiId],
      ...patch,
    }));

    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_0_0'
        currentHeight={1}
        currentIsMaster
        currentNivel={0.2}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]}
        isMobile
        onHeightChange={vi.fn()}
      />,
      {
        wrapper: createWrapper({
          settings: {autoAdjustPilotiHeightsFromNivel: false},
          updatePiloti,
        }),
      },
    );

    const nivelEditor = screen.getByLabelText('Nível do piloti em metros');
    expect(screen.getByRole('button', {name: /modo automático de altura dos pilotis/i}))
      .not.toHaveAttribute('data-guided-tour-id');
    nivelEditor.textContent = '045';
    fireEvent.input(nivelEditor);
    fireEvent.blur(nivelEditor);

    expect(updatePiloti).toHaveBeenCalledWith('piloti_0_0', expect.objectContaining({
      height: 1,
      isMaster: true,
      nivel: 0.45,
    }));
  });

  it('mantém tamanho editável no automático, bloqueando nível e mestre fora das quinas', () => {
    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_1_0'
        currentHeight={1}
        currentIsMaster={false}
        currentNivel={0.2}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]}
        isMobile={false}
        onHeightChange={vi.fn()}
      />,
      {wrapper: Wrapper},
    );

    expect(screen.getByText('Nível do Piloti')).toBeVisible();
    expect(screen.getByRole('switch', {name: 'Definir como Mestre?'})).toBeDisabled();
    expect(screen.getByLabelText('Nível do piloti em metros')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', {name: '1,5'})).toBeEnabled();
    expect(screen.getByText('Contraventamento')).toBeVisible();
  });

  it('foca o nível editável ao abrir no modo manual', () => {
    render(
      <PilotiEditor isOpen onClose={vi.fn()} pilotiId='piloti_1_0' currentHeight={1}
        currentNivel={0.2} pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]} isMobile={false} onHeightChange={vi.fn()}/>,
      {wrapper: createWrapper({settings: {autoAdjustPilotiHeightsFromNivel: false}})},
    );
    expect(screen.getByLabelText('Nível do piloti em metros')).toHaveFocus();
    expect(screen.getByRole('button', {name: '1,5'})).toBeEnabled();
  });

  it('mantém mestre editável em quina no automático sem alterar nível ou tamanho', () => {
    const updatePiloti = vi.fn((pilotiId: string, patch: Partial<HousePiloti>) => ({
      ...pilotis[pilotiId], ...patch,
    }));
    render(
      <PilotiEditor isOpen onClose={vi.fn()} pilotiId='piloti_0_0' currentHeight={1}
        currentIsMaster={false} currentNivel={0.2} pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]} isMobile={false} onHeightChange={vi.fn()}/>,
      {wrapper: createWrapper({updatePiloti})},
    );
    expect(screen.getByRole('switch', {name: 'Definir como Mestre?'})).toBeEnabled();
    expect(screen.getByLabelText('Nível do piloti em metros')).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByLabelText('Nível do piloti em metros')).not.toHaveFocus();
    fireEvent.click(screen.getByRole('switch', {name: 'Definir como Mestre?'}));
    expect(updatePiloti).toHaveBeenCalledWith('piloti_0_0', {
      height: 1, isMaster: true, nivel: 0.2,
    });
  });

  it.each(['piloti_0_0', 'piloti_3_0', 'piloti_0_2', 'piloti_3_2'])('A-009 edita e persiste o nível de %s sem desligar AUTO', (id) => {
    const updatePiloti = vi.fn((id: string, patch: Partial<HousePiloti>) => ({...pilotis[id], ...patch}));
    render(<PilotiEditor presentation='inline' isOpen onClose={vi.fn()} pilotiId={id}
      currentHeight={1} currentNivel={0.2} pilotiIds={Object.keys(pilotis)} selectedPilotiHeights={[1, 1.5, 2]}
      isMobile onHeightChange={vi.fn()}/>, {wrapper: createWrapper({updatePiloti})});
    const nivel = screen.getByLabelText('Nível do piloti em metros');
    nivel.textContent = '045';
    fireEvent.input(nivel);
    fireEvent.blur(nivel);
    expect(updatePiloti).toHaveBeenCalledWith(id, expect.objectContaining({nivel: 0.45}));
    expect(screen.getByRole('button', {name: /modo automático de altura dos pilotis/i})).toHaveAttribute('aria-pressed', 'true');
  });

  it('alterna o modo global de nível pelo botão do editor', () => {
    const updateSetting = vi.fn();
    const refreshElevationNivelLabelsForCurrentSettings = vi.fn();

    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_0_0'
        currentHeight={1}
        currentIsMaster
        currentNivel={0.2}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]}
        isMobile={false}
        onHeightChange={vi.fn()}
      />,
      {
        wrapper: createWrapper({
          updateSetting,
          refreshElevationNivelLabelsForCurrentSettings,
        }),
      },
    );

    const modeButton = screen.getByRole('button', {name: /modo automático de altura dos pilotis/i});
    expect(modeButton).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(modeButton);

    expect(updateSetting).toHaveBeenCalledWith('autoAdjustPilotiHeightsFromNivel', false);
    expect(refreshElevationNivelLabelsForCurrentSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', {name: /modo automático de altura dos pilotis/i}))
      .toHaveAttribute('aria-pressed', 'false');
  });

  it('mantém o botão horizontal superior visível e desabilitado quando a linha só permite inferior', () => {
    render(
      <PilotiEditor
        isOpen
        onClose={vi.fn()}
        pilotiId='piloti_0_0'
        currentHeight={1}
        currentIsMaster
        currentNivel={0.2}
        pilotiIds={['piloti_0_0', 'piloti_1_0']}
        selectedPilotiHeights={[1, 1.5, 2]}
        isMobile={false}
        onHeightChange={vi.fn()}
        contraventamentoLeftDisabled={false}
        contraventamentoRightDisabled={false}
        contraventamentoTopDisabled
        contraventamentoBottomDisabled={false}
      />,
      {wrapper: Wrapper},
    );

    expect(screen.getByRole('button', {name: 'Superior'})).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Inferior'})).toBeEnabled();
    expect(screen.queryByText('Superior')).not.toBeInTheDocument();
    expect(screen.queryByText('Inferior')).not.toBeInTheDocument();
  });
});
