import {getHouseSideLabel, type HousePiloti, type HouseState} from '@/shared/types/house.ts';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {
  DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';
import {getResilientPanelPoint, getResilientPlanSide, isResilientShortFace, orientResilientPlanPoint} from '@/shared/lib/resilient-plan.ts';
import {formatPilotiHeight, getAllPilotiIds} from '@/shared/types/piloti.ts';
import {calculateRenderedDoorGeometryForTopMarker, calculateTopDoorPlacement, offsetTopDoorMarkerFromPilotis, resolveTopDoorMarkerSide} from '@/shared/lib/house-door-geometry.ts';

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
  const supports = getAllPilotiIds().flatMap((id) => {
    const piloti = pilotis[id];
    if (!piloti || piloti.height <= 0) return [];
    const [, column, row] = id.split('_').map(Number);
    return [{id, piloti, x: 30 + column * (220 / 3), y: 26 + row * 59, radius: 12.5}];
  });
  const vertical = doorMarkerSide === 'left' || doorMarkerSide === 'right';
  const markerWidth = (vertical ? 14 : doorGeometry.doorWidth) + 1;
  const markerHeight = (vertical ? doorGeometry.doorWidth : 14) + 1;
  const marker = doorMarkerSide && offsetTopDoorMarkerFromPilotis({
    x: 12 + bodyWidth / 2 + (door.targetLeft ?? 0),
    y: 12 + bodyHeight / 2 + (door.targetTop ?? 0),
    width: markerWidth, height: markerHeight, direction: doorMarkerSide, edgeStroke: 1,
  }, supports);
  const left = marker ? Math.min(0, marker.x - markerWidth / 2 - 1) : 0;
  const right = marker ? Math.max(280, marker.x + markerWidth / 2 + 1) : 280;
  const top = marker ? Math.min(0, marker.y - markerHeight / 2 - 1) : 0;
  const bottom = marker ? Math.max(170, marker.y + markerHeight / 2 + 1) : 170;

  return <svg role='img' aria-label={`Mini planta da casa, sem identificadores de pilotis${doorDescription}`}
    viewBox={`${left} ${top} ${right - left} ${bottom - top}`} className='w-full text-slate-700'>
    <rect x='12' y='12' width='256' height='146' fill='white' stroke='currentColor'/>
    {marker ? <g transform={`translate(${marker.x}, ${marker.y}) rotate(${vertical ? 90 : 0})`}>
      <rect x={-doorGeometry.doorWidth / 2} y='-7' width={doorGeometry.doorWidth} height='14' fill='#d4a574' stroke='#92400e'/>
      <text textAnchor='middle' dominantBaseline='central' fontSize='9' fill='currentColor'>Porta</text>
    </g> : null}
    {supports.map(({id, piloti, x, y}) => <g key={id}>
      <circle cx={x} cy={y} r='12' fill={piloti.isMaster ? '#d4a574' : 'white'} stroke='currentColor'/>
      <text x={x} y={y} textAnchor='middle' dominantBaseline='central' fontSize='9' fill='currentColor'>{formatPilotiHeight(piloti.height)}</text>
    </g>)}
  </svg>;
}


function ResilientPlanMiniature({pilotis, definition, mirrored}: {
  pilotis: Record<string, HousePiloti>;
  definition: ResilientDefinition;
  mirrored: boolean;
}) {
  const geometry = getResilientGeometry(definition);
  const frontSide = mirrored ? 'right' : 'left';
  const body = orientResilientPlanPoint(geometry.body, frontSide);
  const bathroom = orientResilientPlanPoint(geometry.bathroom, frontSide);
  const rectangles = [body, bathroom];
  const margin = 32;
  const circleRadius = 23;
  const circleStroke = 2;
  const outlineStroke = 3;
  const paintedRadius = circleRadius + circleStroke / 2;
  const inset = paintedRadius + outlineStroke / 2;
  const left = Math.min(...rectangles.map((rect) => rect.x - rect.width / 2)) - margin;
  const right = Math.max(...rectangles.map((rect) => rect.x + rect.width / 2)) + margin;
  const top = Math.min(...rectangles.map((rect) => rect.z - rect.depth / 2)) - margin;
  const bottom = Math.max(...rectangles.map((rect) => rect.z + rect.depth / 2)) + margin;
  const door = geometry.panels.find((panel) => panel.kind === 'door');
  const doorCenter = door && orientResilientPlanPoint(getResilientPanelPoint(door, door.openingOffset), frontSide);
  const shortFaceDoor = door && isResilientShortFace(door.face);
  const doorWidth = shortFaceDoor ? 14 : door?.openingWidth ?? 0;
  const doorDepth = shortFaceDoor ? door.openingWidth : 14;
  const doorSide = door && getResilientPlanSide(door.face, frontSide);
  const entranceDescription = doorSide ? `, porta no lado ${getHouseSideLabel(doorSide).toLowerCase()}` : '';
  const supports = geometry.supports.flatMap((support) => {
    const piloti = pilotis[support.id];
    if (!piloti || piloti.height <= 0) return [];
    const isBathroom = support.id.startsWith('bathroom_');
    const footprint = isBathroom ? bathroom : body;
    const {x, z} = isBathroom ? orientResilientPlanPoint(support, frontSide) : support;
    const halfWidth = footprint.width / 2 - inset;
    const halfDepth = footprint.depth / 2 - inset;
    return [{
      id: support.id, piloti, radius: paintedRadius,
      x: Math.max(footprint.x - halfWidth, Math.min(x, footprint.x + halfWidth)),
      y: Math.max(footprint.z - halfDepth, Math.min(z, footprint.z + halfDepth)),
    }];
  });
  const marker = doorCenter && doorSide && offsetTopDoorMarkerFromPilotis({
    x: doorCenter.x, y: doorCenter.z, width: doorWidth + 2, height: doorDepth + 2, direction: doorSide, edgeStroke: 2,
  }, supports);

  return <svg role='img' aria-label={`Mini planta da Casa Resiliente com banheiro e apoios${entranceDescription}`}
    viewBox={`${left} ${top} ${right - left} ${bottom - top}`} className='w-full text-slate-700'>
    {rectangles.map((rect, index) => <rect key={index} x={rect.x - rect.width / 2} y={rect.z - rect.depth / 2}
      width={rect.width} height={rect.depth} fill={index === 0 ? 'white' : HOUSE_2D_STYLE.bathroomPlanBackgroundColor}
      stroke='currentColor' strokeWidth={outlineStroke}/>)}
    {marker ? <rect x={marker.x - doorWidth / 2} y={marker.y - doorDepth / 2} width={doorWidth}
      height={doorDepth} fill='#d4a574' stroke='#92400e' strokeWidth={2}/> : null}
    {supports.map(({id, piloti, x, y}) => <g key={id}>
      <circle cx={x} cy={y} r={circleRadius} fill={piloti.isMaster ? '#d4a574' : 'white'} stroke='currentColor' strokeWidth={circleStroke}/>
      <text x={x} y={y} textAnchor='middle' dominantBaseline='central' fontSize={18} fill='currentColor'>{formatPilotiHeight(piloti.height)}</text>
    </g>)}
  </svg>;
}
