import {useEffect, useLayoutEffect, useMemo, useRef} from 'react';
import type {RefObject} from 'react';
import {OrbitControls, PerspectiveCamera} from '@react-three/drei';
import {useThree} from '@react-three/fiber';
import type {PerspectiveCamera as ThreePerspectiveCamera, Vector3} from 'three';
import {
  HOUSE_3D_COMPACT_CAMERA_MAX_WIDTH,
} from '@/components/rac-editor/@viewer-3d/lib/constants.ts';
import type {
  House3DDoorFace,
  House3DViewerCameraPose,
  House3DViewerCameraPoseReader,
  ResilientCameraFraming,
} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';
import {
  createBathroomInspectionCameraPose,
  createHouse3DDoorFacingCameraPose,
  readHouse3DViewerCameraPoseFromRuntime,
} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';

interface House3DViewerCameraRigProps {
  doorFace: House3DDoorFace;
  persistedPose: House3DViewerCameraPose | null;
  resilientFraming?: ResilientCameraFraming;
  inspectBathroom?: boolean;
  onCameraPoseReaderChange?: (reader: House3DViewerCameraPoseReader | null) => void;
}

interface OrbitControlsRuntime {
  target: Vector3;
  update: () => void;
}

export function House3DViewerCameraRig({
  doorFace,
  persistedPose,
  resilientFraming,
  inspectBathroom = false,
  onCameraPoseReaderChange,
}: House3DViewerCameraRigProps) {
  const width = useThree((state) => state.size.width);
  const controlsRef = useRef<OrbitControlsRuntime | null>(null);
  const isCompact = width <= HOUSE_3D_COMPACT_CAMERA_MAX_WIDTH;
  const [centerX, centerZ] = resilientFraming?.center ?? [];
  const [bathroomX, bathroomZ] = resilientFraming?.bathroom ?? [];
  const [entranceX, entranceZ] = resilientFraming?.entrance ?? [];
  const initialPose = useMemo(() => {
    const framing = centerX !== undefined && centerZ !== undefined
      && bathroomX !== undefined && bathroomZ !== undefined
      && entranceX !== undefined && entranceZ !== undefined
      ? {center: [centerX, centerZ], bathroom: [bathroomX, bathroomZ], entrance: [entranceX, entranceZ]} as const
      : undefined;
    return persistedPose ?? createHouse3DDoorFacingCameraPose({
      doorFace, compact: isCompact, resilientFraming: framing,
    });
  }, [bathroomX, bathroomZ, centerX, centerZ, doorFace, entranceX, entranceZ, isCompact, persistedPose]);

  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={initialPose.position}
        fov={initialPose.fov}
        zoom={initialPose.zoom}
      />
      <OrbitControls
        ref={controlsRef as never}
        enablePan
        enableZoom
        enableRotate
        minDistance={80}
        maxDistance={700}
        target={initialPose.target}
      />
      {onCameraPoseReaderChange && <House3DViewerCameraPoseBridge
        controlsRef={controlsRef}
        onCameraPoseReaderChange={onCameraPoseReaderChange}
        inspectionX={inspectBathroom ? bathroomX : undefined}
        inspectionZ={inspectBathroom ? bathroomZ : undefined}
        compact={isCompact}
      />}
    </>
  );
}

function House3DViewerCameraPoseBridge({
  controlsRef,
  onCameraPoseReaderChange,
  inspectionX,
  inspectionZ,
  compact,
}: {
  controlsRef: RefObject<OrbitControlsRuntime | null>;
  onCameraPoseReaderChange: (reader: House3DViewerCameraPoseReader | null) => void;
  inspectionX?: number;
  inspectionZ?: number;
  compact: boolean;
}) {
  const camera = useThree((state) => state.camera as unknown as ThreePerspectiveCamera);
  const invalidate = useThree((state) => state.invalidate);
  const exteriorPose = useRef<House3DViewerCameraPose | null>(null);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (inspectionX !== undefined && inspectionZ !== undefined) {
      exteriorPose.current ??= readHouse3DViewerCameraPoseFromRuntime(camera, controls);
      applyCameraPose(camera, controls, createBathroomInspectionCameraPose(inspectionX, inspectionZ, compact));
      invalidate();
    } else if (exteriorPose.current) {
      applyCameraPose(camera, controls, exteriorPose.current);
      exteriorPose.current = null;
      invalidate();
    }
  }, [camera, compact, controlsRef, inspectionX, inspectionZ, invalidate]);

  useEffect(() => {
    onCameraPoseReaderChange(() => exteriorPose.current ?? readHouse3DViewerCameraPoseFromRuntime(camera, controlsRef.current));
    return () => onCameraPoseReaderChange(null);
  }, [camera, controlsRef, onCameraPoseReaderChange]);

  return null;
}

function applyCameraPose(camera: ThreePerspectiveCamera, controls: OrbitControlsRuntime, pose: House3DViewerCameraPose) {
  camera.position.set(...pose.position);
  camera.fov = pose.fov;
  camera.zoom = pose.zoom;
  camera.updateProjectionMatrix();
  controls.target.set(...pose.target);
  controls.update();
}
