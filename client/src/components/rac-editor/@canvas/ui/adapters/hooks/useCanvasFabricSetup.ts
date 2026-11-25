import {MutableRefObject, useLayoutEffect, useRef} from 'react';
import {Canvas as FabricCanvas, IText, PencilBrush} from 'fabric';
import {buildPilotiSelectionHandler} from '@/components/rac-editor/@canvas/lib';
import {CanvasObject, CanvasPointerPayload} from '@/components/rac-editor/@canvas/lib/canvas.ts';
import {useCanvasSelectionActions} from './useCanvasSelectionActions.ts';
import {useCanvasKeyboardShortcuts} from './useCanvasKeyboardShortcuts.ts';
import {useCanvasEditorEvents} from './useCanvasEditorEvents.ts';
import {
  LinearCanvasSelection,
  PilotiCanvasSelection,
  TerrainCanvasSelection,
  WallCanvasSelection
} from '@/components/rac-editor/@canvas/ports/CanvasSelectionPort.ts';
import {CANVAS_ELEMENT_STYLE, CANVAS_STYLE} from '@/shared/config.ts';
import {useCanvasContraventamentoEvents} from './useCanvasContraventamentoEvents.ts';
import {CANVAS_HEIGHT, CANVAS_WIDTH} from '@/shared/constants.ts';
import {useEditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import type {SaveCanvasHistoryOptions} from './useCanvasHistory.ts';
import {bindEmptyFreeTextCleanup} from '@/components/rac-editor/@canvas/lib/free-text-cleanup.ts';
import {preventTextFocusScroll} from '@/components/rac-editor/@canvas/lib/non-scrolling-text-focus.ts';
import {queueCompletedFreehandTip} from '@/components/rac-editor/@canvas/lib/canvas-object-dom-events.ts';

interface UseCanvasFabricSetupArgs {
  readOnly?: boolean;
  inlineEditingDisabled?: boolean;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  containerRef: MutableRefObject<HTMLDivElement | null>;
  fabricCanvasRef: MutableRefObject<FabricCanvas | null>;
  saveHistory: (options?: SaveCanvasHistoryOptions) => void;
  documentRestoringRef: MutableRefObject<boolean>;
  onSelectionChange: (hint: string) => void;
  onPilotiSelect?: (selection: PilotiCanvasSelection | null) => void;
  onWallSelect?: (selection: WallCanvasSelection | null) => void;
  onLinearSelect?: (selection: LinearCanvasSelection | null) => void;
  onTerrainSelect?: (selection: TerrainCanvasSelection | null) => void;
  isAnyEditorOpenRef: MutableRefObject<boolean>;
  onDelete?: () => void;
  copy: () => void;
  paste: () => void;
  undo: () => void;
  redo: () => void;
  getCurrentScreenPoint: (canvasPoint: { x: number; y: number }) => { x: number; y: number } | null;
  isContraventamentoModeRef: MutableRefObject<boolean>;
  isPilotiEligibleForContraventamentoRef: MutableRefObject<((pilotiId: string) => boolean) | undefined>;
  onContraventamentoPilotiClickRef: MutableRefObject<((col: number, row: number) => void) | undefined>;
  onContraventamentoCancelRef: MutableRefObject<(() => void) | undefined>;
  onFreeDrawPathCreated?: () => void;
}

export function useCanvasFabricSetup({
  readOnly,
  inlineEditingDisabled,
  canvasRef,
  containerRef,
  fabricCanvasRef,
  saveHistory,
  documentRestoringRef,
  onSelectionChange,
  onPilotiSelect,
  onWallSelect,
  onLinearSelect,
  onTerrainSelect,
  isAnyEditorOpenRef,
  onDelete,
  copy,
  paste,
  undo,
  redo,
  getCurrentScreenPoint,
  isContraventamentoModeRef,
  isPilotiEligibleForContraventamentoRef,
  onContraventamentoPilotiClickRef,
  onContraventamentoCancelRef,
  onFreeDrawPathCreated,
}: UseCanvasFabricSetupArgs) {
  const {settingsPort} = useEditorPorts();

  const latestArgsRef = useRef<UseCanvasFabricSetupArgs>({
    readOnly,
    inlineEditingDisabled,
    canvasRef,
    containerRef,
    fabricCanvasRef,
    saveHistory,
    documentRestoringRef,
    onSelectionChange,
    onPilotiSelect,
    onWallSelect,
    onLinearSelect,
    onTerrainSelect,
    isAnyEditorOpenRef,
    onDelete,
    copy,
    paste,
    undo,
    redo,
    getCurrentScreenPoint,
    isContraventamentoModeRef,
    isPilotiEligibleForContraventamentoRef,
    onContraventamentoPilotiClickRef,
    onContraventamentoCancelRef,
    onFreeDrawPathCreated,
  });

  latestArgsRef.current = {
    readOnly,
    inlineEditingDisabled,
    canvasRef,
    containerRef,
    fabricCanvasRef,
    saveHistory,
    documentRestoringRef,
    onSelectionChange,
    onPilotiSelect,
    onWallSelect,
    onLinearSelect,
    onTerrainSelect,
    isAnyEditorOpenRef,
    onDelete,
    copy,
    paste,
    undo,
    redo,
    getCurrentScreenPoint,
    isContraventamentoModeRef,
    isPilotiEligibleForContraventamentoRef,
    onContraventamentoPilotiClickRef,
    onContraventamentoCancelRef,
    onFreeDrawPathCreated,
  };

  const {bindSelectionActions} = useCanvasSelectionActions();
  const {bindContraventamentoEvents} = useCanvasContraventamentoEvents();
  const {bindKeyboardShortcuts} = useCanvasKeyboardShortcuts();
  const {bindInlineEditorEvents} = useCanvasEditorEvents();

  // Fabric events are registered once and read latest values from refs.
  useLayoutEffect(() => {
    const {
      canvasRef: currentCanvasRef,
      containerRef: currentContainerRef,
      fabricCanvasRef: currentFabricCanvasRef,
    } = latestArgsRef.current;

    if (!currentCanvasRef.current || !currentContainerRef.current) return;

    const canvas = new FabricCanvas(currentCanvasRef.current, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: CANVAS_STYLE.backgroundColor,
    });

    currentFabricCanvasRef.current = canvas;

    const getEventPayload = (event: unknown): CanvasPointerPayload => {
      return (event as CanvasPointerPayload | undefined) ?? {};
    };

    const isPilotiVisualTarget =
      (object: CanvasObject): boolean => {
        if (!object) return false;
        return object.isPilotiCircle === true || object.isPilotiRect === true;
      };

    const runSaveHistory = (options?: SaveCanvasHistoryOptions) => {
      if (latestArgsRef.current.documentRestoringRef.current) return;
      latestArgsRef.current.saveHistory(options);
    };
    const handleCanvasMutation = (event?: {target?: unknown}) => {
      if (event?.target instanceof IText) preventTextFocusScroll(event.target);
      // O traçado recebe myType no evento path:created; grave apenas o estado final.
      if (canvas.isDrawingMode && (event?.target as CanvasObject | undefined)?.type === 'path') return;
      runSaveHistory();
    };

    const emitSelectionChange =
      (hint: string) => latestArgsRef.current.onSelectionChange(hint);

    const emitPilotiSelection =
      (selection: PilotiCanvasSelection | null) => latestArgsRef.current.onPilotiSelect?.(selection);

    const emitWallSelection =
      (selection: WallCanvasSelection | null) => latestArgsRef.current.onWallSelect?.(selection);

    const emitLinearSelection =
      (selection: LinearCanvasSelection | null) => latestArgsRef.current.onLinearSelect?.(selection);

    const emitTerrainSelection =
      (selection: TerrainCanvasSelection | null) => latestArgsRef.current.onTerrainSelect?.(selection);

    const handlePathCreated = (event?: {path?: CanvasObject}) => {
      if (event?.path) {
        event.path.myType = 'freehand';
        runSaveHistory();
        // O evento do tour nasce somente após Fabric concluir o traço.
        event.path.setCoords();
        queueCompletedFreehandTip(event.path.getBoundingRect(), latestArgsRef.current.getCurrentScreenPoint);
      }
      if (!settingsPort.getSettings().disableDrawModeAfterFreehand || !canvas.isDrawingMode) return;
      canvas.isDrawingMode = false;
      canvas.selection = true;
      latestArgsRef.current.onFreeDrawPathCreated?.();
    };

    // Initialize drawing brush
    canvas.freeDrawingBrush = new PencilBrush(canvas);
    canvas.freeDrawingBrush.color = CANVAS_ELEMENT_STYLE.strokeColor.linearElement;
    canvas.freeDrawingBrush.width = CANVAS_ELEMENT_STYLE.strokeWidth;
    const brushWithDecimate = canvas.freeDrawingBrush as PencilBrush & { decimate?: number };
    brushWithDecimate.decimate = 8;

    // Save initial history
    runSaveHistory({notifyDocumentChange: false});

    // Event listeners
    const unbindEmptyFreeTextCleanup = bindEmptyFreeTextCleanup(canvas);
    canvas.on('object:added', handleCanvasMutation);
    canvas.on('object:modified', handleCanvasMutation);
    canvas.on('object:removed', handleCanvasMutation);
    canvas.on('path:created', handlePathCreated);

    const handlePilotiSelection = buildPilotiSelectionHandler({
      canvas,
      isPilotiVisualTarget,
      emitPilotiSelection,
      emitSelectionChange,
      isContraventamentoMode: () => latestArgsRef.current.isContraventamentoModeRef.current,
      isPilotiEligibleForContraventamento: (pilotiId: string) => {
        return latestArgsRef.current.isPilotiEligibleForContraventamentoRef.current?.(pilotiId) ?? false;
      },
      onContraventamentoCancel: () => {
        latestArgsRef.current.onContraventamentoCancelRef.current?.();
      },
      onContraventamentoPilotiClick: (col: number, row: number) => {
        latestArgsRef.current.onContraventamentoPilotiClickRef.current?.(col, row);
      },
      getCurrentScreenPoint: (canvasPoint) =>
        latestArgsRef.current.getCurrentScreenPoint(canvasPoint),
    });

    const unbindSelectionActions = bindSelectionActions({
      canvas,
      onSelectionChange: emitSelectionChange,
      clearPilotiSelection: () => emitPilotiSelection(null),
      isAnyEditorOpen: () => latestArgsRef.current.isAnyEditorOpenRef.current || Boolean(latestArgsRef.current.readOnly),
      isContraventamentoMode: () => latestArgsRef.current.isContraventamentoModeRef.current,
    });

    const unbindContraventamentoEvents = bindContraventamentoEvents({
      canvas,
      getEventPayload,
      handlePilotiSelection,
      isContraventamentoMode: () => latestArgsRef.current.isContraventamentoModeRef.current,
      isPilotiEligibleForContraventamento: (pilotiId: string) => {
        return latestArgsRef.current.isPilotiEligibleForContraventamentoRef.current?.(pilotiId) ?? false;
      },
      onContraventamentoCancel: () => {
        latestArgsRef.current.onContraventamentoCancelRef.current?.();
      },
      onSelectionChange: emitSelectionChange,
      isAnyEditorOpen: () => latestArgsRef.current.isAnyEditorOpenRef.current || Boolean(latestArgsRef.current.readOnly),
    });

    const unbindKeyboardShortcuts = bindKeyboardShortcuts({
      canvas,
      isAnyEditorOpen: () => latestArgsRef.current.isAnyEditorOpenRef.current || Boolean(latestArgsRef.current.readOnly),
      tryDelete: () => {
        if (!latestArgsRef.current.onDelete) return false;
        latestArgsRef.current.onDelete();
        return true;
      },
      onSelectionChange: emitSelectionChange,
      copy: () => latestArgsRef.current.copy(),
      paste: () => latestArgsRef.current.paste(),
      undo: () => latestArgsRef.current.undo(),
      redo: () => latestArgsRef.current.redo(),
    });

    const unbindInlineEditorEvents = bindInlineEditorEvents({
      canvas,
      getEventPayload,
      handlePilotiSelection,
      onWallSelect: (selection) => emitWallSelection(selection),
      onLinearSelect: (selection) => emitLinearSelection(selection),
      onTerrainSelect: (selection) => emitTerrainSelection(selection),
      onSelectionChange: emitSelectionChange,
      getCurrentScreenPoint: (canvasPoint) =>
        latestArgsRef.current.getCurrentScreenPoint(canvasPoint),
      isAnyEditorOpen: () => latestArgsRef.current.isAnyEditorOpenRef.current || Boolean(latestArgsRef.current.readOnly) || Boolean(latestArgsRef.current.inlineEditingDisabled),
    });

    return () => {
      unbindInlineEditorEvents();
      unbindKeyboardShortcuts();
      unbindContraventamentoEvents();
      unbindSelectionActions();
      unbindEmptyFreeTextCleanup();
      canvas.off('object:added', handleCanvasMutation);
      canvas.off('object:modified', handleCanvasMutation);
      canvas.off('object:removed', handleCanvasMutation);
      canvas.off('path:created', handlePathCreated);
      currentFabricCanvasRef.current = null;
      canvas.dispose().then(_ => {
        /*/ Do nothing! */
      });
    };
  }, [bindContraventamentoEvents, bindInlineEditorEvents, bindKeyboardShortcuts, bindSelectionActions, settingsPort]);
}
