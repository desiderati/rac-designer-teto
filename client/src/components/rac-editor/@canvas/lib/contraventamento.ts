import {Line, Rect} from 'fabric';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {
  type ContraventamentoHorizontalSide,
  type ContraventamentoOrientation,
  type ContraventamentoSide,
  type ContraventamentoVerticalSide,
  isContraventamentoHorizontalSide,
  isContraventamentoVerticalSide,
  resolveContraventamentoOffsetFromNivel
} from '@/shared/types/contraventamento.ts';
import {
  CONTRAVENTAMENTO_COLUMN_X,
  CONTRAVENTAMENTO_ROW_Y,
  getContraventamentoOrientation,
} from '@/components/rac-editor/@canvas/lib/contraventamento-geometry.ts';
import {HOUSE_DEFAULTS,} from '@/shared/config.ts';
import {
  CanvasGroup,
  CanvasObject,
  appendCanvasGroupObjects,
  getCanvasGroupObjects,
  insertCanvasGroupObjects,
  removeCanvasGroupObjectsWhere,
  toCanvasObject
} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {
  CONTRAVENTAMENTO_FILL,
  CONTRAVENTAMENTO_STROKE,
  CONTRAVENTAMENTO_STROKE_WIDTH,
  PILOTI_BASE_HEIGHT_PX
} from '@/shared/constants';
import {resolveHouseElevationAxisContext} from '@/domain/house/use-cases/house-view-orientation.use-case.ts';
import {refreshHouseGroupRendering} from '@/components/rac-editor/@canvas/lib/piloti.ts';

const CONTRAVENTAMENTO_S = HOUSE_DEFAULTS.viewScale;
const CONTRAVENTAMENTO_RADIUS = HOUSE_DIMENSIONS.piloti.radius * CONTRAVENTAMENTO_S;
const CONTRAVENTAMENTO_BEAM_WIDTH = HOUSE_DIMENSIONS.contraventamento.topWidth;
const CONTRAVENTAMENTO_ELEVATION_WIDTH = HOUSE_DIMENSIONS.contraventamento.squareWidth;

// Usar a geometria renderizada também atende à prévia com pilotis ampliados.
// Grupos legados sem círculos preservam a malha relativa ao corpo da planta.
function getTopViewPilotiGeometry(group: CanvasGroup, col: number, row: number) {
  const gridX = CONTRAVENTAMENTO_COLUMN_X[col], gridY = CONTRAVENTAMENTO_ROW_Y[row];
  if (!Number.isFinite(gridX) || !Number.isFinite(gridY)) return null;
  const objects = getCanvasGroupObjects(group);
  const circle = objects.find((object) => object.isPilotiCircle && object.pilotiId === `piloti_${col}_${row}`);
  if (circle) {
    const center = circle.getRelativeCenterPoint();
    return {x: center.x, y: center.y,
      radiusX: circle.width * Math.abs(circle.scaleX) / 2,
      radiusY: circle.height * Math.abs(circle.scaleY) / 2};
  }
  const body = objects.find((object) => object.isHouseBody);
  const center = body?.getRelativeCenterPoint?.() ?? {x: body?.left ?? 0, y: body?.top ?? 0};
  return {x: center.x + gridX, y: center.y + gridY,
    radiusX: CONTRAVENTAMENTO_RADIUS, radiusY: CONTRAVENTAMENTO_RADIUS};
}

function insertTopViewBrace(group: CanvasGroup, brace: Rect): void {
  const objects = getCanvasGroupObjects(group);
  const firstPilotiMarker = objects.findIndex((object) =>
    object.isPilotiCircle || object.isPilotiText || object.isPilotiNameLabel || object.isPilotiNivelText);
  insertCanvasGroupObjects(group, firstPilotiMarker < 0 ? objects.length : firstPilotiMarker, [brace], {requestRender: true});
}

/**
 * Normaliza e devolve os metadados de um objeto de contraventamento no canvas.
 *
 * @param obj Objeto de canvas com propriedades de contraventamento.
 * @returns Metadados consolidados (id, coluna, linhas, lado e piloti de ancoragem).
 */
export function getContraventamentoCanvasObject(obj: CanvasObject): {
  id: string;
  orientation: ContraventamentoOrientation;
  col: number;
  row: number;
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
  side: ContraventamentoSide;
  anchorPilotiId: string;
} {
  const id = getOrCreateContraventamentoId(obj);
  const orientation = getContraventamentoOrientation(obj);

  const left = Number(obj.left ?? 0);
  const top = Number(obj.top ?? 0);
  const width = Number(obj.width ?? HOUSE_DIMENSIONS.contraventamento.topWidth);
  const height = Number(obj.height ?? 0);
  const scaledWidth = width * Number(obj.scaleX ?? 1);
  const scaledHeight = height * Number(obj.scaleY ?? 1);
  const centerX = left + scaledWidth / 2;
  const centerY = top + scaledHeight / 2;
  const right = left + scaledWidth;
  const bottom = top + scaledHeight;

  const inferredCol = getNearestContraventamentoCol(centerX);
  const inferredRow = getNearestContraventamentoRow(centerY);
  const inferredStartRow = getNearestContraventamentoRow(top);
  const inferredEndRow = getNearestContraventamentoRow(bottom);
  const col = Number.isFinite(obj.contraventamentoCol) ? Number(obj.contraventamentoCol) : inferredCol;
  const row = Number.isFinite(obj.contraventamentoRow) ? Number(obj.contraventamentoRow) : inferredRow;

  const startRowRaw = Number.isFinite(obj.contraventamentoStartRow)
    ? Number(obj.contraventamentoStartRow)
    : inferredStartRow;

  const endRowRaw = Number.isFinite(obj.contraventamentoEndRow)
    ? Number(obj.contraventamentoEndRow)
    : inferredEndRow;

  const startRow = Math.min(startRowRaw, endRowRaw);
  const endRow = Math.max(startRowRaw, endRowRaw);

  const startColRaw = Number.isFinite(obj.contraventamentoStartCol)
    ? Number(obj.contraventamentoStartCol)
    : getNearestContraventamentoCol(left);

  const endColRaw = Number.isFinite(obj.contraventamentoEndCol)
    ? Number(obj.contraventamentoEndCol)
    : getNearestContraventamentoCol(right);

  const startCol = Math.min(startColRaw, endColRaw);
  const endCol = Math.max(startColRaw, endColRaw);

  const verticalSide: ContraventamentoVerticalSide =
    isContraventamentoVerticalSide(obj.contraventamentoSide)
      ? obj.contraventamentoSide
      : centerX < CONTRAVENTAMENTO_COLUMN_X[col]
        ? 'left'
        : 'right';

  const horizontalSide: ContraventamentoHorizontalSide =
    isContraventamentoHorizontalSide(obj.contraventamentoSide)
      ? obj.contraventamentoSide
      : centerY < CONTRAVENTAMENTO_ROW_Y[row]
        ? 'top'
        : 'bottom';

  const side: ContraventamentoSide = orientation === 'horizontal' ? horizontalSide : verticalSide;
  const anchorPilotiId = String(
    obj.contraventamentoAnchorPilotiId
    ?? (
      orientation === 'horizontal'
        ? `piloti_${startCol}_${row}`
        : `piloti_${col}_${startRow}`
    )
  );

  obj.contraventamentoId = id;
  obj.contraventamentoOrientation = orientation;
  obj.contraventamentoCol = col;
  obj.contraventamentoRow = row;
  obj.contraventamentoStartRow = startRow;
  obj.contraventamentoEndRow = endRow;
  obj.contraventamentoStartCol = startCol;
  obj.contraventamentoEndCol = endCol;
  obj.contraventamentoSide = side;
  obj.contraventamentoAnchorPilotiId = anchorPilotiId;
  return {id, orientation, col, row, startRow, endRow, startCol, endCol, side, anchorPilotiId};
}

/**
 * Obtém o ID de contraventamento do objeto ou cria um novo ID quando ausente.
 *
 * @param obj Objeto de canvas alvo.
 * @returns ID de contraventamento válido.
 */
export function getOrCreateContraventamentoId(obj: CanvasObject): string {
  if (obj.contraventamentoId) return String(obj.contraventamentoId);

  const id = `contrav_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  obj.contraventamentoId = id;
  return id;
}

/**
 * Retorna o índice da coluna de contraventamento mais próxima para um valor de X.
 *
 * @param x Coordenada X no espaço local do grupo.
 * @returns Índice da coluna (0 a 3).
 */
export function getNearestContraventamentoCol(x: number): number {
  let idx = 0;
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CONTRAVENTAMENTO_COLUMN_X.length; i += 1) {
    const dist = Math.abs(x - CONTRAVENTAMENTO_COLUMN_X[i]);
    if (dist < minDist) {
      minDist = dist;
      idx = i;
    }
  }
  return idx;
}

/**
 * Retorna o índice da linha de contraventamento mais próxima para um valor de Y.
 *
 * @param y Coordenada Y no espaço local do grupo.
 * @returns Índice da linha (0 a 2).
 */
export function getNearestContraventamentoRow(y: number): number {
  let idx = 0;
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CONTRAVENTAMENTO_ROW_Y.length; i += 1) {
    const dist = Math.abs(y - CONTRAVENTAMENTO_ROW_Y[i]);
    if (dist < minDist) {
      minDist = dist;
      idx = i;
    }
  }
  return idx;
}

/**
 * Adiciona uma viga de contraventamento a um grupo especificado com base nos pilotis e opções fornecidos.
 *
 * @param group - O grupo ao qual a viga de contraventamento será adicionada.
 * @param piloti1 - O primeiro piloti que define a posição da viga.
 * @param piloti2 - O segundo piloti que define a posição da viga.
 * @param options - Configurações opcionais para a viga de contraventamento:
 *        - `anchorPilotiId` (string): ID personalizado para o piloti de ancoragem.
 *        - `side` (ContraventamentoSide): Especifica o lado da viga (`left` ou `right`). Padrão é `right`.
 *        - `isAuto` (boolean): Indica se a viga é gerada automaticamente. Padrão é `false`.
 *
 * @return O ID do contraventamento da viga criada se bem-sucedido, ou `null` se a viga não pôde ser criada.
 */
export function addContraventamentoBeam(
  group: CanvasGroup,
  piloti1: { col: number; row: number },
  piloti2: { col: number; row: number },
  options?: { anchorPilotiId?: string; side?: ContraventamentoVerticalSide; isAuto?: boolean },
): string | null {

  const col = piloti1.col;
  const origin = getTopViewPilotiGeometry(group, col, piloti1.row);
  const destination = getTopViewPilotiGeometry(group, col, piloti2.row);
  if (!origin || !destination) return null;
  const colX = origin.x;
  const topY = Math.min(origin.y, destination.y);
  const botY = Math.max(origin.y, destination.y);
  const beamHeight = botY - topY;
  if (beamHeight <= 0) return null; // Isso é possível?

  const side: ContraventamentoVerticalSide = options?.side === 'left' ? 'left' : 'right';
  const tangentX = side === 'right' ? colX + origin.radiusX : colX - origin.radiusX;
  const beamLeft = side === 'right' ? tangentX : tangentX - CONTRAVENTAMENTO_BEAM_WIDTH;

  const beam = new Rect({
    width: CONTRAVENTAMENTO_BEAM_WIDTH,
    height: beamHeight,
    left: beamLeft,
    top: topY,
    fill: CONTRAVENTAMENTO_FILL,
    stroke: CONTRAVENTAMENTO_STROKE,
    strokeWidth: CONTRAVENTAMENTO_STROKE_WIDTH,
    strokeUniform: true,
    originX: 'left',
    originY: 'top',
    selectable: false,
    evented: true,
    objectCaching: false,
  });

  const beamCanvasObject = toCanvasObject(beam);
  beamCanvasObject.isContraventamento = true;
  beamCanvasObject.contraventamentoId = getOrCreateContraventamentoId(beamCanvasObject);
  beamCanvasObject.contraventamentoOrientation = 'vertical';
  beamCanvasObject.contraventamentoCol = col;
  beamCanvasObject.contraventamentoStartRow = Math.min(piloti1.row, piloti2.row);
  beamCanvasObject.contraventamentoEndRow = Math.max(piloti1.row, piloti2.row);
  beamCanvasObject.contraventamentoSide = side;
  beamCanvasObject.contraventamentoAnchorPilotiId =
    options?.anchorPilotiId ?? `piloti_${col}_${Math.min(piloti1.row, piloti2.row)}`;
  beamCanvasObject.isAutoContraventamento = options?.isAuto === true;

  insertTopViewBrace(group, beam);
  return beamCanvasObject.contraventamentoId as string;
}

/**
 * Adiciona um contraventamento horizontal manual entre dois pilotis da mesma linha.
 */
export function addHorizontalContraventamentoBeam(
  group: CanvasGroup,
  piloti1: { col: number; row: number },
  piloti2: { col: number; row: number },
  options?: { anchorPilotiId?: string; side?: ContraventamentoHorizontalSide; isAuto?: boolean },
): string | null {
  if (piloti1.row !== piloti2.row) return null;

  const row = piloti1.row;
  const origin = getTopViewPilotiGeometry(group, piloti1.col, row);
  const destination = getTopViewPilotiGeometry(group, piloti2.col, row);
  if (!origin || !destination) return null;
  const left = Math.min(origin.x, destination.x);
  const width = Math.abs(destination.x - origin.x);
  if (width <= 0) return null;

  const side: ContraventamentoHorizontalSide = options?.side === 'top' ? 'top' : 'bottom';
  const tangentY = side === 'top' ? origin.y - origin.radiusY : origin.y + origin.radiusY;
  const beamTop = side === 'top' ? tangentY - CONTRAVENTAMENTO_BEAM_WIDTH : tangentY;

  const beam = new Rect({
    width,
    height: CONTRAVENTAMENTO_BEAM_WIDTH,
    left,
    top: beamTop,
    fill: CONTRAVENTAMENTO_FILL,
    stroke: CONTRAVENTAMENTO_STROKE,
    strokeWidth: CONTRAVENTAMENTO_STROKE_WIDTH,
    strokeUniform: true,
    originX: 'left',
    originY: 'top',
    selectable: false,
    evented: true,
    objectCaching: false,
  });

  const beamCanvasObject = toCanvasObject(beam);
  beamCanvasObject.isContraventamento = true;
  beamCanvasObject.contraventamentoId = getOrCreateContraventamentoId(beamCanvasObject);
  beamCanvasObject.contraventamentoOrientation = 'horizontal';
  beamCanvasObject.contraventamentoRow = row;
  beamCanvasObject.contraventamentoStartCol = Math.min(piloti1.col, piloti2.col);
  beamCanvasObject.contraventamentoEndCol = Math.max(piloti1.col, piloti2.col);
  beamCanvasObject.contraventamentoSide = side;
  beamCanvasObject.contraventamentoAnchorPilotiId =
    options?.anchorPilotiId ?? `piloti_${piloti1.col}_${row}`;
  beamCanvasObject.isAutoContraventamento = options?.isAuto === true;

  insertTopViewBrace(group, beam);
  return beamCanvasObject.contraventamentoId as string;
}

/**
 * Remove contraventamentos da vista superior com suporte a filtro opcional.
 *
 * @param group Grupo da vista superior.
 * @param predicate Filtro opcional para remover apenas objetos específicos.
 * @returns Quantidade de objetos removidos.
 */
export function removeContraventamentosFromTopView(
  group: CanvasGroup,
  predicate?: (obj: CanvasObject) => boolean,
): number {
  return removeCanvasGroupObjectsWhere(
    group,
    (obj) => obj.isContraventamento === true && (!predicate || predicate(obj)),
    {requestRender: true},
  );
}

/**
 * Remove projeções de contraventamento das vistas de elevação.
 *
 * @param group Grupo da elevação alvo.
 * @param contraventamentoId Quando informado, remove apenas projeções desse ID.
 * @returns Quantidade de objetos removidos.
 */
export function removeContraventamentoFromElevationViews(
  group: CanvasGroup,
  contraventamentoId?: string,
): number {
  return removeCanvasGroupObjectsWhere(
    group,
    (obj) => obj.isContraventamentoElevation === true
      && (!contraventamentoId || String(obj.contraventamentoId) === contraventamentoId),
  );
}

/**
 * Sincroniza as projeções de contraventamento nas elevações a partir da vista superior.
 *
 * @param topGroup Grupo da vista superior (fonte de contraventamentos).
 * @param targetGroups Grupos de destino (elevações).
 * @param getPilotiNivel Função que retorna o nível de um piloti por ID.
 */
export function syncContraventamentoElevationViews(
  topGroup: CanvasGroup | null,
  targetGroups: CanvasGroup[],
  getPilotiNivel: (pilotiId: string) => number,
): boolean {

  const getPilotiRow = (pilotiId: string): number | null => {
    const match = pilotiId.match(/^piloti_\d+_(\d+)$/);
    return match ? parseInt(match[1], 10) : null;
  };

  const getRectTop =
    (rect: CanvasObject): number => Number(rect?.top ?? 0);

  const getRectWidth =
    (rect: CanvasObject): number => Number(rect?.width ?? 0) * Number(rect?.scaleX ?? 1);

  const getRectCenterX =
    (rect: CanvasObject): number => Number(rect?.left ?? 0) + getRectWidth(rect) / 2;

  const getRectBaseHeight =
    (rect: CanvasObject): number => Number(rect?.pilotiBaseHeight ?? PILOTI_BASE_HEIGHT_PX * CONTRAVENTAMENTO_S);

  const getProjectionPilotiNivel =
    (pilotiId: string, rect: CanvasObject): number => {
      const visualNivel = Number(rect?.pilotiNivel);
      if (Number.isFinite(visualNivel) && visualNivel > 0) {
        return visualNivel;
      }

      const fallbackNivel = Number(getPilotiNivel(pilotiId) ?? 0);
      return Number.isFinite(fallbackNivel) ? fallbackNivel : 0;
    };

  // Origem: deslocamento dinâmico acima do terreno local do piloti de origem.
  const getOriginY =
    (rect: CanvasObject, originNivel: number, offsetFromGround: number): number => {
      const top = getRectTop(rect);
      const base = getRectBaseHeight(rect);
      return top + (originNivel - offsetFromGround) * base;
    };

  // Destino: deslocamento dinâmico abaixo da viga de piso.
  const getDestinationY =
    (rect: CanvasObject, offsetFromBeam: number): number => {
      const top = getRectTop(rect);
      const base = getRectBaseHeight(rect);
      return top + offsetFromBeam * base;
    };

  const addElevationProjection = (
    group: CanvasGroup,
    params: {
      contraventamentoId: string;
      sourcePilotiId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      behind: boolean;
      strokeWidth: number;
    },
  ): boolean => {
    if (
      !Number.isFinite(params.x1) ||
      !Number.isFinite(params.y1) ||
      !Number.isFinite(params.x2) ||
      !Number.isFinite(params.y2) ||
      (Math.abs(params.x2 - params.x1) < 1 && Math.abs(params.y2 - params.y1) < 1)
    ) {
      return false;
    }

    // Border (behind) + fill (front) to keep visible outline on elevation views.
    const border = new Line([params.x1, params.y1, params.x2, params.y2], {
      stroke: CONTRAVENTAMENTO_STROKE,
      strokeWidth: params.strokeWidth + 2,
      strokeUniform: false,
      selectable: false,
      evented: false,
      objectCaching: false,
    });

    const borderCanvasObject = toCanvasObject(border);
    borderCanvasObject.isContraventamentoElevation = true;
    borderCanvasObject.contraventamentoId = params.contraventamentoId;
    borderCanvasObject.contraventamentoSourcePilotiId = params.sourcePilotiId;

    const line = new Line([params.x1, params.y1, params.x2, params.y2], {
      stroke: CONTRAVENTAMENTO_FILL,
      strokeWidth: params.strokeWidth,
      strokeUniform: false,
      selectable: false,
      evented: false,
      objectCaching: false,
    });

    const lineCanvasObject = toCanvasObject(line);
    lineCanvasObject.isContraventamentoElevation = true;
    lineCanvasObject.contraventamentoId = params.contraventamentoId;
    lineCanvasObject.contraventamentoSourcePilotiId = params.sourcePilotiId;

    if (params.behind) {
      // Middle z-index: terrain/stones render below it; house elements, pilotis and stairs render above it.
      const currentObjects = getCanvasGroupObjects(group);
      const insertIndex = currentObjects.findIndex((object) => {
        const canvasObject = toCanvasObject(object);
        return !(canvasObject.isGroundElement && !canvasObject.isNivelMarker && !canvasObject.isNivelLabel);
      });
      const targetIndex = insertIndex >= 0 ? insertIndex : currentObjects.length;
      insertCanvasGroupObjects(group, targetIndex, [border, line], {refresh: false});
    } else {
      appendCanvasGroupObjects(group, [border, line], {refresh: false});
    }

    return true;
  };

  let hasChanges = false;
  const groupsNeedingRefresh = new Set<CanvasGroup>();

  const markGroupChanged = (group: CanvasGroup): void => {
    hasChanges = true;
    groupsNeedingRefresh.add(group);
  };

  const refreshChangedElevationGroups = (): void => {
    groupsNeedingRefresh.forEach(group => refreshHouseGroupRendering(group));
    targetGroups[0]?.canvas?.requestRenderAll();
  };

  targetGroups.forEach((group) => {
    if (removeContraventamentoFromElevationViews(group) > 0) {
      markGroupChanged(group);
    }
  });

  if (!topGroup) {
    refreshChangedElevationGroups();
    return hasChanges;
  }

  const contraventamentos = getCanvasGroupObjects(topGroup)
    .filter(obj => obj.isContraventamento)
    .map(obj => ({obj, ...getContraventamentoCanvasObject(obj)}));

  if (contraventamentos.length === 0) {
    refreshChangedElevationGroups();
    return hasChanges;
  }

  for (const group of targetGroups) {
    const axisContext = resolveHouseElevationAxisContext(group);
    if (!axisContext) continue;

    const pilotiRects =
      getCanvasGroupObjects(group).filter(obj => obj.isPilotiRect && obj.pilotiId);
    if (pilotiRects.length === 0) continue;

    const rectByPilotiId = new Map<string, CanvasObject>();
    pilotiRects.forEach((rect) => rectByPilotiId.set(String(rect.pilotiId), rect));

    for (const contrav of contraventamentos) {
      if (contrav.orientation === 'vertical') {
        if (axisContext.side !== 'left' && axisContext.side !== 'right') continue;
        if (!isContraventamentoVerticalSide(contrav.side)) continue;

        // For square views, both external and opposite sides use the elevation middle layer:
        // above terrain/stones and behind house structure, pilotis and stairs.
        const isRightSideView = axisContext.side === 'right';
        const visibleCol = isRightSideView ? 3 : 0;
        const externalSide: ContraventamentoVerticalSide = isRightSideView ? 'right' : 'left';
        const oppositeSide: ContraventamentoVerticalSide = isRightSideView ? 'left' : 'right';
        if (contrav.col !== visibleCol) continue;

        const isExternal = contrav.side === externalSide;
        const isOpposite = contrav.side === oppositeSide;
        if (!isExternal && !isOpposite) continue;

        const originPilotiId = String(contrav.anchorPilotiId);
        const originRow = getPilotiRow(originPilotiId);
        const normalizedOriginRow =
          originRow !== null && Number.isFinite(originRow) ? originRow : contrav.startRow;

        const targetRow = normalizedOriginRow === contrav.startRow ? contrav.endRow : contrav.startRow;
        const targetPilotiId = `piloti_${contrav.col}_${targetRow}`;

        const originRect = rectByPilotiId.get(originPilotiId);
        const targetRect = rectByPilotiId.get(targetPilotiId);
        if (!originRect || !targetRect) continue;

        const originNivel = getProjectionPilotiNivel(originPilotiId, originRect);
        const targetNivel = getProjectionPilotiNivel(targetPilotiId, targetRect);

        const offsetOrigin = resolveContraventamentoOffsetFromNivel(originNivel, true);
        const offsetTarget = resolveContraventamentoOffsetFromNivel(targetNivel, false);
        const changed = addElevationProjection(group, {
          contraventamentoId: contrav.id,
          sourcePilotiId: originPilotiId,
          x1: getRectCenterX(originRect),
          y1: getOriginY(originRect, originNivel, offsetOrigin),
          x2: getRectCenterX(targetRect),
          y2: getDestinationY(targetRect, offsetTarget),
          behind: true,
          strokeWidth: CONTRAVENTAMENTO_ELEVATION_WIDTH,
        });
        if (changed) markGroupChanged(group);
        continue;
      }

      if (axisContext.side !== 'top' && axisContext.side !== 'bottom') continue;
      if (!isContraventamentoHorizontalSide(contrav.side)) continue;

      const isTopSideView = axisContext.side === 'top';
      const visibleRow = isTopSideView ? 0 : 2;
      const externalSide: ContraventamentoHorizontalSide = isTopSideView ? 'top' : 'bottom';
      const oppositeSide: ContraventamentoHorizontalSide = isTopSideView ? 'bottom' : 'top';
      if (contrav.row !== visibleRow) continue;

      const isExternal = contrav.side === externalSide;
      const isOpposite = contrav.side === oppositeSide;
      if (!isExternal && !isOpposite) continue;

      const originPilotiId = String(contrav.anchorPilotiId);
      const originColMatch = originPilotiId.match(/^piloti_(\d+)_\d+$/);
      const originCol = originColMatch ? parseInt(originColMatch[1], 10) : contrav.startCol;
      const targetCol = originCol === contrav.startCol ? contrav.endCol : contrav.startCol;
      const targetPilotiId = `piloti_${targetCol}_${contrav.row}`;

      const originRect = rectByPilotiId.get(originPilotiId);
      const targetRect = rectByPilotiId.get(targetPilotiId);
      if (!originRect || !targetRect) continue;

      const originNivel = getProjectionPilotiNivel(originPilotiId, originRect);
      const targetNivel = getProjectionPilotiNivel(targetPilotiId, targetRect);

      const offsetOrigin = resolveContraventamentoOffsetFromNivel(originNivel, true);
      const offsetTarget = resolveContraventamentoOffsetFromNivel(targetNivel, false);
      const changed = addElevationProjection(group, {
        contraventamentoId: contrav.id,
        sourcePilotiId: originPilotiId,
        x1: getRectCenterX(originRect),
        y1: getOriginY(originRect, originNivel, offsetOrigin),
        x2: getRectCenterX(targetRect),
        y2: getDestinationY(targetRect, offsetTarget),
        behind: true,
        strokeWidth: CONTRAVENTAMENTO_ELEVATION_WIDTH,
      });
      if (changed) markGroupChanged(group);
    }
  }

  refreshChangedElevationGroups();
  return hasChanges;
}
