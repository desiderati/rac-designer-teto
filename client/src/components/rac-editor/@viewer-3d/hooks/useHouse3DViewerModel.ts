import {useEditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {useHouseStoreVersion} from '@/components/rac-editor/lib/house-store.ts';
import {useEffect, useState} from 'react';
import type {
  HousePiloti,
  HouseSide,
  HouseType,
  HouseViewType,
} from '@/shared/types/house.ts';
import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import {buildResilientScenePlan, buildResilientStairs} from '@/components/rac-editor/@viewer-3d/lib/resilient-scene-geometry.ts';
import {HOUSE_3D_FINAL_SCALE} from '@/components/rac-editor/@viewer-3d/lib/constants.ts';
import type {House3DDoorFace, ResilientCameraFraming} from '@/components/rac-editor/@viewer-3d/lib/camera-pose.ts';
import type {House3DProjection} from '@/components/rac-editor/ports/House3DProjectionPort.ts';
import {
  type Contraventamento3DData,
  parseContraventamentosFromTopView,
} from '@/components/rac-editor/@viewer-3d/lib/parsers/contraventamento-parser.ts';
import {
  parseStairsFromElevationViews,
  deriveStairsFromHouse,
  type Stairs3DData,
} from '@/components/rac-editor/@viewer-3d/lib/parsers/stairs-parser.ts';

export interface House3DViewerModel {
  houseType: HouseType;
  houseDefinition?: ResilientDefinition;
  resilientMirrored?: boolean;
  resilientDoorFace?: House3DDoorFace;
  resilientFraming?: ResilientCameraFraming;
  hasHouseViews: boolean;
  canRenderHouse: boolean;
  isProjectionLoading: boolean;
  pilotis: Record<string, HousePiloti>;
  tipo6FrontSide: 'top' | 'bottom' | null;
  tipo3OpenSide: 'left' | 'right' | null;
  contraventamentos: Contraventamento3DData[];
  stairs: Stairs3DData | null;
}

function createEmptyModel(): House3DViewerModel {
  return {
    houseType: null,
    hasHouseViews: false,
    canRenderHouse: false,
    isProjectionLoading: false,
    pilotis: {},
    tipo6FrontSide: null,
    tipo3OpenSide: null,
    contraventamentos: [],
    stairs: null,
  };
}

function resolveTipo6FrontSide(sideMappings: Record<HouseSide, HouseViewType | null>): 'top' | 'bottom' | null {
  if (sideMappings.top === 'front') return 'top';
  if (sideMappings.bottom === 'front') return 'bottom';
  return null;
}

function resolveTipo3OpenSide(sideMappings: Record<HouseSide, HouseViewType | null>): 'left' | 'right' | null {
  // O eixo lateral da cena 3D é espelhado em relação à atribuição 2D.
  // Mantém o "quadrado aberto" (side2) no mesmo lado semântico selecionado no canvas.
  if (sideMappings.left === 'side2') return 'right';
  if (sideMappings.right === 'side2') return 'left';
  return null;
}

/**
 * Deriva o modelo de leitura usado pelo visualizador 3D a partir da projeção da casa.
 *
 * O viewer continua sendo projeção: ele não grava estado canônico e não decide
 * regras de domínio. Ele apenas transforma o snapshot projetado em dados de cena.
 */
export function buildHouse3DViewerModel(projection: House3DProjection | null): House3DViewerModel {
  if (!projection) return createEmptyModel();

  if (!projection.hasHouseViews) {
    return {
      ...createEmptyModel(),
      houseType: projection.houseType,
      pilotis: {...projection.pilotis},
    };
  }

  if (projection.houseType === 'resiliente18') {
    const {houseDefinition, pilotis} = projection;
    const resilientMirrored = projection.sideMappings.right === 'front'
      || (projection.sideMappings.left !== 'front' && projection.preAssignedSides?.front === 'right');
    const plan = houseDefinition ? buildResilientScenePlan(houseDefinition, resilientMirrored) : null;
    return {
      ...createEmptyModel(),
      houseType: projection.houseType,
      houseDefinition,
      resilientMirrored,
      resilientDoorFace: plan?.entry?.face.scene,
      resilientFraming: plan?.entry ? {
        center: [plan.bounds.x, plan.bounds.z],
        bathroom: plan.bathroomCenter,
        entrance: [plan.entry.x * HOUSE_3D_FINAL_SCALE, plan.entry.z * HOUSE_3D_FINAL_SCALE],
      } : undefined,
      hasHouseViews: projection.hasHouseViews,
      canRenderHouse: Boolean(houseDefinition),
      pilotis: {...pilotis},
      contraventamentos: parseContraventamentosFromTopView(projection.topView),
      stairs: plan ? buildResilientStairs({plan, pilotis}) : null,
    };
  }

  // A planta já usa a pré-atribuição antes de existir uma elevação. O 3D deve
  // usar a mesma orientação, sem gravar essa inferência no estado canônico.
  const sideMappings = {...projection.sideMappings};
  const doorView = projection.houseType === 'tipo6' ? 'front' : 'side2';
  const preAssignedDoorSide = projection.preAssignedSides?.[doorView];
  if (preAssignedDoorSide && !Object.values(sideMappings).includes(doorView)) {
    sideMappings[preAssignedDoorSide] = doorView;
  }

  return {
    houseType: projection.houseType,
    hasHouseViews: projection.hasHouseViews,
    canRenderHouse: Boolean(projection.houseType && projection.hasHouseViews),
    isProjectionLoading: false,
    pilotis: {...projection.pilotis},
    tipo6FrontSide: projection.houseType === 'tipo6' ? resolveTipo6FrontSide(sideMappings) : null,
    tipo3OpenSide: projection.houseType === 'tipo3' ? resolveTipo3OpenSide(sideMappings) : null,
    contraventamentos: parseContraventamentosFromTopView(projection.topView),
    stairs: parseStairsFromElevationViews({
      houseType: projection.houseType,
      sideMappings,
      elevationViews: projection.elevationViews,
    }) ?? deriveStairsFromHouse({...projection, sideMappings}),
  };
}

export function useHouse3DViewerModel({retryProjection = false}: {retryProjection?: boolean} = {}): House3DViewerModel {
  const {house3DProjectionPort} = useEditorPorts();
  // A assinatura e as tentativas solicitam novas leituras do snapshot externo.
  // A porta é somente de leitura; não memoizar sua consulta como função pura.
  useHouseStoreVersion();
  const [, setProjectionRetry] = useState(0);
  const projection = house3DProjectionPort.getProjection();
  const isProjectionLoading = retryProjection && projection === null;

  useEffect(() => {
    if (!isProjectionLoading) return;

    let attempts = 0;
    let timeoutId: number | null = null;
    const retry = () => {
      attempts += 1;
      setProjectionRetry((current) => current + 1);
      if (attempts < 30) {
        timeoutId = window.setTimeout(retry, 100);
      }
    };

    timeoutId = window.setTimeout(retry, 0);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [isProjectionLoading]);

  return {
    ...buildHouse3DViewerModel(projection),
    isProjectionLoading,
  };
}
