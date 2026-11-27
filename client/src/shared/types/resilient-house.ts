// Coordenadas locais em centímetros, com a fachada frontal na face x negativo e a origem no centro da casa.
export type ResilientFace = 'front' | 'rear' | 'left' | 'right';
export type BathroomDock = ResilientFace;
export type ResilientAdjustmentPosition = 0 | 1 | 2;
export type ResilientRoofSlope = 'left' | 'right';
type Adjustments = Record<'front' | 'rear', ResilientAdjustmentPosition>;
export interface ResilientDefinition {
  model: 'resiliente18';
  bathroomDock: BathroomDock;
  /** Desenhos anteriores à seleção de porta usam o primeiro painel frontal. */
  doorPanel?: string;
  windows: string[];
  bathroomSlot?: number;
  adjustments?: Adjustments;
  roofSlope?: ResilientRoofSlope;
}
export interface ResilientLayoutDefinition extends ResilientDefinition {
  bathroomSlot: number;
  adjustments: Adjustments;
  roofSlope: ResilientRoofSlope;
}
export interface ResilientRect { x: number; z: number; width: number; depth: number }
type Zone = 'body' | 'bathroom';
export interface ResilientPanel {
  id: string;
  face: ResilientFace;
  zone: Zone;
  kind: 'closed' | 'door' | 'window' | 'passage' | 'adjustment';
  x: number;
  z: number;
  width: number;
  openingWidth: number;
  openingHeight: number;
  openingOffset: number;
  sill: number;
}
export interface ResilientGeometry {
  body: ResilientRect;
  bathroom: ResilientRect;
  panels: ResilientPanel[];
  supports: {id: string; x: number; z: number}[];
  fixtures: (ResilientRect & {kind: 'sink' | 'toilet' | 'shower'})[];
}
export const BATHROOM_PILOTI_IDS = ['bathroom_1', 'bathroom_2', 'bathroom_3', 'bathroom_4'] as const;
export const RESILIENT_WALL_HEIGHT = 213;
export const RESILIENT_SCHEMATIC_NOTE = 'Representação esquemática das alturas de parede, dos vãos e da passagem para o banheiro.';
export const DEFAULT_RESILIENT_DOOR_PANEL = 'front-1';
export const DEFAULT_RESILIENT_DEFINITION: ResilientDefinition = {
  model: 'resiliente18', bathroomDock: 'rear', doorPanel: DEFAULT_RESILIENT_DOOR_PANEL, windows: ['front-2', 'left-2', 'right-4'],
};
export const DEFAULT_RESILIENT_LAYOUT: ResilientLayoutDefinition = {
  model: 'resiliente18', bathroomDock: 'right', bathroomSlot: 3, doorPanel: 'right-1',
  windows: ['front-2', 'left-2', 'left-4'], adjustments: {front: 0, rear: 0}, roofSlope: 'left',
};

const faces: ResilientFace[] = ['front', 'rear', 'left', 'right'];
const body: ResilientRect = {x: 0, z: 0, width: 610, depth: 300};
const standardWidth = 122;
const adjustmentWidth = 56;
const bathroomWidth = 244;
const bathroomDepth = 122;
const legacyAdjustments: Adjustments = {front: 1, rear: 1};
const oppositeFace: Record<ResilientFace, ResilientFace> = {front: 'rear', rear: 'front', left: 'right', right: 'left'};

export function getResilientBathroomPilotiLongitudinalOffset(moduleLength = bathroomWidth): number {
  return moduleLength * (67.5 / bathroomWidth);
}

export function isResilientShortFace(face: ResilientFace): face is 'front' | 'rear' {
  return face === 'front' || face === 'rear';
}

export function getResilientBathroomDocks(adjustments: Adjustments) {
  return faces.flatMap(face => {
    const short = isResilientShortFace(face);
    return Array.from({length: short ? 1 : 4}, (_, slot) => {
      const from = short ? -body.depth / 2 + adjustments[face] * adjustmentWidth / 2 : -body.width / 2 + slot * standardWidth;
      return {face, slot, from, to: from + bathroomWidth};
    });
  });
}

function bathroomCenter(definition: Pick<ResilientDefinition, 'bathroomDock' | 'bathroomSlot' | 'adjustments'>): number {
  if (definition.bathroomSlot === undefined || !definition.adjustments) return 0;
  const dock = getResilientBathroomDocks(definition.adjustments)
    .find(({face, slot}) => face === definition.bathroomDock && slot === definition.bathroomSlot);
  return dock ? (dock.from + dock.to) / 2 : 0;
}

function bathroomRect(dock: BathroomDock, along: number): ResilientRect {
  if (isResilientShortFace(dock)) return {x: (dock === 'front' ? -1 : 1) * (body.width + bathroomDepth) / 2, z: along, width: bathroomDepth, depth: bathroomWidth};
  return {x: along, z: (dock === 'left' ? -1 : 1) * (body.depth + bathroomDepth) / 2, width: bathroomWidth, depth: bathroomDepth};
}

function wallPosition(rect: ResilientRect, face: ResilientFace, along: number) {
  if (isResilientShortFace(face)) return {x: rect.x + (face === 'front' ? -1 : 1) * rect.width / 2, z: rect.z + along};
  return {x: rect.x + along, z: rect.z + (face === 'left' ? -1 : 1) * rect.depth / 2};
}

// A faixa de ajuste fecha os 56 cm entre os dois painéis das fachadas curtas.
function wallSlots(face: ResilientFace, adjustments: Adjustments) {
  if (isResilientShortFace(face)) {
    let edge = -body.depth / 2;
    let panel = 1;
    return Array.from({length: 3}, (_, slot) => {
      const isAdjustment = slot === adjustments[face];
      const width = isAdjustment ? adjustmentWidth : standardWidth;
      const along = edge + width / 2;
      edge += width;
      return {index: isAdjustment ? 0 : panel++, along, width};
    });
  }
  return Array.from({length: 5}, (_, i) => ({index: i + 1, along: (i - 2) * standardWidth, width: standardWidth}));
}

export function getResilientPanels(dock: BathroomDock, doorPanel = DEFAULT_RESILIENT_DOOR_PANEL) {
  return getResilientLayoutPanels({bathroomDock: dock, doorPanel});
}

export function getResilientLayoutPanels(definition: Pick<ResilientDefinition, 'bathroomDock' | 'bathroomSlot' | 'adjustments' | 'doorPanel'>) {
  const center = bathroomCenter(definition);
  const doorPanel = definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL;
  return faces.flatMap(face => wallSlots(face, definition.adjustments ?? legacyAdjustments).map(slot => {
    const id = face + '-' + slot.index;
    const coveredByBathroom = face === definition.bathroomDock && Math.abs(slot.along - center) < (bathroomWidth + slot.width) / 2;
    const canHostOpening = slot.index !== 0 && !coveredByBathroom;
    return {...slot, face, id, coveredByBathroom, canHostOpening, available: canHostOpening && id !== doorPanel};
  }));
}

export function isResilientDefinition(input: unknown): input is ResilientDefinition {
  if (!input || typeof input !== 'object') return false;
  const value = input as Partial<ResilientDefinition>;
  const dock = value.bathroomDock;
  if (value.model !== 'resiliente18' || !dock || !faces.includes(dock) || !Array.isArray(value.windows)) return false;
  return getResilientLayoutIssue(value as ResilientDefinition) === null;
}

function isAdjustmentPosition(value: unknown): value is ResilientAdjustmentPosition {
  return value === 0 || value === 1 || value === 2;
}

function overlaps(first: ResilientRect, second: ResilientRect) {
  return Math.abs(first.x - second.x) < (first.width + second.width) / 2
    && Math.abs(first.z - second.z) < (first.depth + second.depth) / 2;
}

function entryAccess(face: ResilientFace, along: number, depth: number): ResilientRect {
  const approachWidth = 100;
  const edge = wallPosition(body, face, along);
  if (isResilientShortFace(face)) {
    return {x: edge.x + (face === 'front' ? -1 : 1) * depth / 2, z: edge.z, width: depth, depth: approachWidth};
  }
  return {x: edge.x, z: edge.z + (face === 'left' ? -1 : 1) * depth / 2, width: approachWidth, depth};
}

export function getResilientLayoutIssue(
  definition: ResilientDefinition,
  {stairDepth = 100, allowIncompleteWindows = false}: {stairDepth?: number; allowIncompleteWindows?: boolean} = {},
): string | null {
  const {bathroomDock: face, bathroomSlot: slot, adjustments, roofSlope, windows} = definition;
  const hasLayout = slot !== undefined || adjustments !== undefined || roofSlope !== undefined;
  if (hasLayout) {
    if (!adjustments || !isAdjustmentPosition(adjustments.front) || !isAdjustmentPosition(adjustments.rear)) {
      return 'Defina a posição do ajuste nas duas paredes curtas.';
    }
    if (!getResilientBathroomDocks(adjustments).some(dock => dock.face === face && dock.slot === slot)) {
      return 'Escolha um encaixe do banheiro no desenho.';
    }
    if (isResilientShortFace(face) && adjustments[face] === 1) {
      return 'O painel de ajuste precisa estar numa ponta para encaixar o banheiro nesta parede.';
    }
    if ((roofSlope !== 'left' && roofSlope !== 'right') || (!isResilientShortFace(face) && roofSlope === face)) {
      return 'Defina o caimento para o lado oposto ao banheiro.';
    }
  } else if (face === 'front') {
    return 'Escolha um encaixe do banheiro no desenho.';
  }
  const panels = getResilientLayoutPanels(definition);
  const entryId = definition.doorPanel === undefined ? DEFAULT_RESILIENT_DOOR_PANEL : definition.doorPanel;
  const entry = panels.find(panel => panel.id === entryId && panel.index !== 0);
  if (!entry) return 'Escolha um painel padrão para a porta de entrada.';
  if (entry.coveredByBathroom) return 'O encaixe sobrepõe o painel da porta.';
  if (hasLayout && overlaps(bathroomRect(face, bathroomCenter(definition)), entryAccess(entry.face, entry.along, stairDepth))) {
    return 'O encaixe interfere no acesso à escada.';
  }
  if (windows.includes(entry.id)) return 'Um painel já tem a porta de entrada e uma janela.';
  if (windows.some(id => panels.some(panel => panel.id === id && panel.coveredByBathroom))) {
    return 'O encaixe sobrepõe um painel com janela.';
  }
  if (windows.some(id => !panels.some(panel => panel.id === id && panel.available)) || new Set(windows).size !== windows.length) {
    return 'Escolha painéis padrão distintos e livres para as janelas.';
  }
  if (windows.length > 3 || (!allowIncompleteWindows && windows.length !== 3)) return 'Selecione três janelas.';
  return null;
}

export function getEffectiveResilientRoofSlope(definition: ResilientDefinition): ResilientRoofSlope {
  const face = definition.bathroomDock;
  if (definition.bathroomSlot !== undefined && !isResilientShortFace(face)) return face === 'left' ? 'right' : 'left';
  return definition.roofSlope ?? 'right';
}

export function getResilientRoofHeight(zone: Zone, x: number, z: number, definition: ResilientDefinition): number {
  const direction = getEffectiveResilientRoofSlope(definition) === 'right' ? 1 : -1;
  if (zone === 'body') return 278 - (direction * z + body.depth / 2) * 43 / body.depth;
  const center = bathroomCenter(definition);
  const along = isResilientShortFace(definition.bathroomDock) ? direction * (z - center) : x - center;
  return 232 - (along + bathroomWidth / 2) * 19 / bathroomWidth;
}

export function getResilientGeometry(definition: ResilientDefinition): ResilientGeometry {
  const dock = definition.bathroomDock;
  const isShort = isResilientShortFace(dock);
  const center = bathroomCenter(definition);
  const bathroom = bathroomRect(dock, center);
  const door = definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL;
  const panels = getResilientLayoutPanels(definition).map((slot): ResilientPanel => {
    const panel: ResilientPanel = {
      id: slot.id, face: slot.face, zone: 'body', kind: slot.index === 0 ? 'adjustment' : 'closed',
      ...wallPosition(body, slot.face, slot.along), width: slot.width,
      openingWidth: 0, openingHeight: 0, openingOffset: 0, sill: 0,
    };
    if (slot.id === door) return {...panel, kind: 'door', openingWidth: 80, openingHeight: 191};
    if (definition.windows.includes(slot.id)) return {...panel, kind: 'window', openingWidth: 80, openingHeight: 70, sill: 121};
    if (slot.face === dock) {
      const start = Math.max(center - 40, slot.along - slot.width / 2);
      const end = Math.min(center + 40, slot.along + slot.width / 2);
      if (end > start) return {...panel, kind: 'passage', openingWidth: end - start, openingHeight: 191, openingOffset: (start + end) / 2 - slot.along};
    }
    return panel;
  });
  const inner = oppositeFace[dock];
  faces.forEach(face => {
    const door = face === inner;
    const window = face === dock;
    panels.push({
      id: 'bathroom-' + face, zone: 'bathroom', face, ...wallPosition(bathroom, face, 0),
      width: isResilientShortFace(face) ? bathroom.depth : bathroom.width, kind: door ? 'passage' : window ? 'window' : 'closed',
      openingWidth: door ? 80 : window ? 60 : 0, openingHeight: door ? 191 : window ? 45 : 0,
      openingOffset: window ? 76 : 0, sill: window ? 145 : 0,
    });
  });
  // Os extremos do perímetro cotado tangenciam os apoios (raio gráfico de 15 cm).
  const supports = [-250, -88, 88, 250].flatMap((x, col) =>
    [-135, 0, 135].map((z, row) => ({id: 'piloti_' + col + '_' + row, x, z})));
  function modulePoint(along: number, across: number) {
    if (isShort) return {x: bathroom.x + (dock === 'front' ? -across : across), z: center + along};
    return {x: center + along, z: bathroom.z + (dock === 'left' ? -across : across)};
  }
  const bathroomPilotiOffset = getResilientBathroomPilotiLongitudinalOffset();
  BATHROOM_PILOTI_IDS.forEach((id, i) => {
    supports.push({id, ...modulePoint(i % 2 ? bathroomPilotiOffset : -bathroomPilotiOffset, i < 2 ? -46 : 46)});
  });
  const fixture = (kind: 'sink' | 'toilet' | 'shower', along: number, across: number, length: number, breadth: number) => ({
    kind, ...modulePoint(along, across), width: isShort ? breadth : length, depth: isShort ? length : breadth,
  });
  return {body, bathroom, panels, supports, fixtures: [
    fixture('sink', -100, 32, 34, 36), fixture('toilet', -90, -30, 50, 38), fixture('shower', 84, 0, 72, 106),
  ]};
}
