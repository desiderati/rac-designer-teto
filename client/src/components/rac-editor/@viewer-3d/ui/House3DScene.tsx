import {useMemo} from 'react';
import {HOUSE_3D_VIEWER_SCALE} from '@/components/rac-editor/@viewer-3d/lib/constants.ts';
import {buildHouseElementsFromCanvasModel} from '@/components/rac-editor/@viewer-3d/lib/parsers/house-elements-parser.ts';
import type {Contraventamento3DData} from '@/components/rac-editor/@viewer-3d/lib/parsers/contraventamento-parser.ts';
import type {Stairs3DData} from '@/components/rac-editor/@viewer-3d/lib/parsers/stairs-parser.ts';
import {ALL_PILOTI_IDS, HOUSE_3D_WALL_COLORS} from '@/shared/config.ts';
import type {HousePiloti, HouseType} from '@/shared/types/house.ts';
import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import {buildResilientScenePlan, createResilientTerrainHeight, placeResilientStairs} from '../lib/resilient-scene-geometry.ts';
import {getPilotiTopXZ} from '../lib/scene-geometry.ts';
import {ResilientHouseMeshes} from './ResilientHouseMeshes.tsx';
import {TerrainMesh, PilotiMesh, ContraventamentoMesh} from './House3DTerrainMeshes.tsx';
import {HouseElementMesh, HouseMesh} from './House3DStructureMeshes.tsx';
import {StairsMesh} from './House3DStairsMesh.tsx';

interface House3DSceneProps {
  houseType: HouseType;
  houseDefinition?: ResilientDefinition;
  resilientMirrored?: boolean;
  showInterior?: boolean;
  pilotis: Record<string, HousePiloti>;
  contraventamentos?: Contraventamento3DData[];
  stairs?: Stairs3DData | null;
  wallColor?: string;
  tipo6FrontSide?: 'top' | 'bottom' | null;
  tipo3OpenSide?: 'left' | 'right' | null;
  hideBelowTerrain?: boolean;
}

export function House3DScene({
  houseType,
  houseDefinition,
  resilientMirrored = false,
  showInterior = false,
  pilotis,
  contraventamentos = [],
  stairs = null,
  wallColor = HOUSE_3D_WALL_COLORS.sceneFallbackColor,
  tipo6FrontSide = null,
  tipo3OpenSide = null,
  hideBelowTerrain = false,
}: House3DSceneProps) {
  const houseElements = useMemo(
    () => buildHouseElementsFromCanvasModel(houseType, tipo6FrontSide, tipo3OpenSide),
    [houseType, tipo6FrontSide, tipo3OpenSide],
  );
  if (!houseType) return null;
  if (houseType === 'resiliente18') {
    if (!houseDefinition) return null;
    return <ResilientScene
      definition={houseDefinition}
      mirrored={resilientMirrored}
      showInterior={showInterior}
      pilotis={pilotis}
      wallColor={wallColor}
      contraventamentos={contraventamentos}
      hideBelowTerrain={hideBelowTerrain}
      stairs={stairs}
    />;
  }

  return (
    <group>
      <TerrainMesh pilotis={pilotis} margin={(stairs?.stairHeightMts ?? 0) * 100 * HOUSE_3D_VIEWER_SCALE}/>

      {ALL_PILOTI_IDS.map((pilotiId) => (
        <PilotiMesh
          key={pilotiId}
          pilotiId={pilotiId}
          pilotis={pilotis}
          hideBelowTerrain={hideBelowTerrain}
        />
      ))}

      {contraventamentos.map((contraventamento) => (
        <ContraventamentoMesh key={contraventamento.id} contraventamento={contraventamento} pilotis={pilotis}/>
      ))}

      <HouseMesh wallColor={wallColor} houseType={houseType} tipo3OpenSide={tipo3OpenSide}/>

      {houseElements.map((element) => (
        <HouseElementMesh key={element.id} element={element}/>
      ))}

      {stairs && <StairsMesh stairs={stairs}/>}
    </group>
  );
}

function ResilientScene({definition, mirrored, showInterior, pilotis, wallColor, contraventamentos, hideBelowTerrain, stairs}: {
  definition: ResilientDefinition;
  mirrored: boolean;
  showInterior: boolean;
  pilotis: Record<string, HousePiloti>;
  wallColor: string;
  contraventamentos: Contraventamento3DData[];
  hideBelowTerrain: boolean;
  stairs: Stairs3DData | null;
}) {
  const plan = useMemo(() => buildResilientScenePlan(definition, mirrored), [definition, mirrored]);
  const surface = useMemo(() => ({
    ...plan.bounds,
    heightAt: createResilientTerrainHeight(plan.supports, pilotis),
  }), [pilotis, plan]);
  const stairsPlacement = placeResilientStairs(plan, stairs);
  const pilotiPosition = (col: number, row: number) => plan.supportXYZ.get(`piloti_${col}_${row}`) ?? getPilotiTopXZ(col, row);

  return (
    <group name='resilient-scene'>
      <TerrainMesh pilotis={pilotis} margin={(stairsPlacement?.totalDepth3D ?? 0) * 2} surface={surface}/>
      {plan.supports.map(({id, x, z}) => (
        <PilotiMesh
          key={id}
          pilotiId={id}
          pilotis={pilotis}
          position={[x, z]}
          heightAt={surface.heightAt}
          hideBelowTerrain={hideBelowTerrain}
        />
      ))}
      {contraventamentos.map((contraventamento) => (
        <ContraventamentoMesh
          key={contraventamento.id}
          contraventamento={contraventamento}
          pilotis={pilotis}
          pilotiPosition={pilotiPosition}
        />
      ))}
      <ResilientHouseMeshes definition={definition} geometry={plan.geometry} mirrored={mirrored} wallColor={wallColor} showInterior={showInterior}/>
      {stairs && stairsPlacement && <StairsMesh stairs={stairs} placementOverride={stairsPlacement}/>}
    </group>
  );
}
