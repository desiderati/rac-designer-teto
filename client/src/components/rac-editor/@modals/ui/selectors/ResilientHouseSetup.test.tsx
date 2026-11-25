import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {ResilientHouseSetup} from './ResilientHouseSetup.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {DEFAULT_RESILIENT_LAYOUT} from '@/shared/types/resilient-house.ts';

vi.mock('@/components/rac-editor/lib/use-mobile.tsx', () => ({useIsMobile: vi.fn()}));

const step = (number: number) => screen.getByRole('button', {name: new RegExp('^Etapa ' + number + ' de 6,')});
const target = (name: string | RegExp) => screen.getByRole('button', {name});
const selectStep = (number: number) => fireEvent.click(step(number));

describe('Seletor em perspectiva da Resiliente', () => {
  it.each([false, true])('mantém a perspectiva entre as etapas e confirma só após revisão (mobile=%s)', (isMobile) => {
    vi.mocked(useIsMobile).mockReturnValue(isMobile);
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<ResilientHouseSetup onClose={onClose} onConfirm={onConfirm}/>);

    expect(step(1)).toHaveAttribute('aria-current', 'step');
    expect(target('Revisar seleção')).toBeDisabled();
    fireEvent.click(target('Girar vista'));
    expect(step(1)).toHaveAttribute('aria-current', 'step');
    expect(document.querySelector('[data-perspective]')).toHaveAttribute('data-perspective', 'rear');

    selectStep(2);
    expect(document.querySelector('[data-perspective]')).toHaveAttribute('data-perspective', 'rear');
    fireEvent.click(target(/^Janela · Frente · Painel 2/));
    expect(step(2)).toHaveAccessibleName('Etapa 2 de 6, Ajustar Janelas 2/3');
    expect(step(6)).toBeDisabled();
    fireEvent.click(target(/^Janela · Frente · Painel 1/));
    expect(step(2)).toHaveAccessibleName('Etapa 2 de 6, Ajustar Janelas 3/3');

    selectStep(6);
    expect(target('Revisar seleção')).toBeEnabled();
    fireEvent.click(target('Revisar seleção'));
    expect(onConfirm).toHaveBeenCalledWith({...DEFAULT_RESILIENT_LAYOUT, windows: ['left-2', 'left-4', 'front-1']});
    expect(onClose).not.toHaveBeenCalled();
  });

  it('explica um conflito sem mover a porta ou remover as janelas', async () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={onConfirm}/>);

    selectStep(4);
    const blocked = target(/^Encaixe 7 para o banheiro/);
    expect(blocked).toHaveAttribute('aria-disabled', 'true');
    act(() => blocked.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(/painel da porta/i);
    expect(target(/^Encaixe 10 para o banheiro/)).toHaveAttribute('aria-pressed', 'true');

    selectStep(6);
    fireEvent.click(target('Revisar seleção'));
    expect(onConfirm).toHaveBeenCalledWith(DEFAULT_RESILIENT_LAYOUT);
  });

  it('mostra a prévia do foco por Tab até o ponteiro voltar a se mover sobre um painel', async () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const user = userEvent.setup();
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={vi.fn()}/>);
    selectStep(4);

    const hovered = target(/^Encaixe 7 para o banheiro/);
    const windowConflict = target(/^Encaixe 1 para o banheiro/);
    const available = target(/^Encaixe 2 para o banheiro/);
    await user.hover(hovered);
    expect(screen.getByText('O encaixe sobrepõe o painel da porta.')).toBeVisible();

    act(() => available.focus());
    await user.tab({shift: true});
    expect(windowConflict).toHaveFocus();
    expect(screen.getByText('O encaixe sobrepõe um painel com janela.')).toBeVisible();
    expect(screen.queryByText('O encaixe sobrepõe o painel da porta.')).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('O encaixe sobrepõe um painel com janela.');

    fireEvent.pointerMove(hovered, {pointerType: 'mouse', clientX: 10});
    expect(screen.getByText('O encaixe sobrepõe o painel da porta.')).toBeVisible();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('trava o ajuste da parede curta anexada e preserva a escolha livre do caimento', () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const onConfirm = vi.fn();
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={onConfirm}/>);

    selectStep(5);
    expect(target('Caimento fixo para o lado oposto ao banheiro.')).toBeDisabled();
    expect(document.querySelector('[data-roof-slope]')).toHaveAttribute('data-roof-slope', 'left');

    selectStep(3);
    fireEvent.click(target(/^Ajuste · Traseira · Meio/));
    selectStep(4);
    expect(target(/^Encaixe 2 para o banheiro/)).toHaveAccessibleName(/ajuste precisa estar numa ponta/);
    fireEvent.click(target(/^Encaixe 2 para o banheiro/));
    expect(target(/^Encaixe 10 para o banheiro/)).toHaveAttribute('aria-pressed', 'true');

    selectStep(3);
    fireEvent.click(target(/^Ajuste · Traseira · Ponta direita/));
    selectStep(4);
    fireEvent.click(target(/^Encaixe 2 para o banheiro/));
    selectStep(3);
    expect(target(/^Ajuste · Traseira · Ponta direita/)).toHaveAccessibleName(/Ajuste fixo/);
    expect(target(/^Ajuste · Traseira · Meio/)).toHaveAttribute('aria-disabled', 'true');

    selectStep(5);
    fireEvent.click(target(/^Inverter caimento · Direção atual: lateral esquerda/));
    expect(document.querySelector('[data-roof-slope]')).toHaveAttribute('data-roof-slope', 'right');
    selectStep(4);
    fireEvent.click(target(/^Encaixe 10 para o banheiro/));
    selectStep(5);
    expect(target('Caimento fixo para o lado oposto ao banheiro.')).toBeDisabled();
    expect(document.querySelector('[data-roof-slope]')).toHaveAttribute('data-roof-slope', 'left');

    selectStep(4);
    fireEvent.click(target(/^Encaixe 2 para o banheiro/));
    selectStep(5);
    expect(target(/^Inverter caimento · Direção atual: lateral direita/)).toBeEnabled();
    selectStep(6);
    fireEvent.click(target('Revisar seleção'));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({
      bathroomDock: 'rear', bathroomSlot: 0, adjustments: {front: 0, rear: 2}, roofSlope: 'right',
    }));
  });

  it('abre com os dados gravados e cancela sem confirmar a edição', () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(<ResilientHouseSetup onClose={onClose} onConfirm={onConfirm}
      initialDefinition={{...DEFAULT_RESILIENT_LAYOUT, doorPanel: 'right-2'}}/>);

    expect(target(/^Porta de entrada · Lateral direita · Painel 2/)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(target(/^Porta de entrada · Lateral direita · Painel 3/));
    fireEvent.click(target('Cancelar'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('preserva as aberturas ao editar uma casa com o encaixe central antigo', () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const onConfirm = vi.fn();
    const initial = {model: 'resiliente18', bathroomDock: 'right', doorPanel: 'front-1',
      windows: ['front-2', 'left-2', 'right-5']} as const;
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={onConfirm}
      initialDefinition={{...initial, windows: [...initial.windows]}}/>);

    expect(target(/^Porta de entrada · Frente · Painel 1/)).toHaveAttribute('aria-pressed', 'true');
    selectStep(6);
    fireEvent.click(target('Revisar seleção'));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({
      ...initial, bathroomSlot: 0, roofSlope: 'left',
    }));
  });
});
