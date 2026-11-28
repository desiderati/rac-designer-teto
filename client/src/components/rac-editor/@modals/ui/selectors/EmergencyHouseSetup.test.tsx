import {fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {EmergencyHouseSetup} from './EmergencyHouseSetup.tsx';

vi.mock('@/components/rac-editor/lib/use-mobile.tsx', () => ({useIsMobile: vi.fn()}));

describe('Seletor em perspectiva da Emergencial', () => {
  it.each([false, true])('anuncia o tipo e libera a confirmação na revisão (mobile=%s)', (isMobile) => {
    vi.mocked(useIsMobile).mockReturnValue(isMobile);
    const onConfirm = vi.fn();
    render(<EmergencyHouseSetup onClose={vi.fn()} onConfirm={onConfirm}/>);

    const dialog = screen.getByRole('dialog', {name: 'Configurar Emergencial'});
    const steps = within(dialog).getByRole('navigation', {name: 'Etapas da configuração'});
    const door = within(steps).getByRole('button', {name: 'Etapa 1 de 2, Definir Posição Porta'});
    const review = within(steps).getByRole('button', {name: 'Etapa 2 de 2, Revisão Geral'});
    const confirm = within(steps).getByRole('button', {name: 'Confirmar'});
    const drawingId = door.getAttribute('aria-controls');
    expect(drawingId && document.getElementById(drawingId)).toBeInTheDocument();
    expect(review).toHaveAttribute('aria-controls', drawingId);
    expect(door).toHaveAttribute('aria-current', 'step');
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText('· Tipo 6')).toHaveAttribute('aria-live', 'polite');

    fireEvent.click(within(dialog).getByRole('button', {name: 'Quadrado da lateral esquerda'}));
    expect(within(dialog).getByText('· Tipo 3')).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(review);
    expect(review).toHaveAttribute('aria-current', 'step');
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith('tipo3', 'left');
  });
});
