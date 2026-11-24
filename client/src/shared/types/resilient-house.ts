// Coordenadas locais em centímetros, com a fachada frontal na face x negativo e a origem no centro da casa.
export type ResilientFace = 'front' | 'rear' | 'left' | 'right';
export type BathroomDock = Exclude<ResilientFace, 'front'>;
export interface ResilientDefinition {
  model: 'resiliente18';
  bathroomDock: BathroomDock;
  /** Desenhos anteriores à seleção de porta usam o primeiro painel frontal. */
  doorPanel?: string;
  windows: string[];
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

const faces: ResilientFace[] = ['front', 'rear', 'left', 'right'];
const body: ResilientRect = {x: 0, z: 0, width: 610, depth: 300};
const shortFace = (face: ResilientFace) => face === 'front' || face === 'rear';

function bathroomRect(dock: BathroomDock): ResilientRect {
  if (dock === 'rear') return {x: 366, z: 0, width: 122, depth: 244};
  return {x: 0, z: dock === 'left' ? -211 : 211, width: 244, depth: 122};
}

function wallPosition(rect: ResilientRect, face: ResilientFace, along: number) {
  if (shortFace(face)) return {x: rect.x + (face === 'front' ? -1 : 1) * rect.width / 2, z: rect.z + along};
  return {x: rect.x + along, z: rect.z + (face === 'left' ? -1 : 1) * rect.depth / 2};
}

// A faixa de ajuste fecha os 56 cm entre os dois painéis das fachadas curtas.
function wallSlots(face: ResilientFace) {
  if (shortFace(face)) return [
    {index: 1, along: -89, width: 122}, {index: 0, along: 0, width: 56}, {index: 2, along: 89, width: 122},
  ];
  return Array.from({length: 5}, (_, i) => ({index: i + 1, along: (i - 2) * 122, width: 122}));
}

export function getResilientPanels(dock: BathroomDock, doorPanel = DEFAULT_RESILIENT_DOOR_PANEL) {
  return faces.flatMap(face => wallSlots(face).map(slot => {
    const id = face + '-' + slot.index;
    const coveredByBathroom = face === dock && Math.abs(slot.along) < 122 + slot.width / 2;
    const canHostOpening = slot.index !== 0 && !coveredByBathroom;
    return {...slot, face, id, canHostOpening, available: canHostOpening && id !== doorPanel};
  }));
}

export function isResilientDefinition(input: unknown): input is ResilientDefinition {
  if (!input || typeof input !== 'object') return false;
  const value = input as Partial<ResilientDefinition>;
  const dock = value.bathroomDock;
  if (value.model !== 'resiliente18' || (dock !== 'rear' && dock !== 'left' && dock !== 'right')) return false;
  const windows = value.windows;
  if (!Array.isArray(windows) || windows.length !== 3 || new Set(windows).size !== 3) return false;
  const door = value.doorPanel === undefined ? DEFAULT_RESILIENT_DOOR_PANEL : value.doorPanel;
  const slots = getResilientPanels(dock, door);
  if (!slots.some(slot => slot.id === door && slot.canHostOpening)) return false;
  return windows.every(id => slots.some(slot => slot.available && slot.id === id));
}

export function getResilientRoofHeight(zone: Zone, x: number, z: number, definition: ResilientDefinition): number {
  if (zone === 'body') return 278 - (z + 150) * 43 / 300;
  const along = definition.bathroomDock === 'rear' ? z : x;
  return 232 - (along + 122) * 19 / 244;
}

export function getResilientGeometry(definition: ResilientDefinition): ResilientGeometry {
  const dock = definition.bathroomDock;
  const bathroom = bathroomRect(dock);
  const door = definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL;
  const panels = getResilientPanels(dock, door).map((slot): ResilientPanel => {
    const panel: ResilientPanel = {
      id: slot.id, face: slot.face, zone: 'body', kind: slot.index === 0 ? 'adjustment' : 'closed',
      ...wallPosition(body, slot.face, slot.along), width: slot.width,
      openingWidth: 0, openingHeight: 0, openingOffset: 0, sill: 0,
    };
    if (slot.id === door) return {...panel, kind: 'door', openingWidth: 80, openingHeight: 191};
    if (definition.windows.includes(slot.id)) return {...panel, kind: 'window', openingWidth: 80, openingHeight: 70, sill: 121};
    if (slot.face === dock) {
      const start = Math.max(-40, slot.along - slot.width / 2);
      const end = Math.min(40, slot.along + slot.width / 2);
      if (end > start) return {...panel, kind: 'passage', openingWidth: end - start, openingHeight: 191, openingOffset: (start + end) / 2 - slot.along};
    }
    return panel;
  });
  const inner = ({rear: 'front', left: 'right', right: 'left'} as const)[dock];
  faces.forEach(face => {
    const door = face === inner;
    const window = face === dock;
    panels.push({
      id: 'bathroom-' + face, zone: 'bathroom', face, ...wallPosition(bathroom, face, 0),
      width: shortFace(face) ? bathroom.depth : bathroom.width, kind: door ? 'passage' : window ? 'window' : 'closed',
      openingWidth: door ? 80 : window ? 60 : 0, openingHeight: door ? 191 : window ? 45 : 0,
      openingOffset: window ? 76 : 0, sill: window ? 145 : 0,
    });
  });
  // Os extremos do perímetro cotado tangenciam os apoios (raio gráfico de 15 cm).
  const supports = [-250, -88, 88, 250].flatMap((x, col) =>
    [-135, 0, 135].map((z, row) => ({id: 'piloti_' + col + '_' + row, x, z})));
  function modulePoint(along: number, across: number) {
    if (dock === 'rear') return {x: bathroom.x + across, z: along};
    return {x: along, z: bathroom.z + (dock === 'left' ? -across : across)};
  }
  BATHROOM_PILOTI_IDS.forEach((id, i) => {
    supports.push({id, ...modulePoint(i % 2 ? 67.5 : -67.5, i < 2 ? -46 : 46)});
  });
  const fixture = (kind: 'sink' | 'toilet' | 'shower', along: number, across: number, length: number, breadth: number) => ({
    kind, ...modulePoint(along, across), width: dock === 'rear' ? breadth : length, depth: dock === 'rear' ? length : breadth,
  });
  return {body, bathroom, panels, supports, fixtures: [
    fixture('sink', -100, 32, 34, 36), fixture('toilet', -90, -30, 50, 38), fixture('shower', 84, 0, 72, 106),
  ]};
}
