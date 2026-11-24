import {render} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {PerspectiveCamera, Vector3} from 'three';
import {House3DViewerCameraRig} from './House3DViewerCameraRig.tsx';
import {
  createHouse3DDoorFacingCameraPose,
  type House3DViewerCameraPoseReader,
} from '../lib/camera-pose.ts';

const runtime = vi.hoisted(() => ({
  camera: null as PerspectiveCamera | null,
  controls: null as {target: Vector3; update: () => void} | null,
  invalidate: vi.fn(),
}));

vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: {size: {width: number}; camera: PerspectiveCamera | null; invalidate: () => void}) => unknown) =>
    selector({size: {width: 800}, camera: runtime.camera, invalidate: runtime.invalidate}),
}));

vi.mock('@react-three/drei', async () => {
  const {forwardRef, useImperativeHandle} = await import('react');
  return {
    OrbitControls: forwardRef(function OrbitControls(_props, ref) {
      useImperativeHandle(ref, () => runtime.controls);
      return null;
    }),
    PerspectiveCamera: () => null,
  };
});

describe('House3DViewerCameraRig', () => {
  beforeEach(() => {
    runtime.camera = new PerspectiveCamera(43);
    runtime.camera.position.set(-72, 88, 120);
    runtime.camera.zoom = 1.6;
    runtime.controls = {target: new Vector3(-9, 41, 6), update: vi.fn()};
  });

  it('foca o banheiro temporariamente e restaura a pose exterior do usuário', () => {
    let poseReader: House3DViewerCameraPoseReader | null = null;
    const props = {
      doorFace: 'left' as const,
      persistedPose: null,
      resilientFraming: {center: [0, -15], bathroom: [0, -53], entrance: [-76, -25]} as const,
      onCameraPoseReaderChange: (next: House3DViewerCameraPoseReader | null) => {poseReader = next;},
    };
    const renderResult = render(<House3DViewerCameraRig {...props}/>);
    const exterior = {
      position: [-72, 88, 120], target: [-9, 41, 6], fov: 43, zoom: 1.6,
    };
    expect(poseReader?.()).toEqual(exterior);

    renderResult.rerender(<House3DViewerCameraRig {...props} inspectBathroom/>);
    expect(runtime.camera?.position.y).toBeGreaterThan(180);
    expect(runtime.controls?.target.z).toBeLessThan(-40);
    expect(poseReader?.()).toEqual(exterior);

    runtime.camera?.position.set(-12, 140, -80);
    runtime.controls?.target.set(3, 35, -56);
    renderResult.rerender(<House3DViewerCameraRig {...props}/>);
    expect(runtime.camera?.position.toArray()).toEqual(exterior.position);
    expect(runtime.controls?.target.toArray()).toEqual(exterior.target);
    expect(poseReader?.()).toEqual(exterior);
  });

  it.each([
    {doorFace: 'left' as const, bathroomZ: -53},
    {doorFace: 'right' as const, bathroomZ: 53},
  ])('enquadra o exterior pelo lado do anexo lateral e mantém a entrada em quadro', ({doorFace, bathroomZ}) => {
    const pose = createHouse3DDoorFacingCameraPose({
      compact: false,
      doorFace,
      resilientFraming: {
        center: [0, bathroomZ * 0.29],
        bathroom: [0, bathroomZ],
        entrance: [doorFace === 'left' ? -76 : 76, 22],
      },
    });

    expect(Math.sign(pose.position[0])).toBe(doorFace === 'left' ? -1 : 1);
    expect(Math.sign(pose.position[2] - pose.target[2])).toBe(Math.sign(bathroomZ));
  });

  it.each([
    {doorFace: 'front' as const, bathroom: [91, 0] as const, entrance: [-60, 37] as const},
    {doorFace: 'back' as const, bathroom: [-91, 0] as const, entrance: [60, -37] as const},
  ])('enquadra portas nas laterais longas e procura mostrar o anexo perpendicular', ({doorFace, bathroom, entrance}) => {
    const pose = createHouse3DDoorFacingCameraPose({
      compact: false, doorFace,
      resilientFraming: {center: [bathroom[0] * 0.17, 0], bathroom, entrance},
    });
    expect(Math.sign(pose.position[2])).toBe(Math.sign(entrance[1]));
    expect(Math.sign(pose.position[0] - pose.target[0])).toBe(Math.sign(bathroom[0]));
  });

  it('prioriza porta e escada quando o módulo fica do outro lado da casa', () => {
    const pose = createHouse3DDoorFacingCameraPose({
      compact: false, doorFace: 'back',
      resilientFraming: {center: [0, 15], bathroom: [0, 53], entrance: [61, -37]},
    });
    expect(pose.position[2]).toBeLessThan(0);
    expect(pose.position[0]).toBeGreaterThan(0);
  });
});
