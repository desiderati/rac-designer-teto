import {useEffect, useId, useRef, useState} from 'react';
import type {CSSProperties, ReactNode} from 'react';
import {RotateCw} from 'lucide-react';
import {
  DEFAULT_RESILIENT_DOOR_PANEL, getEffectiveResilientRoofSlope, getResilientBathroomDocks,
  getResilientGeometry, getResilientLayoutPanels, isResilientShortFace, RESILIENT_WALL_HEIGHT,
  type ResilientFace, type ResilientLayoutDefinition,
} from '@/shared/types/resilient-house.ts';
import type {ResilientSelectorStep} from './ResilientHouseSetup.tsx';
import {getResilientRoofEdges} from './resilient-roof-visibility.ts';
import {getResilientCanvasTopFace, getResilientSightDirection, projectResilientOblique, type SpacePoint} from './resilient-selector-perspective.ts';

type Point = readonly [x: number, y: number];

export interface ResilientSelectorTarget {
  id: string;
  kind: 'panel' | 'adjustment' | 'dock';
  face: ResilientFace;
  from: number;
  to: number;
  label: string;
  selected: boolean;
  reason: string | null;
  choose: () => void;
}

interface ResilientSelectorDrawingProps {
  id: string;
  step: ResilientSelectorStep;
  view: number;
  setView: (nextView: number) => void;
  definition: ResilientLayoutDefinition;
  targets: ResilientSelectorTarget[];
  instruction: string;
  conflict: string;
  clearConflict: () => void;
  slopeLocked: boolean;
  flipSlope: () => void;
  stairDepth?: number;
}

const FACES = ['front', 'rear', 'left', 'right'] as const;
const VIEWS = ['right', 'rear', 'left', 'front'] as const;
const NORMALS: Record<ResilientFace, Point> = {front: [-1, 0], rear: [1, 0], left: [0, -1], right: [0, 1]};
const PANEL_HEIGHT = 152;
const COMPASS_HELP = 'A seta indica o lado da casa voltado para o topo do canvas.';
const ROTATE_HELP = 'Gire a vista para a direita e veja os outros lados da casa.';
const ROOF_PREVIEW_COLOR = '#496D7F';
const ROOF_LOW_FACE_PREVIEW_COLOR = '#B6D7EC';

const coord = (points: readonly Point[]) => points.map(([x, y]) => x + ',' + y).join(' ');
const overlaps = (from: number, to: number, otherFrom: number, otherTo: number) => from < otherTo && to > otherFrom;

function extent(points: readonly Point[]) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys)};
}

function targetPosition(points: readonly Point[], width: number, height: number): CSSProperties {
  const {minX, maxX, minY, maxY} = extent(points);
  const targetWidth = Math.max(1, maxX - minX);
  const targetHeight = Math.max(1, maxY - minY);
  const polygon = points.map(([x, y]) => (x - minX) / targetWidth * 100 + '% ' + (y - minY) / targetHeight * 100 + '%');
  return {
    left: minX / width * 100 + '%', top: minY / height * 100 + '%',
    width: targetWidth / width * 100 + '%', height: targetHeight / height * 100 + '%',
    clipPath: 'polygon(' + polygon.join(',') + ')',
  };
}

function convexHull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function chain(ordered: readonly Point[]) {
    const edge: Point[] = [];
    for (const next of ordered) {
      while (edge.length >= 2 && cross(edge[edge.length - 2], edge[edge.length - 1], next) <= 0) edge.pop();
      edge.push(next);
    }
    return edge.slice(0, -1);
  }
  return [...chain(sorted), ...chain(sorted.reverse())];
}

function useDrawingSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 860, height: 420});
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const {width, height} = element.getBoundingClientRect();
      if (width && height) setSize(previous => previous.width === width && previous.height === height ? previous : {width, height});
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return {ref, ...size};
}

export function ResilientSelectorDrawing({
  id, step, view, setView, definition, targets, instruction, conflict, clearConflict, slopeLocked, flipSlope, stairDepth = 100,
}: ResilientSelectorDrawingProps) {
  const {ref, width, height} = useDrawingSize();
  const helpId = useId();
  const rotateHelpId = useId();
  const [preview, setPreview] = useState<{id: string; source: 'pointer' | 'keyboard'}>();
  const [compassHelp, setCompassHelp] = useState(false);
  const [rotateHovered, setRotateHovered] = useState(false);
  const [rotateFocused, setRotateFocused] = useState(false);
  const active = targets.find(target => target.id === preview?.id);
  const viewingFace = VIEWS[view];
  const compassPreview = useRef(false);
  const angle = view * Math.PI / 2;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const geometry = getResilientGeometry(definition);
  const {body, bathroom} = geometry;
  const halfX = body.width / 2;
  const halfZ = body.depth / 2;
  const chosenDock = getResilientBathroomDocks(definition.adjustments).find(dock =>
    dock.face === definition.bathroomDock && dock.slot === definition.bathroomSlot);
  const panelSlots = getResilientLayoutPanels(definition);
  const panelById = new Map(geometry.panels.map(panel => [panel.id, panel]));
  const showRoof = step === 'slope' || step === 'review';
  const slope = getEffectiveResilientRoofSlope(definition);

  function world(face: ResilientFace, along: number, offset = 0, elevation = 0): SpacePoint {
    const [nx, nz] = NORMALS[face];
    return isResilientShortFace(face)
      ? [nx * (halfX + offset), along, elevation]
      : [along, nz * (halfZ + offset), elevation];
  }

  const oblique = (point: SpacePoint) => projectResilientOblique(point, sin, cos);

  const farSide = (face: ResilientFace) => oblique(world(face, 0, 1))[1] < oblique(world(face, 0))[1];
  const depth = (face: ResilientFace) => NORMALS[face][0] * sin + NORMALS[face][1] * cos;
  const orderedFaces = [...FACES].sort((a, b) => depth(a) - depth(b));
  const topFace = getResilientCanvasTopFace(view);
  const [compassX, compassY] = oblique(world(topFace, 0, 1));
  const compassAngle = Math.atan2(compassX, -compassY);
  const compassLabel = 'Topo do canvas na diagonal superior ' + (compassAngle < 0 ? 'esquerda' : 'direita');
  const bounds = [
    [-halfX - 160, -halfZ - 138, 0], [-halfX - 160, halfZ + 138, 0],
    [halfX + 160, -halfZ - 138, 0], [halfX + 160, halfZ + 138, 0],
    [-halfX - 75, -halfZ - 85, 160], [-halfX - 75, halfZ + 85, 160],
    [halfX + 75, -halfZ - 85, 160], [halfX + 75, halfZ + 85, 160],
    [-halfX, -halfZ, 340], [-halfX, halfZ, 340], [halfX, -halfZ, 340], [halfX, halfZ, 340],
    [-halfX - 122, -halfZ, 311], [-halfX - 122, halfZ, 311], [halfX + 122, -halfZ, 311], [halfX + 122, halfZ, 311],
  ] satisfies SpacePoint[];
  const {minX, minY, maxX, maxY} = extent(bounds.map(oblique));
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = Math.min((width - 12) / spanX, (height - 14) / spanY);
  const originX = (width - scale * spanX) / 2;
  const originY = (height - scale * spanY) / 2;
  function project(point: SpacePoint): Point {
    const [x, y] = oblique(point);
    return [originX + (x - minX) * scale, originY + (y - minY) * scale];
  }

  const spread = (face: ResilientFace) => face === viewingFace ? 62 : 48;
  function wall(face: ResilientFace, from: number, to: number, bottom = 0, top = PANEL_HEIGHT) {
    return [world(face, from, spread(face), bottom), world(face, to, spread(face), bottom),
      world(face, to, spread(face), top), world(face, from, spread(face), top)].map(project);
  }
  const doorSlot = panelSlots.find(panel => panel.id === (definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL));
  const doorPanel = doorSlot && panelById.get(doorSlot.id);
  const entryFootprint = doorSlot && doorPanel?.kind === 'door' && !farSide(doorSlot.face) ? [
    world(doorSlot.face, doorSlot.along + doorPanel.openingOffset - doorPanel.openingWidth / 2, spread(doorSlot.face)),
    world(doorSlot.face, doorSlot.along + doorPanel.openingOffset + doorPanel.openingWidth / 2, spread(doorSlot.face)),
    world(doorSlot.face, doorSlot.along + doorPanel.openingOffset + doorPanel.openingWidth / 2, spread(doorSlot.face) + stairDepth),
    world(doorSlot.face, doorSlot.along + doorPanel.openingOffset - doorPanel.openingWidth / 2, spread(doorSlot.face) + stairDepth),
  ].map(project) : null;

  function renderPanels(face: ResilientFace): ReactNode {
    return panelSlots.filter(panel => panel.face === face).map(slot => {
      const from = slot.along - slot.width / 2;
      const to = slot.along + slot.width / 2;
      const target = targets.find(candidate => candidate.face === face && candidate.from === from
        && candidate.to === to && candidate.kind !== 'dock');
      const panel = panelById.get(slot.id);
      const enclosed = chosenDock?.face === face && overlaps(from, to, chosenDock.from, chosenDock.to);
      const selected = (step === 'door' && panel?.kind === 'door') || (step === 'windows' && panel?.kind === 'window')
        || (step === 'adjustment' && slot.index === 0) || (step === 'bathroom' && enclosed);
      const highlighted = active && target?.id === active.id;
      const panelTone = highlighted && active.reason ? 'error' : selected ? 'selected' : 'neutral';
      const openingHeight = (panel?.openingHeight ?? 0) * PANEL_HEIGHT / RESILIENT_WALL_HEIGHT;
      const openingBottom = (panel?.sill ?? 0) * PANEL_HEIGHT / RESILIENT_WALL_HEIGHT;
      const openingLeft = slot.along + (panel?.openingOffset ?? 0) - (panel?.openingWidth ?? 0) / 2;
      const openingRight = openingLeft + (panel?.openingWidth ?? 0);
      const parts = panel?.kind === 'passage'
        ? [
          {from: from + 4, to: openingLeft, bottom: 0},
          {from: openingRight, to: to - 4, bottom: 0},
          {from: Math.max(from + 4, openingLeft), to: Math.min(to - 4, openingRight), bottom: openingHeight},
        ]
        : [{from: from + 4, to: to - 4, bottom: 0}];
      const previewDock = active?.kind === 'dock' && active.face === face && !active.selected
        && overlaps(from, to, active.from, active.to) ? active : undefined;
      const showPreview = previewDock || (highlighted && !target?.selected);
      const previewFrom = Math.max(from + 7, previewDock?.from ?? from);
      const previewTo = Math.min(to - 7, previewDock?.to ?? to);
      return (
        <g key={slot.id} data-panel-tone={panelTone} data-panel-kind={panel?.kind}>
          {parts.filter(part => part.to > part.from).map(part =>
            <polygon key={String(part.from) + ':' + part.bottom} className='resilient-drawing__panel'
              points={coord(wall(face, part.from, part.to, part.bottom))}/>)}
          {panel && (panel.kind === 'door' || panel.kind === 'window') && (
            <polygon className='resilient-drawing__opening'
              points={coord(wall(face, openingLeft, openingRight, openingBottom, openingBottom + openingHeight))}/>
          )}
          {(panel?.kind === 'closed' || slot.index === 0) && (
            <polyline className='resilient-drawing__seam'
              points={coord([world(face, slot.along, spread(face), 10), world(face, slot.along, spread(face), 145)].map(project))}/>
          )}
          {showPreview && previewTo > previewFrom && (
            <polygon className='resilient-drawing__candidate' data-conflict={Boolean(active?.reason)}
              points={coord(wall(face, previewFrom, previewTo, 5, 147))}/>
          )}
        </g>
      );
    });
  }

  function bathroomIndicator() {
    if (!chosenDock || (showRoof && farSide(chosenDock.face))) return null;
    const {face, from, to} = chosenDock;
    const above = farSide(face);
    const outset = spread(face) + (above ? 0 : 16);
    const elevation = above ? PANEL_HEIGHT : -8;
    let [start, end] = [project(world(face, from, outset, elevation)), project(world(face, to, outset, elevation))];
    if (start[0] > end[0]) [start, end] = [end, start];
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const offset = above ? 5 : 0;
    const x = (start[0] + end[0]) / 2 + offset * Math.sin(angle);
    const y = (start[1] + end[1]) / 2 - offset * Math.cos(angle);
    return (
      <g className='resilient-drawing__bathroom-marker' data-selected={step === 'bathroom'}
        transform={'translate(' + x + ',' + y + ') rotate(' + (angle * 180 / Math.PI) + ')'}>
        <line x1={-length / 2} x2={length / 2}/>
        <text y={above ? -9 : 12} textAnchor='middle'>Banheiro</text>
      </g>
    );
  }

  function roofCorners(rect: typeof body, base: number): SpacePoint[] {
    const min = rect.z - rect.depth / 2;
    const max = rect.z + rect.depth / 2;
    const footprint = [[rect.x - rect.width / 2, min], [rect.x + rect.width / 2, min],
      [rect.x + rect.width / 2, max], [rect.x - rect.width / 2, max]] as const;
    const high = slope === 'left' ? max : min;
    return [
      ...footprint.map(([x, z]): SpacePoint => [x, z, base]),
      ...footprint.map(([x, z]): SpacePoint => [x, z, base + 24 + (z === high ? 40 * rect.depth / 300 : 0)]),
    ];
  }

  const roofs = showRoof ? [
    {id: 'house', x: body.x, corners: roofCorners(body, 276)},
    ...(slopeLocked ? [] : [{id: 'bathroom', x: bathroom.x, corners: roofCorners(bathroom, 254)}]),
  ].map(roof => ({...roof, silhouette: convexHull(roof.corners.map(project))})) : [];
  const silhouettes = roofs.map(roof => roof.silhouette);
  const roofOffset = roofs.length ? Math.max(0, Math.min(22, width * .045, width - extent(silhouettes.flat()).maxX - 6)) : 0;
  const lowSide = slope === 'left' ? 0 : 2;
  function renderRoofs() {
    if (roofs.length === 0) return null;
    const sight = getResilientSightDirection(sin, cos);
    // Os volumes ficam em lados distintos da parede curta. Desenhar o mais próximo por último cobre os traços do fundo.
    const roofLayers = [...roofs].sort((a, b) => (a.x - b.x) * sight[0]);
    return (
      <g transform={'translate(' + roofOffset + ',0)'} data-roof-slope={slope}>
        {roofLayers.map(({id, corners, silhouette}) => {
          const lowFace = [corners[lowSide], corners[lowSide + 1], corners[lowSide + 5], corners[lowSide + 4]];
          const edges = getResilientRoofEdges(corners, sight).sort((a, b) => Number(b.hidden) - Number(a.hidden));
          return (
            <g key={id} data-roof={id}>
              <polygon className='resilient-drawing__roof-mask' points={coord(silhouette)} fill={ROOF_PREVIEW_COLOR}/>
              <polygon className='resilient-drawing__roof-low-face' points={coord(lowFace.map(project))} fill={ROOF_LOW_FACE_PREVIEW_COLOR}/>
              {edges.map(({from, to, hidden}, index) => (
                <polyline key={index} className='resilient-drawing__roof-edge' data-hidden={hidden}
                  points={coord([project(from), project(to)])}/>
              ))}
            </g>
          );
        })}
      </g>
    );
  }

  function footprintForTarget(target: ResilientSelectorTarget) {
    if (target.kind !== 'dock') return wall(target.face, target.from + 4, target.to - 4);
    const positions = targets.filter(candidate => candidate.face === target.face);
    const index = positions.indexOf(target);
    const before = positions[index - 1];
    const after = positions[index + 1];
    const center = (target.from + target.to) / 2;
    const extent = isResilientShortFace(target.face) ? halfZ : halfX;
    const from = before ? (center + (before.from + before.to) / 2) / 2 : -extent;
    const to = after ? (center + (after.from + after.to) / 2) / 2 : extent;
    return wall(target.face, from, to);
  }

  function previewWithPointer(targetId: string) {
    if (preview?.source === 'pointer' && preview.id === targetId) return;
    setPreview({id: targetId, source: 'pointer'});
    clearConflict();
  }

  const conflictText = conflict || active?.reason;
  const hasConflict = Boolean(conflictText);
  const showRotateHelp = !hasConflict && (rotateHovered || rotateFocused);
  const showCompassHelp = !hasConflict && !showRotateHelp && compassHelp;
  const compassStyle = {rotate: compassAngle + 'rad'};
  const floor: SpacePoint[] = [[-halfX, -halfZ, 0], [halfX, -halfZ, 0], [halfX, halfZ, 0], [-halfX, halfZ, 0]];
  return (
    <div ref={ref} id={id} className='resilient-drawing' data-perspective={viewingFace} data-selector-step={step}>
      <svg aria-hidden='true' className='resilient-drawing__svg' viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio='none'>
        <polygon className='resilient-drawing__floor' points={coord(floor.map(project))}/>
        {[-183, -61, 61, 183].map(x => (
          <polyline key={x} className='resilient-drawing__seam' points={coord([project([x, -halfZ, 0]), project([x, halfZ, 0])])}/>
        ))}
        {entryFootprint && <polygon className='resilient-drawing__entry' data-selected={step === 'door'} points={coord(entryFootprint)}/>}
        {orderedFaces.map(face => <g key={face} data-facing={!farSide(face)}>{renderPanels(face)}</g>)}
        {bathroomIndicator()}
        {renderRoofs()}
      </svg>
      {targets.length > 0 && (
        <div className='resilient-drawing__targets' role='group' aria-label={step === 'bathroom' ? 'Posições do banheiro no desenho' : 'Painéis da casa em perspectiva'}>
          {targets.map(target => (
            <button key={target.id} type='button' className='resilient-drawing__target'
              style={{...targetPosition(footprintForTarget(target), width, height), zIndex: orderedFaces.indexOf(target.face)}}
              aria-label={target.label + (target.reason ? ' · ' + target.reason : '')}
              aria-pressed={target.selected} aria-disabled={Boolean(target.reason)}
              onPointerEnter={event => {
                if (event.pointerType !== 'touch' && preview?.source !== 'keyboard') previewWithPointer(target.id);
              }}
              onPointerMove={event => {
                if (event.pointerType !== 'touch') previewWithPointer(target.id);
              }}
              onPointerLeave={() => {
                if (preview?.source === 'pointer' && preview.id === target.id) setPreview(undefined);
              }}
              onFocus={event => {
                if (event.currentTarget.matches(':focus-visible')) {
                  setPreview({id: target.id, source: 'keyboard'});
                  clearConflict();
                }
              }}
              onBlur={() => {
                if (preview?.source === 'keyboard' && preview.id === target.id) setPreview(undefined);
              }}
              onClick={target.choose}/>
          ))}
        </div>
      )}
      {step === 'slope' && silhouettes.length > 0 && (
        <button type='button' className='resilient-drawing__target resilient-drawing__roof-target'
          style={targetPosition(silhouettes[0].map(([x, y]) => [x + roofOffset, y]), width, height)}
          aria-label={slopeLocked ? instruction : 'Inverter caimento · Direção atual: ' + (slope === 'left' ? 'lateral esquerda' : 'lateral direita')}
          disabled={slopeLocked} onClick={flipSlope}/>
      )}
      <div className='resilient-drawing__feedback' data-conflict={hasConflict}>
        <p className='resilient-drawing__instruction' hidden={hasConflict || showCompassHelp || showRotateHelp}>{instruction}</p>
        <p className='resilient-drawing__conflict' aria-hidden='true' hidden={!hasConflict}>{conflictText}</p>
        <p className='resilient-drawing__help' id={helpId} hidden={!showCompassHelp}>{COMPASS_HELP}</p>
        <p className='resilient-drawing__help' id={rotateHelpId} hidden={!showRotateHelp}>{ROTATE_HELP}</p>
      </div>
      <span role='status' className='sr-only'>{conflict}</span>
      <button type='button' className='resilient-drawing__tool resilient-drawing__compass'
        aria-label={compassLabel} aria-expanded={showCompassHelp} aria-controls={helpId}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') {
            compassPreview.current = true;
            setCompassHelp(true);
          }
        }}
        onPointerLeave={() => {
          if (compassPreview.current) {
            compassPreview.current = false;
            setCompassHelp(false);
          }
        }}
        onBlur={() => setCompassHelp(false)}
        onKeyDown={event => {
          if (event.key === 'Escape' && compassHelp) {
            event.stopPropagation();
            setCompassHelp(false);
          }
        }}
        onClick={() => setCompassHelp(open => compassPreview.current || !open)}>
        <span className='resilient-drawing__needle' style={compassStyle} aria-hidden='true'/>
      </button>
      <span className='resilient-drawing__tool resilient-drawing__compass-static' role='img' aria-label={compassLabel}>
        <span className='resilient-drawing__needle' style={compassStyle} aria-hidden='true'/>
      </span>
      <button type='button' className='resilient-drawing__tool resilient-drawing__rotate' aria-label='Girar vista'
        aria-describedby={rotateHelpId}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') setRotateHovered(true);
        }}
        onPointerLeave={() => setRotateHovered(false)}
        onFocus={event => setRotateFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setRotateFocused(false)}
        onClick={() => {
          setView((view + 1) % VIEWS.length);
          setPreview(undefined);
          clearConflict();
        }}>
        <RotateCw aria-hidden='true' size={18}/>
      </button>
    </div>
  );
}
