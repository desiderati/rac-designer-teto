import {useEffect, useMemo} from 'react';
import {BufferAttribute, BufferGeometry, DoubleSide, Shape, ShapeGeometry} from 'three';
import {
  getResilientRoofHeight,
  RESILIENT_WALL_HEIGHT,
  type ResilientDefinition,
  type ResilientGeometry,
  type ResilientPanel,
  type ResilientRect,
} from '@/shared/types/resilient-house.ts';
import {isResilientShortFace} from '@/shared/lib/resilient-plan.ts';
import {COLORS, HOUSE_3D_FINAL_SCALE, WALL_BASE_Y} from '../lib/constants.ts';

const FLOOR_COLOR = '#b79a80';
const DOOR_COLOR = '#826449';
const FLOOR_BEAM_WIDTH = 12;
const FRAME_COLOR = '#756f66';
const GLAZING_COLOR = '#a4d5e1';
const ROOF_COLOR = '#536970';
const BATHROOM_WALL = '#ddd5c7';
const MIN_PANEL_SIZE = 0.01;
const MAIN_WALL_THICKNESS = 4;
const PANEL_SEAM = 0.2;
const ROOF_THICKNESS_OFFSET = 2;

const rectFaces = ['front', 'rear', 'left', 'right'] as const;
const zoneKeys = ['body', 'bathroom'] as const;
type Zone = typeof zoneKeys[number];
type Point = [number, number, number];
type Face = ResilientPanel['face'];

function wallInset(definition: ResilientDefinition, zone: Zone, face: Face) {
  const moduleFace = {front: 'rear', rear: 'front', left: 'right', right: 'left'} as const;
  const sharedFace = zone === 'body' ? definition.bathroomDock : moduleFace[definition.bathroomDock];
  // Cada acabamento termina dentro do seu próprio volume, inclusive na emenda.
  return MAIN_WALL_THICKNESS / 2 + (face === sharedFace ? PANEL_SEAM : 0);
}

function insetFromFace(x: number, z: number, face: Face, inset: number): Point {
  switch (face) {
    case 'front': return [x + inset, 0, z];
    case 'rear': return [x - inset, 0, z];
    case 'left': return [x, 0, z + inset];
    case 'right': return [x, 0, z - inset];
  }
}

function SolidBox({position, size, color, name}: {
  position: Point;
  size: Point;
  color: string;
  name?: string;
}) {
  if (size.some((dimension) => dimension <= MIN_PANEL_SIZE)) return null;
  return (
    <mesh name={name} position={position} castShadow receiveShadow>
      <boxGeometry args={size}/>
      <meshStandardMaterial color={color} roughness={0.82}/>
    </mesh>
  );
}

function CladdingPanel({panel, rect, definition, wallColor}: {
  panel: ResilientPanel;
  rect: ResilientRect;
  definition: ResilientDefinition;
  wallColor: string;
}) {
  const half = panel.width / 2;
  const start = panel.openingOffset - panel.openingWidth / 2;
  const end = panel.openingOffset + panel.openingWidth / 2;
  const head = panel.sill + panel.openingHeight;
  const short = isResilientShortFace(panel.face);
  const rotation = short ? -Math.PI / 2 : 0;
  const position = insetFromFace(panel.x, panel.z, panel.face, wallInset(definition, panel.zone, panel.face));
  const touchesFront = !short && Math.abs(panel.x - half - (rect.x - rect.width / 2)) < MIN_PANEL_SIZE;
  const touchesRear = !short && Math.abs(panel.x + half - (rect.x + rect.width / 2)) < MIN_PANEL_SIZE;
  const trimFront = touchesFront ? MAIN_WALL_THICKNESS / 2 + wallInset(definition, panel.zone, 'front') : 0;
  const trimRear = touchesRear ? MAIN_WALL_THICKNESS / 2 + wallInset(definition, panel.zone, 'rear') : 0;
  const left = -half + PANEL_SEAM + trimFront;
  const right = half - PANEL_SEAM - trimRear;
  const slab = (low: number, high: number, base: number, top: number) =>
    <SolidBox
      position={[(low + high) / 2, (base + top) / 2, 0]}
      size={[high - low, top - base, MAIN_WALL_THICKNESS]}
      color={wallColor}
    />;

  return (
    <group name={panel.id} userData={{kind: panel.kind, zone: panel.zone}} position={position} rotation={[0, rotation, 0]}>
      {panel.openingWidth > 0 ? <>
        {slab(left, start, 0, RESILIENT_WALL_HEIGHT)}
        {slab(end, right, 0, RESILIENT_WALL_HEIGHT)}
        {slab(start, end, 0, panel.sill)}
        {slab(start, end, head, RESILIENT_WALL_HEIGHT)}
        {panel.kind === 'window' && <WindowMesh panel={panel}/>}
        {panel.kind === 'door' && <EntranceDoor panel={panel}/>}
        {panel.kind === 'passage' && panel.zone === 'bathroom' && <AccordionDoor panel={panel}/>}
      </> : slab(left, right, 0, RESILIENT_WALL_HEIGHT)}
    </group>
  );
}

function WindowMesh({panel}: {panel: ResilientPanel}) {
  const {openingWidth: width, openingHeight: height, openingOffset: x, sill} = panel;
  const center = sill + height / 2;
  const railWidth = 3;
  return (
    <group name={panel.id + '-frame'}>
      <mesh position={[x, center, 0]}>
        <boxGeometry args={[width, height, 0.7]}/>
        <meshStandardMaterial color={GLAZING_COLOR} transparent opacity={0.55} depthWrite={false} roughness={0.24}/>
      </mesh>
      {[-1, 1].map((sign) => <SolidBox key={'rail-' + sign} position={[x, center + sign * (height - railWidth) / 2, 0]} size={[width, railWidth, 5]} color={FRAME_COLOR}/>)}
      {[-1, 0, 1].map((sign) => <SolidBox key={'stile-' + sign} position={[x + sign * (width - railWidth) / 2, center, 0]} size={[railWidth, height - 2 * railWidth, 5]} color={FRAME_COLOR}/>)}
    </group>
  );
}

function EntranceDoor({panel}: {panel: ResilientPanel}) {
  const {openingWidth: width, openingHeight: height, openingOffset: x} = panel;
  const outward = panel.face === 'front' || panel.face === 'right' ? 1 : -1;
  return (
    <group name='resilient-entrance-door'>
      <SolidBox position={[x, height / 2, 0]} size={[width, height, 5]} color={FRAME_COLOR}/>
      <SolidBox position={[x, height / 2, outward]} size={[width - 8, height - 8, 4]} color={DOOR_COLOR}/>
      <SolidBox position={[x + width * 0.32, height * 0.54, 4 * outward]} size={[6, 2, 3]} color='#d4c7ae'/>
    </group>
  );
}

function AccordionDoor({panel}: {panel: ResilientPanel}) {
  const width = panel.openingWidth;
  const height = panel.openingHeight;
  const slatHeight = height - 4 - PANEL_SEAM;
  // Recolhida na lateral para que a ligação continue visível no modo interior.
  return (
    <group name='resilient-bathroom-accordion-door' position={[panel.openingOffset, 0, 0]}>
      <SolidBox position={[0, height - 2, 0]} size={[width, 4, 5]} color={FRAME_COLOR}/>
      {[0, 1, 2, 3].map((index) => (
        <SolidBox
          key={index}
          position={[width / 2 - 2 - index * 3, slatHeight / 2, index % 2 ? -1 : 1]}
          size={[3 - PANEL_SEAM, slatHeight, 4]}
          color={BATHROOM_WALL}
        />
      ))}
    </group>
  );
}

function FloorPlatform({rect, zone, definition}: {rect: ResilientRect; zone: Zone; definition: ResilientDefinition}) {
  const alongX = zone === 'body' || !isResilientShortFace(definition.bathroomDock);
  // As bordas do piso coincidem com as tangentes externas dos pilotis.
  const acrossBeamSpan = alongX ? rect.depth : rect.width;
  const outerBeamCenter = (acrossBeamSpan - FLOOR_BEAM_WIDTH) / 2;
  const rowPositions = zone === 'body'
    ? [-outerBeamCenter, 0, outerBeamCenter]
    : [-outerBeamCenter, outerBeamCenter];
  const floorPieces = zone === 'body' ? 5 : 1;
  const pieceWidth = rect.width / floorPieces;
  return (
    <group name={zone + '-floor'}>
      {Array.from({length: floorPieces}, (_, index) => (
        <SolidBox
          key={index}
          position={[rect.x - rect.width / 2 + pieceWidth * (index + 0.5), -5, rect.z]}
          size={[pieceWidth - 0.35, 10, rect.depth]}
          color={zone === 'body' ? FLOOR_COLOR : '#c3bbb0'}
        />
      ))}
      {rowPositions.map((row) => (
        <SolidBox
          key={row}
          position={[rect.x + (alongX ? 0 : row), -20, rect.z + (alongX ? row : 0)]}
          size={[alongX ? rect.width : FLOOR_BEAM_WIDTH, 20, alongX ? FLOOR_BEAM_WIDTH : rect.depth]}
          color={COLORS.piloti}
        />
      ))}
    </group>
  );
}

function RoofBand({definition, rect, zone}: {definition: ResilientDefinition; rect: ResilientRect; zone: Zone}) {
  return (
    <group name={zone + '-roof-bands'}>
      {rectFaces.map((face) => <RoofBandSide key={face} definition={definition} rect={rect} zone={zone} face={face}/>)}
    </group>
  );
}

function RoofBandSide({definition, rect, zone, face}: {
  definition: ResilientDefinition;
  rect: ResilientRect;
  zone: Zone;
  face: Face;
}) {
  const short = isResilientShortFace(face);
  const x = rect.x + (short ? (face === 'front' ? -1 : 1) * rect.width / 2 : 0);
  const z = rect.z + (!short ? (face === 'left' ? -1 : 1) * rect.depth / 2 : 0);
  const span = short ? rect.depth : rect.width;
  const position = insetFromFace(x, z, face, wallInset(definition, zone, face));
  const start = -span / 2 + (short ? 0 : MAIN_WALL_THICKNESS + PANEL_SEAM);
  const end = span / 2 - (short ? 0 : MAIN_WALL_THICKNESS + PANEL_SEAM);
  const roofAt = (distance: number) => getResilientRoofHeight(zone, x + (short ? 0 : distance), z + (short ? distance : 0), definition);
  const startHeight = roofAt(start);
  const endHeight = roofAt(end);
  const geometry = useMemo(() => {
    const outline = new Shape();
    outline.moveTo(start, RESILIENT_WALL_HEIGHT);
    outline.lineTo(end, RESILIENT_WALL_HEIGHT);
    outline.lineTo(end, endHeight);
    outline.lineTo(start, startHeight);
    outline.closePath();
    return new ShapeGeometry(outline);
  }, [end, endHeight, start, startHeight]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group name={zone + '-' + face + '-band'} position={position} rotation={[0, short ? -Math.PI / 2 : 0, 0]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={GLAZING_COLOR} side={DoubleSide} transparent opacity={0.56} depthWrite={false} roughness={0.38}/>
      </mesh>
      {[start + 1.5, 0, end - 1.5].map((distance) => {
        const height = roofAt(distance) - RESILIENT_WALL_HEIGHT;
        return <SolidBox key={distance} position={[distance, RESILIENT_WALL_HEIGHT + height / 2, 0]} size={[3, height, 4]} color={FRAME_COLOR}/>;
      })}
    </group>
  );
}

function roofSurface(rect: ResilientRect, definition: ResilientDefinition, zone: Zone) {
  const alongZ = zone === 'body' || isResilientShortFace(definition.bathroomDock);
  const run = (alongZ ? rect.depth : rect.width) / 2;
  const span = (alongZ ? rect.width : rect.depth) / 2;
  const heightAt = (along: number) => getResilientRoofHeight(zone,
    rect.x + (alongZ ? 0 : along), rect.z + (alongZ ? along : 0), definition,
  );
  const startIsHigher = heightAt(-run) >= heightAt(run);
  const waveSamples = zone === 'body' ? 320 : 64;
  const runSamples = 12;
  const beiral = zone === 'body' ? 10 : 15;
  const lateralOverhang = zone === 'body' ? 13 : 15;
  const vertices: number[] = [];
  const indices: number[] = [];
  const tileRows = zone === 'body' ? 8 : 2;
  const samples = Array.from({length: runSamples + 1}, (_, col) => {
    const along = (run * 2 + beiral * 2) * col / runSamples - run - beiral;
    const lap = (col < runSamples / 2) === startIsHigher ? 0.7 : 0;
    return {along, height: heightAt(along) + ROOF_THICKNESS_OFFSET + lap};
  });
  for (let row = 0; row <= waveSamples; row += 1) {
    const line = (span * 2 + lateralOverhang * 2) * row / waveSamples;
    const across = line - span - lateralOverhang;
    const wave = 1.5 * Math.cos(line * 2 * Math.PI / 14);
    const edge = row % (waveSamples / tileRows) === 0 ? 0.65 : 0;
    for (let col = 0; col <= runSamples; col += 1) {
      const {along, height} = samples[col];
      const x = rect.x + (alongZ ? across : along);
      const z = rect.z + (alongZ ? along : across);
      vertices.push(x, height + wave + edge, z);
      if (row < waveSamples && col < runSamples) {
        const index = row * (runSamples + 1) + col;
        const next = index + runSamples + 1;
        if (alongZ) indices.push(index, index + 1, next, next, index + 1, next + 1);
        else indices.push(index, next, index + 1, next, next + 1, index + 1);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function CorrugatedRoof({definition, rect, zone}: {definition: ResilientDefinition; rect: ResilientRect; zone: Zone}) {
  const geometry = useMemo(() => roofSurface(rect, definition, zone), [definition, rect, zone]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh name={zone + '-eco-roof'} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={ROOF_COLOR} side={DoubleSide} roughness={0.73} metalness={0.08}/>
    </mesh>
  );
}

function BathroomFixtures({fixtures}: {fixtures: ResilientGeometry['fixtures']}) {
  return (
    <group name='resilient-bathroom-fixtures'>
      {fixtures.map(({kind, x, z, width, depth}) => (
        <group key={kind} name={kind} position={[x, 0, z]}>
          {kind === 'toilet' ? <>
            <FixtureBowl position={[0, 38, 0]} size={[width, 18, depth]}/>
            <SolidBox position={[0, 16, 0]} size={[width * 0.6, 32, depth * 0.66]} color='#f5f4ef'/>
          </> : kind === 'sink' ? <>
            <FixtureBowl position={[0, 80, 0]} size={[width, 15, depth]}/>
            <SolidBox position={[0, 68, 0]} size={[7, 18, 8]} color='#b2babb'/>
          </> : <>
            <SolidBox position={[0, 2.5, 0]} size={[width, 5, depth]} color='#a6bcc4'/>
            <SolidBox position={[0, 5.2, 0]} size={[10, 0.45, 10]} color='#677785'/>
            <mesh position={[0, 191, 0]}>
              <cylinderGeometry args={[7, 7, 3, 16]}/>
              <meshStandardMaterial color='#b2babb' metalness={0.45}/>
            </mesh>
          </>}
        </group>
      ))}
    </group>
  );
}

function FixtureBowl({position, size}: {position: Point; size: Point}) {
  return (
    <group position={position}>
      <mesh scale={[size[0] / 2, size[1] / 2, size[2] / 2]}>
        <sphereGeometry args={[1, 14, 10]}/>
        <meshStandardMaterial color='#f5f4ef' roughness={0.38}/>
      </mesh>
      <mesh position={[0, size[1] / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[size[0] / 2, size[2] / 2, 1]}>
        <circleGeometry args={[0.67, 20]}/>
        <meshStandardMaterial color='#9ea7a8' roughness={0.62}/>
      </mesh>
    </group>
  );
}

export function ResilientHouseMeshes({definition, geometry, mirrored, wallColor, showInterior}: {
  definition: ResilientDefinition;
  geometry: ResilientGeometry;
  mirrored: boolean;
  wallColor: string;
  showInterior: boolean;
}) {
  return (
    <group name='resilient-house' position={[0, WALL_BASE_Y, 0]} rotation={[0, mirrored ? Math.PI : 0, 0]} scale={HOUSE_3D_FINAL_SCALE}>
      {zoneKeys.map((zone) => (
        <group key={zone} name={zone}>
          <FloorPlatform rect={geometry[zone]} zone={zone} definition={definition}/>
          {geometry.panels.filter((panel) => panel.zone === zone).map((panel) => (
            <CladdingPanel key={panel.id} panel={panel} rect={geometry[zone]} definition={definition} wallColor={zone === 'body' ? wallColor : BATHROOM_WALL}/>
          ))}
          {!showInterior && <>
            <RoofBand rect={geometry[zone]} zone={zone} definition={definition}/>
            <CorrugatedRoof rect={geometry[zone]} zone={zone} definition={definition}/>
          </>}
        </group>
      ))}
      <BathroomFixtures fixtures={geometry.fixtures}/>
    </group>
  );
}
