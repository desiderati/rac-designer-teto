import {describe, expect, it} from 'vitest';
import {
  buildRacPdfReportModel,
  calculateDesnivelCm,
  calculateTerrainRiskIndicator,
} from '@/components/rac-editor/lib/rac-pdf-report-model.ts';
import {createRacPdfReportDocument} from '@/components/rac-editor/lib/rac-pdf-report-renderer.ts';
import {
  CONSTRUCTION_SITE_DOCUMENT_SCHEMA_VERSION,
  type ConstructionSiteState,
  type PersistedHouseRecord,
} from '@/shared/types/construction-site.ts';
import {CANVAS_HEIGHT, CANVAS_WIDTH} from '@/shared/constants.ts';
import {
  HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
} from '@/shared/types/house-drawing-document.ts';
import type {HousePiloti, HouseState} from '@/shared/types/house.ts';
import {getAllPilotiIds} from '@/shared/types/piloti.ts';
import {BATHROOM_PILOTI_IDS, DEFAULT_RESILIENT_DEFINITION, RESILIENT_SCHEMATIC_NOTE} from '@/shared/types/resilient-house.ts';
import {jsPDF} from 'jspdf';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const DEFAULT_EXTRA_MATERIALS_NOTE = 'Os materiais extras relacionados podem sofrer alterações ao longo da construção, conforme a evolução dos trabalhos e as necessidades identificadas durante a CC.';
const DEFAULT_RAC_GENERAL_NOTE = 'A RAC é uma referência inicial para a construção da casa e pode sofrer alterações ao longo da CC. Adequações na posição da casa e remanejamento dos pilotis podem ocorrer em alguns casos.';

describe('rac pdf report model', () => {
  it('identifica a Resiliente e inclui os quatro apoios do banheiro no relatório', () => {
    const constructionSite = createConstructionSiteState();
    const record = constructionSite.houses[0];
    const house = record.drawingDocument.house!;
    record.houseType = house.houseType = 'resiliente18';
    house.houseDefinition = DEFAULT_RESILIENT_DEFINITION;
    house.preAssignedSides.front = 'right';
    BATHROOM_PILOTI_IDS.forEach((id, index) => {
      house.pilotis[id] = {height: 2.5, nivel: index / 10, isMaster: false};
    });
    const report = buildRacPdfReportModel({constructionSite, canvasImageDataUrl: TINY_PNG_DATA_URL})!;
    expect(report.house.selectedType).toBe('Resiliente 18 m²');
    expect(report.pilotis.grid.flat()).toHaveLength(16);
    expect(report.pilotis.grid[3].map(({code, nivelLabel}) => [code, nivelLabel])).toEqual([
      ['BA1', '0,30 m'], ['BA2', '0,20 m'], ['BA3', '0,10 m'], ['BA4', '0,00 m'],
    ]);
    expect(report.notes).toContain(RESILIENT_SCHEMATIC_NOTE);
  });

  it('calcula desnivel pela diferenca entre maior e menor nivel dos pilotis', () => {
    const house = createHouseState({
      piloti_0_0: {height: 1.5, nivel: 0.2, isMaster: true},
      piloti_3_2: {height: 2.5, nivel: 0.72, isMaster: false},
    });

    expect(calculateDesnivelCm(house)).toBe(52);
  });

  it('calcula indicador de risco do terreno por solo, desnivel dos pilotis, obstaculos e media dos pilotis', () => {
    expect(calculateTerrainRiskIndicator({
      soilProfile: 'stable_clay',
    })).toEqual({
      score: 0,
      label: 'Baixa',
      level: 'low',
    });

    expect(calculateTerrainRiskIndicator({
      soilProfile: 'water_table',
      hasElevatedObstacles: true,
    }, createPilotisWithHeightAndDesnivel(1, 30))).toEqual({
      score: 34,
      label: 'Média',
      level: 'medium',
    });

    expect(calculateTerrainRiskIndicator({
      soilProfile: 'water_table',
      hasElevatedObstacles: true,
    }, createPilotisWithHeightAndDesnivel(3, 30))).toEqual({
      score: 74,
      label: 'Alta',
      level: 'high',
    });

    expect(calculateTerrainRiskIndicator({
      soilProfile: 'stable_clay',
    }, createPilotisWithHeightAndDesnivel(3.5, 0))).toEqual({
      score: 50,
      label: 'Alta',
      level: 'high',
    });

    expect(calculateTerrainRiskIndicator({
      soilProfile: 'water_table',
      hasElevatedObstacles: true,
    })).toEqual({
      score: 27,
      label: 'Média',
      level: 'medium',
    });

    expect(calculateTerrainRiskIndicator({
      soilProfile: 'water_table',
      hasHydraulicObstacles: true,
      hasUndergroundObstacles: true,
      hasElevatedObstacles: true,
      hasNeighborSetbackConstraints: true,
    }, createPilotisWithHeightAndDesnivel(3.5, 120))).toEqual({
      score: 100,
      label: 'Crítica',
      level: 'critical',
    });
  });

  it('monta o relatorio com metadados atuais, monitores ativos e dados de pilotis', () => {
    const constructionSite = createConstructionSiteState();
    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    expect(report?.headerFields).toEqual([
      {label: 'Comunidade', value: 'Nova Primavera'},
      {label: 'Construção', value: 'CC2603'},
      {label: 'Data de geração', value: '16/06/2026 09:00'},
    ]);
    expect(report?.terrain.riskIndicator).toEqual({
      score: 70,
      label: 'Alta',
      level: 'high',
    });
    expect(report?.familyName).toBe('Daniel');
    expect(report?.leaders).toBe('Math Almeida + Calfa');
    expect(report?.constructionCode).toBe('CC2603');
    expect(report?.constructionCodeDisplay).toBe('2603');
    expect(report?.house.selectedSize).toBe('Grande');
    expect(report?.house.selectedType).toBe('Tipo 6');
    expect(report?.terrain.desnivelCm).toBe(70);
    expect(report?.terrain.volumes?.rachaoM3).toBeGreaterThan(0);
    expect(report?.terrain.volumes?.britaM3).toBeGreaterThan(0);
    expect(report?.terrain.volumes?.pedrasM3).toBeCloseTo(
      (report?.terrain.volumes?.rachaoM3 ?? 0) + (report?.terrain.volumes?.britaM3 ?? 0),
      6,
    );
    expect(report?.terrain.optionGroups.find((group) => group.label === 'Solo')?.selected)
      .toEqual(['Lençol Freático / Água no Fundo']);
    expect(report?.terrain.optionGroups.find((group) => group.label === 'Obstáculos')?.options)
      .toEqual(['Hidráulicos', 'Subterrâneos', 'Elevados', 'Esquadro']);
    expect(report?.terrain.optionGroups.find((group) => group.label === 'Obstáculos')?.selected)
      .toEqual(['Hidráulicos', 'Subterrâneos', 'Elevados', 'Esquadro']);
    expect(report?.monitors.map((monitor) => monitor.name)).toEqual(['Carioca', 'John']);
    expect(report?.pilotis.master?.code).toBe('A1');
    expect(report?.pilotis.master?.nivelLabel).toBe('0,10 m');
    expect(report?.pilotis.grid).toHaveLength(3);
    expect(report?.pilotis.grid[0]).toHaveLength(4);
    expect(report?.pilotis.totals).toContainEqual({heightLabel: '1,0 m', count: 1});
    expect(report?.pilotis.totals).toContainEqual({heightLabel: '2,0 m', count: 1});
    expect(report?.extraMaterials.fields).toEqual([
      {label: 'Vigas p/ Escada', value: '0'},
      {label: 'Tipo Escada', value: 'Não informada'},
      {label: 'Calhas', value: '0'},
      {label: 'Tampão', value: '0'},
      {label: 'Joelhos', value: '0'},
      {label: 'Manta Asfáltica', value: 'Não'},
      {label: 'Contraventamento', value: '0'},
      {label: 'Caibros', value: '24'},
      {label: 'Secundárias', value: '8'},
      {label: 'Mata-Juntas', value: '4'},
    ]);
    expect(report?.extraMaterials.justification).toBe([
      'Material para reforço do acesso lateral.',
      DEFAULT_EXTRA_MATERIALS_NOTE,
    ].join('\n\n'));
    expect(report?.notes).toBe([
      'Observacao de campo.',
      DEFAULT_RAC_GENERAL_NOTE,
    ].join('\n\n'));
    expect(constructionSite.houses[0].extraMaterials?.justification)
      .toBe('Material para reforço do acesso lateral.');
    expect(constructionSite.houses[0].notes).toBe('Observacao de campo.');
    expect(report?.canvasImageAspectRatio).toBe(1);
    expect(report?.house3DImageDataUrl).toBeNull();
    expect(report?.house3DImageAspectRatio).toBe(1);
    expect(report?.fileName).toBe('RAC-CC2603-DANIEL.pdf');
  });

  it('inclui textos padrao no relatorio sem preencher campos editaveis vazios', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].extraMaterials!.justification = '';
    constructionSite.houses[0].notes = '';

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report?.extraMaterials.justification).toBe(DEFAULT_EXTRA_MATERIALS_NOTE);
    expect(report?.notes).toBe(DEFAULT_RAC_GENERAL_NOTE);
    expect(constructionSite.houses[0].extraMaterials?.justification).toBe('');
    expect(constructionSite.houses[0].notes).toBe('');
  });

  it('mostra apenas as ações do morador selecionadas no PDF', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].siteAssessment.residentActions = [
      'excavate',
      'remove_vegetation',
      'clear_access',
    ];

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
    });
    const actions = report?.terrain.optionGroups.find((group) => group.label === 'Ações do Morador');

    expect(actions?.options).toEqual([
      'Escavar', 'Aterrar',
      'Retirar vegetação', 'Retirar entulho',
      'Desmontar a Casa', 'Liberar acesso',
    ]);
    expect(actions?.selected).toEqual(['Escavar', 'Retirar vegetação', 'Liberar acesso']);

    const pdf = createRacPdfReportDocument({report: report!, jsPDF, compress: false});
    const output = pdf.output();
    expect(output).toContain('AÇÕES DO MORADOR');
    actions?.selected.forEach((action) => expect(output).toContain(action));
    ['Aterrar', 'Retirar entulho', 'Desmontar a Casa'].forEach((action) => {
      expect(output).not.toContain(action);
    });

    constructionSite.houses[0].siteAssessment.residentActions = [];
    const reportWithoutActions = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
    });
    const pdfWithoutActions = createRacPdfReportDocument({
      report: reportWithoutActions!,
      jsPDF,
      compress: false,
    });
    expect(pdfWithoutActions.output()).not.toContain('AÇÕES DO MORADOR');
  });

  it('exibe observações curtas apenas na segunda página', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].notes = 'Observação breve da visita.';
    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
    });

    const pdf = createRacPdfReportDocument({report: report!, jsPDF, compress: false});
    const output = pdf.output();
    const firstPageEnd = output.indexOf('endstream');
    const secondPageEnd = output.indexOf('endstream', firstPageEnd + 1);
    const notesPosition = output.indexOf('OBSERVAÇÕES');

    expect(pdf.getNumberOfPages()).toBe(2);
    expect(notesPosition).toBeGreaterThan(firstPageEnd);
    expect(notesPosition).toBeLessThan(secondPageEnd);
    expect(output).toContain('Observação breve da visita.');
  });

  it('mantém calhas independentes de mata-juntas e seleciona as fotos da casa', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].extraMaterials!.gutterCount = 7;
    constructionSite.families[0].photoDataUrl = TINY_PNG_DATA_URL;
    constructionSite.houses[0].siteAssessment.terrainPhotos = [
      {id: 'foto-1', url: TINY_PNG_DATA_URL},
      {id: 'foto-2', url: '/manus-storage/foto-2.png'},
    ];

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
    });

    expect(report?.extraMaterials.fields).toContainEqual({label: 'Mata-Juntas', value: '4'});
    expect(report?.extraMaterials.fields).toContainEqual({label: 'Calhas', value: '7'});
    expect(report?.familyPhotoImageDataUrl).toBe(TINY_PNG_DATA_URL);
    expect(report?.terrainPhotoImageDataUrls).toEqual([TINY_PNG_DATA_URL, null, null, null]);

    const unavailablePhotos = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      familyPhotoImageDataUrl: null,
      terrainPhotoImageDataUrls: [null, null, null, null],
    });
    expect(unavailablePhotos?.familyPhotoImageDataUrl).toBeNull();
    expect(unavailablePhotos?.terrainPhotoImageDataUrls).toEqual([null, null, null, null]);
  });

  it('inclui rampa de acesso e novos materiais na ordem do formulário sem converter vigas de piso legadas', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].extraMaterials = {
      floorBeams: 99,
      stairBeams: 2,
      stairType: 'access_ramp',
      gutterCount: 3,
      gutterCaps: 4,
      gutterElbows: 5,
      asphaltBlanket: true,
      bracing: 7,
      rafters: 8,
      secondaryBeams: 9,
      gutters: 10,
    };

    const report = buildRacPdfReportModel({constructionSite, canvasImageDataUrl: TINY_PNG_DATA_URL});
    expect(report?.extraMaterials.fields.map(({value}) => value)).toEqual([
      '2', 'Rampa de Acesso', '3', '4', '5', 'Sim', '7', '8', '9', '10',
    ]);
    expect(report?.extraMaterials.fields.some(({value}) => value === '99')).toBe(false);
  });

  it('gera um documento PDF em A4 paisagem com o modelo do relatorio', () => {
    const report = buildRacPdfReportModel({
      constructionSite: createConstructionSiteState(),
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      canvasImageAspectRatio: CANVAS_WIDTH / CANVAS_HEIGHT,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });

    expect(pdf.getNumberOfPages()).toBe(2);
    const output = pdf.output();

    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000);
    expect(output).toContain('Daniel');
    expect(output).toContain('Nova Primavera');
    expect(output).toContain('CONSTRUÇÃO');
    expect(output).toContain('CC2603');
    expect(output).not.toContain('CONSTRU...');
    expect((pdf.internal.pages as unknown as string[][])[1].join(' ')).not.toContain('Outros / Justificativa');
    expect(output).toContain('Math Almeida + Calfa');
    expect(output).toContain('DATA DE GERAÇÃO');
    expect(output).not.toContain('DATA DE GERA...');
    expect(output).toContain('16/06/2026 09:00');
    expect(output).toMatch(/58\. 0 0 24\.\d+ 763\.\d+ 549\.\d+ cm/);
    expect(output).toContain(String(report!.terrain.riskIndicator.score));
    expect(output).toContain('BR');
    expect(output).toContain('70 cm');
    expect(output).toContain('Grande');
    expect(output).toContain('Tipo 6');
    expect(output).toContain('Hidráulicos');
    expect(output).toContain('Subterrâneos');
    expect(output).toContain('Elevados');
    expect(output).toContain('Esquadro');
    expect(output).not.toContain('+2');
    expect(output).not.toContain('MATERIAIS DE BASE');
    expect(output).not.toContain('RACHÃO');
    expect(output).not.toContain('BRITA');
    expect(output).not.toContain('RACHÃO | BRITA');
    expect(output).not.toContain('COMPLEXIDADE');
    expect(output).not.toContain('Moderado');
    expect(output).toContain('MATERIAL EXTRA');
    expect(output).toContain('VIGAS P/ ESCADA');
    expect(output).toContain('CAIBROS');
    expect(output).toContain('MATA-JUNTAS');
    expect(output).toContain('CALHAS');
    expect(output).toContain('TIPO ESCADA');
    expect(output).toContain('24');
    expect((pdf.internal.pages as unknown as string[][])[1].join(' ')).not.toContain('Material para reforço');
    expect((pdf.internal.pages as unknown as string[][])[2].join(' ')).toContain('Material para reforço');
    expect(output).toContain('MONITORIA');
    expect(output).toContain('PILOTIS MESTRE');
    expect(output).toContain('A1 / 1,0 m / Nível = 0,10 m');
    expect((output.match(/\/Subtype \/Image\b/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(output).toMatch(/583\.\d+ 0 0 455\.\d+ 238\.\d+ 82\. cm/);
    expect(output).toContain('Carioca');
    expect(output).toContain('John');
    expect(output).not.toContain('Senna');
    expect(output).not.toContain('LÍDERES');
    expect(output).not.toContain('Pequena');
    expect(output).not.toContain('Tipo 3');
    expect(output).not.toContain('Terreno Firme / Duro');
    expect(output).not.toContain('Solo Aluvial');
    expect(output).not.toContain('Plano');
  });

  it('exibe alluvial como Solo Molhado / Lama no relatorio', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].siteAssessment = {
      soilProfile: 'alluvial',
    };

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report?.terrain.optionGroups.find((group) => group.label === 'Solo')?.selected)
      .toEqual(['Solo Molhado / Lama']);
  });

  it('monta o relatório de uma casa específica mesmo quando ela não é a ativa', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.families.push({
      id: 'family-2',
      constructionSiteId: 'cc-1',
      name: 'Marina',
    });
    constructionSite.houses.push(createHouseRecord({
      id: 'house-2',
      status: 'draft',
      familyId: 'family-2',
    }));
    constructionSite.houses[1].houseType = 'tipo3';
    constructionSite.houses[1].houseSize = 'small';
    constructionSite.houses[1].leaders = 'Equipe local';

    const report = buildRacPdfReportModel({
      constructionSite,
      houseId: 'house-2',
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    expect(report?.familyName).toBe('Marina');
    expect(report?.leaders).toBe('Equipe local');
    expect(report?.house.selectedType).toBe('Tipo 3');
    expect(report?.house.selectedSize).toBe('Pequena');
    expect(report?.fileName).toBe('RAC-CC2603-MARINA.pdf');
  });

  it('usa a quantidade de pilotis persistida na casa que está sendo impressa', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.families.push({
      id: 'family-2',
      constructionSiteId: 'cc-1',
      name: 'Marina',
    });
    const targetHouse = createHouseRecord({id: 'house-2', status: 'draft', familyId: 'family-2'});
    targetHouse.houseType = 'tipo6';
    targetHouse.designSettings.selectedPilotiHeights = [2.2];
    targetHouse.pilotiLayout = {
      masterCode: 'a1',
      points: [
        {id: 'piloti_0_0', code: 'a1', height: 2.2, nivel: 0.4, isMaster: true},
        {id: 'piloti_1_0', code: 'a2', height: 2.2, nivel: 0.4, isMaster: false},
      ],
    };
    constructionSite.houses.push(targetHouse);

    const report = buildRacPdfReportModel({
      constructionSite,
      houseId: targetHouse.id,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    expect(report?.house.selectedType).toBe('Tipo 6');
    expect(report?.pilotis.totals).toEqual([{heightLabel: '2,2 m', count: 2}]);
    expect(report?.pilotis.grid.flat().filter((piloti) => piloti.heightLabel === '2,2 m')).toHaveLength(2);

    const pdf = createRacPdfReportDocument({report: report!, jsPDF, compress: false});
    const output = pdf.output();
    expect(output).toContain('PILOTIS 2,2 M');
    expect(output).toContain('A1 / 2,2 m / Nível = 0,40 m');
    expect(output).toContain('2');
  });

  it('gera pagina extra com visualizacao 3D no mesmo formato do canvas principal', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.monitors = Array.from({length: 8}, (_, index) =>
      createMonitor(`monitor-3d-${index + 1}`, `Monitor 3D ${index + 1}`, 'active'));
    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      canvasImageAspectRatio: CANVAS_WIDTH / CANVAS_HEIGHT,
      house3DImageDataUrl: TINY_PNG_DATA_URL,
      house3DImageAspectRatio: CANVAS_WIDTH / CANVAS_HEIGHT,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    expect(report?.house3DImageDataUrl).toBe(TINY_PNG_DATA_URL);
    expect(report?.house3DImageAspectRatio).toBe(CANVAS_WIDTH / CANVAS_HEIGHT);

    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(output).not.toContain('RAC - continuação');
    expect((output.match(/DATA DE GERAÇÃO/g) ?? [])).toHaveLength(2);
    expect((output.match(/Nova Primavera/g) ?? [])).toHaveLength(2);
    expect((output.match(/58\. 0 0 24\.\d+ 763\.\d+ 549\.\d+ cm/g) ?? [])).toHaveLength(2);
    expect((output.match(/PILOTIS MESTRE/g) ?? [])).toHaveLength(2);
    getPrecedingSegments(output, 'PILOTIS MESTRE').forEach((segment) => {
      expect(getLastLineWidthCommand(segment)).toBe('0.35');
    });
    const mediaPage = (pdf.internal.pages as unknown as string[][])[2].join(' ');
    expect(mediaPage).toContain('(MONITORIA) Tj');
    report!.monitors.forEach(monitor => expect(mediaPage).toContain(monitor.name));
    expect(output).toContain('OUTROS / JUSTIFICATIVAS MATERIAIS EXTRAS');
    expect(output).toContain('OBSERVAÇÕES');
  });

  it('limita o cabecalho do PDF quando familia e lideres usam texto continuo longo', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.families[0].name = 'M'.repeat(80);
    constructionSite.houses[0].leaders = 'L'.repeat(80);

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      canvasImageAspectRatio: CANVAS_WIDTH / CANVAS_HEIGHT,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(output).toContain('COMUNIDADE');
    expect(output).toContain('Nova Primavera');
    expect(output).toContain('DATA DE GERAÇÃO');
    expect(output).toMatch(/\(M+\.{3}\) Tj/);
    expect(output).toMatch(/\(L+\.{3}\) Tj/);
    expect(output).not.toContain('M'.repeat(80));
    expect(output).not.toContain('L'.repeat(80));
  });

  it('mostra ate quatro monitores ativos na primeira pagina do PDF', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.monitors = Array.from({length: 4}, (_, index) => (
      createMonitor(`monitor-visible-${index + 1}`, `Monitor ${index + 1}`, 'active')
    ));

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBe(2);
    expect(output).toContain('Monitor 1');
    expect(output).toContain('Monitor 4');
    expect(output).not.toContain('MONITORIA (CONTINUAÇÃO)');
  });

  it('mantém a monitoria e as observações longas nas páginas após a planta', () => {
    const constructionSite = createConstructionSiteState();
    const longJustificationSentence = 'Mobilizar voluntariado jovem para trabalhar com senso de urgencia em acao conjunta com moradores de comunidades precarias e outros atores da sociedade desenvolvendo solucoes de moradia segura.';
    constructionSite.monitors = Array.from({length: 8}, (_, index) => (
      createMonitor(`monitor-extra-${index + 1}`, `Monitor ${index + 1}`, 'active')
    ));
    constructionSite.houses[0].extraMaterials = {
      floorBeams: 12,
      rafters: 24,
      secondaryBeams: 8,
      gutters: 4,
      justification: `${longJustificationSentence} ${longJustificationSentence} Trecho final da justificativa.`,
    };
    constructionSite.houses[0].notes = `${'Detalhe operacional da casa. '.repeat(80)}Trecho final da observacao.`;

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect((pdf.internal.pages as unknown as string[][])[1].join(' ')).not.toContain('OUTROS / JUSTIFICATIVAS MATERIAIS EXTRAS');
    expect(output).toContain('OBSERVAÇÕES');
    expect(output).toContain('OUTROS / JUSTIFICATIVAS MATERIAIS EXTRAS');
    const mediaPage = (pdf.internal.pages as unknown as string[][])[2].join(' ');
    expect(mediaPage).toContain('(MONITORIA) Tj');
    report!.monitors.forEach(monitor => expect(mediaPage).toContain(monitor.name));
    expect(output).not.toContain('Observações completas');
    expect(output).not.toContain('Justificativa de materiais extras');
    expect(output).not.toContain('Monitoria - continuação');
    expect(output).toContain('Monitor 8');
    expect(output).not.toContain(longJustificationSentence);
    expect(output).not.toContain(`${longJustificationSentence} Mobilizar`);
    expect(output).toContain('Trecho final da');
    expect(output).toContain('justificativa.');
    expect(output).toContain('Trecho final da');
    expect(output).toContain('observacao.');
  });

  it('gera pagina de continuacao quando observacoes excedem a coluna esquerda', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.houses[0].notes = [
      'Mobilizar voluntariado jovem para trabalhar com senso de urgencia em acao conjunta com os moradores.',
      'Registrar detalhes de campo que ultrapassam a area resumida da primeira pagina do relatorio.',
      'Adicionar contexto operacional suficiente para manter a quebra em pagina extra mesmo com uma linha visivel adicional.',
      'Preservar a cobertura de observacoes longas sem acionar continuacao de monitoria ou materiais extras.',
      'Trecho final exclusivo das observacoes.',
    ].join(' ');

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBe(2);
    expect((pdf.internal.pages as unknown as string[][])[1].join(' ')).not.toContain('OUTROS / JUSTIFICATIVAS MATERIAIS EXTRAS');
    expect(output).toContain('OBSERVAÇÕES');
    expect(output).not.toContain('MONITORIA (CONTINUAÇÃO)');
    expect(output).toContain('OUTROS / JUSTIFICATIVAS MATERIAIS EXTRAS');
    expect(output).toContain('Trecho final exclusivo das');
    expect(output).toContain('observacoes.');
  });

  it('mantém observações na segunda página com a primeira página preenchida', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.monitors = Array.from({length: 4}, (_, index) => (
      createMonitor(`monitor-visible-${index + 1}`, `Monitor ${index + 1}`, 'active')
    ));
    constructionSite.houses[0].notes = 'Observacao curta que precisa respeitar o limite inferior do canvas.';

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      canvasImageAspectRatio: 16 / 9,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBe(2);
    expect(output).toContain('OBSERVAÇÕES');
    expect(output).toContain('limite inferior do');
    expect(output).toContain('canvas.');
  });

  it('pagina continuacao sem descartar monitoria ou observacoes extensas', () => {
    const constructionSite = createConstructionSiteState();
    constructionSite.monitors = Array.from({length: 42}, (_, index) => (
      createMonitor(`monitor-volume-${index + 1}`, `MV ${index + 1}`, 'active')
    ));
    constructionSite.houses[0].notes = `${'Linha longa de acompanhamento construtivo. '.repeat(480)}Fim integral.`;

    const report = buildRacPdfReportModel({
      constructionSite,
      canvasImageDataUrl: TINY_PNG_DATA_URL,
      generatedAt: new Date('2026-06-16T12:00:00.000Z'),
    });

    expect(report).not.toBeNull();
    const pdf = createRacPdfReportDocument({
      report: report!,
      jsPDF,
      compress: false,
    });
    const output = pdf.output();

    expect(pdf.getNumberOfPages()).toBeGreaterThan(2);
    expect(output).toContain('MV 42');
    expect(output).toContain('MONITORIA \\(CONTINUAÇÃO\\)');
    expect(output).toContain('OBSERVAÇÕES \\(CONTINUAÇÃO\\)');
    expect(output).toContain('Fim');
    expect(output).toContain('integral.');
  });
});

function createConstructionSiteState(): ConstructionSiteState {
  return {
    constructionSite: {
      id: 'cc-1',
      externalCode: 'CC2603',
      constructionDate: '2026-06-15',
      communityId: 'community-1',
      status: 'in_progress',
      activeHouseId: 'house-1',
      createdAt: '2026-06-15T00:00:00.000Z',
      updatedAt: '2026-06-15T00:00:00.000Z',
    },
    communities: [
      {
        id: 'community-1',
        name: 'Nova Primavera',
      },
    ],
    families: [
      {
        id: 'family-1',
        constructionSiteId: 'cc-1',
        name: 'Daniel',
      },
    ],
    monitors: [
      createMonitor('monitor-1', 'Carioca', 'active'),
      createMonitor('monitor-2', 'Senna', 'inactive'),
      createMonitor('monitor-3', 'John', 'active'),
    ],
    houses: [
      createHouseRecord({
        id: 'house-1',
        status: 'draft',
        familyId: 'family-1',
      }),
    ],
  };
}

function createMonitor(id: string, name: string, status: 'active' | 'inactive') {
  return {
    id,
    constructionSiteId: 'cc-1',
    name,
    phone: '(41) 99999-0000',
    status,
    createdAt: '2026-06-15T00:00:00.000Z',
    updatedAt: '2026-06-15T00:00:00.000Z',
  };
}

function createHouseRecord({
  id,
  familyId,
  status,
}: Pick<PersistedHouseRecord, 'id' | 'familyId' | 'status'>): PersistedHouseRecord {
  const house = createHouseState({
    piloti_0_0: {height: 1, nivel: 0.1, isMaster: true},
    piloti_1_0: {height: 1.5, nivel: 0.3, isMaster: false},
    piloti_3_2: {height: 2, nivel: 0.8, isMaster: false},
  });

  return {
    id,
    constructionSiteId: 'cc-1',
    familyId,
    houseType: 'tipo6',
    terrainType: 3,
    status,
    houseSize: 'large',
    leaders: 'Math Almeida + Calfa',
    extraMaterials: {
      floorBeams: 12,
      rafters: 24,
      secondaryBeams: 8,
      gutters: 4,
      justification: 'Material para reforço do acesso lateral.',
    },
    designSettings: {
      selectedPilotiHeights: [1, 1.5, 2, 2.5],
    },
    siteAssessment: {
      soilProfile: 'water_table',
      hasHydraulicObstacles: true,
      hasElevatedObstacles: true,
      hasUndergroundObstacles: true,
      hasNeighborSetbackConstraints: true,
    },
    pilotiLayout: {
      masterCode: 'a1',
      points: [],
    },
    drawingDocument: {
      schemaVersion: CONSTRUCTION_SITE_DOCUMENT_SCHEMA_VERSION,
      house,
      canvas: {
        schemaVersion: HOUSE_DRAWING_CANVAS_SCHEMA_VERSION,
        objects: [],
      },
      views: {},
    },
    notes: 'Observacao de campo.',
    version: 1,
    createdAt: '2026-06-15T00:00:00.000Z',
    updatedAt: '2026-06-15T00:00:00.000Z',
  };
}

function createPilotisWithHeightAndDesnivel(height: number, desnivelCm: number): Record<string, HousePiloti> {
  const maxNivel = desnivelCm / 100;

  return Object.fromEntries(
    getAllPilotiIds().map((pilotiId, index) => [
      pilotiId,
      {
        height,
        nivel: index === 0 ? 0 : maxNivel,
        isMaster: index === 0,
      },
    ]),
  );
}

function getPrecedingSegments(output: string, marker: string, sliceLength = 2000): string[] {
  const segments: string[] = [];
  let cursor = 0;

  while (cursor < output.length) {
    const markerIndex = output.indexOf(marker, cursor);
    if (markerIndex === -1) break;
    segments.push(output.slice(Math.max(0, markerIndex - sliceLength), markerIndex));
    cursor = markerIndex + marker.length;
  }

  return segments;
}

function getLastLineWidthCommand(segment: string): string | undefined {
  return [...segment.matchAll(/(\d+(?:\.\d+)?) w/g)].at(-1)?.[1];
}

function createHouseState(overrides: Record<string, HousePiloti>): HouseState {
  const pilotis = Object.fromEntries(
    getAllPilotiIds().map((pilotiId) => [
      pilotiId,
      overrides[pilotiId] ?? {height: 1.5, nivel: 0.4, isMaster: false},
    ]),
  );

  return {
    id: 'house-state-1',
    houseType: 'tipo6',
    pilotis,
    terrainType: 3,
    views: {
      top: [],
      front: [],
      back: [],
      side1: [],
      side2: [],
    },
    sideMappings: {
      top: null,
      bottom: null,
      left: null,
      right: null,
    },
    preAssignedSides: {},
  };
}
