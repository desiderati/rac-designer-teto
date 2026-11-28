import {act, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {EmergencyHouseSetup} from './EmergencyHouseSetup.tsx';
import {ResilientHouseSetup} from './ResilientHouseSetup.tsx';

vi.mock('@/components/rac-editor/lib/use-mobile.tsx', () => ({useIsMobile: vi.fn()}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  {model: 'Emergencial', Setup: EmergencyHouseSetup, viewBox: '0 0 640 360', resizedViewBox: '0 0 420 360'},
  {model: 'Resiliente', Setup: ResilientHouseSetup, viewBox: '0 0 642.5 362.5', resizedViewBox: '0 0 422.5 362.5'},
])('mede e redimensiona o desenho da $model sem trocar a caixa de referência', ({
  model, Setup, viewBox, resizedViewBox,
}) => {
  vi.mocked(useIsMobile).mockReturnValue(false);
  let width = 640;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(360);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, width + 2.5, 362.5));

  const observe = vi.fn();
  const disconnect = vi.fn();
  let resize = () => {};
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) {resize = callback;}
    observe = observe;
    disconnect = disconnect;
  });

  const {unmount} = render(<Setup onClose={vi.fn()} onConfirm={vi.fn()}/>);
  const dialog = screen.getByRole('dialog', {name: 'Configurar ' + model});
  const panels = within(dialog).getByRole('group', {name: 'Painéis da casa em perspectiva'});
  const target = within(panels).getAllByRole('button')[0];
  const drawing = dialog.querySelector('.resilient-drawing');
  const svg = drawing?.querySelector('.resilient-drawing__svg');
  const initialTargetWidth = target.style.width;
  expect(observe).toHaveBeenCalledWith(drawing);
  expect(svg).toHaveAttribute('viewBox', viewBox);
  expect(initialTargetWidth).toMatch(/%$/);

  width = 420;
  act(resize);
  expect(svg).toHaveAttribute('viewBox', resizedViewBox);
  expect(target.style.width).not.toBe(initialTargetWidth);
  expect(target.style.clipPath).toMatch(/^polygon\(/);

  unmount();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
