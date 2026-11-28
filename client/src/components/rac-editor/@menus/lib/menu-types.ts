import type {SiteElementKey} from '@shared/types/site-element.ts';
import type {HouseSide, HouseType} from '@/shared/types/house.ts';
import type {ResilientElevationAvailability} from './menu-config.ts';
import type {HouseDocumentSaveStatus} from '@/components/rac-editor/ports/HouseDocumentSaveStatus.ts';
import type {EmergencyViewState} from '@/components/rac-editor/lib/house-view.ts';

export type CanvasToolMode = 'select' | 'pan';

export interface MenuActionMap {
  openHouseTypeSelector: () => void;
  addHouseFront: () => void;
  addHouseBack: () => void;
  addHouseSide1: () => void;
  addHouseSide2: () => void;
  addResilientElevation?: (side: HouseSide) => void;
  addEmergencyElevation?: (side: HouseSide) => void;
  addWall: () => void;
  addSiteElement: (kind: SiteElementKey) => void;
  addStreetStraight: () => void;
  addStreetCorner: () => void;
  addDirtRoad: () => void;
  addSquare: () => void;
  addTriangle: () => void;
  addCircle: () => void;
  addDoor: () => void;
  addStairs: () => void;
  addTree: () => void;
  addWater: () => void;
  addFossa: () => void;
  addLine: () => void;
  addArrow: () => void;
  addDistance: () => void;
  toggleDrawMode: () => void;
  addText: () => void;
  openImageUpload: () => void;
  openConstructionSites: () => void;
  openHouseEdit?: (constructionId: string, houseId: string) => Promise<void>;
  openConstructionEdit?: (constructionId: string) => Promise<void>;
  addHouse?: (constructionId: string) => Promise<void>;
  activateHouse: (constructionId: string, houseId: string) => Promise<void>;
  deleteSelection: () => void;
  savePDF: () => void;
  toggleHouseMenu: () => void;
  toggleElementsMenu: () => void;
  toggleGeometryMenu: () => void;
  toggleLinesMenu: () => void;
  toggleOverflowMenu: () => void;
  toggleTips: () => void;
  toggleZoomControls: () => void;
  open3DViewer: () => void;
  /** Reidrata o desenho persistido sem apagar o documento atual. */
  redefineHouse?: () => void | Promise<void>;
  toggleMenu: () => void;
  restartDrawing: () => void;
  openSettings?: () => void;
  /** User exit / sign-out hook. Currently a no-op stub. */
  exit: () => void;
  /** Persists a new family name from the inline top-bar editor. */
  renameFamily: (newName: string) => void;
  /** Switches the canvas tool mode (select vs pan). */
  setCanvasToolMode: (mode: CanvasToolMode) => void;
  /** Resets viewport to fit the canvas in the visible container. */
  fitToView: () => void;
  fitContent: () => void;
}

export type MenuSubmenu = 'house' | 'elements' | 'geometry' | 'lines' | 'overflow' | null;

export interface MenuViewCount {
  current: number;
  max: number;
}

export interface MenuHouseOption {
  id: string;
  label: string;
  active: boolean;
}

export interface MenuConstructionGroup {
  id: string;
  code: string;
  communityName?: string;
  /** Versão CAS do documento remoto desta Construção, quando disponível. */
  documentVersion?: number;
  active: boolean;
  houses: MenuHouseOption[];
  canAddHouse?: boolean;
}

export interface RacEditorMenusProps {
  actions: MenuActionMap;
  constructionGroups: MenuConstructionGroup[];
  isDrawing: boolean;
  activeSubmenu: MenuSubmenu;
  showTips: boolean;
  showZoomControls: boolean;
  showToolMenuLabels?: boolean;
  isMenuOpen: boolean;
  houseType: HouseType;
  frontViewCount?: MenuViewCount;
  backViewCount?: MenuViewCount;
  side1ViewCount?: MenuViewCount;
  side2ViewCount?: MenuViewCount;
  resilientElevationAvailability?: ResilientElevationAvailability;
  emergencyViewState?: EmergencyViewState;
  /** Nome da família exibido na barra superior. String vazia oculta o rótulo. */
  familyName: string;
  /** Zoom atual do canvas (1 = 100%). */
  zoom: number;
  /** Modo ativo da ferramenta do canvas (seleção / pan). */
  canvasToolMode: CanvasToolMode;
  /** Indica se o editor está renderizado no layout mobile. */
  isMobile: boolean;
  /** Estado de persistência do documento visual da casa ativa. */
  documentSaveStatus: HouseDocumentSaveStatus;
  /** Indica se uma troca/hidratação de documento de casa está em andamento. */
  documentTransitioning: boolean;
  /** Indica se a planta (vista superior) já está inserida no Canvas para exportar em PDF. */
  canExportPDF: boolean;
  /** Bloqueia ações editoriais quando a casa ativa foi marcada como construída. */
  isReadOnly?: boolean;
}
