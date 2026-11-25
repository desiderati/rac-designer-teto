import type {ReactNode} from 'react';
import {createRef} from 'react';
import {render} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {DEFAULT_RESILIENT_DEFINITION} from '@/shared/types/resilient-house.ts';
import {HOUSE_3D_WALL_COLOR_BY_NAME} from '@/shared/config.ts';
import {House3DPdfSnapshot} from '@/components/rac-editor/@viewer-3d/ui/House3DPdfSnapshot.tsx';
import {getHouse3DViewerCameraPoseStorageKey, writeHouse3DViewerCameraPose} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';
import {
  getHouse3DViewerPreferencesStorageKey,
  writeHouse3DViewerPreferences,
} from '@/components/rac-editor/@viewer-3d/lib/viewer-preferences.ts';
import type {House3DPdfSnapshotHandle} from '@/components/rac-editor/@viewer-3d/ports/House3DPdfSnapshotHandle.ts';
import type {House3DProjection} from '@/components/rac-editor/ports/House3DProjectionPort.ts';
import {EditorPortsContext, type EditorPorts} from '@/bootstrap/editor-bootstrap.ts';

const snapshotMocks = vi.hoisted(() => ({
  sceneProps: null as Record<string, unknown> | null,
  cameraProps: null as Record<string, unknown> | null,
  projection: null as House3DProjection | null,
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: ({children}: { children: ReactNode }) => {
    const renderableChildren = Array.isArray(children)
      ? children.filter((child) => typeof (child as { type?: unknown })?.type === 'function')
      : children;

    return <div data-testid='pdf-snapshot-canvas'>{renderableChildren}</div>;
  },
  useThree: () => ({
    gl: {
      render: vi.fn(),
      domElement: {toDataURL: vi.fn(() => 'data:image/png;base64,3d')},
    },
    scene: {},
    camera: {},
    invalidate: vi.fn(),
  }),
}));

vi.mock('@/components/rac-editor/@viewer-3d/hooks/useHouse3DViewerModel.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useHouse3DViewerModel.ts')>();
  return {
    buildHouse3DViewerModel: (projection: House3DProjection) => {
      snapshotMocks.projection = projection;
      return actual.buildHouse3DViewerModel(projection);
    },
    useHouse3DViewerModel: () => ({
      houseType: 'tipo6',
      canRenderHouse: true,
      pilotis: {},
      tipo6FrontSide: 'top',
      tipo3OpenSide: null,
      contraventamentos: [],
      stairs: null,
    }),
  };
});

vi.mock('@/components/rac-editor/@viewer-3d/ui/House3DViewerCameraRig.tsx', () => ({
  House3DViewerCameraRig: (props: Record<string, unknown>) => {
    snapshotMocks.cameraProps = props;
    return null;
  },
}));

vi.mock('@/components/rac-editor/@viewer-3d/ui/House3DScene.tsx', () => ({
  House3DScene: (props: Record<string, unknown>) => {
    snapshotMocks.sceneProps = props;
    return <div data-testid='house-3d-scene'/>;
  },
}));

describe('House3DPdfSnapshot.tsx', () => {
  beforeEach(() => {
    localStorage.clear();
    snapshotMocks.sceneProps = null;
    snapshotMocks.cameraProps = null;
    snapshotMocks.projection = null;
  });

  it('usa a cor persistida no viewer e mantém ocultação abaixo do terreno no PDF', () => {
    const storageKey = getHouse3DViewerPreferencesStorageKey('house_1');
    writeHouse3DViewerPreferences(storageKey, {
      wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Verde,
      hideBelowTerrain: false,
    });

    render(<House3DPdfSnapshot ref={createRef<House3DPdfSnapshotHandle>()} activeHouseId='house_1'/>);

    expect(snapshotMocks.sceneProps).toMatchObject({
      wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Verde,
      hideBelowTerrain: true,
    });
  });

  it('prefere a cor do documento ativo após importação em outro dispositivo', () => {
    writeHouse3DViewerPreferences(getHouse3DViewerPreferencesStorageKey('house_1'), {
      wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Verde, hideBelowTerrain: false,
    });
    const ports = {houseDrawingDocumentPort: {getViewer3D: () => ({
      wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Rosa, hideBelowTerrain: true, cameraPose: null,
    })}} as unknown as EditorPorts;

    render(
      <EditorPortsContext.Provider value={ports}>
        <House3DPdfSnapshot ref={createRef<House3DPdfSnapshotHandle>()} activeHouseId='house_1'/>
      </EditorPortsContext.Provider>,
    );
    expect(snapshotMocks.sceneProps).toMatchObject({wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Rosa});
  });

  it('enquadra o acesso redefinido ao capturar uma casa com uma pose local obsoleta', () => {
    writeHouse3DViewerCameraPose(getHouse3DViewerCameraPoseStorageKey('house_resilient'), {
      position: [-32, 12, -12], target: [0, 1, 0], fov: 42, zoom: 1,
    });
    const houseDefinition = {
      ...DEFAULT_RESILIENT_DEFINITION,
      doorPanel: 'left-1',
      bathroomSlot: 0,
      adjustments: {front: 1, rear: 0} as const,
      roofSlope: 'left' as const,
    };
    const document = {
      house: {
        id: 'house_resilient',
        houseType: 'resiliente18',
        houseDefinition,
        pilotis: {bathroom_1: {height: 2, isMaster: false, nivel: 0.62}},
        sideMappings: {top: null, bottom: null, left: null, right: null},
        preAssignedSides: {front: 'right'},
        views: {top: [{instanceId: 'top_resilient'}], front: [], back: [], side1: [], side2: []},
      },
      canvas: {objects: []},
      viewer3D: {cameraPose: null, wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Azul, hideBelowTerrain: true},
    } as unknown as Parameters<typeof House3DPdfSnapshot>[0]['document'];

    render(<House3DPdfSnapshot ref={createRef<House3DPdfSnapshotHandle>()} activeHouseId='house_resilient' document={document}/>);

    expect(snapshotMocks.projection).toMatchObject({
      houseDefinition,
      preAssignedSides: {front: 'right'},
    });
    expect(snapshotMocks.sceneProps).toMatchObject({
      houseType: 'resiliente18',
      houseDefinition,
      pilotis: document?.house.pilotis,
      stairs: {face: 'front'},
    });
    expect(snapshotMocks.cameraProps).toMatchObject({
      doorFace: 'front',
      resilientFraming: {entrance: [61, 37.5], bathroom: [-91.5, 7]},
      persistedPose: null,
    });
  });

  it('usa a cor e os pilotis do documento de outra casa sem ler a casa ativa', () => {
    const document = {
      house: {
        id: 'house_2', houseType: 'tipo6',
        pilotis: {piloti_0_0: {height: 2, isMaster: true, nivel: 0.2}},
        sideMappings: {top: 'front', bottom: null, left: null, right: null},
        views: {top: [{instanceId: 'top_2'}], front: [], back: [], side1: [], side2: []},
      },
      canvas: {objects: [{kind: 'house', metadata: {houseInstanceId: 'top_2'}, children: [{
        metadata: {isContraventamento: true, contraventamentoId: 'bracing_2', contraventamentoCol: 0},
      }]}]},
      viewer3D: {cameraPose: null, wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Rosa, hideBelowTerrain: false},
    } as unknown as Parameters<typeof House3DPdfSnapshot>[0]['document'];

    render(<House3DPdfSnapshot ref={createRef<House3DPdfSnapshotHandle>()} activeHouseId='house_2' document={document}/>);

    expect(snapshotMocks.projection?.pilotis).toEqual(document?.house.pilotis);
    expect(snapshotMocks.projection?.topView).toMatchObject({
      contraventamentos: [{id: 'bracing_2', col: 0}],
    });
    expect(snapshotMocks.sceneProps).toMatchObject({
      wallColor: HOUSE_3D_WALL_COLOR_BY_NAME.Rosa,
      hideBelowTerrain: true,
    });
  });
});
