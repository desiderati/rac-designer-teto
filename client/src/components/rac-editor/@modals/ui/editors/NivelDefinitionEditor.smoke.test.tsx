import {ReactNode} from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {
  EditorPortsContext,
  type EditorPorts,
} from '@/bootstrap/editor-bootstrap.ts';
import {NivelDefinitionEditor} from '@/components/rac-editor/@modals/ui/editors/NivelDefinitionEditor.tsx';
import {RacEditorHouseTypeSelector} from '@/components/rac-editor/@modals/ui/RacEditorHouseTypeSelector.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';

vi.mock('@/components/rac-editor/lib/use-mobile.tsx', () => ({
  useIsMobile: vi.fn(() => true),
}));

function Wrapper({children}: { children: ReactNode }) {
  const ports = {
    houseReadPort: {
      getSelectedPilotiHeights: vi.fn(() => [1, 1.5, 2, 2.5, 3]),
    },
  } as unknown as EditorPorts;

  return (
    <EditorPortsContext.Provider value={ports}>
      {children}
    </EditorPortsContext.Provider>
  );
}

describe('NivelDefinitionEditor.tsx', () => {
  it.each([false, true])('reabre os níveis ao alternar a definição dos modelos (mobile=%s)', (isMobile) => {
    vi.mocked(useIsMobile).mockReturnValue(isMobile);
    const onClose = vi.fn();
    const onApply = vi.fn();
    const selector = (nivelDefinitionOpen: boolean, isResilientSetup: boolean) => (
      <RacEditorHouseTypeSelector
        pilotisSetupOpen={false}
        onPilotisSetupClose={vi.fn()}
        onPilotisSetupConfirm={vi.fn()}
        houseTypeSelectorOpen={false}
        onHouseTypeSelectorClose={vi.fn()}
        onHouseTypeSelected={vi.fn()}
        nivelDefinitionOpen={nivelDefinitionOpen}
        isResilientSetup={isResilientSetup}
        onCloseNivelDefinition={onClose}
        onApplyNiveis={onApply}
      />
    );
    const {rerender} = render(selector(false, false), {wrapper: Wrapper});
    expect(screen.queryByText('Piloti A1')).not.toBeInTheDocument();

    // A definição chega antes da abertura do modal de níveis, na seleção da orientação.
    rerender(selector(false, true));
    expect(screen.queryByText('Piloti A1')).not.toBeInTheDocument();
    rerender(selector(true, true));
    expect(screen.getByText('Piloti A1')).toBeVisible();
    for (let index = 0; index < 7; index++) {
      fireEvent.click(screen.getByRole('button', {name: 'Próximo piloti'}));
    }
    expect(screen.getByText('Piloti Banheiro 4')).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name: 'Cancelar'}));
    expect(onClose).toHaveBeenCalledOnce();

    rerender(selector(false, true));
    rerender(selector(false, false));
    rerender(selector(true, false));
    expect(screen.getByText('Piloti A1')).toBeVisible();
    for (let index = 0; index < 3; index++) {
      fireEvent.click(screen.getByRole('button', {name: 'Próximo piloti'}));
    }
    expect(screen.getByText('Piloti C4')).toBeVisible();
    expect(screen.getByRole('button', {name: 'Próximo piloti'})).toBeDisabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it.each([false, true])('foca nível ao inserir e navegar pelos cantos (mobile=%s)', async (isMobile) => {
    vi.mocked(useIsMobile).mockReturnValue(isMobile);
    render(<NivelDefinitionEditor isOpen onClose={vi.fn()} onApply={vi.fn()}/>, {wrapper: Wrapper});
    await waitFor(() => expect(screen.getByLabelText('Nível do piloti em metros')).toHaveFocus());
    for (const corner of ['A4', 'C1', 'C4']) {
      const next = screen.getByRole('button', {name: 'Próximo piloti'});
      act(() => next.focus());
      fireEvent.click(next);
      expect(screen.getByText(`Piloti ${corner}`)).toBeVisible();
      expect(screen.getByLabelText('Nível do piloti em metros')).toHaveFocus();
    }
    const previous = screen.getByRole('button', {name: 'Piloti anterior'});
    act(() => previous.focus());
    fireEvent.click(previous);
    expect(screen.getByLabelText('Nível do piloti em metros')).toHaveFocus();
  });

  it('mantém minimapa, título e navegação no cabeçalho fixo da inserção', () => {
    render(<NivelDefinitionEditor isOpen onClose={vi.fn()} onApply={vi.fn()}/>, {wrapper: Wrapper});
    const title = screen.getByText('Piloti A1');
    expect(title.closest('[data-rac-modal-region]')).toHaveAttribute('data-rac-modal-region', 'header');
    expect(screen.getByRole('button', {name: 'Próximo piloti'}).closest('[data-rac-modal-region]'))
      .toHaveAttribute('data-rac-modal-region', 'header');
    expect(screen.getByRole('textbox', {name: 'Nível do piloti em metros'}).closest('[data-rac-modal-region]'))
      .toHaveAttribute('data-rac-modal-region', 'content');
  });

  it('permite editar o nível digitando no modo mobile durante a inserção inicial', () => {
    render(
      <NivelDefinitionEditor
        isOpen
        onClose={vi.fn()}
        onApply={vi.fn()}
      />,
      {wrapper: Wrapper},
    );

    const nivelEditor = screen.getByLabelText('Nível do piloti em metros');
    nivelEditor.textContent = '146';
    fireEvent.input(nivelEditor);
    fireEvent.blur(nivelEditor);

    expect(nivelEditor).toHaveTextContent('1,46');
  });
});
