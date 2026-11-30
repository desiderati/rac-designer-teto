import {describe, expect, it, vi} from 'vitest';
import {Canvas, FabricImage, Group, Polygon, Rect, Text, util} from 'fabric';
import {createHouseTop} from '@/components/rac-editor/@canvas/lib/factory/house/house-top.strategy.ts';
import {getCanvasGroupObjects, toCanvasGroup, toCanvasObject, type CanvasGroup} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {createConfiguredHouseViewGroup} from '@/components/rac-editor/@canvas/lib/house-view-groups.ts';
import {createFabricCanvasDocumentPort} from './fabric-canvas-document-port.ts';
import {EditorHouseVisualRuntime} from '@/components/rac-editor/lib/editor-house-visual-runtime.ts';
import {createHouse3DProjectionFromCanvasHouse} from '@/components/rac-editor/@canvas/lib/house-3d-projection.ts';
import {normalizeHouseDrawingViewer3D, type HouseDrawingCanvasDocument} from '@/shared/types/house-drawing-document.ts';
import {HOUSE_2D_STYLE, HOUSE_DEFAULTS, PILOTI_CORNER_IDS, PILOTI_MASTER_STYLE, PILOTI_STYLE} from '@/shared/config.ts';
import {getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '@/shared/lib/piloti-plan-layout.ts';
import type {HouseSide, HouseState, HouseViewType, ResilientElevationPart} from '@/shared/types/house.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, RESILIENT_WALL_HEIGHT} from '@/shared/types/resilient-house.ts';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==';

it('restaura os IDs e níveis acima do contraventamento ao carregar somente o documento visual', async () => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
  const plant = createHouseTop(canvas);
  plant.set({left: 210, top: 280, scaleX: 1.2, scaleY: 0.9, angle: 15});
  canvas.add(plant);
  const port = createFabricCanvasDocumentPort(canvas);
  try {
    const saved: HouseDrawingCanvasDocument = JSON.parse(JSON.stringify(port.exportCanvasDocument()));
    const children = saved.objects[0].children!;
    children.push({
      id: 'brace', kind: 'rect', shape: 'rect', geometry: {left: -100, top: 0, width: 4, height: 90},
      metadata: {isContraventamento: true, contraventamentoId: 'viga-direita', contraventamentoSide: 'right',
        contraventamentoOrientation: 'vertical', contraventamentoCol: 3, contraventamentoStartRow: 0, contraventamentoEndRow: 2},
    });
    const legacyCornerRadii = new Map<string, number>();
    const intermediateId = 'piloti_1_0';
    for (const child of children) {
      if (child.metadata?.isPilotiNameLabel && child.style) delete child.style.backgroundColor;
      const id = child.metadata?.pilotiId;
      if (typeof id !== 'string') continue;
      if (child.metadata?.isPilotiCircle && id === intermediateId) child.metadata.pilotiNivel = .82;
      if (child.metadata?.isPilotiCircle && typeof child.geometry?.top === 'number') {
        if (id.endsWith('_0')) child.geometry.top += 3;
        if (id.endsWith('_2')) child.geometry.top -= 3;
      }
      if (!PILOTI_CORNER_IDS.includes(id)) continue;
      if (child.metadata?.isPilotiCircle && child.geometry?.radius) {
        const radius = child.geometry.radius / PLAN_PILOTI_RADIUS_FACTOR;
        child.geometry = {...child.geometry, radius, width: radius * 2, height: radius * 2};
        delete child.metadata.pilotiNivel;
        legacyCornerRadii.set(id, radius);
      }
      if (child.metadata?.isPilotiNivelText) {
        child.text = 'Nível = 0,45';
        child.geometry = {...child.geometry, left: 0, top: id.endsWith('_0') ? -200 : 200};
      }
    }
    saved.objects[0].children = children.filter(({metadata}) => !(metadata?.pilotiId === intermediateId && metadata?.isPilotiNivelText));
    const body = (group: CanvasGroup) => getCanvasGroupObjects(group).find((object) => object.isHouseBody)!;
    const originalCenter = body(plant).getCenterPoint();
    expect(await port.loadCanvasDocument(saved)).toBe(true);
    const restored = toCanvasGroup(canvas.getObjects()[0])!;
    expect(restored).toMatchObject({scaleX: 1.2, scaleY: 0.9, angle: 15});
    expect(body(restored).getCenterPoint().x).toBeCloseTo(originalCenter.x, 1);
    expect(body(restored).getCenterPoint().y).toBeCloseTo(originalCenter.y, 1);
    const objects = getCanvasGroupObjects(restored);
    const braceIndex = objects.findIndex((object) => object.isContraventamento);
    expect(braceIndex).toBeGreaterThanOrEqual(0);
    const brace = objects[braceIndex];
    expect(brace).toMatchObject({contraventamentoId: 'viga-direita', contraventamentoSide: 'right'});
    const bodyCenter = body(restored).getRelativeCenterPoint();
    const paintedInset = (PILOTI_STYLE.strokeWidthTopView + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
    for (const circle of objects.filter((object) => object.isPilotiCircle && object.pilotiId?.startsWith('piloti_3_'))) {
      expect(brace.left + brace.strokeWidth / 2).toBeCloseTo(circle.left + Number(circle.radius));
    }
    for (const circle of objects.filter((object) => object.isPilotiCircle && object.pilotiId?.match(/_[02]$/))) {
      const direction = circle.pilotiId!.endsWith('_0') ? -1 : 1;
      expect(direction * (circle.top - bodyCenter.y) + Number(circle.radius) + paintedInset / restored.scaleY)
        .toBeCloseTo(body(restored).height / 2);
    }
    const names = objects.filter(({isPilotiNameLabel}) => isPilotiNameLabel);
    expect(names).toHaveLength(12);
    for (const name of names) {
      expect(name.backgroundColor).toBe(HOUSE_2D_STYLE.surfaceBackgroundColor);
      expect(objects.indexOf(name)).toBeGreaterThan(braceIndex);
    }
    for (const id of PILOTI_CORNER_IDS) {
      const circle = objects.find((object) => object.pilotiId === id && object.isPilotiCircle)!;
      const size = objects.find((object) => object.pilotiId === id && object.isPilotiText)!;
      const level = objects.find((object) => object.pilotiId === id && object.isPilotiNivelText)!;
      expect(circle.radius).toBeCloseTo(legacyCornerRadii.get(id)! * PLAN_PILOTI_RADIUS_FACTOR);
      const layout = getPlanPilotiValueLayout(circle.radius!);
      expect(level).toMatchObject({text: '0,45', visible: true, fill: PILOTI_MASTER_STYLE.strokeColor, fontSize: layout.levelFontSize});
      expect(size).toMatchObject({text: '1,0', visible: true, fontSize: layout.sizeFontSize});
      expect(level.left).toBeCloseTo(circle.left);
      expect(level.top).toBeCloseTo(circle.top + layout.levelOffsetY);
      expect(size.top).toBeCloseTo(circle.top + layout.sizeOffsetY);
      expect(objects.indexOf(circle)).toBeGreaterThan(braceIndex);
      expect(objects.indexOf(size)).toBeGreaterThan(objects.indexOf(circle));
      expect(objects.indexOf(level)).toBeGreaterThan(objects.indexOf(circle));
    }
    expect(objects.find(({pilotiId, isPilotiNivelText}) => pilotiId === intermediateId && isPilotiNivelText)?.text).toBe('0,82');

    const radiusById = (group: CanvasGroup) => getCanvasGroupObjects(group).filter(({isPilotiCircle}) => isPilotiCircle)
      .map(({pilotiId, radius}) => [pilotiId, radius]);
    const reSerialized = port.exportCanvasDocument()!;
    expect(await port.loadCanvasDocument(reSerialized)).toBe(true);
    const again = toCanvasGroup(canvas.getObjects()[0])!;
    expect(radiusById(again)).toEqual(radiusById(restored));
    const restoredBrace = getCanvasGroupObjects(again).find((object) => object.isContraventamento)!;
    expect(restoredBrace.left).toBeCloseTo(brace.left);
    expect(restoredBrace.width).toBeCloseTo(brace.width);
  } finally {
    await canvas.dispose();
  }
});

it('renderiza o fundo do ID sobre a viga na captura 2D de contingência do PDF', async () => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 240, height: 240});
  const centered = {originX: 'center', originY: 'center', strokeWidth: 0} as const;
  const body = new Rect({...centered, width: 160, height: 160, fill: HOUSE_2D_STYLE.surfaceBackgroundColor});
  const label = toCanvasObject(new Text('B2', {...centered, fontSize: 20, fill: '#222222'}));
  label.myType = 'pilotiNameLabel';
  label.pilotiId = 'piloti_1_1';
  label.isPilotiNameLabel = true;
  const brace = toCanvasObject(new Rect({...centered, width: 140, height: 26, fill: '#b88149'}));
  brace.isContraventamento = true;
  const plant = toCanvasGroup(new Group([body, label, brace], {...centered, left: 120, top: 120}));
  plant.myType = 'house';
  plant.houseViewType = 'top';
  canvas.add(plant);

  const fabricExport = vi.spyOn(Canvas.prototype, 'toDataURL').mockImplementation(() => {
    throw new DOMException('A captura Fabric indisponível neste teste.', 'SecurityError');
  });
  const toDataURL = HTMLCanvasElement.prototype.toDataURL;
  let pixels: number[][] = [];
  const fallbackExport = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockImplementation(function(this: HTMLCanvasElement, ...args) {
      const context = this.getContext('2d')!;
      pixels = [120, 155].map((x) => Array.from(context.getImageData(x, 110, 1, 1).data));
      return toDataURL.apply(this, args);
    });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  try {
    await expect(createFabricCanvasDocumentPort(canvas).exportSafeImageDataUrl()).resolves.toMatch(/^data:image\/png/);
    expect(fabricExport).toHaveBeenCalledTimes(2);
    expect(pixels).toEqual([[255, 255, 255, 255], [184, 129, 73, 255]]);
    await expect(createFabricCanvasDocumentPort(canvas).exportSafeImageDataUrl({showPilotiLabelsOnTopView: false})).resolves.toMatch(/^data:image\/png/);
    expect(pixels).toEqual([[184, 129, 73, 255], [184, 129, 73, 255]]);
    expect(label.visible).toBe(true);
  } finally {
    warn.mockRestore();
    fallbackExport.mockRestore();
    fabricExport.mockRestore();
    await canvas.dispose();
  }
});

it('mantém tamanho e nível do piloti na captura 2D com IDs ocultos', async () => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 500, height: 400});
  const plant = createHouseTop(canvas);
  canvas.add(plant);
  const objects = getCanvasGroupObjects(plant);
  const circle = objects.find(({pilotiId, isPilotiCircle}) => pilotiId === 'piloti_0_0' && isPilotiCircle)!;
  circle.pilotiHeight = 2.2;
  circle.pilotiNivel = .87;
  const houseDefinition = DEFAULT_RESILIENT_DEFINITION;
  const pilotis = Object.fromEntries(getResilientGeometry(houseDefinition).supports.map(({id}) => [id, {
    ...DEFAULT_HOUSE_PILOTI, nivel: id === 'bathroom_1' ? .4 : DEFAULT_HOUSE_PILOTI.nivel,
  }]));
  const elevation = createConfiguredHouseViewGroup({
    canvas, houseType: 'resiliente18', houseDefinition, pilotis, terrainType: 1,
    viewType: 'back', instanceId: 'elevacao-contorno', frontSide: 'left',
  });
  elevation.set({left: 650, top: 310});
  canvas.add(elevation);
  const fabricExport = vi.spyOn(Canvas.prototype, 'toDataURL').mockImplementation(() => {
    throw new DOMException('A captura Fabric indisponível neste teste.', 'SecurityError');
  });
  const contextPrototype = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')!);
  const fillText = vi.spyOn(contextPrototype, 'fillText');
  const setLineDash = vi.spyOn(contextPrototype, 'setLineDash');
  const toDataURL = HTMLCanvasElement.prototype.toDataURL;
  let paintedText: unknown[] = [];
  let paintedDashes: unknown[] = [];
  const fallbackExport = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockImplementation(function(this: HTMLCanvasElement, ...args) {
      const context = this.getContext('2d');
      paintedText = fillText.mock.calls.filter((_, index) => fillText.mock.contexts[index] === context).map(([text]) => text);
      paintedDashes = setLineDash.mock.calls.filter((_, index) => setLineDash.mock.contexts[index] === context).map(([dash]) => dash);
      return toDataURL.apply(this, args);
    });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  try {
    const port = createFabricCanvasDocumentPort(canvas);
    await expect(port.exportSafeImageDataUrl({showPilotiLabelsOnTopView: false})).resolves.toMatch(/^data:image\/png/);
    expect(paintedText).toEqual(expect.arrayContaining(['2,2', '0,87']));
    expect(paintedText).not.toContain('A1');
    expect(paintedText).not.toContain('Nível = 0,87');
    expect(paintedDashes.filter((dash) => Array.isArray(dash) && dash[0] === 6 && dash[1] === 4)).toHaveLength(3);
    expect(paintedDashes).not.toContainEqual([3, 2]);
    await expect(port.exportSafeImageDataUrl({showPilotiLabelsOnTopView: true})).resolves.toMatch(/^data:image\/png/);
    expect(paintedText).toEqual(expect.arrayContaining(['A1', '2,2', '0,87']));
  } finally {
    warn.mockRestore();
    fallbackExport.mockRestore();
    setLineDash.mockRestore();
    fillText.mockRestore();
    fabricExport.mockRestore();
    await canvas.dispose();
  }
});

// Dados mínimos de uma peça salva antes da unificação. A migração lê a largura do corpo e a posição do piso.
function makeLegacyElevationFixture({
  houseDefinition, viewType, side, instanceId, part, scale = HOUSE_DEFAULTS.viewScale,
}: {
  houseDefinition: NonNullable<HouseState['houseDefinition']>;
  viewType: Exclude<HouseViewType, 'top'>;
  side: HouseSide;
  instanceId: string;
  part: ResilientElevationPart;
  scale?: number;
}): CanvasGroup {
  const geometry = getResilientGeometry(houseDefinition);
  const footprint = part === 'bathroom' ? geometry.bathroom : geometry.body;
  const width = (viewType === 'front' || viewType === 'back' ? footprint.depth : footprint.width) * scale;
  const wallHeight = RESILIENT_WALL_HEIGHT * scale;
  const body = toCanvasObject(new Rect({left: 0, top: -wallHeight, width, height: wallHeight, strokeWidth: 0}));
  body.isHouseBody = true;
  const {floorHeight, floorBeamHeight} = HOUSE_DIMENSIONS.structure;
  const floors = [{top: 0, height: floorHeight}, {top: floorHeight, height: floorBeamHeight}].map(({top, height}) => {
    const floor = toCanvasObject(new Rect({left: 0, top: top * scale, width, height: height * scale, strokeWidth: 0}));
    floor.isHouseFoundation = true;
    floor.houseViewPart = part;
    return floor;
  });
  const group = toCanvasGroup(new Group([body, ...floors], {originX: 'center', originY: 'center'}));
  Object.assign(group, {myType: 'house', houseViewType: viewType, houseSide: side, houseInstanceId: instanceId, houseViewPart: part});
  return group;
}

it.each([{geometryVersion: 1, paired: false}, {geometryVersion: 3, paired: true}])(
  'reúne elevações salvas na versão $geometryVersion e preserva a posição do piso', async ({geometryVersion, paired}) => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
  const houseDefinition = DEFAULT_RESILIENT_DEFINITION;
  const pilotis = Object.fromEntries(getResilientGeometry(houseDefinition).supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
  const house: HouseState = {
    id: 'qa-resiliente', houseType: 'resiliente18', houseDefinition, pilotis, terrainType: 1,
    preAssignedSides: {front: 'left'}, sideMappings: {left: null, right: 'back', top: null, bottom: null},
    views: {
      top: [], front: [], back: [{instanceId: 'contact', side: 'right', part: 'main'}],
      side1: [{instanceId: 'bathroom', side: 'top', part: 'bathroom'}], side2: [],
    },
  };
  if (paired) house.views.side1.push({instanceId: 'main', side: 'top', part: 'main'});
  const elevation = (viewType: 'side1' | 'back') => {
    const {instanceId, side} = house.views[viewType].find(({part}) => part === 'main')!;
    return makeLegacyElevationFixture({houseDefinition, viewType, instanceId, part: 'main', side: side!});
  };
  const floors = (group: CanvasGroup) => getCanvasGroupObjects(group).filter((object) => object.isHouseFoundation);
  const floorAnchor = (group: CanvasGroup, part: 'main' | 'bathroom') => {
    const [left, right] = floors(group).find((floor) => floor.houseViewPart === part)!.getCoords();
    return left.midPointFrom(right);
  };
  const bathroom = makeLegacyElevationFixture({
    houseDefinition, viewType: 'side1', instanceId: 'bathroom', part: 'bathroom', side: 'top',
  });
  const contact = elevation('back');
  contact.set({visible: false, selectable: false, evented: false});
  const selectedPart = paired ? 'main' : 'bathroom';
  const selected = paired ? elevation('side1') : bathroom;
  selected.set({left: 270, top: 500, scaleX: 1.2, scaleY: 0.9, angle: 15});
  selected.resilientElevationGeometryVersion = geometryVersion;
  bathroom.remove(floors(bathroom)[1]);
  canvas.add(selected, contact);
  if (paired) canvas.add(bathroom);
  const anchor = floorAnchor(selected, selectedPart);
  const port = createFabricCanvasDocumentPort(canvas);
  try {
    const saved = JSON.parse(JSON.stringify(port.exportCanvasDocument()));
    expect(await port.loadCanvasDocument(saved)).toBe(true);
    const restored = port.applyHouseDefinition?.(house);
    expect(restored).toMatchObject({views: {side1: [{instanceId: selectedPart, side: 'top'}], back: [{instanceId: 'contact', side: 'right'}]}});
    expect(canvas.getObjects()).toHaveLength(2);
    const [updated, contactView] = canvas.getObjects().map((object) => toCanvasGroup(object));
    expect(updated).toMatchObject({houseInstanceId: selectedPart, scaleX: 1.2, scaleY: 0.9, angle: 15, resilientElevationGeometryVersion: 8});
    expect(updated?.houseViewPart).toBeUndefined();
    expect(contactView).toMatchObject({houseInstanceId: 'contact', visible: true, evented: true});
    expect(floors(contactView!).map(({houseViewPart}) => houseViewPart)).toEqual(['main', 'main']);
    expect(getCanvasGroupObjects(contactView!).filter(({stroke}) => stroke === '#1c637d')).toHaveLength(3);
    expect(floors(updated!)).toHaveLength(4);
    expect(getCanvasGroupObjects(updated!).some((object) => object.isGroundLine)).toBe(true);
    expect(floorAnchor(updated!, selectedPart).x).toBeCloseTo(anchor.x, 1);
    expect(floorAnchor(updated!, selectedPart).y).toBeCloseTo(anchor.y, 1);
  } finally {
    await canvas.dispose();
  }
});

it.each([
  {dock: 'left', viewType: 'side1', side: 'top', version: 5, plantSide: null},
  {dock: 'right', viewType: 'side2', side: 'bottom', version: 5, plantSide: null},
  {dock: 'rear', viewType: 'back', side: 'right', version: 5, plantSide: null},
  {dock: 'left', viewType: 'side1', side: 'top', version: 5, plantSide: 'right'},
  {dock: 'right', viewType: 'side2', side: 'bottom', version: 5, plantSide: 'left'},
  {dock: 'rear', viewType: 'back', side: 'right', version: 6, plantSide: 'left'},
  {dock: 'rear', viewType: 'back', side: 'right', version: 8, plantSide: null},
  {dock: 'rear', viewType: 'back', side: 'right', version: 9, plantSide: null},
  {dock: 'rear', viewType: 'back', side: 'right', version: 10, plantSide: null},
  {dock: 'rear', viewType: 'back', side: 'right', version: 11, plantSide: null},
] as const)('atualiza a vista unificada $side da versão $version sem deslocamento desnecessário (planta: $plantSide)', async ({dock, viewType, side, version, plantSide}) => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
  const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: dock};
  const geometry = getResilientGeometry(houseDefinition);
  const pilotis = Object.fromEntries(geometry.supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
  const instanceId = 'vista-salva';
  const house: HouseState = {
    id: 'qa-vista-unificada-antiga', houseType: 'resiliente18', houseDefinition, pilotis, terrainType: 1,
    preAssignedSides: {front: 'left'}, sideMappings: {left: null, right: null, top: null, bottom: null, [side]: viewType},
    views: {top: plantSide ? [{instanceId: 'planta'}] : [], front: [], back: [], side1: [], side2: [],
      [viewType]: [{instanceId, side}]},
  };
  const elevationScale = .7;
  const original = version < 8
    ? makeLegacyElevationFixture({houseDefinition, viewType, side, instanceId, part: 'bathroom', scale: elevationScale})
    : createConfiguredHouseViewGroup({
      canvas, houseType: house.houseType, houseDefinition, pilotis, viewType, side, instanceId,
      frontSide: 'left', terrainType: house.terrainType, elevationScale,
    });
  // Antes da versão 8, a vista unificada podia conter só o banheiro mesmo sem `part`.
  delete original.houseViewPart;
  original.resilientElevationGeometryVersion = version;
  original.set({left: 320, top: 370, scaleX: 1.25, scaleY: .9, angle: 17});
  const floor = (group: CanvasGroup) => getCanvasGroupObjects(group).find(({isHouseFoundation}) => isHouseFoundation)!;
  const floorCenter = (group: CanvasGroup) => {
    const [left, right] = floor(group).getCoords();
    return left.midPointFrom(right);
  };
  canvas.add(original);
  if (plantSide) {
    const plant = createConfiguredHouseViewGroup({canvas, viewType: 'top', instanceId: 'planta', houseType: house.houseType,
      houseDefinition, pilotis, frontSide: 'left', terrainType: house.terrainType});
    const previousBounds = original.getBoundingRect();
    const plantBounds = plant.getBoundingRect();
    const offsetX = plantSide === 'right'
      ? previousBounds.left + previousBounds.width + 4 - plantBounds.left
      : previousBounds.left - 4 - (plantBounds.left + plantBounds.width);
    const offsetY = previousBounds.top + previousBounds.height / 2 - (plantBounds.top + plantBounds.height / 2);
    plant.set({left: plant.left + offsetX, top: plant.top + offsetY});
    canvas.add(plant);
  }
  let anchor = floorCenter(original);
  const port = createFabricCanvasDocumentPort(canvas);
  try {
    const document = JSON.parse(JSON.stringify(port.exportCanvasDocument())) as HouseDrawingCanvasDocument;
    if (version >= 8) {
      const [savedElevation, ...otherObjects] = document.objects;
      const reference = {...savedElevation, metadata: {...savedElevation.metadata, resilientElevationGeometryVersion: 8}};
      expect(await port.loadCanvasDocument({...document, objects: [reference, ...otherObjects]})).toBe(true);
      port.applyHouseDefinition?.(house);
      anchor = floorCenter(toCanvasGroup(canvas.getObjects()[0])!);
    }
    if (version >= 9) {
      const children = document.objects[0].children!;
      const projectedIds = children
        .filter(({shape, style}) => shape === 'rect' && style?.stroke === '#1c637d')
        .map(({metadata}) => metadata?.pilotiId);
      const markerIds = version === 11 ? BATHROOM_PILOTI_IDS : projectedIds;
      const halfWidth = version === 9 ? 8 : 100;
      for (const [index, pilotiId] of markerIds.entries()) {
        children.push({
          id: `guia-antiga-${pilotiId}`, kind: 'line', shape: 'line',
          geometry: {left: 0, top: 25 + index * 10, width: halfWidth * 2, height: 0, x1: -halfWidth, y1: 0, x2: halfWidth, y2: 0},
          style: {stroke: '#15546c', strokeDashArray: [3, 2], selectable: false, evented: false, visible: index < 2},
          metadata: {pilotiId, pilotiNivel: index === 0 ? .4 : .2},
        });
      }
    }
    expect(await port.loadCanvasDocument(document)).toBe(true);
    const hydrated = toCanvasGroup(canvas.getObjects()[0])!;
    expect(getCanvasGroupObjects(hydrated).some(({stroke}) => stroke === '#15546c')).toBe(false);
    expect(port.applyHouseDefinition?.(house)).toBeUndefined();
    const restored = toCanvasGroup(canvas.getObjects()[0])!;
    if (version >= 8) expect(restored).toBe(hydrated);
    expect(restored).toMatchObject({houseInstanceId: instanceId, scaleX: 1.25, scaleY: .9, angle: 17, resilientElevationGeometryVersion: 8});
    expect(floor(restored).houseViewPart).toBe('main');
    const expectedSpan = viewType === 'back' ? geometry.body.depth : geometry.body.width;
    expect(floor(restored).width).toBeCloseTo(expectedSpan * elevationScale);
    if (plantSide) {
      const adjacent = canvas.getObjects()[1].getBoundingRect();
      const bounds = restored.getBoundingRect();
      expect(bounds.top).toBeLessThan(adjacent.top + adjacent.height);
      expect(bounds.top + bounds.height).toBeGreaterThan(adjacent.top);
      const gap = plantSide === 'right' ? adjacent.left - (bounds.left + bounds.width)
        : bounds.left - (adjacent.left + adjacent.width);
      expect(gap).toBeCloseTo(1, 1);
    } else {
      expect(floorCenter(restored).x).toBeCloseTo(anchor.x, 1);
    }
    expect(floorCenter(restored).y).toBeCloseTo(anchor.y, 1);
    const supports = getCanvasGroupObjects(restored).filter(({isPilotiRect}) => isPilotiRect);
    expect(supports).toHaveLength(viewType === 'back' ? 3 : 4);
    expect(supports.every(({pilotiId}) => pilotiId?.startsWith('piloti_'))).toBe(true);
    port.applyHouseDefinition?.(house);
    expect(canvas.getObjects()[0]).toBe(restored);
    const reshaped = JSON.parse(JSON.stringify(port.exportCanvasDocument())) as HouseDrawingCanvasDocument;
    const overlays = reshaped.objects[0].children!.filter(({style}) => style?.stroke === '#1c637d');
    expect(overlays.map(({shape}) => shape)).toEqual(['polygon', 'rect', 'rect']);
    expect(overlays.every(({style, metadata}) => JSON.stringify(style?.strokeDashArray) === '[6,4]'
      && !metadata?.isPilotiRect && !metadata?.isHouseFoundation)).toBe(true);
    expect(reshaped.objects[0].children!.some(({style}) => style?.stroke === '#15546c')).toBe(false);
    expect(await port.loadCanvasDocument(reshaped)).toBe(true);
    const reloaded = toCanvasGroup(canvas.getObjects()[0])!;
    port.applyHouseDefinition?.(house);
    expect(canvas.getObjects()[0]).toBe(reloaded);
    expect(getCanvasGroupObjects(reloaded).filter(({stroke}) => stroke === '#1c637d'))
      .toEqual(overlays.map(({shape}) => expect.objectContaining({type: shape, strokeDashArray: [6, 4]})));
  } finally {
    await canvas.dispose();
  }
});

it.each([undefined, 4, 7])('atualiza uma elevação combinada salva na versão %s mantendo sua escala', async (version) => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
  const houseDefinition = DEFAULT_RESILIENT_DEFINITION;
  const pilotis = Object.fromEntries(getResilientGeometry(houseDefinition).supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
  const house: HouseState = {
    id: 'qa-combinada', houseType: 'resiliente18', houseDefinition, pilotis, terrainType: 1,
    preAssignedSides: {front: 'left'}, sideMappings: {left: null, right: null, top: 'side1', bottom: null},
    views: {top: [{instanceId: 'planta'}], front: [], back: [], side1: [{instanceId: 'combinada', side: 'top'}], side2: []},
  };
  const params = {canvas, houseType: house.houseType, houseDefinition, pilotis, terrainType: house.terrainType, frontSide: 'left'} as const;
  const elevation = createConfiguredHouseViewGroup({...params, viewType: 'side1', instanceId: 'combinada', side: 'top'});
  elevation.resilientElevationGeometryVersion = version;
  elevation.set({left: 380, top: 420, scaleX: 1.25, scaleY: 0.9, angle: 12});
  const drawObjects = (group: CanvasGroup) => getCanvasGroupObjects(group);
  const roofBands = (group: CanvasGroup) => drawObjects(group)
    .filter((object) => !object.isGroundElement && object instanceof Polygon);
  roofBands(elevation).forEach((object) => object.set({fill: '#eee'}));
  drawObjects(elevation).find(({fill}) => fill === HOUSE_2D_STYLE.bathroomElevationBackgroundColor)!.set({fill: '#d4d4d4'});
  const floorAnchor = (group: CanvasGroup) => {
    const [left, right] = drawObjects(group).find((object) => object.isHouseFoundation)!.getCoords();
    return left.midPointFrom(right);
  };
  const bodyWidth = (group: CanvasGroup) => drawObjects(group).find((object) => object.isHouseBody)!.width;
  const originalAnchor = floorAnchor(elevation);
  const originalWidth = bodyWidth(elevation);
  const plant = createConfiguredHouseViewGroup({...params, viewType: 'top', instanceId: 'planta'});
  plant.set({scaleX: 2, scaleY: 1.6});
  const annotation = toCanvasObject(new Text('Anotação', {left: 10, top: 20}));
  annotation.myType = 'text';
  canvas.add(plant, elevation, annotation);

  const port = createFabricCanvasDocumentPort(canvas);
  try {
    const saved = JSON.parse(JSON.stringify(port.exportCanvasDocument())) as HouseDrawingCanvasDocument;
    const bathroomFootprint = saved.objects[0].children!.find(({metadata}) => metadata?.isResilientBathroomFootprint)!;
    for (const circle of saved.objects[0].children!.filter(({metadata}) => metadata?.isPilotiCircle
      && typeof metadata.pilotiId === 'string' && metadata.pilotiId.startsWith('bathroom_'))) {
      // Simula a versão que encostava os pilotis também nas extremidades do banheiro.
      const center = bathroomFootprint.geometry!.top!;
      circle.geometry!.top = center + Math.sign(circle.geometry!.top! - center) * 50;
    }
    expect(await port.loadCanvasDocument(saved)).toBe(true);
    port.applyHouseDefinition?.(house);
    const [restoredPlant, restoredElevation, restoredAnnotation] = canvas.getObjects();
    const rebuilt = toCanvasGroup(restoredElevation)!;
    expect(restoredPlant).toMatchObject({scaleX: 2, scaleY: 1.6});
    const plantObjects = drawObjects(toCanvasGroup(restoredPlant)!);
    const footprint = plantObjects.find(({isResilientBathroomFootprint}) => isResilientBathroomFootprint)!;
    const topPiloti = plantObjects.find(({isPilotiCircle, pilotiId}) => isPilotiCircle && pilotiId === 'piloti_0_0')!;
    const topOutline = plantObjects.find(({isHouseBody}) => isHouseBody)!;
    const halfStroke = (PILOTI_STYLE.strokeWidthTopView + HOUSE_2D_STYLE.outlineStrokeWidth) / 2;
    const topGap = topPiloti.top - topOutline.top + topOutline.height / 2 - Number(topPiloti.radius);
    expect(topGap * restoredPlant.scaleY).toBeCloseTo(halfStroke);
    expect(topPiloti.strokeUniform).toBe(true);
    expect(plantObjects.filter(({isHouseBorderEdge}) => isHouseBorderEdge).every(({strokeUniform}) => strokeUniform)).toBe(true);
    for (const circle of plantObjects.filter(({isPilotiCircle, pilotiId}) => isPilotiCircle && pilotiId?.startsWith('bathroom_'))) {
      expect(Math.abs(circle.top - footprint.top)).toBeCloseTo(33.75);
      const sideGap = footprint.width / 2 - Math.abs(circle.left - footprint.left) - Number(circle.radius);
      expect(sideGap * restoredPlant.scaleX).toBeCloseTo(halfStroke);
    }
    expect(restoredAnnotation).toMatchObject({text: 'Anotação', left: 10, top: 20});
    expect(rebuilt).toMatchObject({houseInstanceId: 'combinada', scaleX: 1.25, scaleY: 0.9, angle: 12, resilientElevationGeometryVersion: 8});
    expect(rebuilt.houseViewPart).toBeUndefined();
    expect(bodyWidth(rebuilt)).toBeCloseTo(originalWidth);
    expect(floorAnchor(rebuilt).x).toBeCloseTo(originalAnchor.x, 1);
    expect(floorAnchor(rebuilt).y).toBeCloseTo(originalAnchor.y, 1);
    expect(roofBands(rebuilt).map(({fill}) => fill)).toEqual(['#B6D7EC', '#B6D7EC']);
    expect(drawObjects(rebuilt).filter(({fill}) => fill === '#d0d8db')).toHaveLength(1);
    expect(drawObjects(rebuilt).filter(({isHouseFoundation}) => isHouseFoundation)).toHaveLength(4);

    port.applyHouseDefinition?.(house);
    expect(canvas.getObjects()[1]).toBe(rebuilt);
  } finally {
    await canvas.dispose();
  }
});

describe('roundtrip de planta tipo 6 e snapshot 3D', () => {
  it('preserva o grupo da planta, o vínculo da vista e a configuração 3D após reidratação', async () => {
    const plant = createHouseTop({width: 1200, height: 800} as never);
    plant.houseInstanceId = 'vista-top-qa';
    plant.houseViewType = 'top';
    const imageElement = document.createElement('img');
    imageElement.src = PIXEL;
    const image = toCanvasObject(new FabricImage(imageElement, {width: 1, height: 1, left: 600, top: 400}));
    image.myType = 'image';

    const source = {
      getObjects: () => [plant, image],
    };
    const exported = createFabricCanvasDocumentPort(source as never).exportCanvasDocument();
    expect(exported?.objects.map((object) => object.kind)).toEqual(['house', 'image']);
    expect(exported?.objects[0]?.metadata?.houseInstanceId).toBe('vista-top-qa');

    const restoredObjects: unknown[] = [];
    const restoredCanvas = {
      getObjects: () => restoredObjects,
      clear: () => { restoredObjects.length = 0; },
      loadFromJSON: async (payload: {objects: Record<string, unknown>[]}) => {
        restoredObjects.push(...await util.enlivenObjects(payload.objects));
      },
      renderAll: () => undefined,
      requestRenderAll: () => undefined,
    };
    const imageHydration = vi.spyOn(FabricImage, 'fromObject').mockResolvedValue(image as never);
    const loaded = await createFabricCanvasDocumentPort(restoredCanvas as never)
      .loadCanvasDocument(JSON.parse(JSON.stringify(exported)));
    imageHydration.mockRestore();
    expect(loaded).toBe(true);
    expect(restoredObjects).toHaveLength(2);

    const runtime = new EditorHouseVisualRuntime<CanvasGroup>();
    runtime.initialize({
      getHouseGroups: () => restoredObjects.filter((object): object is CanvasGroup =>
        (object as CanvasGroup).myType === 'house'),
      includesGroup: (group) => restoredObjects.includes(group),
      requestRenderAll: () => undefined,
    });
    const house: HouseState = {
      id: 'qa17', houseType: 'tipo6', pilotis: {}, terrainType: 0,
      views: {top: [{instanceId: 'vista-top-qa'}], front: [], back: [], side1: [], side2: []},
      sideMappings: {top: 'front', bottom: 'back', left: 'side1', right: 'side1'},
      preAssignedSides: {},
    };
    const projection = createHouse3DProjectionFromCanvasHouse(runtime.createRuntimeHouseSnapshot(house));
    expect(projection?.houseType).toBe('tipo6');
    expect(projection?.hasHouseViews).toBe(true);

    const viewer3D = {cameraPose: null, wallColor: '#bc6c47', hideBelowTerrain: true};
    expect(normalizeHouseDrawingViewer3D(JSON.parse(JSON.stringify(viewer3D)))).toEqual(viewer3D);
  }, 15000);
});
