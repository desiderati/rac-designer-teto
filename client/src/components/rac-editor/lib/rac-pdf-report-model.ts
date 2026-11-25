import {RESILIENT_SCHEMATIC_NOTE} from '@/shared/types/resilient-house.ts';
import type {
  ConstructionSiteState,
  HouseExtraMaterials,
  HouseSize,
  MonitorRecord,
  PersistedHouseRecord,
  PersistedPilotiLayout,
  ResidentAction,
  SiteAssessment,
  SoilProfile,
} from '@/shared/types/construction-site.ts';
import {getConstructionSiteCommunityName} from '@/shared/types/construction-site.ts';
import type {HousePiloti, HouseState, HouseType} from '@/shared/types/house.ts';
import {formatNivel, formatPilotiHeight, getAllPilotiIds, getPilotiName} from '@/shared/types/piloti.ts';
import {getResilientBathroomPlanLabels, getSavedResilientFrontSide} from '@/shared/lib/resilient-plan.ts';
import {calculateTotalVolumes} from '@/components/rac-editor/lib/terrain-volume.ts';
import {isSupportedPhotoDataUrl} from '@/shared/lib/photo-data-url.ts';
import {EXTRA_MATERIAL_LABELS, STAIR_TYPE_LABELS} from '@/shared/lib/house-extra-materials.ts';
import {
  calculateTerrainDesnivelCm,
  calculateHouseDifficultyIndicator,
  type HouseDifficultyIndicator,
  type HouseDifficultyLevel,
} from '@/components/rac-editor/lib/house-difficulty-indicator.ts';

export interface RacPdfReportField {
  label: string;
  value: string;
}

export interface RacPdfReportOptionGroup {
  label: string;
  options: string[];
  selected: string[];
}

export interface RacPdfReportPilotiCell {
  code: string;
  heightLabel: string;
  nivelLabel: string;
  isMaster: boolean;
}

export interface RacPdfReportPilotiTotal {
  heightLabel: string;
  count: number;
}

export interface RacPdfReportMonitor {
  name: string;
  phone: string;
  email?: string;
}

export interface RacPdfReportExtraMaterials {
  fields: RacPdfReportField[];
  justification: string;
}

export interface RacPdfReportTerrainVolumes {
  rachaoM3: number;
  britaM3: number;
  pedrasM3: number;
}

export type RacPdfTerrainRiskLevel = HouseDifficultyLevel;
export type RacPdfTerrainRiskIndicator = HouseDifficultyIndicator;

export interface RacPdfReportModel {
  title: string;
  fileName: string;
  canvasImageDataUrl: string;
  canvasImageAspectRatio: number;
  house3DImageDataUrl: string | null;
  house3DImageAspectRatio: number;
  familyPhotoImageDataUrl: string | null;
  terrainPhotoImageDataUrls: (string | null)[];
  familyName: string;
  leaders: string;
  communityName: string;
  constructionCode: string;
  constructionCodeDisplay: string;
  generatedAtLabel: string;
  headerFields: RacPdfReportField[];
  house: {
    sizeOptions: string[];
    selectedSize: string | null;
    typeOptions: string[];
    selectedType: string | null;
  };
  extraMaterials: RacPdfReportExtraMaterials;
  terrain: {
    desnivelCm: number | null;
    volumes: RacPdfReportTerrainVolumes | null;
    riskIndicator: RacPdfTerrainRiskIndicator;
    optionGroups: RacPdfReportOptionGroup[];
  };
  pilotis: {
    grid: RacPdfReportPilotiCell[][];
    totals: RacPdfReportPilotiTotal[];
    master: RacPdfReportPilotiCell | null;
  };
  monitors: RacPdfReportMonitor[];
  notes: string;
}

interface BuildRacPdfReportModelArgs {
  constructionSite: ConstructionSiteState;
  canvasImageDataUrl: string;
  canvasImageAspectRatio?: number;
  house3DImageDataUrl?: string | null;
  house3DImageAspectRatio?: number;
  familyPhotoImageDataUrl?: string | null;
  terrainPhotoImageDataUrls?: (string | null)[];
  generatedAt?: Date;
  houseId?: string;
}

const NOT_INFORMED = 'Não informado';
const DEFAULT_EXTRA_MATERIALS_NOTE = 'Os materiais extras relacionados podem sofrer alterações ao longo da construção, conforme a evolução dos trabalhos e as necessidades identificadas durante a CC.';
const DEFAULT_RAC_GENERAL_NOTE = 'A RAC é uma referência inicial para a construção da casa e pode sofrer alterações ao longo da CC. Adequações na posição da casa e remanejamento dos pilotis podem ocorrer em alguns casos.';

const HOUSE_SIZE_LABELS: Record<HouseSize, string> = {
  large: 'Grande',
  small: 'Pequena',
};

const HOUSE_TYPE_LABELS: Record<Exclude<HouseType, null>, string> = {
  tipo3: 'Tipo 3',
  tipo6: 'Tipo 6',
  resiliente18: 'Resiliente 18 m²',
};

const SOIL_PROFILE_LABELS: Record<SoilProfile, string> = {
  stable_clay: 'Terreno Estável / Argiloso',
  firm_hard: 'Terreno Firme / Duro',
  alluvial: 'Solo Molhado / Lama',
  water_table: 'Lençol Freático / Água no Fundo',
};

const RESIDENT_ACTION_OPTIONS: Array<{value: ResidentAction; label: string}> = [
  {value: 'excavate', label: 'Escavar'},
  {value: 'fill', label: 'Aterrar'},
  {value: 'remove_vegetation', label: 'Retirar vegetação'},
  {value: 'remove_debris', label: 'Retirar entulho'},
  {value: 'dismantle_house', label: 'Desmontar a Casa'},
  {value: 'clear_access', label: 'Liberar acesso'},
];

export function buildRacPdfReportModel({
  constructionSite,
  canvasImageDataUrl,
  canvasImageAspectRatio = 1,
  house3DImageDataUrl = null,
  house3DImageAspectRatio = canvasImageAspectRatio,
  familyPhotoImageDataUrl,
  terrainPhotoImageDataUrls,
  generatedAt = new Date(),
  houseId,
}: BuildRacPdfReportModelArgs): RacPdfReportModel | null {
  const activeHouse = getReportHouse(constructionSite, houseId);
  if (!activeHouse) return null;

  const family = constructionSite.families.find((entry) => entry.id === activeHouse.familyId) ?? null;
  const familyName = normalizeDisplayValue(family?.name, 'Família sem nome');
  const communityName = normalizeDisplayValue(getConstructionSiteCommunityName(constructionSite));
  const constructionCode = normalizeDisplayValue(constructionSite.constructionSite.externalCode);
  const constructionCodeDisplay = formatConstructionCodeDisplay(constructionCode);
  const houseState = activeHouse.drawingDocument.house;
  const pilotis = getReportPilotis(activeHouse);
  const bathroomLabels = houseState && activeHouse.houseType === 'resiliente18'
    ? getResilientBathroomPlanLabels(houseState.houseDefinition, getSavedResilientFrontSide(houseState))
    : undefined;
  const pilotiGrid = buildPilotiGrid(pilotis, activeHouse.houseType, bathroomLabels);
  const pilotiTotals = buildPilotiTotals(
    pilotis,
    activeHouse.designSettings.selectedPilotiHeights,
    activeHouse.pilotiLayout,
  );
  const master = pilotiGrid.flat().find((piloti) => piloti.isMaster) ?? null;
  const leaders = normalizeDisplayValue(activeHouse.leaders, '');
  const generatedAtLabel = formatDateLabel(generatedAt);
  const familyImageDataUrl = familyPhotoImageDataUrl === undefined
    ? family?.photoDataUrl
    : familyPhotoImageDataUrl;

  return {
    title: 'RAC - Relatório de Acompanhamento Construtivo',
    fileName: buildReportFileName(constructionCode, familyName),
    canvasImageDataUrl,
    canvasImageAspectRatio: normalizeAspectRatio(canvasImageAspectRatio),
    house3DImageDataUrl,
    house3DImageAspectRatio: normalizeAspectRatio(house3DImageAspectRatio),
    familyPhotoImageDataUrl: isSupportedPhotoDataUrl(familyImageDataUrl) ? familyImageDataUrl : null,
    terrainPhotoImageDataUrls: Array.from({length: 4}, (_, index) => {
      const imageDataUrl = terrainPhotoImageDataUrls === undefined
        ? activeHouse.siteAssessment.terrainPhotos?.[index]?.url
        : terrainPhotoImageDataUrls[index];
      return isSupportedPhotoDataUrl(imageDataUrl) ? imageDataUrl : null;
    }),
    familyName,
    leaders,
    communityName,
    constructionCode,
    constructionCodeDisplay,
    generatedAtLabel,
    headerFields: [
      {label: 'Comunidade', value: communityName},
      {label: 'Construção', value: constructionCode},
      {label: 'Data de geração', value: generatedAtLabel},
    ],
    house: {
      sizeOptions: ['Pequena', 'Grande'],
      selectedSize: activeHouse.houseSize ? HOUSE_SIZE_LABELS[activeHouse.houseSize] : null,
      typeOptions: Object.values(HOUSE_TYPE_LABELS),
      selectedType: activeHouse.houseType ? HOUSE_TYPE_LABELS[activeHouse.houseType] : null,
    },
    terrain: {
      desnivelCm: calculateTerrainDesnivelCm(pilotis),
      volumes: houseState ? calculateTotalVolumes(houseState.terrainType, pilotis) : null,
      riskIndicator: calculateTerrainRiskIndicator(activeHouse.siteAssessment, pilotis),
      optionGroups: buildTerrainOptionGroups(activeHouse.siteAssessment),
    },
    extraMaterials: buildExtraMaterials(activeHouse.extraMaterials),
    pilotis: {
      grid: pilotiGrid,
      totals: pilotiTotals,
      master,
    },
    monitors: constructionSite.monitors
      .filter((monitor) => monitor.status === 'active')
      .map(toReportMonitor),
    notes: appendStandardReportText(activeHouse.notes, activeHouse.houseType === 'resiliente18'
      ? RESILIENT_SCHEMATIC_NOTE + ' ' + DEFAULT_RAC_GENERAL_NOTE : DEFAULT_RAC_GENERAL_NOTE),
  };
}

export function calculateDesnivelCm(house: HouseState | null | undefined): number | null {
  return calculateTerrainDesnivelCm(house?.pilotis);
}

export function calculateTerrainRiskIndicator(
  assessment: SiteAssessment,
  pilotis?: Record<string, HousePiloti>,
): RacPdfTerrainRiskIndicator {
  return calculateHouseDifficultyIndicator(assessment, pilotis);
}

function getReportHouse(constructionSite: ConstructionSiteState, houseId?: string): PersistedHouseRecord | null {
  const normalizedHouseId = houseId?.trim();
  if (normalizedHouseId) {
    return constructionSite.houses.find((house) => house.id === normalizedHouseId && house.status !== 'archived')
      ?? null;
  }

  const activeHouseId = constructionSite.constructionSite.activeHouseId;
  return constructionSite.houses.find((house) => house.id === activeHouseId && house.status !== 'archived')
    ?? constructionSite.houses.find((house) => house.status !== 'archived')
    ?? null;
}

function buildPilotiGrid(pilotis: Record<string, HousePiloti>, houseType: HouseType, bathroomLabels?: ReadonlyMap<string, string>): RacPdfReportPilotiCell[][] {
  const ids = getAllPilotiIds(houseType, bathroomLabels);
  const cells = ids.map((pilotiId) => {
    const piloti = pilotis[pilotiId];
    return {
      code: getPilotiName(pilotiId, bathroomLabels),
      heightLabel: piloti ? `${formatPilotiHeight(piloti.height)} m` : NOT_INFORMED,
      nivelLabel: piloti ? `${formatNivel(piloti.nivel)} m` : NOT_INFORMED,
      isMaster: piloti?.isMaster ?? false,
    };
  });

  return [
    cells.slice(0, 4),
    cells.slice(4, 8),
    cells.slice(8, 12),
    ...(cells.length > 12 ? [cells.slice(12)] : []),
  ];
}

function buildPilotiTotals(
  pilotis: Record<string, HousePiloti>,
  selectedHeights: number[],
  persistedLayout: PersistedPilotiLayout,
): RacPdfReportPilotiTotal[] {
  const persistedCounts = getPersistedPilotiCounts(persistedLayout);
  const heights = [
    ...selectedHeights,
    ...Object.values(pilotis).map((piloti) => piloti.height),
    ...persistedCounts.keys(),
  ]
    .filter((height) => Number.isFinite(height))
    .map((height) => Math.round(height * 10) / 10);

  const uniqueHeights = [...new Set(heights)].sort((a, b) => a - b);

  return uniqueHeights.map((height) => ({
    heightLabel: `${formatPilotiHeight(height)} m`,
    count: persistedCounts.has(height)
      ? persistedCounts.get(height) ?? 0
      : Object.values(pilotis).filter((piloti) => (
        Math.round(piloti.height * 10) / 10 === height
      )).length,
  }));
}

function getReportPilotis(house: PersistedHouseRecord): Record<string, HousePiloti> {
  const persistedPoints = house.pilotiLayout?.points ?? [];
  if (persistedPoints.length > 0) {
    return Object.fromEntries(persistedPoints.map((point) => [point.id, {
      height: point.height,
      nivel: point.nivel,
      isMaster: point.isMaster,
    }]));
  }

  return house.drawingDocument.house?.pilotis ?? {};
}

function getPersistedPilotiCounts(layout: PersistedPilotiLayout): Map<number, number> {
  const entries = Object.entries(layout.summary?.totalByHeight ?? {});
  return new Map(
    entries.flatMap(([rawHeight, rawCount]) => {
      const height = parsePilotiHeight(rawHeight);
      if (height === null || !Number.isFinite(rawCount) || rawCount < 0) return [];
      return [[height, Math.trunc(rawCount)] as const];
    }),
  );
}

function parsePilotiHeight(value: string | number): number | null {
  const numeric = typeof value === 'number'
    ? value
    : Number.parseFloat(value.replace(',', '.').match(/\d+(?:\.\d+)?/)?.[0] ?? '');
  return Number.isFinite(numeric) ? Math.round(numeric * 10) / 10 : null;
}

function buildExtraMaterials(extraMaterials: HouseExtraMaterials | undefined): RacPdfReportExtraMaterials {
  return {
    fields: EXTRA_MATERIAL_LABELS.map(([key, label]) => ({
      label,
      value: key === 'stairType'
        ? formatStairType(extraMaterials?.stairType)
        : key === 'asphaltBlanket'
          ? extraMaterials?.asphaltBlanket ? 'Sim' : 'Não'
        : formatMaterialCount(extraMaterials?.[key]),
    })),
    justification: appendStandardReportText(extraMaterials?.justification, DEFAULT_EXTRA_MATERIALS_NOTE),
  };
}

function buildTerrainOptionGroups(assessment: SiteAssessment): RacPdfReportOptionGroup[] {
  return [
    {
      label: 'Solo',
      options: Object.values(SOIL_PROFILE_LABELS),
      selected: assessment.soilProfile ? [SOIL_PROFILE_LABELS[assessment.soilProfile]] : [],
    },
    {
      label: 'Obstáculos',
      options: ['Hidráulicos', 'Subterrâneos', 'Elevados', 'Esquadro'],
      selected: [
        assessment.hasHydraulicObstacles ? 'Hidráulicos' : null,
        assessment.hasUndergroundObstacles ? 'Subterrâneos' : null,
        assessment.hasElevatedObstacles ? 'Elevados' : null,
        assessment.hasNeighborSetbackConstraints ? 'Esquadro' : null,
      ].filter((option): option is string => option !== null),
    },
    {
      label: 'Ações do Morador',
      options: RESIDENT_ACTION_OPTIONS.map((action) => action.label),
      selected: RESIDENT_ACTION_OPTIONS
        .filter((action) => assessment.residentActions?.includes(action.value))
        .map((action) => action.label),
    },
  ];
}

function toReportMonitor(monitor: MonitorRecord): RacPdfReportMonitor {
  return {
    name: normalizeDisplayValue(monitor.name, 'Monitor sem nome'),
    phone: normalizeDisplayValue(monitor.phone),
    email: monitor.email,
  };
}

function normalizeDisplayValue(value: unknown, fallback = NOT_INFORMED): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed || fallback;
}

function appendStandardReportText(value: unknown, standardText: string): string {
  if (typeof value !== 'string') return standardText;
  const trimmed = value.trim();
  return trimmed ? `${trimmed}\n\n${standardText}` : standardText;
}

function formatMaterialCount(value: number | undefined): string {
  return Number.isInteger(value) && value >= 0 ? String(value) : '0';
}

function formatStairType(value: HouseExtraMaterials['stairType']): string {
  return value ? STAIR_TYPE_LABELS[value] : 'Não informada';
}

function formatDateLabel(date: Date): string {
  if (Number.isNaN(date.getTime())) return NOT_INFORMED;
  const parts = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Sao_Paulo',
  }).formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${getPart('day')}/${getPart('month')}/${getPart('year')} ${getPart('hour')}:${getPart('minute')}`;
}

function formatConstructionCodeDisplay(constructionCode: string): string {
  const match = /^CC(\d{4})$/i.exec(constructionCode.trim());
  return match?.[1] ?? constructionCode;
}

function buildReportFileName(constructionCode: string, familyName: string): string {
  return `RAC-${toFileSlug(constructionCode)}-${toFileSlug(familyName)}.pdf`;
}

function normalizeAspectRatio(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function toFileSlug(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();

  return slug || 'TETO';
}
