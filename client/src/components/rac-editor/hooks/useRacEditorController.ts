import {MouseEvent as ReactMouseEvent, useCallback, useEffect, useRef, useState} from 'react';
import {toast} from '@/components/ui/sonner.tsx';
import type {CanvasHandle} from '@/components/rac-editor/@canvas/ports/CanvasHandle.ts';
import type {RacEditorLayoutProps} from '@/components/rac-editor/ui/RacEditorLayout.tsx';
import {useHouseTypeFlow} from '@/components/rac-editor/@modals/hooks/useHouseTypeFlow.ts';
import {useRacEditorModalState} from '@/components/rac-editor/hooks/useRacEditorModalState.ts';
import {useRacEditorLocalState} from '@/components/rac-editor/hooks/useRacEditorLocalState.ts';
import {useRacEditorUiRefs} from '@/components/rac-editor/hooks/useRacEditorUiRefs.ts';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {useHouseStoreVersion} from '@/components/rac-editor/lib/house-store.ts';
import type {PilotisSetupResult} from '@/components/rac-editor/@modals/ui/editors/PilotisSetupModal.tsx';
import type {ResilientSetupSelection, SelectHouseType} from '@/components/rac-editor/@modals/ui/selectors/HouseTypeSelector.tsx';
import {DEFAULT_HOUSE_PILOTI_HEIGHTS} from '@/shared/types/house.ts';
import {getResilientBathroomPlanLabels, getSavedResilientFrontSide} from '@/shared/lib/resilient-plan.ts';
import {useRacEditorMenuController} from '@/components/rac-editor/@menus/hooks/useRacEditorMenuController.ts';
import {useRacEditorContraventamentoController} from '@/components/rac-editor/hooks/useRacEditorContraventamentoController.ts';
import {useEditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {useRacEditorShellController} from '@/components/rac-editor/hooks/useRacEditorShellController.ts';
import {buildRacEditorLayoutProps} from '@/components/rac-editor/hooks/buildRacEditorLayoutProps.ts';
import {useRacEditorCanvasFlowController} from '@/components/rac-editor/hooks/useRacEditorCanvasFlowController.ts';
import {
  useRacEditorDocumentHotkeysController
} from '@/components/rac-editor/hooks/useRacEditorDocumentHotkeysController.ts';
import {useRacEditorModalEditorController} from '@/components/rac-editor/hooks/useRacEditorModalEditorController.ts';
import {DEFAULT_HOUSE_3D_VIEWER_PREFERENCES, TOAST_MESSAGES} from '@/shared/config.ts';
import {
  useConstructionSiteManagementController,
} from '@/components/construction-site/hooks/useConstructionSiteManagementController.ts';
import {restartActiveHouseDrawing} from '@/components/rac-editor/hooks/restart-active-house-drawing.ts';
import type {House3DPdfSnapshotHandle} from '@/components/rac-editor/@viewer-3d/ports/House3DPdfSnapshotHandle.ts';
import {canExportDefinedHouse} from '@/components/rac-editor/lib/house-export-availability.ts';
import type {SiteAssessment} from '@/shared/types/construction-site.ts';
import {
  useRacEditorConstructionSitePanelController,
} from '@/components/rac-editor/hooks/useRacEditorConstructionSitePanelController.ts';
import {calculateHouseDifficultyIndicator} from '@/components/rac-editor/lib/house-difficulty-indicator.ts';

/**
 * Compõe os controladores do RAC editor e devolve o contrato de layout da tela.
 */
export function useRacEditorController({onExit}: {onExit: () => void | Promise<void>}): RacEditorLayoutProps {
  const isMobile = useIsMobile();
  const {houseReadPort, houseWritePort, houseDrawingDocumentPort, settingsPort, houseIllustrationPort} = useEditorPorts();

  const {
    pendingViewType,
    setPendingViewType,
    sideSelectorMode,
    setSideSelectorMode,
    houseSideSlots,
    setHouseSideSlots,
    pendingNivelSide,
    setPendingNivelSide,
    niveisAppliedRef,
    transitionToNivelRef,
  } = useHouseTypeFlow();

  const houseVersion = useHouseStoreVersion();
  const [selectedSetupPilotiHeights, setSelectedSetupPilotiHeights] = useState<readonly number[]>(DEFAULT_HOUSE_PILOTI_HEIGHTS);
  const [resilientRedefinition, setResilientRedefinition] = useState<ResilientSetupSelection & {houseId: string}>();

  const handleHouseTypeSelected: SelectHouseType = (type, definition, frontSide) => {
    const replacement = resilientRedefinition ? {
      intent: {kind: 'redefine' as const, houseId: resilientRedefinition.houseId},
      prepare: () => {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error('Não foi possível carregar o desenho para redefinir a casa.');
        const viewer = houseDrawingDocumentPort.getViewer3D?.() ?? DEFAULT_HOUSE_3D_VIEWER_PREFERENCES;
        canvas.removeHouseViews();
        houseWritePort.resetHouse(resilientRedefinition.houseId);
        houseDrawingDocumentPort.setViewer3D?.({...viewer, cameraPose: null});
      },
    } : undefined;
    handleHouseTypeSelectedFromFlow(type, definition, replacement, frontSide);
  };


  const {
    infoMessage,
    setInfoMessage,
    pilotiSelection,
    setPilotiSelection,
    isPilotiEditorOpen,
    setIsPilotiEditorOpen,
    isDrawing,
    setIsDrawing,
  } = useRacEditorLocalState();

  const canvasRef = useRef<CanvasHandle>(null);
  const house3DPdfSnapshotRef = useRef<House3DPdfSnapshotHandle>(null);

  const {
    isMenuOpen,
    setIsMenuOpen,
    activeSubmenu,
    setActiveSubmenu,
    showTips,
    setShowTips,
    showZoomControls,
    setShowZoomControls,
    isSettingsOpen,
    setIsSettingsOpen,
    isImageUploadOpen,
    setIsImageUploadOpen,
    showRestartConfirm,
    setShowRestartConfirm,
    sideSelectorOpen,
    setSideSelectorOpen,
    houseTypeSelectorOpen,
    setHouseTypeSelectorOpen,
    is3DViewerOpen,
    setIs3DViewerOpen,
    nivelDefinitionOpen,
    setNivelDefinitionOpen,
    pilotisSetupOpen,
    setPilotisSetupOpen,
    constructionSiteManagementOpen,
    setConstructionSiteManagementOpen,
    canvasToolMode,
    setCanvasToolMode,
    displayZoom,
    setDisplayZoom,
  } = useRacEditorModalState();

  const {showTipsRef, showZoomControlsRef} = useRacEditorUiRefs(showTips, showZoomControls);

  const constructionSiteManagement = useConstructionSiteManagementController({
    canvasRef,
  });
  const activeHouse = constructionSiteManagement.constructionSite?.houses.find(
    (house) =>
      house.id === constructionSiteManagement.constructionSite?.constructionSite.activeHouseId
      && house.status !== 'archived',
  )
    ?? constructionSiteManagement.constructionSite?.houses.find((house) => house.status !== 'archived')
    ?? null;
  const activeHouseId = activeHouse?.id ?? constructionSiteManagement.constructionSite?.constructionSite.activeHouseId ?? null;
  const activeConstructionStatus = constructionSiteManagement.constructionSite?.constructionSite.status;
  const {runCanvasDocumentTransaction} = constructionSiteManagement;
  const isActiveConstructionReadOnly =
    activeConstructionStatus === 'completed' || activeConstructionStatus === 'archived';
  const isActiveHouseBuilt = activeHouse?.status === 'built';
  const isEditorReadOnly = isActiveHouseBuilt || isActiveConstructionReadOnly;
  const noopEditorAction = useCallback(() => {}, []);

  const {
    handleRenameFamily,
    handleSettingsChange,
    showToolMenuLabels,
    handleSetCanvasToolMode,
    handleFitToView,
    handleExit,
  } = useRacEditorShellController({
    canvasRef,
    onExit,
    showTipsRef,
    showZoomControlsRef,
    setPilotiSelection,
    setIsPilotiEditorOpen,
    setPilotisSetupOpen,
    setHouseTypeSelectorOpen,
    setShowZoomControls,
    setCanvasToolMode,
  });

  const handleRestartDrawing = useCallback(() => {
    if (isEditorReadOnly) return;
    setShowRestartConfirm(true);
  }, [isEditorReadOnly, setShowRestartConfirm]);

  const {
    constructionSiteManagementInitialScreen,
    handleOpenConstructionSites,
    handleOpenHouseEdit,
    handleOpenConstructionEdit,
    handleAddHouse,
    handleCanvasDocumentChange,
    handleActivateHouse,
    closeConstructionSiteManagement,
  } = useRacEditorConstructionSitePanelController({
    constructionSiteManagement,
    setActiveSubmenu,
    setIsMenuOpen,
    setConstructionSiteManagementOpen,
  });

  const closeRestartConfirm = useCallback(() => {
    setShowRestartConfirm(false);
  }, [setShowRestartConfirm]);

  const confirmRestartDrawing = useCallback(async () => {
    if (isEditorReadOnly) {
      setShowRestartConfirm(false);
      return;
    }

    const restart = () => restartActiveHouseDrawing({
      canvasRef,
      activeHouseId,
      houseDrawingDocumentPort,
      houseWritePort,
      resetInsertionFlow: () => {
        setPendingViewType(null);
        setSideSelectorMode('position');
        setHouseSideSlots([]);
        setPendingNivelSide(null);
        niveisAppliedRef.current = false;
        transitionToNivelRef.current = false;
        setSideSelectorOpen(false);
        setNivelDefinitionOpen(false);
        setHouseTypeSelectorOpen(false);
        setPilotisSetupOpen(false);
      },
    });
    if (houseReadPort.getCurrentHouseType() === 'resiliente18') {
      await runCanvasDocumentTransaction(restart);
    } else {
      restart();
    }
    setActiveSubmenu(null);
    setIsMenuOpen(false);
    setShowRestartConfirm(false);
    toast.success(TOAST_MESSAGES.canvasRestartedSuccessfully);
  }, [
    activeHouseId,
    canvasRef,
    houseDrawingDocumentPort,
    houseReadPort,
    houseWritePort,
    isEditorReadOnly,
    niveisAppliedRef,
    runCanvasDocumentTransaction,
    setActiveSubmenu,
    setPilotisSetupOpen,
    setHouseSideSlots,
    setHouseTypeSelectorOpen,
    setIsMenuOpen,
    setNivelDefinitionOpen,
    setPendingNivelSide,
    setPendingViewType,
    setShowRestartConfirm,
    setSideSelectorMode,
    setSideSelectorOpen,
    transitionToNivelRef,
  ]);

  const {
    closeAllMenus,
    disableDrawingMode,
    handleDelete,
    terrainSelection,
    isTerrainEditorOpen,
    handleTerrainSelect,
    handleTerrainEditorClose,
    handleTerrainApply,
    handleFreeDrawPathCreated,
    handleSideSelected,
    handleNiveisApplied,
    handleNivelDefinitionClose,
    handleSideSelectorClose,
    handleAddHouseView,
    handleAddResilientElevation,
    shouldAutoInsertConfiguredHouse,
    handleHouseTypeSelectedFromFlow,
    pendingResilientSetup,
    handleAddWall,
    handleAddDirtRoad,
    handleAddSquare,
    handleAddTriangle,
    handleAddCircle,
    handleAddStreetStraight,
    handleAddStreetCorner,
    handleAddDoor,
    handleAddStairs,
    handleAddTree,
    handleAddWater,
    handleAddFossa,
    handleAddSiteElement,
    handleAddLine,
    handleAddArrow,
    handleAddDistance,
    handleToggleDrawMode,
    handleAddText,
  } = useRacEditorCanvasFlowController({
    canvasRef,
    isDrawing,
    setIsDrawing,
    setInfoMessage,
    selectedSetupPilotiHeights,
    setActiveSubmenu,
    pendingViewType,
    setPendingViewType,
    sideSelectorMode,
    setSideSelectorMode,
    setHouseSideSlots,
    pendingNivelSide,
    setPendingNivelSide,
    niveisAppliedRef,
    transitionToNivelRef,
    setSideSelectorOpen,
    setNivelDefinitionOpen,
    onHouseDrawingChange: handleCanvasDocumentChange,
    runHouseInsertion: runCanvasDocumentTransaction,
  });

  const openInitialHouseSetup = useCallback(() => {
    if (settingsPort.getSettings().allowPilotiHeightDefinitionOnHouseInsert) {
      setPilotisSetupOpen(true);
      return;
    }

    setSelectedSetupPilotiHeights(DEFAULT_HOUSE_PILOTI_HEIGHTS);
    setHouseTypeSelectorOpen(true);
  }, [settingsPort, setHouseTypeSelectorOpen, setPilotisSetupOpen]);

  const handleOpenHouseTypeSelector = useCallback(() => {
    closeAllMenus();
    if (shouldAutoInsertConfiguredHouse()) {
      handleAddHouseView('top');
      return;
    }
    openInitialHouseSetup();
  }, [shouldAutoInsertConfiguredHouse, handleAddHouseView, closeAllMenus, openInitialHouseSetup]);

  const handlePilotisSetupClose = () => {
    setResilientRedefinition(undefined);
    setPilotisSetupOpen(false);
  };

  const handlePilotisSetupConfirm = ({selectedHeights}: PilotisSetupResult) => {
    setSelectedSetupPilotiHeights(selectedHeights);
    setPilotisSetupOpen(false);
    setHouseTypeSelectorOpen(true);
  };

  const handleOpenImageUpload = useCallback(() => {
    disableDrawingMode();
    closeAllMenus();
    setIsImageUploadOpen(true);
  }, [closeAllMenus, disableDrawingMode, setIsImageUploadOpen]);

  const handleInsertUploadedImage = useCallback(async (
    dataUrl: string,
    options?: {storageUrl?: string | null},
  ) => {
    const inserted = await canvasRef.current?.createSnapshotPort()?.insertImageSnapshot(dataUrl, options) ?? false;

    if (inserted) {
      canvasRef.current?.saveHistory();
      toast.success(TOAST_MESSAGES.imageInsertedSuccessfully);
      return true;
    }

    toast.error(TOAST_MESSAGES.failedToInsertImageOnCanvas, {
      position: 'bottom-right',
      duration: 7000,
      description: 'Abra o Canvas para habilitar a inserção e clique novamente em “Inserir imagem”.',
    });
    return false;
  }, [canvasRef]);

  const handleHouseTypeSelectorClose = useCallback(() => {
    setResilientRedefinition(undefined);
    setHouseTypeSelectorOpen(false);
  }, [setHouseTypeSelectorOpen]);

  const handleToggleMenu = useCallback(() => {
    const newIsOpen = !isMenuOpen;
    setIsMenuOpen(newIsOpen);
    if (!newIsOpen) {
      setActiveSubmenu(null);
    }
  }, [isMenuOpen, setActiveSubmenu, setIsMenuOpen]);

  const handleToggleHouseMenu = useCallback(() => {
    disableDrawingMode();
    if (shouldAutoInsertConfiguredHouse()) {
      handleOpenHouseTypeSelector();
      return;
    }
    if (houseReadPort.getCurrentHouseType()) {
      setActiveSubmenu((current) => current === 'house' ? null : 'house');
      return;
    }
    handleOpenHouseTypeSelector();
  }, [disableDrawingMode, handleOpenHouseTypeSelector, houseReadPort, setActiveSubmenu, shouldAutoInsertConfiguredHouse]);

  const toggleSubmenu = useCallback((submenu: 'elements' | 'lines' | 'overflow') => {
    disableDrawingMode();
    setActiveSubmenu((current) => current === submenu ? null : submenu);
  }, [disableDrawingMode, setActiveSubmenu]);

  const handleToggleElementsMenu = useCallback(() => toggleSubmenu('elements'), [toggleSubmenu]);
  const handleToggleLinesMenu = useCallback(() => toggleSubmenu('lines'), [toggleSubmenu]);
  const handleToggleOverflowMenu = useCallback(() => toggleSubmenu('overflow'), [toggleSubmenu]);
  const handleToggleTips = useCallback(() => setShowTips((current) => !current), [setShowTips]);
  const handleToggleZoomControls = useCallback(
    () => setShowZoomControls((current) => !current),
    [setShowZoomControls],
  );

  const handleContainerClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!target.closest('.submenu') && !target.closest('button')) {
      closeAllMenus();
    }
  }, [closeAllMenus]);

  const handleZoomInteraction = useCallback(() => {
  }, []);

  const {
    isContraventamentoMode,
    syncContraventamentoElevations,
    handleCancelContraventamento,
    handleContraventamentoPilotiClick,
    isPilotiEligibleAsDestination,
    contraventamentoEditorState,
    handleContraventamentoSelect,
    handleHorizontalContraventamentoSelect,
    resetContraventamentoFlow,
  } = useRacEditorContraventamentoController({
    canvasRef,
    houseVersion,
    pilotiSelection,
    setPilotiSelection,
    setIsPilotiEditorOpen,
    setActiveSubmenu,
    setInfoMessage,
  });

  const {
    handleSavePDF,
    pdfExportChecklist,
    isPdfExportChecklistOpen,
    isPdfExporting,
    isPdfPreviewOpen,
    pdfPreviewFileName,
    pdfPreviewUrl,
    pdfPreviewPageCount,
    pdfPreviewError,
    handleRetryPdfPreview,
    handleConfirmPdfExport,
    handleCancelPdfExport,
    handleDownloadPdfPreview,
    handleClosePdfPreview,
  } = useRacEditorDocumentHotkeysController({
    canvasRef,
    house3DPdfSnapshotRef,
    canExportPdf: () => canExportDefinedHouse(houseReadPort),
    onBeforeExportPdf: () => constructionSiteManagement.flushActiveHouseDocumentSave({force: true}),
    onAfterExportPdf: constructionSiteManagement.acknowledgeActiveHouseDocumentSaved,
    onToggleDrawMode: isEditorReadOnly ? noopEditorAction : handleToggleDrawMode,
    onToggleZoomControls: handleToggleZoomControls,
    onSetCanvasToolMode: handleSetCanvasToolMode,
    onFitToView: handleFitToView,
    onFitContent: () => canvasRef.current?.fitContent(),
  });

  const {
    handlePilotiSelect,
    handlePilotiEditorClose,
    handlePilotiHeightChange,
    handlePilotiNavigate,
    wallSelection,
    isWallEditorOpen,
    handleWallSelect,
    closeWallEditor,
    handleWallApply,
    wallEditorColor,
    linearSelection,
    isLinearEditorOpen,
    handleLinearSelect,
    closeLinearEditor,
    onLinearApply,
    isAnyEditorOpen,
  } = useRacEditorModalEditorController({
    isContraventamentoMode,
    canvasRef,
    pilotiSelection,
    setPilotiSelection,
    setIsPilotiEditorOpen,
    syncContraventamentoElevations,
    setInfoMessage,
    isPilotiEditorOpen,
  });

  const {
    menuActions,
    currentHouseType,
    frontViewCount,
    backViewCount,
    side1ViewCount,
    side2ViewCount,
    resilientElevationAvailability,
    canExportPDF,
    currentFamilyName,
    selectedPilotiHeights,
    terrainPilotis,
  } = useRacEditorMenuController({
    houseVersion,
    actions: {
      handleOpenHouseTypeSelector,
      handleAddHouseView,
      handleAddResilientElevation,
      handleAddWall,
      handleAddDirtRoad,
      handleAddSquare,
      handleAddTriangle,
      handleAddCircle,
      handleAddStreetStraight,
      handleAddStreetCorner,
      handleAddDoor,
      handleAddStairs,
      handleAddTree,
      handleAddWater,
      handleAddFossa,
      handleAddSiteElement,
      handleAddLine,
      handleAddArrow,
      handleAddDistance,
      handleToggleDrawMode,
      handleAddText,
      handleOpenImageUpload,
      handleOpenConstructionSites,
      handleOpenHouseEdit,
      handleOpenConstructionEdit,
      handleAddHouse,
      handleActivateHouse,
      handleDelete,
      handleSavePDF,
      handleToggleHouseMenu,
      handleToggleElementsMenu,
      handleToggleLinesMenu,
      handleToggleOverflowMenu,
      handleToggleTips,
      handleToggleZoomControls,
      handleToggleMenu,
      handleRestartDrawing,
      handleRedefineHouse: async () => {
        if (isEditorReadOnly || !activeHouse) return;
        const house = activeHouse.drawingDocument.house;
        const definition = house?.houseDefinition;
        if (activeHouse.houseType === 'resiliente18' && definition) {
          closeAllMenus();
          const frontSide = getSavedResilientFrontSide(house);
          setResilientRedefinition({definition, frontSide, houseId: activeHouse.id});
          openInitialHouseSetup();
          return;
        }
        await constructionSiteManagement.actions.resetHouseDefinition(activeHouse.id);
        handleOpenHouseTypeSelector();
      },
      handleExit,
      handleRenameFamily,
      handleSetCanvasToolMode,
      handleFitToView,
      handleFitContent: () => canvasRef.current?.fitContent(),
      setIs3DViewerOpen,
      setActiveSubmenu,
      setIsSettingsOpen,
    },
  });

  const difficultyIndicator = activeHouse
    ? calculateHouseDifficultyIndicator(
      activeHouse.siteAssessment,
      terrainPilotis ?? activeHouse.drawingDocument.house?.pilotis ?? undefined,
    )
    : null;
  const handleSiteAssessmentChange = useCallback((input: Partial<SiteAssessment>) => {
    if (isEditorReadOnly) return;
    constructionSiteManagement.actions.updateActiveHouseSiteAssessment(input);
  }, [constructionSiteManagement.actions, isEditorReadOnly]);

  useEffect(() => {
    if (!isEditorReadOnly) return;

    setActiveSubmenu(null);
    setIsMenuOpen(false);
    setIsDrawing(false);
    setPilotiSelection(null);
    setIsPilotiEditorOpen(false);
    setPilotisSetupOpen(false);
    setHouseTypeSelectorOpen(false);
    setNivelDefinitionOpen(false);
    setSideSelectorOpen(false);
    setIsImageUploadOpen(false);
    resetContraventamentoFlow();
  }, [
    isEditorReadOnly,
    resetContraventamentoFlow,
    setActiveSubmenu,
    setCanvasToolMode,
    setHouseTypeSelectorOpen,
    setIsDrawing,
    setIsImageUploadOpen,
    setIsMenuOpen,
    setIsPilotiEditorOpen,
    setNivelDefinitionOpen,
    setPilotiSelection,
    setPilotisSetupOpen,
    setSideSelectorOpen,
  ]);

  const setupBathroomLabels = getResilientBathroomPlanLabels(pendingResilientSetup ?? undefined, pendingNivelSide ?? undefined);
  return buildRacEditorLayoutProps({
    handleContainerClick,
    menuActions,
    constructionGroups: constructionSiteManagement.constructionGroups,
    isDrawing,
    activeSubmenu,
    showTips,
    showZoomControls,
    showToolMenuLabels,
    isMenuOpen,
    currentHouseType,
    frontViewCount,
    backViewCount,
    side1ViewCount,
    side2ViewCount,
    resilientElevationAvailability,
    currentFamilyName,
    displayZoom,
    canvasToolMode,
    isMobile,
    documentSaveStatus: constructionSiteManagement.documentSaveStatus,
    documentTransitioning: constructionSiteManagement.isDocumentTransitioning,
    canExportPDF,
    isHouseReadOnly: isEditorReadOnly,
    canvasRef,
    infoMessage,
    difficultyIndicator,
    siteAssessment: activeHouse?.siteAssessment ?? null,
    handleSiteAssessmentChange,
    isAnyEditorOpen: isAnyEditorOpen || isTerrainEditorOpen,
    isContraventamentoMode,
    isPilotiEligibleAsDestination,
    setDisplayZoom,
    setInfoMessage,
    handleZoomInteraction,
    handlePilotiSelect,
    handleWallSelect,
    handleLinearSelect,
    handleTerrainSelect,
    handleDelete,
    handleContraventamentoPilotiClick,
    handleCancelContraventamento,
    handleFreeDrawPathCreated,
    onCanvasDocumentChange: handleCanvasDocumentChange,
    pilotisSetupOpen,
    handlePilotisSetupClose,
    handlePilotisSetupConfirm,
    houseTypeSelectorOpen,
    handleHouseTypeSelectorClose,
    handleHouseTypeSelected,
    resilientToRedefine: resilientRedefinition,
    isResilientSetup: Boolean(pendingResilientSetup),
    bathroomPilotiIds: setupBathroomLabels ? Array.from(setupBathroomLabels.keys()) : undefined,
    selectedSetupPilotiHeights,
    nivelDefinitionOpen,
    handleNivelDefinitionClose,
    handleNiveisApplied,
    isPilotiEditorOpen,
    pilotiSelection,
    selectedPilotiHeights,
    handlePilotiEditorClose,
    handlePilotiHeightChange,
    handlePilotiNavigate,
    contraventamentoEditorState,
    handleContraventamentoSelect,
    handleHorizontalContraventamentoSelect,
    handleWallApply,
    closeWallEditor,
    wallSelection,
    wallEditorColor,
    isWallEditorOpen,
    onLinearApply,
    closeLinearEditor,
    linearSelection,
    isLinearEditorOpen,
    terrainSelection,
    terrainPilotis,
    isTerrainEditorOpen,
    handleTerrainEditorClose,
    handleTerrainApply,
    pendingViewType,
    sideSelectorOpen,
    sideSelectorMode,
    houseSideSlots,
    handleSideSelectorClose,
    handleSideSelected,
    isSettingsOpen,
    setIsSettingsOpen,
    handleSettingsChange,
    isImageUploadOpen,
    setIsImageUploadOpen,
    handleInsertUploadedImage,
    showRestartConfirm,
    confirmRestartDrawing,
    closeRestartConfirm,
    pdfExportChecklist,
    isPdfExportChecklistOpen,
    isPdfExporting,
    isPdfPreviewOpen,
    pdfPreviewFileName,
    pdfPreviewUrl,
    pdfPreviewPageCount,
    pdfPreviewError,
    isPdfPreviewPreparing: isPdfExporting,
    handleRetryPdfPreview,
    handleConfirmPdfExport,
    handleCancelPdfExport,
    handleDownloadPdfPreview,
    handleClosePdfPreview,
    is3DViewerOpen,
    setIs3DViewerOpen,
    activeHouseId,
    houseIllustrationPort,
    house3DPdfSnapshotRef,
    handleViewerDocumentChange: handleCanvasDocumentChange,
    constructionSiteManagementOpen,
    closeConstructionSiteManagement,
    constructionSiteManagementPanel: {
      ...constructionSiteManagement,
      initialScreen: constructionSiteManagementInitialScreen,
    },
  });
}
