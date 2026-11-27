import {describe, expect, it, vi} from 'vitest';
import {Canvas, FabricImage, Group, Polygon, Rect, Text, util} from 'fabric';
import {createHouseTop} from '@/components/rac-editor/@canvas/lib/factory/house/house-top.strategy.ts';
import {getCanvasGroupObjects, toCanvasGroup, toCanvasObject, type CanvasGroup} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {createConfiguredHouseViewGroup} from '@/components/rac-editor/@canvas/lib/house-view-groups.ts';
import {createFabricCanvasDocumentPort} from './fabric-canvas-document-port.ts';
import {EditorHouseVisualRuntime} from '@/components/rac-editor/lib/editor-house-visual-runtime.ts';
import {createHouse3DProjectionFromCanvasHouse} from '@/components/rac-editor/@canvas/lib/house-3d-projection.ts';
import {normalizeHouseDrawingViewer3D, type HouseDrawingCanvasDocument} from '@/shared/types/house-drawing-document.ts';
import {HOUSE_2D_STYLE, PILOTI_CORNER_IDS, PILOTI_MASTER_STYLE} from '@/shared/config.ts';
import {getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '../../lib/piloti-plan-label.ts';
import type {HouseState} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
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
      metadata: {isContraventamento: true},
    });
    const legacyCornerRadii = new Map<string, number>();
    const intermediateId = 'piloti_1_0';
    for (const child of children) {
      if (child.metadata?.isPilotiNameLabel && child.style) delete child.style.backgroundColor;
      const id = child.metadata?.pilotiId;
      if (typeof id !== 'string') continue;
      if (child.metadata?.isPilotiCircle && id === intermediateId) child.metadata.pilotiNivel = .82;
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
    expect(radiusById(toCanvasGroup(canvas.getObjects()[0])!)).toEqual(radiusById(restored));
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
  const fabricExport = vi.spyOn(Canvas.prototype, 'toDataURL').mockImplementation(() => {
    throw new DOMException('A captura Fabric indisponível neste teste.', 'SecurityError');
  });
  const contextPrototype = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')!);
  const fillText = vi.spyOn(contextPrototype, 'fillText');
  const toDataURL = HTMLCanvasElement.prototype.toDataURL;
  let paintedText: unknown[] = [];
  const fallbackExport = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockImplementation(function(this: HTMLCanvasElement, ...args) {
      const context = this.getContext('2d');
      paintedText = fillText.mock.calls.filter((_, index) => fillText.mock.contexts[index] === context).map(([text]) => text);
      return toDataURL.apply(this, args);
    });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  try {
    const port = createFabricCanvasDocumentPort(canvas);
    await expect(port.exportSafeImageDataUrl({showPilotiLabelsOnTopView: false})).resolves.toMatch(/^data:image\/png/);
    expect(paintedText).toEqual(expect.arrayContaining(['2,2', '0,87']));
    expect(paintedText).not.toContain('A1');
    expect(paintedText).not.toContain('Nível = 0,87');
    await expect(port.exportSafeImageDataUrl({showPilotiLabelsOnTopView: true})).resolves.toMatch(/^data:image\/png/);
    expect(paintedText).toEqual(expect.arrayContaining(['A1', '2,2', '0,87']));
  } finally {
    warn.mockRestore();
    fallbackExport.mockRestore();
    fillText.mockRestore();
    fabricExport.mockRestore();
    await canvas.dispose();
  }
});

it.each([1, 2])('corrige a elevação independente salva na versão %i e preserva a posição do piso', async (geometryVersion) => {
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
  const elevation = (viewType: 'side1' | 'back') => {
    const {instanceId, part, side} = house.views[viewType][0];
    return createConfiguredHouseViewGroup({
      canvas, houseType: house.houseType, houseDefinition, pilotis, frontSide: 'left',
      terrainType: house.terrainType, viewType, instanceId, part, side,
    });
  };
  const floors = (group: CanvasGroup) => getCanvasGroupObjects(group).filter((object) => object.isHouseFoundation);
  const floorAnchor = (group: CanvasGroup) => {
    const [left, right] = floors(group)[0].getCoords();
    return left.midPointFrom(right);
  };
  const bathroom = elevation('side1');
  const contact = elevation('back');
  bathroom.set({left: 270, top: 500, scaleX: 1.2, scaleY: 0.9, angle: 15});
  bathroom.resilientElevationGeometryVersion = geometryVersion;
  bathroom.remove(floors(bathroom)[1]);
  canvas.add(bathroom, contact);
  const anchor = floorAnchor(bathroom);
  const port = createFabricCanvasDocumentPort(canvas);
  try {
    const saved = JSON.parse(JSON.stringify(port.exportCanvasDocument()));
    expect(await port.loadCanvasDocument(saved)).toBe(true);
    port.applyHouseDefinition?.(house);
    const [updated, hidden] = canvas.getObjects().map(toCanvasGroup);
    expect(updated).toMatchObject({houseInstanceId: 'bathroom', scaleX: 1.2, scaleY: 0.9, angle: 15, resilientElevationGeometryVersion: 3});
    expect(hidden).toMatchObject({houseInstanceId: 'contact', visible: false, evented: false});
    expect(floors(updated!)).toHaveLength(2);
    expect(getCanvasGroupObjects(updated!).some((object) => object.isGroundLine)).toBe(true);
    expect(floorAnchor(updated!).x).toBeCloseTo(anchor.x, 1);
    expect(floorAnchor(updated!).y).toBeCloseTo(anchor.y, 1);
  } finally {
    await canvas.dispose();
  }
});

it('atualiza uma elevação combinada legada sem alterar sua escala após redimensionar a planta', async () => {
  const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
  const houseDefinition = DEFAULT_RESILIENT_DEFINITION;
  const pilotis = Object.fromEntries(getResilientGeometry(houseDefinition).supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
  const house: HouseState = {
    id: 'qa-combinada', houseType: 'resiliente18', houseDefinition, pilotis, terrainType: 1,
    preAssignedSides: {front: 'left'}, sideMappings: {left: 'front', right: null, top: null, bottom: null},
    views: {top: [{instanceId: 'planta'}], front: [{instanceId: 'combinada', side: 'left'}], back: [], side1: [], side2: []},
  };
  const params = {canvas, houseType: house.houseType, houseDefinition, pilotis, terrainType: house.terrainType, frontSide: 'left'} as const;
  const elevation = createConfiguredHouseViewGroup({...params, viewType: 'front', instanceId: 'combinada', side: 'left'});
  delete elevation.resilientElevationGeometryVersion;
  elevation.set({left: 380, top: 420, scaleX: 1.25, scaleY: 0.9, angle: 12});
  const drawObjects = (group: CanvasGroup) => getCanvasGroupObjects(group);
  const roofBands = (group: CanvasGroup) => drawObjects(group)
    .filter((object) => !object.isGroundElement && object instanceof Polygon);
  roofBands(elevation).forEach((object) => object.set({fill: '#eee'}));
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
    expect(await port.loadCanvasDocument(JSON.parse(JSON.stringify(port.exportCanvasDocument())))).toBe(true);
    port.applyHouseDefinition?.(house);
    const [restoredPlant, restoredElevation, restoredAnnotation] = canvas.getObjects();
    const rebuilt = toCanvasGroup(restoredElevation)!;
    expect(restoredPlant).toMatchObject({scaleX: 2, scaleY: 1.6});
    expect(restoredAnnotation).toMatchObject({text: 'Anotação', left: 10, top: 20});
    expect(rebuilt).toMatchObject({houseInstanceId: 'combinada', scaleX: 1.25, scaleY: 0.9, angle: 12, resilientElevationGeometryVersion: 3});
    expect(rebuilt.houseViewPart).toBeUndefined();
    expect(bodyWidth(rebuilt)).toBeCloseTo(originalWidth);
    expect(floorAnchor(rebuilt).x).toBeCloseTo(originalAnchor.x, 1);
    expect(floorAnchor(rebuilt).y).toBeCloseTo(originalAnchor.y, 1);
    expect(roofBands(rebuilt).map(({fill}) => fill)).toEqual(['#B6D7EC', '#B6D7EC']);
    expect(drawObjects(rebuilt).filter(({isHouseFoundation}) => isHouseFoundation)).toHaveLength(2);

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
