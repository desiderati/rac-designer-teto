import {
  faArrowPointer,
  faArrowDown,
  faArrowLeft,
  faArrowRight,
  faArrowRightLong,
  faArrowUp,
  faArrowsLeftRight,
  faBars,
  faCircleQuestion,
  faCircle,
  faCircleUser,
  faCube,
  faCrosshairs,
  faDoorOpen,
  faEllipsisVertical,
  faExpand,
  faFileDownload,
  faFileExport,
  faFilePdf,
  faFolder,
  faFolderOpen,
  faFont,
  faGear,
  faGraduationCap,
  faHand,
  faHome,
  faHouseChimney,
  faHouseChimneyWindow,
  faLightbulb,
  faLayerGroup,
  faLock,
  faLockOpen,
  faMagnifyingGlass,
  faPenNib,
  faPenToSquare,
  faPeopleRoof,
  faPlus,
  faRightFromBracket,
  faRotate,
  faRotateLeft,
  faRoad,
  faRoadBridge,
  faShapes,
  faShower,
  faSlash,
  faSquareFull,
  faTimes,
  faToilet,
  faTrash,
  faTree,
  faTrowelBricks,
  faUpload,
  faWater,
} from '@fortawesome/free-solid-svg-icons';
import {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import type {MenuActionMap} from './menu-types.ts';
import type {HouseSide, ResilientElevationPart} from '@/shared/types/house.ts';
import {TOOLBAR_THEME} from '@/shared/config.ts';

export type HouseMenuLimitKey = 'front' | 'back' | 'side1' | 'side2';

export type MenuVoidActionKey = NonNullable<{
  [K in keyof MenuActionMap]: MenuActionMap[K] extends () => void ? K : never
}[keyof MenuActionMap]>;

export type OverflowActionKey =
  'savePDF'
  | 'open3DViewer'
  | 'restartDrawing'
  | 'toggleTips'
  | 'openSettings';

export interface MenuCommandConfig {
  action: MenuVoidActionKey;
  icon: IconDefinition;
  title: string;
  color?: string;
  disabled?: boolean;
  guidedTourId?: string;
}

export interface HouseMenuCommandConfig extends MenuCommandConfig {
  limitKey: HouseMenuLimitKey;
}

export interface OverflowImportCommandConfig {
  kind: 'import';
  icon: IconDefinition;
  title: string;
  color?: string;
}

export interface OverflowActionCommandConfig {
  kind: 'action';
  action: OverflowActionKey;
  icon: IconDefinition;
  title: string;
  color?: string;
}

export type OverflowMenuCommandConfig = OverflowImportCommandConfig | OverflowActionCommandConfig;

export const MAIN_MENU_ICONS = {
  open: faPlus,
  close: faTimes,
  house: faHome,
  unlock: faLockOpen,
  lock: faLock,
  elements: faLayerGroup,
  geometry: faShapes,
  lines: faBars,
  pencil: faPenNib,
  text: faFont,
  upload: faUpload,
  zoom: faMagnifyingGlass,
  delete: faTrash,
  overflow: faEllipsisVertical,
} as const;

/**
 * Refined-canvas top-bar icons (Stitch-aligned).
 * Used by TopBar, ZoomMenu, UserMenu, HamburgerMenu and FamilyName.
 */
export const TOP_BAR_ICONS = {
  hamburger: faBars,
  edit: faPenToSquare,
  zoom: faMagnifyingGlass,
  view3d: faCube,
  export: faFileExport,
  user: faCircleUser,
  // Zoom submenu
  toolSelect: faArrowPointer,
  toolPan: faHand,
  toolFitView: faExpand,
  toolFitContent: faCrosshairs,
  // Avatar dropdown
  restart: faRotateLeft,
  redefine: faHouseChimney,
  tips: faLightbulb,
  guidedTour: faGraduationCap,
  settings: faGear,
  exit: faRightFromBracket,
  // Hamburger dropdown
  constructionSites: faPeopleRoof,
  workspace: faFolderOpen,
  workspaceOpen: faFolderOpen,
  workspaceClosed: faFolder,
  backToCanvas: faArrowLeft,
  importJson: faFolderOpen,
  exportJson: faFileDownload,
  savePdf: faFilePdf,
  help: faCircleQuestion,
} as const;

export const HOUSE_MENU_CONFIG: Record<'tipo6' | 'tipo3', HouseMenuCommandConfig[]> = {
  tipo6: [
    {action: 'addHouseFront', icon: faHouseChimney, title: 'Frontal', limitKey: 'front'},
    {action: 'addHouseSide1', icon: faSquareFull, title: 'Lateral', limitKey: 'side1'},
    {action: 'addHouseBack', icon: faHouseChimneyWindow, title: 'Posterior', limitKey: 'back'},
  ],
  tipo3: [
    {action: 'addHouseSide2', icon: faDoorOpen, title: 'Quadrado Aberto', limitKey: 'side2'},
    {action: 'addHouseBack', icon: faHouseChimneyWindow, title: 'Lateral', limitKey: 'back'},
    {action: 'addHouseSide1', icon: faSquareFull, title: 'Quadrado Fechado', limitKey: 'side1'},
  ],
};

export type ResilientElevationAvailability = Record<ResilientElevationPart, Record<HouseSide, boolean | 'contact'>>;

const RESILIENT_ELEVATION_PARTS = [
  {id: 'main', label: 'Casa principal', groupLabel: 'Vistas da casa principal', icon: faHouseChimneyWindow},
  {id: 'bathroom', label: 'Banheiro', groupLabel: 'Vistas do banheiro', icon: faShower},
] as const;

const RESILIENT_ELEVATION_DIRECTIONS = [
  {side: 'left', label: 'Lateral esquerda', arrow: faArrowLeft, horizontal: true},
  {side: 'top', label: 'Superior', arrow: faArrowUp, horizontal: false},
  {side: 'right', label: 'Lateral direita', arrow: faArrowRight, horizontal: true},
  {side: 'bottom', label: 'Inferior', arrow: faArrowDown, horizontal: false},
] as const;

export function getResilientElevationMenuItems(
  availability: ResilientElevationAvailability | undefined,
  addElevation: MenuActionMap['addResilientElevation'],
  disabled: boolean,
) {
  return RESILIENT_ELEVATION_PARTS.map(part => ({
    ...part,
    disabled,
    children: RESILIENT_ELEVATION_DIRECTIONS.filter(direction => availability?.[part.id][direction.side] !== 'contact').map(direction => {
      const atLimit = availability?.[part.id][direction.side] === false;
      const status = atLimit ? ' (já no Canvas)' : '';
      return {
        id: direction.side,
        label: `${part.label} · ${direction.label}${status}`,
        caption: direction.label + status,
        arrow: direction.arrow,
        horizontal: direction.horizontal,
        atLimit,
        disabled: disabled || !addElevation,
        onSelect: () => addElevation?.(part.id, direction.side),
      };
    }),
  }));
}

export const ELEMENTS_MENU_CONFIG: MenuCommandConfig[] = [
  {
    action: 'addWall',
    icon: faTrowelBricks,
    title: 'Muro',
    guidedTourId: 'rac-tool-wall',
  },
  {action: 'addStreetStraight', icon: faRoad, title: 'Rua Reta'},
  {action: 'addDirtRoad', icon: faRoadBridge, title: 'Estrada de Chão'},
  {action: 'addTree', icon: faTree, title: 'Árvore'},
  {action: 'addWater', icon: faWater, title: 'Água / Rio'},
  {action: 'addFossa', icon: faToilet, title: 'Fossa'},
];

// O triângulo ocupa o viewBox; o caret tipográfico deixava o desenho minúsculo.
const geometryTriangleIcon: IconDefinition = {
  prefix: 'fas', iconName: 'caret-up',
  icon: [100, 100, [], 'f0d8', 'M50 5L98 95H2Z'],
};

export const GEOMETRY_MENU_CONFIG: MenuCommandConfig[] = [
  {action: 'addSquare', icon: faSquareFull, title: 'Quadrado'},
  {action: 'addTriangle', icon: geometryTriangleIcon, title: 'Triângulo'},
  {action: 'addCircle', icon: faCircle, title: 'Círculo'},
];

export const LINES_MENU_CONFIG: MenuCommandConfig[] = [
  {
    action: 'addLine',
    icon: faSlash,
    title: 'Linha Reta',
    guidedTourId: 'rac-tool-line',
  },
  {
    action: 'addArrow',
    icon: faArrowRightLong,
    title: 'Seta Simples',
    guidedTourId: 'rac-tool-arrow',
  },
  {
    action: 'addDistance',
    icon: faArrowsLeftRight,
    title: 'Distância',
    guidedTourId: 'rac-tool-distance',
  },
];

export const OVERFLOW_MENU_CONFIG: OverflowMenuCommandConfig[] = [
  {
    kind: 'action',
    action: 'savePDF',
    icon: faFilePdf,
    title: 'Salvar PDF',
    color: TOOLBAR_THEME.overflowFileActionIconColor,
  },
  {
    kind: 'action',
    action: 'open3DViewer',
    icon: faCube,
    title: 'Visualizar em 3D',
    color: TOOLBAR_THEME.overflowViewerActionIconColor,
  },
  {
    kind: 'action',
    action: 'restartDrawing',
    icon: faRotateLeft,
    title: 'Reiniciar Canvas',
    color: TOOLBAR_THEME.overflowViewerActionIconColor,
  },
  {
    kind: 'action',
    action: 'toggleTips',
    icon: faLightbulb,
    title: 'Dicas',
    color: TOOLBAR_THEME.overflowTipsActionIconColor,
  },
  {
    kind: 'action',
    action: 'openSettings',
    icon: faGear,
    title: 'Configurações',
    color: TOOLBAR_THEME.overflowSettingsActionIconColor,
  },
];
