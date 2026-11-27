import {useContext} from 'react';
import {EditorPortsContext} from '@/bootstrap/editor-bootstrap.ts';
import {getHouseSideLabel, type HousePiloti, type HouseState} from '@/shared/types/house.ts';
import {APP_SETTINGS_DEFAULTS, HOUSE_2D_STYLE, PILOTI_MASTER_STYLE} from '@/shared/config.ts';
import {
  DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';
import {getBathroomPilotiPlanLabelAbove, getResilientBathroomPlanLabels, getResilientPanelPoint, getResilientPlanSide, isResilientShortFace, orientResilientPlanPoint} from '@/shared/lib/resilient-plan.ts';
import {formatNivel, formatPilotiHeight, getAllPilotiIds, getPilotiName} from '@/shared/types/piloti.ts';
import {calculateRenderedDoorGeometryForTopMarker, calculateTopDoorPlacement, offsetTopDoorMarkerFromPilotis, resolveTopDoorMarkerSide} from '@/shared/lib/house-door-geometry.ts';
import {getPlanPilotiCenter, getPlanPilotiNameBackgroundColor, getPlanPilotiNameLabelPosition, getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '@/components/rac-editor/@canvas/lib/piloti-plan-label.ts';

/** Esquema de consulta da configuração salva. */
export function HousePlanMiniature({pilotis, house}: {
  pilotis: Record<string, HousePiloti>;
  house?: Pick<HouseState, 'houseType' | 'sideMappings' | 'preAssignedSides' | 'houseDefinition'>;
}) {
  const ports = useContext(EditorPortsContext);
  const showPilotiIds = ports?.settingsPort.getSettings().showPilotiLabelsOnTopView ?? APP_SETTINGS_DEFAULTS.showPilotiLabelsOnTopView;
  if (house?.houseType === 'resiliente18') {
    return <ResilientPlanMiniature
      pilotis={pilotis}
      definition={house.houseDefinition ?? DEFAULT_RESILIENT_DEFINITION}
      mirrored={house.sideMappings.right === 'front' || house.preAssignedSides.front === 'right'}
      showPilotiIds={showPilotiIds}
    />;
  }

  const bodyWidth = 256, bodyHeight = 146;
  const circleRadius = 12 * PLAN_PILOTI_RADIUS_FACTOR;
  const bounds = {left: 12, top: 12, width: bodyWidth, height: bodyHeight};
  const doorMarkerSide = house ? resolveTopDoorMarkerSide(house) : null;
  const doorGeometry = calculateRenderedDoorGeometryForTopMarker({doorMarkerSide, bodyWidth, bodyHeight});
  const door = calculateTopDoorPlacement({doorMarkerSide, ...doorGeometry, bodyWidth, bodyHeight});
  const doorDescription = doorMarkerSide ? `, porta no lado ${getHouseSideLabel(doorMarkerSide).toLowerCase()}` : '';
  const supports = getAllPilotiIds().flatMap((id) => {
    const piloti = pilotis[id];
    if (!piloti || piloti.height <= 0) return [];
    const [, column, row] = id.split('_').map(Number);
    const center = {x: 30 + column * (220 / 3), y: 12 + row * bodyHeight / 2};
    return [{id, piloti, ...getPlanPilotiCenter(center, circleRadius, bounds, id, 1, 1), radius: circleRadius + .5}];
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

  return <svg role='img' aria-label={`Mini planta da casa${doorDescription}`}
    viewBox={`${left} ${top} ${right - left} ${bottom - top}`} className='w-full text-slate-700'>
    <rect x='12' y='12' width='256' height='146' fill='white' stroke='currentColor'/>
    {marker ? <g transform={`translate(${marker.x}, ${marker.y}) rotate(${vertical ? 90 : 0})`}>
      <rect x={-doorGeometry.doorWidth / 2} y='-7' width={doorGeometry.doorWidth} height='14' fill='#d4a574' stroke='#92400e'/>
      <text textAnchor='middle' dominantBaseline='central' fontSize='9' fill='currentColor'>Porta</text>
    </g> : null}
    {supports.map(({id, piloti, x, y}) => <MiniaturePiloti key={id} id={id} piloti={piloti} x={x} y={y}
      name={showPilotiIds ? getPilotiName(id) : undefined} radius={circleRadius} strokeWidth={1}/>)}
  </svg>;
}


function ResilientPlanMiniature({pilotis, definition, mirrored, showPilotiIds}: {
  pilotis: Record<string, HousePiloti>;
  definition: ResilientDefinition;
  mirrored: boolean;
  showPilotiIds: boolean;
}) {
  const geometry = getResilientGeometry(definition);
  const frontSide = mirrored ? 'right' : 'left';
  const body = orientResilientPlanPoint(geometry.body, frontSide);
  const bathroom = orientResilientPlanPoint(geometry.bathroom, frontSide);
  const bathroomLabels = getResilientBathroomPlanLabels(definition, frontSide);
  const rectangles = [body, bathroom];
  const margin = 32;
  const circleRadius = 23 * PLAN_PILOTI_RADIUS_FACTOR;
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
    {supports.map(({id, piloti, x, y}) => <MiniaturePiloti key={id} id={id} piloti={piloti} x={x} y={y}
      name={showPilotiIds ? getPilotiName(id, bathroomLabels) : undefined} radius={circleRadius} strokeWidth={circleStroke}
      labelAbove={bathroom.depth > bathroom.width && bathroomLabels.has(id)
        ? getBathroomPilotiPlanLabelAbove(bathroomLabels.get(id)) : undefined}/>)}
  </svg>;
}

function MiniaturePiloti({id, piloti, x, y, radius, strokeWidth, name, labelAbove}: {
  id: string; piloti: HousePiloti; x: number; y: number; radius: number; strokeWidth: number;
  name?: string; labelAbove?: boolean;
}) {
  const {sizeOffsetY, levelOffsetY, sizeFontSize, levelFontSize} = getPlanPilotiValueLayout(radius);
  const nameFontSize = radius * .65;
  const nameWidth = name ? nameFontSize * .69 * name.length + strokeWidth * 2 : 0;
  const nameHeight = nameFontSize * 1.2;
  const direction = id.startsWith('piloti_3_') || name === 'BA2' || name === 'BA4' ? -1 : 1;
  const label = labelAbove === undefined
    ? {left: x + direction * (radius + nameWidth / 2 + strokeWidth * 2), top: y + direction * radius * .45}
    : getPlanPilotiNameLabelPosition({centerX: x, centerY: y, radius, nameHeight, labelAbove});
  return <g textAnchor='middle' dominantBaseline='central' fill='currentColor'>
    <circle cx={x} cy={y} r={radius} fill={piloti.isMaster ? PILOTI_MASTER_STYLE.fillColor : 'white'}
      stroke='currentColor' strokeWidth={strokeWidth}/>
    <text x={x} y={y + sizeOffsetY} fontSize={sizeFontSize}>{formatPilotiHeight(piloti.height)}</text>
    <text x={x} y={y + levelOffsetY} fontSize={levelFontSize} fontWeight='bold' fill={PILOTI_MASTER_STYLE.strokeColor}>
      {formatNivel(piloti.nivel)}
    </text>
    {name && <>
      <rect x={label.left - nameWidth / 2} y={label.top - nameHeight / 2} width={nameWidth} height={nameHeight}
        fill={getPlanPilotiNameBackgroundColor(id)}/>
      <text x={label.left} y={label.top} fontSize={nameFontSize} fontWeight='bold'>{name}</text>
    </>}
  </g>;
}
