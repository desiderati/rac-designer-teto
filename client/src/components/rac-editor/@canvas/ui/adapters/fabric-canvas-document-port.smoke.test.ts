import {afterEach, describe, expect, it, vi} from 'vitest';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
import {HOUSE_DRAWING_CANVAS_SCHEMA_VERSION, type HouseDrawingCanvasDocument} from '@/shared/types/house-drawing-document.ts';
import {Image as FabricImage} from 'fabric';
import {triangleStrategy} from '../../lib/factory/elements/geometry.strategy.ts';
import {createFabricCanvasDocumentPort, sanitizeCanvasDocumentForSafeExport} from './fabric-canvas-document-port.ts';
import {
  HOUSE_2D_STYLE,
  PILOTI_MASTER_STYLE,
  PILOTI_STYLE,
  PILOTI_VISUAL_FEEDBACK_COLORS,
} from '@/shared/config.ts';

type TestCanvasObject = {
  dirty: boolean;
  stroke?: string;
  strokeWidth?: number;
  strokeUniform?: boolean;
  set: ReturnType<typeof vi.fn>;
} & Record<string, unknown>;

function createHouseGroup(children: any[] = []) {
  return {
    type: 'group',
    myType: 'house',
    objectCaching: true,
    getObjects: vi.fn(() => children),
    getCanvasObjects: vi.fn(() => children),
    setControlsVisibility: vi.fn(),
    setCoords: vi.fn(),
  };
}

function createCanvasObject(props: Record<string, unknown>): TestCanvasObject {
  return {
    dirty: false,
    set: vi.fn(function set(this: Record<string, unknown>, patch: Record<string, unknown>) {
      Object.assign(this, patch);
    }),
    ...props,
  };
}

describe('fabric-canvas-document-port.ts', () => {
  it('reabre a porta antiga junto à fachada com a escada na mesma posição', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const centered = {originX: 'center', originY: 'center'};
    const stairGeometry = {left: 0, top: 95, width: 40, height: 30};
    const document = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'plan', kind: 'house', shape: 'group', metadata: {houseViewType: 'top'},
        children: [
          {
            id: 'body', kind: 'rect', shape: 'rect', style: centered,
            geometry: {left: 0, top: 0, width: 305, height: 150}, metadata: {isHouseBody: true},
          },
          {
            id: 'door', kind: 'group', shape: 'group', style: centered,
            geometry: {left: 0, top: 116, width: 41.5, height: 11.5},
            metadata: {isTopDoorMarker: true, doorMarkerSide: 'bottom'},
            children: [{id: 'door-outline', kind: 'rect', shape: 'rect', style: {strokeUniform: true, strokeWidth: 1.5}}],
          },
          {
            id: 'piloti', kind: 'piloti', shape: 'circle', style: {...centered, strokeWidth: 2},
            geometry: {left: 0, top: 69, radius: 8}, metadata: {isPilotiCircle: true, pilotiId: 'piloti_1_2'},
          },
          {id: 'stair', kind: 'group', shape: 'group', style: centered, geometry: stairGeometry, metadata: {isAutoStairs: true}},
        ],
      }],
    } satisfies HouseDrawingCanvasDocument;

    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument(document)).resolves.toBe(true);
    expect(canvas.loadFromJSON).toHaveBeenCalledWith({objects: [expect.objectContaining({
      editorObjectId: 'plan',
      objects: [
        expect.objectContaining({editorObjectId: 'body'}),
        expect.objectContaining({editorObjectId: 'stair', ...stairGeometry}),
        expect.objectContaining({editorObjectId: 'door', left: 0, top: 80}),
        expect.objectContaining({editorObjectId: 'piloti', top: expect.closeTo(62.83), radius: 9.92}),
        expect.objectContaining({editorObjectId: 'piloti-size', isPilotiText: true, text: '1,0'}),
        expect.objectContaining({editorObjectId: 'piloti-level', isPilotiNivelText: true, text: '0,20'}),
      ],
    })]});
    expect(document.objects[0].children[1].geometry.top).toBe(116);
  });

  it.each([false, true])('atualiza o fundo e os detalhes da planta salva com metadado do banheiro = %s', async (tagged) => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const staticDetail = {selectable: false, evented: false};
    const footprintStyle = {...staticDetail, fill: HOUSE_2D_STYLE.surfaceBackgroundColor, strokeWidth: 0};
    const bathroomMetadata = tagged ? {isResilientBathroomFootprint: true} : undefined;
    const bathroomStyle = tagged ? {...footprintStyle, fill: '#eff9fc'} : footprintStyle;
    const window = {
      id: 'window', kind: 'line', shape: 'line', geometry: {x1: 0, x2: 8},
      style: {...staticDetail, stroke: '#1587ab', strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth + 1},
    };
    const userText = {id: 'annotation', kind: 'text', shape: 'text', text: 'Pia', style: staticDetail};
    const document = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'plan', kind: 'house', shape: 'group', geometry: {left: 169, top: 87, angle: 11, scaleX: 1.4},
        metadata: {houseViewType: 'top', houseInstanceId: 'existing-top'},
        children: [
          {id: 'body', kind: 'rect', shape: 'rect', style: footprintStyle, metadata: {isHouseBody: true}},
          {id: 'bathroom', kind: 'rect', shape: 'rect', style: bathroomStyle, metadata: bathroomMetadata},
          {
            id: 'bathroom-piloti', kind: 'piloti', shape: 'circle', geometry: {left: 4, top: 5},
            metadata: {isPilotiCircle: true, pilotiId: 'bathroom_1'},
          },
          ...[1, 2, 3, 4].map((index) => ({
            id: `label-${index}`, kind: 'pilotiNameLabel', shape: 'text', text: `Banheiro ${index}`,
            metadata: {isPilotiNameLabel: true, pilotiId: `bathroom_${index}`},
          })),
          window,
          {id: 'fixture', kind: 'rect', shape: 'rect', style: {...staticDetail, fill: '#eff9fc'}},
          {id: 'fixture-label', kind: 'text', shape: 'text', text: 'Pia', style: staticDetail},
          {id: 'door', kind: 'group', shape: 'group', metadata: {isTopDoorMarker: true}},
        ],
      }, userText],
    } satisfies HouseDrawingCanvasDocument;

    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument(document)).resolves.toBe(true);

    expect(canvas.loadFromJSON).toHaveBeenCalledWith({objects: [
      expect.objectContaining({
        editorObjectId: 'plan', left: 169, top: 87, angle: 11, scaleX: 1.4, houseInstanceId: 'existing-top',
        objects: [
          expect.objectContaining({editorObjectId: 'body', fill: HOUSE_2D_STYLE.surfaceBackgroundColor}),
          expect.objectContaining({
            editorObjectId: 'bathroom', fill: HOUSE_2D_STYLE.bathroomElevationBackgroundColor, isResilientBathroomFootprint: true,
          }),
          expect.objectContaining({
            editorObjectId: 'window', x1: 0, x2: 8,
            stroke: HOUSE_2D_STYLE.outlineStrokeColor, strokeWidth: HOUSE_2D_STYLE.outlineStrokeWidth,
          }),
          expect.objectContaining({editorObjectId: 'door', isTopDoorMarker: true}),
          expect.objectContaining({editorObjectId: 'bathroom-piloti', pilotiId: 'bathroom_1'}),
          ...[1, 2, 3, 4].map((index) => expect.objectContaining({
            editorObjectId: `label-${index}`, text: `BA${index}`, pilotiId: `bathroom_${index}`,
          })),
        ],
      }),
      expect.objectContaining({editorObjectId: 'annotation', text: 'Pia'}),
    ]});
    expect(window.style.stroke).toBe('#1587ab');
    expect(footprintStyle.fill).toBe(HOUSE_2D_STYLE.surfaceBackgroundColor);
  });

  it('reabre a numeração por linha e os nomes voltados para dentro, preservando IDs e níveis do banheiro', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const positions = [
      {left: 20, top: 60, label: 'BA4', labelTop: 45.8},
      {left: 20, top: 10, label: 'BA2', labelTop: 24.2},
      {left: -60, top: 60, label: 'BA3', labelTop: 45.8},
      {left: -60, top: 10, label: 'BA1', labelTop: 24.2},
    ];
    const document = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'plan', kind: 'house', shape: 'group', metadata: {houseViewType: 'top'},
        children: positions.flatMap(({left, top}, index) => {
          const pilotiId = `bathroom_${index + 1}`;
          return [
            {id: pilotiId, kind: 'piloti', shape: 'circle', geometry: {left, top, radius: 5},
              style: {originX: 'center', originY: 'center'}, metadata: {pilotiId, isPilotiCircle: true, pilotiNivel: index / 10}},
            {id: `label-${pilotiId}`, kind: 'pilotiNameLabel', shape: 'text', text: `BA${index + 1}`,
              geometry: {left: 999, top: -40, height: 10}, metadata: {pilotiId, isPilotiNameLabel: true}},
          ];
        }),
      }],
    } satisfies HouseDrawingCanvasDocument;

    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument(document)).resolves.toBe(true);
    expect(canvas.loadFromJSON).toHaveBeenCalledWith({objects: [
      expect.objectContaining({
        objects: expect.arrayContaining(positions.flatMap(({left, top, label, labelTop}, index) => {
          const pilotiId = `bathroom_${index + 1}`;
          return [
            expect.objectContaining({left, top, radius: 6.2, pilotiId, pilotiNivel: index / 10}),
            expect.objectContaining({left, top: expect.closeTo(labelTop), pilotiId, isPilotiNameLabel: true, text: label}),
            expect.objectContaining({pilotiId, isPilotiText: true, text: '1,0', visible: true}),
            expect.objectContaining({pilotiId, isPilotiNivelText: true, text: `0,${index}0`, visible: true}),
          ];
        })),
      }),
    ]});
  });

  it('migra os níveis legados para dentro dos círculos ampliados ao reabrir', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const savedCorners = [
      {pilotiId: 'piloti_0_0', text: 'A1', left: 20, top: 20, nameTop: 37.92},
      {pilotiId: 'piloti_3_2', text: 'C4', left: 80, top: 100, nameTop: 82.08},
    ];
    const document = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'plan', kind: 'house', shape: 'group', metadata: {houseViewType: 'top'},
        children: savedCorners.flatMap(({pilotiId, text, left, top}) => ([
          {id: pilotiId, kind: 'piloti', shape: 'circle', geometry: {left, top, radius: 8},
            style: {originX: 'center', originY: 'center'}, metadata: {pilotiId, isPilotiCircle: true}},
          {id: `name-${pilotiId}`, kind: 'pilotiNameLabel', shape: 'text', text,
            geometry: {left, top: top + 30, height: 10}, metadata: {pilotiId, isPilotiNameLabel: true}},
          {id: `level-${pilotiId}`, kind: 'pilotiNivelText', shape: 'text', text: 'Nível = 0,35',
            geometry: {left, top: top - 30, height: 8}, metadata: {pilotiId, isPilotiNivelText: true}},
        ])),
      }],
    } satisfies HouseDrawingCanvasDocument;

    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument(document)).resolves.toBe(true);
    expect(canvas.loadFromJSON).toHaveBeenCalledWith({objects: [
      expect.objectContaining({
        objects: expect.arrayContaining(savedCorners.flatMap(({pilotiId, text, left, top, nameTop}) => [
          expect.objectContaining({left, top, radius: 9.92, pilotiId, isPilotiCircle: true}),
          expect.objectContaining({left, top: expect.closeTo(nameTop), pilotiId, text, isPilotiNameLabel: true}),
          expect.objectContaining({left, top: expect.closeTo(top - 3.3728), pilotiId, text: '1,0', isPilotiText: true}),
          expect.objectContaining({left, top: expect.closeTo(top + 3.8688), pilotiId, text: '0,35', isPilotiNivelText: true}),
        ])),
      }),
    ]});
  });

  it('sinaliza omissão de imagem externa para evitar cache de captura incompleta', async () => {
    vi.spyOn(FabricImage, 'fromURL').mockRejectedValueOnce(new Error('imagem temporariamente indisponível'));
    const source = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{id: 'external-1', kind: 'image', shape: 'image', resource: {src: 'https://example.net/image.png'}}],
    } satisfies HouseDrawingCanvasDocument;

    const failed = await sanitizeCanvasDocumentForSafeExport(source);

    expect(failed.document.objects).toEqual([]);
    expect(failed.hasOmittedRasterSources).toBe(true);
  });

  it('preserva o restante do desenho quando uma imagem privada não pode ser autenticada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: false, status: 401}));
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{id: 'private', kind: 'image', shape: 'image', resource: {src: '/manus-storage/private.png'}}],
    })).resolves.toBe(true);
    expect(canvas.clear).toHaveBeenCalledOnce();
    expect(canvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [expect.objectContaining({src: expect.stringMatching(/^data:image\/gif;base64,/)})],
    });
  });

  it('preserva objetos válidos quando um objeto incompatível quebra a primeira restauração', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn(async ({objects}: {objects: Array<{editorObjectId?: string}>}) => {
        if (objects.some((object) => object.editorObjectId === 'legacy-object')) {
          throw new Error('objeto legado incompatível');
        }
      }),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    await expect(createFabricCanvasDocumentPort(canvas as never).loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [
        {id: 'house-top-1', kind: 'house', shape: 'group', children: []},
        {id: 'legacy-object', kind: 'pilotiNivelText', shape: 'itext'},
      ],
    })).resolves.toBe(true);

    expect(canvas.clear).toHaveBeenCalled();
    expect(canvas.loadFromJSON).toHaveBeenLastCalledWith({objects: [expect.any(Object)]});
  });

  it('bloqueia exportação após omissão no topo ou em grupo, inclusive por outra porta, até carga completa', async () => {
    const hasLegacy = (objects: Array<Record<string, unknown>>): boolean => objects.some((object) =>
      object.editorObjectId === 'legacy-object'
      || (Array.isArray(object.objects) && hasLegacy(object.objects as Array<Record<string, unknown>>)));
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn(async ({objects}: {objects: Array<Record<string, unknown>>}) => {
        if (hasLegacy(objects)) throw new Error('objeto legado incompatível');
      }),
      getObjects: vi.fn(() => []),
      toJSON: vi.fn(() => ({objects: []})),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const port = createFabricCanvasDocumentPort(canvas as never);
    const otherPort = createFabricCanvasDocumentPort(canvas as never);
    const valid = {id: 'valid', kind: 'wall', shape: 'rect'} as const;
    const legacy = {id: 'legacy-object', kind: 'pilotiNivelText', shape: 'itext'} as const;

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [valid, legacy],
    })).resolves.toBe(true);
    expect(canvas.loadFromJSON).toHaveBeenLastCalledWith({objects: [expect.objectContaining({editorObjectId: 'valid'})]});
    expect(() => otherPort.exportCanvasDocument()).toThrow('não foi carregado por completo');

    await expect(otherPort.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{id: 'group', kind: 'house', shape: 'group', children: [valid, legacy]}],
    })).resolves.toBe(true);
    expect(canvas.loadFromJSON).toHaveBeenLastCalledWith({objects: [
      expect.objectContaining({objects: [expect.objectContaining({editorObjectId: 'valid'})]}),
    ]});
    expect(() => port.exportCanvasDocument()).toThrow('não foi carregado por completo');

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [valid],
    })).resolves.toBe(true);
    expect(otherPort.exportCanvasDocument()).toEqual({schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION, objects: []});
  });

  it('impede snapshot vazio após falha integral da carga, inclusive em porta recriada, até restaurar por completo', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockRejectedValue(new Error('Fabric indisponível')),
      getObjects: vi.fn(() => []),
      toJSON: vi.fn(() => ({objects: []})),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const document = {
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{id: 'valid', kind: 'wall', shape: 'rect'}],
    } satisfies HouseDrawingCanvasDocument;
    const port = createFabricCanvasDocumentPort(canvas as never);

    const loading = port.loadCanvasDocument(document);
    expect(() => createFabricCanvasDocumentPort(canvas as never).exportCanvasDocument())
      .toThrow('não foi carregado por completo');
    await expect(loading).resolves.toBe(false);
    expect(canvas.clear).toHaveBeenCalled();
    expect(() => createFabricCanvasDocumentPort(canvas as never).exportCanvasDocument())
      .toThrow('não foi carregado por completo');
    expect(canvas.toJSON).not.toHaveBeenCalled();

    canvas.loadFromJSON.mockResolvedValue(undefined);
    canvas.renderAll.mockImplementationOnce(() => {throw new Error('renderização interrompida');});
    await expect(port.loadCanvasDocument(document)).rejects.toThrow('renderização interrompida');
    expect(() => createFabricCanvasDocumentPort(canvas as never).exportCanvasDocument())
      .toThrow('não foi carregado por completo');

    await expect(port.loadCanvasDocument(document)).resolves.toBe(true);
    expect(createFabricCanvasDocumentPort(canvas as never).exportCanvasDocument())
      .toEqual({schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION, objects: []});
  });

  it('serializa o canvas como documento visual canônico', () => {
    const canvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Group',
          myType: 'house',
          editorObjectId: 'house-top-1',
          houseInstanceId: 'view-top-1',
          left: 10,
          top: 20,
          objects: [{type: 'Rect', myType: 'wallBody', width: 30, height: 40}],
        }],
      })),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    expect(port.exportCanvasDocument()).toEqual({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'house-top-1',
        kind: 'house',
        shape: 'group',
        geometry: {left: 10, top: 20},
        style: undefined,
        text: undefined,
        metadata: {houseInstanceId: 'view-top-1'},
        resource: undefined,
        children: [{
          id: 'wallBody-0-0',
          kind: 'wallBody',
          shape: 'rect',
          geometry: {width: 30, height: 40},
          style: undefined,
          text: undefined,
          metadata: undefined,
          resource: undefined,
          children: undefined,
        }],
      }],
    });
  });

  it('carrega documento visual, atualiza grupos de casa e renderiza novamente', async () => {
    const houseGroup = createHouseGroup();
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => [houseGroup]),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'house-top-1',
        kind: 'house',
        shape: 'group',
        metadata: {houseInstanceId: 'view-top-1'},
        children: [],
      }],
    })).resolves.toBe(true);

    expect(canvas.clear).toHaveBeenCalled();
    expect(canvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'group',
        houseInstanceId: 'view-top-1',
        myType: 'house',
        editorObjectId: 'house-top-1',
        objects: [],
      }],
    });
    expect(houseGroup.setControlsVisibility).toHaveBeenCalledWith({mt: false, mb: false, ml: false, mr: false});
    expect(canvas.renderAll).toHaveBeenCalled();
  });

  it('reidrata textos sem conteÃºdo como string vazia para o Fabric', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'house-top-1',
        kind: 'house',
        shape: 'group',
        children: [{
          id: 'empty-label-1',
          kind: 'pilotiNivelText',
          shape: 'itext',
        }],
      }],
    })).resolves.toBe(true);

    expect(canvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'group',
        myType: 'house',
        editorObjectId: 'house-top-1',
        objects: [{
          type: 'itext',
          text: '',
          myType: 'pilotiNivelText',
          editorObjectId: 'empty-label-1',
        }],
      }],
    });
  });

  it('preserva identidade e metadados no round trip documental do canvas', async () => {
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Group',
          myType: 'house',
          editorObjectId: 'house-front-1',
          houseInstanceId: 'view-front-1',
          houseViewType: 'front',
          houseSide: 'top',
          left: 100,
          top: 200,
          fill: '#ffffff',
          objects: [{
            type: 'Polygon',
            myType: 'wallShape',
            editorObjectId: 'wall-polygon-1',
            points: [
              {x: 0, y: 20},
              {x: 20, y: 0},
              {x: 40, y: 20},
            ],
            left: 10,
            top: 15,
            fill: '#222222',
          }],
        }],
      })),
    };
    const targetCanvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => [createHouseGroup()]),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();
    const loaded = await createFabricCanvasDocumentPort(targetCanvas as any).loadCanvasDocument(exported!);

    expect(loaded).toBe(true);
    expect(exported?.objects[0]).toMatchObject({
      id: 'house-front-1',
      kind: 'house',
      shape: 'group',
      geometry: {left: 100, top: 200},
      style: {fill: '#ffffff'},
      metadata: {
        houseInstanceId: 'view-front-1',
        houseViewType: 'front',
        houseSide: 'top',
      },
    });
    expect(exported?.objects[0].children?.[0]).toMatchObject({
      id: 'wall-polygon-1',
      kind: 'wallShape',
      shape: 'polygon',
      geometry: {
        left: 10,
        top: 15,
        points: [
          {x: 0, y: 20},
          {x: 20, y: 0},
          {x: 40, y: 20},
        ],
      },
    });
    expect(targetCanvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'group',
        left: 100,
        top: 200,
        fill: '#ffffff',
        houseInstanceId: 'view-front-1',
        houseViewType: 'front',
        houseSide: 'top',
        myType: 'house',
        editorObjectId: 'house-front-1',
        objects: [{
          type: 'polygon',
          points: [
            {x: 0, y: 20},
            {x: 20, y: 0},
            {x: 40, y: 20},
          ],
          left: 10,
          top: 15,
          fill: '#222222',
          myType: 'wallShape',
          editorObjectId: 'wall-polygon-1',
        }],
      }],
    });
  });

  it('preserva ordem de pintura de texto para rótulos com contorno', async () => {
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Group',
          myType: 'water',
          editorObjectId: 'water-1',
          objects: [{
            type: 'Text',
            myType: 'waterLabel',
            editorObjectId: 'water-label-1',
            text: 'Água',
            fill: '#0092dd',
            stroke: 'white',
            strokeWidth: 2,
            paintFirst: 'stroke',
          }],
        }],
      })),
    };
    const targetCanvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();
    const loaded = await createFabricCanvasDocumentPort(targetCanvas as any).loadCanvasDocument(exported!);

    expect(loaded).toBe(true);
    expect(exported?.objects[0].children?.[0]).toMatchObject({
      kind: 'waterLabel',
      style: {
        fill: '#0092dd',
        stroke: 'white',
        strokeWidth: 2,
        paintFirst: 'stroke',
      },
    });
    expect(targetCanvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'group',
        myType: 'water',
        editorObjectId: 'water-1',
        objects: [{
          type: 'text',
          fill: '#0092dd',
          stroke: 'white',
          strokeWidth: 2,
          paintFirst: 'stroke',
          myType: 'waterLabel',
          editorObjectId: 'water-label-1',
          text: 'Água',
        }],
      }],
    });
  });

  it('serializa a fonte canvas do Pattern de água para preservar as ondas', () => {
    const toDataURL = vi.fn(() => 'data:image/png;base64,waves');
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Rect',
          myType: 'waterBody',
          editorObjectId: 'water-body-1',
          fill: {type: 'pattern', repeat: 'repeat-x', source: {toDataURL}},
        }],
      })),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();

    expect(toDataURL).toHaveBeenCalledWith('image/png');
    expect(exported?.objects[0]).toMatchObject({
      kind: 'waterBody',
      style: {
        fill: {
          type: 'pattern',
          source: 'data:image/png;base64,waves',
          crossOrigin: 'anonymous',
        },
      },
    });
  });

  it('preserva variante semântica de rua no documento visual', async () => {
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Group',
          myType: 'street',
          editorObjectId: 'street-1',
          streetVariant: 'corner',
          objects: [{
            type: 'Rect',
            myType: 'streetBody',
            width: 220,
            height: 72,
            fill: '#9ca3af',
          }],
        }],
      })),
    };
    const targetCanvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();
    const loaded = await createFabricCanvasDocumentPort(targetCanvas as any).loadCanvasDocument(exported!);

    expect(loaded).toBe(true);
    expect(exported?.objects[0]).toMatchObject({
      id: 'street-1',
      kind: 'street',
      shape: 'group',
      metadata: {streetVariant: 'corner'},
    });
    expect(targetCanvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'group',
        streetVariant: 'corner',
        myType: 'street',
        editorObjectId: 'street-1',
        objects: [{
          type: 'rect',
          width: 220,
          height: 72,
          fill: '#9ca3af',
          myType: 'streetBody',
          editorObjectId: 'streetBody-0-0',
        }],
      }],
    });
  });

  it('reanexa normalizacao de scaling em muros restaurados do documento visual', async () => {
    const wallGroup = {
      type: 'group',
      myType: 'wall',
      getObjects: vi.fn(() => []),
      on: vi.fn(),
      setCoords: vi.fn(),
    };
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => [wallGroup]),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'wall-1',
        kind: 'wall',
        shape: 'group',
      }],
    })).resolves.toBe(true);

    expect(wallGroup.on).toHaveBeenCalledWith('scaling', expect.any(Function));
  });

  it('reposiciona o texto de uma forma antiga ao carregar o desenho sem alterar o corpo', async () => {
    const group = triangleStrategy.create({width: 800, height: 600} as any);
    const body = group.getObjects().find((child) => child.myType === 'wallBody')!;
    const label = group.getObjects().find((child) => child.myType === 'wallLabel')!;
    label.set({text: 'Terreno', top: 120, visible: true});
    const bodyCenter = body.getCenterPoint();
    const canvas = {
      clear: vi.fn(), loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => [group]), renderAll: vi.fn(), requestRenderAll: vi.fn(),
    };
    await createFabricCanvasDocumentPort(canvas as any).loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{id: 'triangle-1', kind: 'triangle', shape: 'group'}],
    });
    expect(label.top - body.top).toBeCloseTo(body.getScaledHeight() * 0.22);
    expect(label.top - body.top + label.getScaledHeight() / 2).toBeLessThan(body.height / 2);
    expect(body.getCenterPoint().x).toBeCloseTo(bodyCenter.x);
    expect(body.getCenterPoint().y).toBeCloseTo(bodyCenter.y);
  });

  it('recusa documento visual com payload opaco antes de tocar o canvas', async () => {
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn(),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'house-top-1',
        kind: 'house',
        shape: 'group',
        payload: {type: 'group'},
      }],
    } as any)).resolves.toBe(false);

    expect(canvas.clear).not.toHaveBeenCalled();
    expect(canvas.loadFromJSON).not.toHaveBeenCalled();
  });

  it('preserva recurso de imagem usado por snapshot 3D', async () => {
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Image',
          myType: 'snapshot3d',
          editorObjectId: 'snapshot-1',
          src: 'data:image/png;base64,abc',
          crossOrigin: 'anonymous',
          left: 200,
          top: 120,
          width: 640,
          height: 480,
          scaleX: 0.5,
          scaleY: 0.5,
        }],
      })),
    };
    const targetCanvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();
    const loaded = await createFabricCanvasDocumentPort(targetCanvas as any).loadCanvasDocument(exported!);

    expect(loaded).toBe(true);
    expect(exported?.objects[0]).toMatchObject({
      id: 'snapshot-1',
      kind: 'snapshot3d',
      shape: 'image',
      resource: {
        src: 'data:image/png;base64,abc',
        crossOrigin: 'anonymous',
      },
    });
    expect(targetCanvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'image',
        left: 200,
        top: 120,
        width: 640,
        height: 480,
        scaleX: 0.5,
        scaleY: 0.5,
        src: 'data:image/png;base64,abc',
        crossOrigin: 'anonymous',
        myType: 'snapshot3d',
        editorObjectId: 'snapshot-1',
      }],
    });
  });

  it('substitui base64 por referência do Storage quando o snapshot foi persistido', () => {
    const sourceCanvas = {
      toJSON: vi.fn(() => ({
        objects: [{
          type: 'Image',
          myType: 'image',
          editorObjectId: 'snapshot-storage-1',
          src: 'data:image/png;base64,abc',
          storageUrl: '/manus-storage/rac-designer-teto/generated/house.png',
        }],
      })),
    };

    const exported = createFabricCanvasDocumentPort(sourceCanvas as any).exportCanvasDocument();

    expect(exported?.objects[0].resource).toEqual({
      src: '/manus-storage/rac-designer-teto/generated/house.png',
      storageUrl: '/manus-storage/rac-designer-teto/generated/house.png',
    });
  });

  it('reidrata imagens legadas do Storage pelo proxy same-origin para não contaminar a exportação', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ok: true, blob: async () => new Blob(['image'], {type: 'image/png'})});
    vi.stubGlobal('fetch', fetchMock);
    const canvas = {
      clear: vi.fn(),
      loadFromJSON: vi.fn().mockResolvedValue(undefined),
      getObjects: vi.fn(() => []),
      renderAll: vi.fn(),
      requestRenderAll: vi.fn(),
    };
    const port = createFabricCanvasDocumentPort(canvas as any);

    await expect(port.loadCanvasDocument({
      schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
      objects: [{
        id: 'legacy-upload-1',
        kind: 'image',
        shape: 'image',
        resource: {
          src: 'https://legacy.example.test/manus-storage/rac-designer-teto/unassigned/photos/foto.jpg',
          storageUrl: 'https://legacy.example.test/manus-storage/rac-designer-teto/unassigned/photos/foto.jpg',
        },
      }],
    })).resolves.toBe(true);

    expect(canvas.loadFromJSON).toHaveBeenCalledWith({
      objects: [{
        type: 'image',
        src: expect.stringMatching(/^data:image\/png;base64,/),
        storageUrl: '/api/private-storage/rac-designer-teto/unassigned/photos/foto.jpg',
        crossOrigin: 'anonymous',
        myType: 'image',
        editorObjectId: 'legacy-upload-1',
      }],
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/private-storage/rac-designer-teto/unassigned/photos/foto.jpg', expect.objectContaining({credentials: 'include', cache: 'no-cache'}));
  });

  it('serializa imagem baseada em canvas sem chamar toJSON ou toDataURL na fonte viva', () => {
    const sourceCanvas = document.createElement('canvas');
    Object.defineProperty(sourceCanvas, 'toDataURL', {
      value: vi.fn(() => {
        throw new DOMException('Tainted canvases may not be exported.', 'SecurityError');
      }),
    });
    const image = {
      type: 'image',
      myType: 'image',
      editorObjectId: 'canvas-image-1',
      storageUrl: '/manus-storage/temp/house-3d/illustration.png',
      getElement: vi.fn(() => sourceCanvas),
    };
    const canvas = {
      toJSON: vi.fn(() => {
        throw new Error('toJSON não deveria ser chamado para exportação segura.');
      }),
      getObjects: vi.fn(() => [image]),
    };

    const exported = createFabricCanvasDocumentPort(canvas as any).exportCanvasDocument();

    expect(exported?.objects[0]).toMatchObject({
      id: 'canvas-image-1',
      shape: 'image',
      resource: {
        storageUrl: '/manus-storage/temp/house-3d/illustration.png',
      },
    });
    expect(sourceCanvas.toDataURL).not.toHaveBeenCalled();
    expect(canvas.toJSON).not.toHaveBeenCalled();
  });

  it('captura imagem descartando seleção ativa antes de exportar', () => {
    const canvas = {
      getObjects: vi.fn(() => []),
      getActiveObject: vi.fn(() => null),
      discardActiveObject: vi.fn(),
      setActiveObject: vi.fn(),
      renderAll: vi.fn(),
      toDataURL: vi.fn(() => 'data:image/png;base64,abc'),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    expect(port.exportImageDataUrl()).toBe('data:image/png;base64,abc');
    expect(canvas.discardActiveObject).toHaveBeenCalled();
    expect(canvas.renderAll).toHaveBeenCalled();
    expect(canvas.setActiveObject).not.toHaveBeenCalled();
  });

  it('captura imagem de exportação com seleção visual neutralizada e restaura o estado do editor', () => {
    const pilotiCircle = createCanvasObject({
      isPilotiCircle: true,
      pilotiIsMaster: false,
      fill: PILOTI_STYLE.fillColor,
      stroke: PILOTI_VISUAL_FEEDBACK_COLORS.emphasizedStrokeColor,
      strokeWidth: PILOTI_STYLE.selectedStrokeWidthTopView,
      strokeUniform: false,
      hoverCursor: 'pointer',
    });
    const masterPilotiRect = createCanvasObject({
      isPilotiRect: true,
      pilotiIsMaster: true,
      fill: PILOTI_MASTER_STYLE.fillColor,
      stroke: PILOTI_VISUAL_FEEDBACK_COLORS.focusedStrokeColor,
      strokeWidth: PILOTI_STYLE.selectedStrokeWidth,
      strokeUniform: true,
      hoverCursor: 'pointer',
    });
    const sideEdge = createCanvasObject({
      isHouseBorderEdge: true,
      stroke: PILOTI_VISUAL_FEEDBACK_COLORS.focusedStrokeColor,
      strokeWidth: PILOTI_STYLE.selectedStrokeWidthTopView,
      hoverCursor: 'pointer',
    });
    const houseGroup = createHouseGroup([pilotiCircle, masterPilotiRect, sideEdge]);
    const activeObject = houseGroup;
    const canvas = {
      getObjects: vi.fn(() => [houseGroup]),
      getActiveObject: vi.fn(() => activeObject),
      discardActiveObject: vi.fn(),
      setActiveObject: vi.fn(),
      renderAll: vi.fn(),
      toDataURL: vi.fn(() => {
        expect(pilotiCircle.stroke).toBe(PILOTI_STYLE.strokeColor);
        expect(pilotiCircle.strokeWidth).toBe(PILOTI_STYLE.strokeWidthTopView);
        expect(pilotiCircle.strokeUniform).toBe(true);
        expect(masterPilotiRect.stroke).toBe(PILOTI_MASTER_STYLE.strokeColor);
        expect(masterPilotiRect.strokeWidth).toBe(PILOTI_MASTER_STYLE.strokeWidth);
        expect(sideEdge.stroke).toBe(HOUSE_2D_STYLE.outlineStrokeColor);
        expect(sideEdge.strokeWidth).toBe(HOUSE_2D_STYLE.outlineStrokeWidth);
        return 'data:image/png;base64,clean';
      }),
    };

    const port = createFabricCanvasDocumentPort(canvas as any);

    expect(port.exportImageDataUrl()).toBe('data:image/png;base64,clean');
    expect(canvas.discardActiveObject).toHaveBeenCalledTimes(1);
    expect(canvas.setActiveObject).toHaveBeenCalledWith(activeObject);
    expect(pilotiCircle.stroke).toBe(PILOTI_VISUAL_FEEDBACK_COLORS.emphasizedStrokeColor);
    expect(pilotiCircle.strokeWidth).toBe(PILOTI_STYLE.selectedStrokeWidthTopView);
    expect(pilotiCircle.strokeUniform).toBe(false);
    expect(masterPilotiRect.stroke).toBe(PILOTI_VISUAL_FEEDBACK_COLORS.focusedStrokeColor);
    expect(masterPilotiRect.strokeWidth).toBe(PILOTI_STYLE.selectedStrokeWidth);
    expect(sideEdge.stroke).toBe(PILOTI_VISUAL_FEEDBACK_COLORS.focusedStrokeColor);
    expect(sideEdge.strokeWidth).toBe(PILOTI_STYLE.selectedStrokeWidthTopView);
  });
});
