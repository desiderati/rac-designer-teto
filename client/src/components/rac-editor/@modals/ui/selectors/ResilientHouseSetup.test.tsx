import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {ResilientHouseSetup} from './ResilientHouseSetup.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';

vi.mock('@/components/rac-editor/lib/use-mobile.tsx', () => ({useIsMobile: vi.fn()}));

describe('Aberturas da Resiliente', () => {
  it.each([false, true])('troca a porta com uma janela e libera sua posição anterior (mobile=%s)', (isMobile) => {
    vi.mocked(useIsMobile).mockReturnValue(isMobile);
    const onConfirm = vi.fn();
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={onConfirm}/>);

    fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada'}));
    expect(screen.getByRole('button', {name: 'Porta de entrada, Frente, painel 1'})).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', {name: 'Porta de entrada, Traseira, painel 1, ocupado'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada, Frente, painel 2'}));
    expect(screen.getByRole('button', {name: 'Janelas'})).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Escolha outro painel para ela');
    expect(screen.getByRole('button', {name: 'Continuar'})).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Frente, painel 2, ocupado'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button', {name: 'Frente, painel 1'}));
    fireEvent.click(screen.getByRole('button', {name: 'Continuar'}));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({
      doorPanel: 'front-2', windows: ['left-2', 'right-4', 'front-1'],
    }));
  });

  it('preserva a entrada compatível e relocaliza a que ficou encoberta pelo banheiro', () => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    const onConfirm = vi.fn();
    render(<ResilientHouseSetup onClose={vi.fn()} onConfirm={onConfirm}/>);

    fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada'}));
    fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada, Lateral direita, painel 3'}));
    fireEvent.click(screen.getByRole('radio', {name: 'Lateral esquerda'}));
    expect(screen.getByRole('status')).toHaveTextContent('Entrada na lateral direita, painel 3');
    fireEvent.click(screen.getByRole('button', {name: 'Porta de entrada, Lateral esquerda, painel 3, ocupado'}));
    expect(screen.getByRole('status')).toHaveTextContent('Entrada na lateral direita, painel 3');
    fireEvent.click(screen.getByRole('radio', {name: 'Lateral direita'}));
    expect(screen.getByRole('status')).toHaveTextContent('A porta mudou para um painel livre');
    expect(screen.getByRole('status')).toHaveTextContent('Entrada na frente, painel 1');
    expect(screen.getByRole('button', {name: 'Continuar'})).toBeDisabled();
  });
});
