import {Dispatch, SetStateAction, useMemo} from 'react';
import {
  CanvasToolMode,
  MenuActionMap,
  MenuSubmenu,
} from '@/components/rac-editor/@menus/lib/menu-types.ts';

export interface UseMenuActionsArgs {
  handleOpenHouseTypeSelector: () => void;
  handleAddHouseView: (viewType: 'front' | 'back' | 'side1' | 'side2') => void;
  handleAddResilientElevation?: MenuActionMap['addResilientElevation'];
  handleAddEmergencyElevation?: MenuActionMap['addEmergencyElevation'];
  handleAddWall: () => void;
  handleAddSiteElement: MenuActionMap['addSiteElement'];
  handleAddStreetStraight: () => void;
  handleAddStreetCorner: () => void;
  handleAddDirtRoad: () => void;
  handleAddSquare: () => void;
  handleAddTriangle: () => void;
  handleAddCircle: () => void;
  handleAddDoor: () => void;
  handleAddStairs: () => void;
  handleAddTree: () => void;
  handleAddWater: () => void;
  handleAddFossa: () => void;
  handleAddLine: () => void;
  handleAddArrow: () => void;
  handleAddDistance: () => void;
  handleToggleDrawMode: () => void;
  handleAddText: () => void;
  handleOpenImageUpload: () => void;
  handleOpenConstructionSites: () => void;
  handleOpenConstructionEdit?: (constructionId: string) => Promise<void>;
  handleOpenHouseEdit?: (constructionId: string, houseId: string) => Promise<void>;
  handleAddHouse?: (constructionId: string) => Promise<void>;
  handleActivateHouse: (constructionId: string, houseId: string) => Promise<void>;
  handleDelete: () => void;
  handleSavePDF: () => void;
  handleToggleHouseMenu: () => void;
  handleToggleElementsMenu: () => void;
  handleToggleLinesMenu: () => void;
  handleToggleOverflowMenu: () => void;
  handleToggleTips: () => void;
  handleToggleZoomControls: () => void;
  handleToggleMenu: () => void;
  handleRestartDrawing: () => void;
  handleRedefineHouse?: () => void | Promise<void>;
  handleExit: () => void;
  handleRenameFamily: (newName: string) => void;
  handleSetCanvasToolMode: (mode: CanvasToolMode) => void;
  handleFitToView: () => void;
  handleFitContent: () => void;
  setIs3DViewerOpen: Dispatch<SetStateAction<boolean>>;
  setActiveSubmenu: Dispatch<SetStateAction<MenuSubmenu>>;
  setIsSettingsOpen: Dispatch<SetStateAction<boolean>>;
}

export function useRacEditorMenuActions({
  handleOpenHouseTypeSelector,
  handleAddHouseView,
  handleAddResilientElevation,
  handleAddEmergencyElevation,
  handleAddWall,
  handleAddSiteElement,
  handleAddStreetStraight,
  handleAddStreetCorner,
  handleAddDirtRoad,
  handleAddSquare,
  handleAddTriangle,
  handleAddCircle,
  handleAddDoor,
  handleAddStairs,
  handleAddTree,
  handleAddWater,
  handleAddFossa,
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
  handleRedefineHouse,
  handleExit,
  handleRenameFamily,
  handleSetCanvasToolMode,
  handleFitToView,
  handleFitContent,
  setIs3DViewerOpen,
  setActiveSubmenu,
  setIsSettingsOpen,
}: UseMenuActionsArgs): MenuActionMap {

  return useMemo(() => ({
    openHouseTypeSelector: handleOpenHouseTypeSelector,
    addHouseFront: () => handleAddHouseView('front'),
    addHouseBack: () => handleAddHouseView('back'),
    addHouseSide1: () => handleAddHouseView('side1'),
    addHouseSide2: () => handleAddHouseView('side2'),
    addResilientElevation: handleAddResilientElevation,
    addEmergencyElevation: handleAddEmergencyElevation,
    addWall: handleAddWall,
    addSiteElement: handleAddSiteElement,
    addStreetStraight: handleAddStreetStraight,
    addStreetCorner: handleAddStreetCorner,
    addDirtRoad: handleAddDirtRoad,
    addSquare: handleAddSquare,
    addTriangle: handleAddTriangle,
    addCircle: handleAddCircle,
    addDoor: handleAddDoor,
    addStairs: handleAddStairs,
    addTree: handleAddTree,
    addWater: handleAddWater,
    addFossa: handleAddFossa,
    addLine: handleAddLine,
    addArrow: handleAddArrow,
    addDistance: handleAddDistance,
    toggleDrawMode: handleToggleDrawMode,
    addText: handleAddText,
    openImageUpload: handleOpenImageUpload,
    openConstructionSites: handleOpenConstructionSites,
    openHouseEdit: handleOpenHouseEdit,
    openConstructionEdit: handleOpenConstructionEdit,
    addHouse: handleAddHouse,
    activateHouse: handleActivateHouse,
    deleteSelection: handleDelete,
    savePDF: handleSavePDF,
    toggleHouseMenu: handleToggleHouseMenu,
    toggleElementsMenu: handleToggleElementsMenu,
    toggleGeometryMenu: () => setActiveSubmenu((current) => current === 'geometry' ? null : 'geometry'),
    toggleLinesMenu: handleToggleLinesMenu,
    toggleOverflowMenu: handleToggleOverflowMenu,
    toggleTips: handleToggleTips,
    toggleZoomControls: handleToggleZoomControls,
    open3DViewer: () => setIs3DViewerOpen(true),
    redefineHouse: handleRedefineHouse,
    toggleMenu: handleToggleMenu,
    restartDrawing: handleRestartDrawing,
    exit: handleExit,
    renameFamily: handleRenameFamily,
    setCanvasToolMode: handleSetCanvasToolMode,
    fitToView: handleFitToView,
    fitContent: handleFitContent,
    openSettings: () => {
      setActiveSubmenu(null);
      setIsSettingsOpen(true);
    },
  }), [
    handleOpenHouseEdit,
  handleOpenConstructionEdit,
    handleAddHouse,
    handleAddArrow,
    handleAddDirtRoad,
    handleAddSquare,
    handleAddTriangle,
    handleAddCircle,
    handleAddDistance,
    handleAddDoor,
    handleAddFossa,
    handleAddHouseView,
    handleAddResilientElevation,
    handleAddEmergencyElevation,
    handleAddLine,
    handleAddStairs,
    handleAddStreetCorner,
    handleAddStreetStraight,
    handleAddText,
    handleAddTree,
    handleAddWall,
    handleAddSiteElement,
    handleAddWater,
    handleDelete,
    handleExit,
    handleFitToView,
    handleFitContent,
    handleOpenImageUpload,
    handleOpenConstructionSites,
    handleActivateHouse,
    handleOpenHouseTypeSelector,
    handleRenameFamily,
    handleRestartDrawing,
    handleRedefineHouse,
    handleSavePDF,
    handleSetCanvasToolMode,
    handleToggleDrawMode,
    handleToggleElementsMenu,
    handleToggleHouseMenu,
    handleToggleLinesMenu,
    handleToggleMenu,
    handleToggleOverflowMenu,
    handleToggleTips,
    handleToggleZoomControls,
    setActiveSubmenu,
    setIs3DViewerOpen,
    setIsSettingsOpen,
  ]);
}
