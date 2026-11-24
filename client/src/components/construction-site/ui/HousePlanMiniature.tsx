import {getHouseSideLabel, type HousePiloti, type HouseState} from '@/shared/types/house.ts';
import {
  DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';
import {getResilientPanelPoint, getResilientPlanSide, isResilientShortFace, orientResilientPlanPoint} from '@/shared/lib/resilient-plan.ts';
import {formatPilotiHeight, getAllPilotiIds} from '@/shared/types/piloti.ts';
import {calculateRenderedDoorGeometryForTopMarker, calculateTopDoorPlacement, resolveTopDoorMarkerSide} from '@/shared/lib/house-door-geometry.ts';

/** Esquema de consulta: não expõe IDs nem altera a definição ou o Canvas da casa. */
export function HousePlanMiniature({pilotis, house}: {
  pilotis: Record<string, HousePiloti>;
  house?: Pick<HouseState, 'houseType' | 'sideMappings' | 'preAssignedSides' | 'houseDefinition'>;
}) {
  if (house?.houseType === 'resiliente18') {
    return <ResilientPlanMiniature
      pilotis={pilotis}
      definition={house.houseDefinition ?? DEFAULT_RESILIENT_DEFINITION}
      mirrored={house.sideMappings.right === 'front' || house.preAssignedSides.front === 'right'}
    />;
  }

  const bodyWidth = 256, bodyHeight = 146;
  const doorMarkerSide = house ? resolveTopDoorMarkerSide(house) : null;
  const doorGeometry = calculateRenderedDoorGeometryForTopMarker({doorMarkerSide, bodyWidth, bodyHeight});
  const door = calculateTopDoorPlacement({doorMarkerSide, ...doorGeometry, bodyWidth, bodyHeight});
  const doorDescription = doorMarkerSide ? `, porta no lado ${getHouseSideLabel(doorMarkerSide).toLowerCase()}` : '';
  return <svg role='img' aria-label={`Mini planta da casa, sem identificadores de pilotis${doorDescription}`}
    viewBox='0 0 280 170' className='w-full text-slate-700'>
    <rect x='12' y='12' width='256' height='146' fill='white' stroke='currentColor'/>
    {doorMarkerSide ? <g transform={`translate(${12 + bodyWidth / 2 + door.targetLeft}, ${12 + bodyHeight / 2 + door.targetTop}) rotate(${doorMarkerSide === 'left' || doorMarkerSide === 'right' ? 90 : 0})`}>
      <rect x={-doorGeometry.doorWidth / 2} y='-7' width={doorGeometry.doorWidth} height='14' fill='#d4a574' stroke='#92400e'/>
      <text textAnchor='middle' dominantBaseline='central' fontSize='9' fill='currentColor'>Porta</text>
    </g> : null}
    {getAllPilotiIds().map((id) => {
      const piloti = pilotis[id];
      if (!piloti || piloti.height <= 0) return null;
      const [, column, row] = id.split('_').map(Number);
      const x = 30 + column * (220 / 3);
      const y = 26 + row * 59;
      return <g key={id}>
        <circle cx={x} cy={y} r='12' fill={piloti.isMaster ? '#d4a574' : 'white'} stroke='currentColor'/>
        <text x={x} y={y} textAnchor='middle' dominantBaseline='central' fontSize='9' fill='currentColor'>{formatPilotiHeight(piloti.height)}</text>
      </g>;
    })}
  </svg>;
}


function ResilientPlanMiniature({pilotis, definition, mirrored}: {
  pilotis: Record<string, HousePiloti>;
  definition: ResilientDefinition;
  mirrored: boolean;
}) {
  const geometry = getResilientGeometry(definition);
  const frontSide = mirrored ? 'right' : 'left';
  const rectangles = [geometry.body, geometry.bathroom].map((rect) => orientResilientPlanPoint(rect, frontSide));
  const margin = 32;
  const left = Math.min(...rectangles.map((rect) => rect.x - rect.width / 2)) - margin;
  const right = Math.max(...rectangles.map((rect) => rect.x + rect.width / 2)) + margin;
  const top = Math.min(...rectangles.map((rect) => rect.z - rect.depth / 2)) - margin;
  const bottom = Math.max(...rectangles.map((rect) => rect.z + rect.depth / 2)) + margin;
  const door = geometry.panels.find((panel) => panel.kind === 'door');
  const doorCenter = door && orientResilientPlanPoint(getResilientPanelPoint(door, door.openingOffset), frontSide);
  const shortFaceDoor = door && isResilientShortFace(door.face);
  const doorWidth = shortFaceDoor ? 14 : door?.openingWidth ?? 0;
  const doorDepth = shortFaceDoor ? door.openingWidth : 14;
  const entranceDescription = door ? `, porta no lado ${getHouseSideLabel(getResilientPlanSide(door.face, frontSide)).toLowerCase()}` : '';

  return <svg role='img' aria-label={`Mini planta da Casa Resiliente com banheiro e apoios${entranceDescription}`}
    viewBox={`${left} ${top} ${right - left} ${bottom - top}`} className='w-full text-slate-700'>
    {rectangles.map((rect, index) => <rect key={index} x={rect.x - rect.width / 2} y={rect.z - rect.depth / 2}
      width={rect.width} height={rect.depth} fill={index === 0 ? 'white' : '#eff9fc'} stroke='currentColor' strokeWidth={3}/>)}
    {doorCenter ? <rect x={doorCenter.x - doorWidth / 2} y={doorCenter.z - doorDepth / 2} width={doorWidth}
      height={doorDepth} fill='#d4a574' stroke='#92400e' strokeWidth={2}/> : null}
    {geometry.supports.map((support) => {
      const piloti = pilotis[support.id];
      if (!piloti || piloti.height <= 0) return null;
      const {x, z} = support.id.startsWith('bathroom_') ? orientResilientPlanPoint(support, frontSide) : support;
      return <g key={support.id}>
        <circle cx={x} cy={z} r={23} fill={piloti.isMaster ? '#d4a574' : 'white'} stroke='currentColor' strokeWidth={2}/>
        <text x={x} y={z} textAnchor='middle' dominantBaseline='central' fontSize={18} fill='currentColor'>{formatPilotiHeight(piloti.height)}</text>
      </g>;
    })}
  </svg>;
}
