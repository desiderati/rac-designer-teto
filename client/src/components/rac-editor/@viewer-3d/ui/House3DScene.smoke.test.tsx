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

type HorizontalAxis = 0 | 2;

function readMeshVector(element: Element, attribute: 'args' | 'position' | 'rotation') {
  return element.getAttribute(attribute)!.split(',').map(Number);
}

function readFloorBeams(container: HTMLElement, zone: 'body' | 'bathroom', axis: HorizontalAxis) {
  const house = container.querySelector('group[name="resilient-house"]')!;
  const scale = Number(house.getAttribute('scale'));
  const rotationY = readMeshVector(house, 'rotation')[1];
  // A casa gira em 180° e troca o sinal das duas coordenadas horizontais.
  const direction = Math.cos(rotationY);
  return Array.from(house.querySelectorAll(`group[name="${zone}-floor"] > mesh`))
    .map((mesh) => {
      const dimensions = readMeshVector(mesh.querySelector('boxgeometry')!, 'args');
      const center = readMeshVector(mesh, 'position')[axis] * scale * direction;
      return {height: dimensions[1], thickness: dimensions[axis] * scale, center};
    })
    .filter(({height}) => height === 20)
    .sort((a, b) => a.center - b.center);
}

function readPilotiAlong(piloti: Element, axis: HorizontalAxis) {
  const center = readMeshVector(piloti, 'position')[axis];
  const [radius] = readMeshVector(piloti.querySelector('cylindergeometry')!, 'args');
  return {center, radius};
}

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

  it('alinha a face externa das vigas laterais com a tangente dos pilotis da Resiliente', () => {
    const {container} = render(<House3DScene
      houseType='resiliente18'
      houseDefinition={DEFAULT_RESILIENT_DEFINITION}
      pilotis={{}}
    />);
    const beams = readFloorBeams(container, 'body', 2);

    expect(beams).toHaveLength(3);
    expect(beams[1].center).toBe(0);
    for (const [beamIndex, row, outward] of [[0, 0, -1], [2, 2, 1]]) {
      const piloti = readPilotiAlong(container.querySelector(`group[name="piloti_0_${row}"]`)!, 2);
      const beam = beams[beamIndex];
      expect(beam.center + outward * beam.thickness / 2).toBeCloseTo(piloti.center + outward * piloti.radius);
      expect(outward * beam.center).toBeGreaterThan(outward * piloti.center);
    }
  });

  it.each([
    {bathroomDock: 'rear', mirrored: false},
    {bathroomDock: 'rear', mirrored: true},
    {bathroomDock: 'left', mirrored: false},
    {bathroomDock: 'left', mirrored: true},
    {bathroomDock: 'right', mirrored: false},
    {bathroomDock: 'right', mirrored: true},
  ] as const)('alinha as vigas do banheiro em $bathroomDock (giro de 180°: $mirrored)', ({bathroomDock, mirrored}) => {
    const {container} = render(<House3DScene
      houseType='resiliente18'
      houseDefinition={{
        ...DEFAULT_RESILIENT_DEFINITION,
        bathroomDock,
        windows: ['front-2', 'left-5', 'right-5'],
      }}
      resilientMirrored={mirrored}
      pilotis={{}}
    />);
    const axis = bathroomDock === 'rear' ? 0 : 2;
    const beams = readFloorBeams(container, 'bathroom', axis);
    const supports = Array.from(container.querySelectorAll('group[name^="bathroom_"]'))
      .map((piloti) => readPilotiAlong(piloti, axis)).sort((a, b) => a.center - b.center);

    expect(beams).toHaveLength(2);
    expect(supports).toHaveLength(4);
    for (const piloti of supports.slice(0, 2)) {
      expect(beams[0].center - beams[0].thickness / 2).toBeCloseTo(piloti.center - piloti.radius);
    }
    for (const piloti of supports.slice(2)) {
      expect(beams[1].center + beams[1].thickness / 2).toBeCloseTo(piloti.center + piloti.radius);
    }
  });

  it('projeta o banheiro frontal deslocado com vigas tangentes e caimento junto à casa', () => {
    const houseDefinition = {
      ...DEFAULT_RESILIENT_DEFINITION,
      bathroomDock: 'front' as const,
      bathroomSlot: 0,
      adjustments: {front: 0, rear: 2} as const,
      doorPanel: 'rear-1',
      windows: ['left-1', 'right-2', 'right-5'],
      roofSlope: 'left' as const,
    };
    const props = {houseType: 'resiliente18' as const, houseDefinition, pilotis: {}};
    const {container, rerender} = render(<House3DScene {...props}/>);
    const beams = readFloorBeams(container, 'bathroom', 0);
    const piloti = readPilotiAlong(container.querySelector('group[name="bathroom_3"]')!, 0);
    expect(beams).toHaveLength(2);
    expect(beams[0].center - beams[0].thickness / 2).toBeCloseTo(piloti.center - piloti.radius);
    expect(container.querySelector('group[name="bathroom-front-frame"]')).not.toBeNull();
    expect(container.querySelector('group[name="bathroom-rear"] > group[name="resilient-bathroom-accordion-door"]')).not.toBeNull();
    expect(readMeshVector(container.querySelector('group[name="bathroom-front-band"]')!, 'position')[2]).toBe(-28);

    const edgePostHeights = (name: string) => {
      const posts = Array.from(container.querySelectorAll(`group[name="${name}"] > mesh > boxgeometry`));
      return [posts[0], posts.at(-1)!].map((post) => readMeshVector(post, 'args')[1]);
    };
    for (const name of ['body-front-band', 'bathroom-front-band']) {
      const [left, right] = edgePostHeights(name);
      expect(right).toBeGreaterThan(left);
    }

    rerender(<House3DScene {...props} houseDefinition={{...houseDefinition, roofSlope: 'right'}}/>);
    for (const name of ['body-front-band', 'bathroom-front-band']) {
      const [left, right] = edgePostHeights(name);
      expect(left).toBeGreaterThan(right);
    }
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

