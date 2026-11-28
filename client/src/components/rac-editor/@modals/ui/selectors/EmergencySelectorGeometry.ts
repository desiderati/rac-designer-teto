import {getEmergencyCanvasDoorSide, type HouseSide} from '@/shared/types/house.ts';
import {projectResilientOblique} from './resilient-selector-perspective.ts';
import type {SpacePoint} from './resilient-selector-perspective.ts';

export type EmergencyPoint = readonly [x: number, y: number];
export type EmergencyView = 0 | 1 | 2 | 3;
type PanelKind = 'square' | 'left-diagonal' | 'gable' | 'right-diagonal';

interface Panel {
  face: HouseSide;
  kind: PanelKind;
  from: number;
  to: number;
}

const HALF_LENGTH = 210;
const HALF_WIDTH = 105;
const EAVE_HEIGHT = 128;
const RIDGE_RISE = 32;
const PANEL_GAP = 4;
const SEAMS = [-42, 42];
const [leftSeam, rightSeam] = SEAMS;
const NORMALS: Record<HouseSide, EmergencyPoint> = {left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1]};
const PANELS: readonly Panel[] = [
  {face: 'top', kind: 'right-diagonal', from: -HALF_LENGTH, to: leftSeam - PANEL_GAP},
  {face: 'top', kind: 'gable', from: leftSeam + PANEL_GAP, to: rightSeam - PANEL_GAP},
  {face: 'top', kind: 'left-diagonal', from: rightSeam + PANEL_GAP, to: HALF_LENGTH},
  {face: 'left', kind: 'square', from: -HALF_WIDTH + 8, to: HALF_WIDTH - 8},
  {face: 'bottom', kind: 'left-diagonal', from: -HALF_LENGTH, to: leftSeam - PANEL_GAP},
  {face: 'bottom', kind: 'gable', from: leftSeam + PANEL_GAP, to: rightSeam - PANEL_GAP},
  {face: 'bottom', kind: 'right-diagonal', from: rightSeam + PANEL_GAP, to: HALF_LENGTH},
  {face: 'right', kind: 'square', from: -HALF_WIDTH + 8, to: HALF_WIDTH - 8},
];

const FLOOR: SpacePoint[] = [
  [-HALF_LENGTH, -HALF_WIDTH, 0], [HALF_LENGTH, -HALF_WIDTH, 0],
  [HALF_LENGTH, HALF_WIDTH, 0], [-HALF_LENGTH, HALF_WIDTH, 0],
];

function panelPoint(panel: Panel, along: number, elevation: number): SpacePoint {
  if (panel.kind === 'square') return [NORMALS[panel.face][0] * (HALF_LENGTH + 96), along, elevation];
  const spread = panel.face === 'top' ? 77 : 62;
  return [along, NORMALS[panel.face][1] * (HALF_WIDTH + spread), elevation];
}

function panelHeight(panel: Panel, along: number) {
  return panel.kind === 'square' ? EAVE_HEIGHT : EAVE_HEIGHT + RIDGE_RISE * (1 - Math.abs(along) / HALF_LENGTH);
}

function panelOutline(panel: Panel, horizontalInset = 0, verticalInset = 0) {
  const from = panel.from + horizontalInset;
  const to = panel.to - horizontalInset;
  const topAt = (along: number) => panelPoint(panel, along, panelHeight(panel, along) - verticalInset);
  const outline = [panelPoint(panel, from, verticalInset), panelPoint(panel, to, verticalInset), topAt(to)];
  if (panel.kind === 'gable') outline.push(topAt(0));
  outline.push(topAt(from));
  return outline;
}

function opening(panel: Panel, from: number, to: number, sill: number, head: number): SpacePoint[] {
  // Abscissas das aberturas, da esquerda para a direita, em cada elevação externa.
  const reversed = panel.face === 'top' || panel.face === 'right';
  const at = (fraction: number, elevation: number) =>
    panelPoint(panel, panel.from + (panel.to - panel.from) * (reversed ? 1 - fraction : fraction), elevation);
  return [at(from, sill), at(to, sill), at(to, head), at(from, head)];
}

function doorOpening(panel: Panel) {
  return panel.kind === 'square' ? opening(panel, .58, .85, 0, 115) : opening(panel, .10, .43, 0, 115);
}

function windowOpening(panel: Panel) {
  if (panel.kind === 'square') return opening(panel, .165, .435, 73, 115);
  if (panel.kind === 'right-diagonal') return opening(panel, .55, .88, 73, 115);
  return opening(panel, .39, .72, 73, 115);
}

function entryFootprint(panel: Panel) {
  const [nx, nz] = NORMALS[panel.face];
  const [a, b] = doorOpening(panel);
  const outward = ([x, z, elevation]: SpacePoint): SpacePoint => [x + nx * 41, z + nz * 48, elevation];
  return [a, b, outward(b), outward(a)];
}

const selectable = ({kind}: Panel) => kind === 'square' || kind === 'right-diagonal';
const BOUNDS: SpacePoint[] = [...FLOOR, ...PANELS.flatMap(panel => panelOutline(panel)), ...PANELS.filter(selectable).flatMap(entryFootprint)];

function getEmergencyProjection(view: EmergencyView) {
  const angle = view * Math.PI / 2;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return (point: SpacePoint) => projectResilientOblique(point, sin, cos);
}

export function createEmergencyDrawing(width: number, height: number, view: EmergencyView, doorSide: HouseSide) {
  const oblique = getEmergencyProjection(view);
  const bounds = BOUNDS.map(oblique);
  const xs = bounds.map(([x]) => x);
  const ys = bounds.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const topMargin = Math.min(width < 430 ? 60 : 23, height * .22);
  const bottomMargin = Math.min(width < 430 ? 70 : 61, height * .27);
  const scale = Math.min((width - 24) / (maxX - minX), (height - topMargin - bottomMargin) / (maxY - minY));
  const midY = (height + topMargin - bottomMargin) / 2;
  function project(point: SpacePoint): EmergencyPoint {
    const [x, y] = oblique(point);
    return [width / 2 + (x - (minX + maxX) / 2) * scale, midY + (y - (minY + maxY) / 2) * scale];
  }
  const depth = (face: HouseSide) => oblique([...NORMALS[face], 0])[1];
  const canvasTopFace = getEmergencyCanvasDoorSide('top', view) === 'top' ? 'top' : 'bottom';
  const [compassX, compassY] = oblique([...NORMALS[canvasTopFace], 0]);

  return {
    compassAngle: Math.atan2(compassX, -compassY),
    floor: FLOOR.map(project),
    seams: SEAMS.map(x => [project([x, -HALF_WIDTH, 0]), project([x, HALF_WIDTH, 0])]),
    panels: [...PANELS].sort((a, b) => depth(a.face) - depth(b.face)).map(panel => {
      const isSelectable = selectable(panel);
      const selected = isSelectable && panel.face === doorSide;
      const exterior = depth(panel.face) > 0;
      return {
        id: panel.face + '-' + panel.kind,
        face: panel.face,
        selectable: isSelectable,
        selected,
        exterior,
        outline: panelOutline(panel).map(project),
        candidate: isSelectable ? panelOutline(panel, 7, 5).map(project) : undefined,
        door: selected ? doorOpening(panel).map(project) : undefined,
        window: selected || panel.kind === 'left-diagonal' ? windowOpening(panel).map(project) : undefined,
        entry: selected && exterior ? entryFootprint(panel).map(project) : undefined,
      };
    }),
  };
}
