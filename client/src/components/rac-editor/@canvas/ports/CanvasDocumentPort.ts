import type {HouseDrawingCanvasDocument} from '@/shared/types/house-drawing-document.ts';
import type {HouseState} from '@/shared/types/house.ts';
import type {FieldContraventamentoDefinition} from '@/shared/types/house-field-analysis.ts';

export interface CanvasImageExportOptions {
  showPilotiLabelsOnTopView?: boolean;
}

/**
 * Porta documental do canvas.
 *
 * Expõe captura e projeção visual sem vazar a instância concreta do runtime de
 * renderização para hooks de aplicação. A implementação Fabric pertence ao
 * slice `@canvas`; consumidores externos dependem apenas do documento visual.
 */
export interface CanvasDocumentPort {
  /**
   * Carrega o documento visual canônico no canvas.
   *
   * Retorna `false` quando o documento não é aceito pela implementação visual.
   */
  loadCanvasDocument(document: HouseDrawingCanvasDocument): Promise<boolean>;
  /** Projeta a definição atual e retorna o estado se as vistas salvas precisarem ser reunidas. */
  applyHouseDefinition?(house: HouseState, pendingBraces?: FieldContraventamentoDefinition[]): HouseState | void;

  /**
   * Exporta o documento visual canônico do canvas.
   *
   * Retorna `null` quando não há runtime visual disponível.
   */
  exportCanvasDocument(): HouseDrawingCanvasDocument | null;

  /**
   * Exporta a imagem atual do canvas como data URL.
   *
   * Retorna `null` quando a implementação visual não consegue gerar imagem.
   */
  exportImageDataUrl(options?: CanvasImageExportOptions): string | null;

  /**
   * Exporta a imagem a partir de um canvas Fabric descartável.
   *
   * A implementação deve reidratar o documento antes da primeira renderização
   * para que uma imagem externa irrecuperável não contamine o canvas editado.
   */
  exportSafeImageDataUrl?(options?: CanvasImageExportOptions): Promise<string | null>;

  /** Informa se a captura segura precisou omitir alguma imagem ou textura. */
  exportSafeImageDataUrlWithStatus?(options?: CanvasImageExportOptions): Promise<{
    imageDataUrl: string | null;
    hasOmittedRasterSources: boolean;
  }>;

  /**
   * Prepara imagens persistidas em Storage para uma captura segura.
   *
   * O retorno é uma função de restauração que deve ser chamada depois da
   * captura. Implementações que não precisam de preflight podem omitir este
   * método.
   */
  prepareImageAssetsForExport?(): Promise<() => void>;
}
