import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {render} from '@testing-library/react';
import {House3DScene} from '@/components/rac-editor/@viewer-3d/ui/House3DScene.tsx';
import {DEFAULT_HOUSE_PILOTI, HousePiloti} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import {ALL_PILOTI_IDS} from '@/shared/config.ts';
import {
  CONTRAVENTAMENTO_SQUARE_WIDTH,
  CONTRAVENTAMENTO_TOP_WIDTH,
} from '@/components/rac-editor/@viewer-3d/lib/constants.ts';

describe('House3DScene.tsx', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('usa os painéis e os pilotis próprios da Resiliente e permite ver o interior', () => {
    const properties = {
      houseType: 'resiliente18' as const,
      houseDefinition: DEFAULT_RESILIENT_DEFINITION,
      pilotis: {},
    };
    const scene = render(<House3DScene {...properties}/>);
    expect(scene.container.querySelectorAll('group[name^="bathroom_"]')).toHaveLength(4);
    expect(scene.container.querySelectorAll('group[name^="piloti_"]')).toHaveLength(12);
    expect(scene.container.querySelector('mesh[name="body-eco-roof"]')).not.toBeNull();
    expect(scene.container.querySelector('mesh[name="bathroom-eco-roof"]')).not.toBeNull();
    expect(scene.container.querySelector('group[name="resilient-bathroom-accordion-door"]')).not.toBeNull();

    scene.rerender(<House3DScene {...properties} showInterior/>);
    expect(scene.container.querySelector('mesh[name="body-eco-roof"]')).toBeNull();
    expect(scene.container.querySelector('mesh[name="bathroom-eco-roof"]')).toBeNull();
    expect(scene.container.querySelector('group[name="shower"]')).not.toBeNull();
    expect(scene.container.querySelector('group[name="sink"]')).not.toBeNull();
    expect(scene.container.querySelector('group[name="toilet"]')).not.toBeNull();
  });

  it('separa os dois acabamentos e as bandeiras na junção com o banheiro lateral', () => {
    const scene = render(<House3DScene
      houseType='resiliente18'
      houseDefinition={{
        ...DEFAULT_RESILIENT_DEFINITION,
        bathroomDock: 'left',
        windows: ['front-2', 'right-4', 'rear-1'],
      }}
      pilotis={{}}
    />);
    const meshZ = (name: string) =>
      Number(scene.container.querySelector(`group[name="${name}"]`)?.getAttribute('position')?.split(',')[2]);

    expect(meshZ('left-3') - meshZ('bathroom-right')).toBeGreaterThan(4);
    expect(meshZ('body-left-band') - meshZ('bathroom-right-band')).toBeGreaterThan(4);
    expect(scene.container.querySelector('group[name="resilient-bathroom-accordion-door"]')).not.toBeNull();
  });

  it('renderiza contraventamento mesmo quando origem < metade do destino', () => {
    const pilotis = {
      piloti_0_0: {...DEFAULT_HOUSE_PILOTI, nivel: 0.3},
      piloti_0_2: {...DEFAULT_HOUSE_PILOTI, nivel: 0.8},
    } as Record<string, HousePiloti>;

    const contraventamento = {
      id: 'c-1',
      orientation: 'vertical' as const,
      col: 0,
      startRow: 0,
      endRow: 2,
      side: 'left' as const,
      anchorPilotiId: 'piloti_0_0',
    };

    const baseline = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
      />,
    );
    const baselineBoxGeometryCount = baseline.container.querySelectorAll('boxgeometry').length;
    baseline.unmount();

    const withContraventamento = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[contraventamento]}
      />,
    );
    const withContraventamentoBoxGeometryCount = withContraventamento.container.querySelectorAll('boxgeometry').length;

    expect(withContraventamentoBoxGeometryCount).toBe(baselineBoxGeometryCount + 1);
  });

  it('renderiza contraventamento horizontal no 3D entre piloti inicial e final', () => {
    const pilotis = {
      piloti_0_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.3},
      piloti_1_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.4},
      piloti_2_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.5},
      piloti_3_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.6},
    } as Record<string, HousePiloti>;

    const baseline = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
      />,
    );
    const baselineBoxGeometryCount = baseline.container.querySelectorAll('boxgeometry').length;
    baseline.unmount();

    const withContraventamento = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[{
          id: 'h-1',
          orientation: 'horizontal',
          row: 1,
          startCol: 0,
          endCol: 3,
          side: 'bottom',
          anchorPilotiId: 'piloti_0_1',
        }]}
      />,
    );
    const withContraventamentoBoxGeometryCount = withContraventamento.container.querySelectorAll('boxgeometry').length;

    expect(withContraventamentoBoxGeometryCount).toBe(baselineBoxGeometryCount + 1);
  });

  it('mantém contraventamento horizontal em pé na linha de 6m', () => {
    const pilotis = {
      piloti_0_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.3},
      piloti_3_1: {...DEFAULT_HOUSE_PILOTI, nivel: 0.7},
    } as Record<string, HousePiloti>;

    const scene = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[{
          id: 'h-upright',
          orientation: 'horizontal',
          row: 1,
          startCol: 0,
          endCol: 3,
          side: 'top',
          anchorPilotiId: 'piloti_0_1',
        }]}
      />,
    );

    const braceGeometry = scene.container.querySelector('boxgeometry');
    const args = braceGeometry?.getAttribute('args')?.split(',').map(Number) ?? [];

    expect(args[0]).toBeCloseTo(CONTRAVENTAMENTO_SQUARE_WIDTH, 6);
    expect(args[2]).toBeCloseTo(CONTRAVENTAMENTO_TOP_WIDTH, 6);
  });

  it('renderiza piloti segmentado em duas partes (2/3 inferior + 1/3 superior)', () => {
    const pilotis = {} as Record<string, HousePiloti>;

    const scene = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
      />,
    );

    const cylinderCount = scene.container.querySelectorAll('cylindergeometry').length;
    expect(cylinderCount).toBe(ALL_PILOTI_IDS.length * 2);
  });

  it('renderiza escada 3D em degraus com laterais e piso do degrau', () => {
    const pilotis = {} as Record<string, HousePiloti>;

    const baseline = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
        stairs={null}
      />,
    );
    const baselineBoxGeometryCount = baseline.container.querySelectorAll('boxgeometry').length;
    baseline.unmount();

    const withStairs = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
        stairs={{
          id: 'stairs-1',
          face: 'front',
          centerFromLeft: 220,
          stairWidth: 40,
          stairHeightMts: 0.9,
          stepCount: 3,
        }}
      />,
    );
    const withStairsBoxGeometryCount = withStairs.container.querySelectorAll('boxgeometry').length;

    // stepCount=3 gera 3 degraus + 2 vigas laterais = 5 box geometries adicionais.
    expect(withStairsBoxGeometryCount).toBe(baselineBoxGeometryCount + 5);
  });

  it('renderiza escada mínima no 3D quando stepCount é válido', () => {
    const pilotis = {} as Record<string, HousePiloti>;

    const baseline = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
        stairs={null}
      />,
    );
    const baselineBoxGeometryCount = baseline.container.querySelectorAll('boxgeometry').length;
    baseline.unmount();

    const withTinyStair = render(
      <House3DScene
        houseType='tipo6'
        pilotis={pilotis}
        contraventamentos={[]}
        stairs={{
          id: 'stairs-tiny',
          face: 'front',
          centerFromLeft: 220,
          stairWidth: 40,
          stairHeightMts: 0.3,
          stepCount: 1,
        }}
      />,
    );
    const withTinyStairBoxGeometryCount = withTinyStair.container.querySelectorAll('boxgeometry').length;

    expect(withTinyStairBoxGeometryCount).toBe(baselineBoxGeometryCount + 3);
  });
});

