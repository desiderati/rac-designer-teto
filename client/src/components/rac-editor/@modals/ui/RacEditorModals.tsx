import {SettingsModal} from '@/components/rac-editor/@modals/ui/SettingsModal.tsx';
import {DestructiveConfirmationDialog} from '@/components/construction-site/ui/DestructiveConfirmationDialog.tsx';
import {ImageUploadModal} from '@/components/rac-editor/@modals/ui/ImageUploadModal.tsx';
import {RacPdfExportChecklistModal} from '@/components/rac-editor/@modals/ui/RacPdfExportChecklistModal.tsx';
import {RacPdfPreviewModal} from '@/components/rac-editor/@modals/ui/RacPdfPreviewModal.tsx';
import type {RacPdfExportChecklist} from '@/components/rac-editor/lib/rac-pdf-export-checklist.ts';

interface RacEditorOverlaysProps {
  isMobile: boolean;
  isSettingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  onSettingsChange: () => void;
  isImageUploadOpen: boolean;
  onImageUploadOpenChange: (open: boolean) => void;
  onInsertUploadedImage: (dataUrl: string, options?: {storageUrl?: string | null}) => Promise<boolean> | boolean;
  showRestartConfirm: boolean;
  onConfirmRestartDrawing: () => Promise<void> | void;
  onCloseRestartConfirm: () => void;
  pdfExportChecklist: RacPdfExportChecklist | null;
  isPdfExportChecklistOpen: boolean;
  isPdfExporting: boolean;
  onConfirmPdfExport: () => void;
  onCancelPdfExport: () => void;
  isPdfPreviewOpen: boolean;
  pdfPreviewFileName: string | null;
  pdfPreviewUrl: string | null;
  pdfPreviewPageCount: number;
  pdfPreviewError: string | null;
  isPdfPreviewPreparing: boolean;
  onRetryPdfPreview: () => void;
  onDownloadPdfPreview: () => void;
  onClosePdfPreview: () => void;
}

export function RacEditorModals({
  isMobile,
  isSettingsOpen,
  onSettingsOpenChange,
  onSettingsChange,
  isImageUploadOpen,
  onImageUploadOpenChange,
  onInsertUploadedImage,
  showRestartConfirm,
  onConfirmRestartDrawing,
  onCloseRestartConfirm,
  pdfExportChecklist,
  isPdfExportChecklistOpen,
  isPdfExporting,
  onConfirmPdfExport,
  onCancelPdfExport,
  isPdfPreviewOpen,
  pdfPreviewFileName,
  pdfPreviewUrl,
  pdfPreviewPageCount,
  pdfPreviewError,
  isPdfPreviewPreparing,
  onRetryPdfPreview,
  onDownloadPdfPreview,
  onClosePdfPreview,
}: RacEditorOverlaysProps) {
  return (
    <>
      <SettingsModal
        isOpen={isSettingsOpen}
        onOpenChange={onSettingsOpenChange}
        onSettingsChange={onSettingsChange}/>

      <ImageUploadModal
        isMobile={isMobile}
        isOpen={isImageUploadOpen}
        onOpenChange={onImageUploadOpenChange}
        onInsertImage={onInsertUploadedImage}
      />

      <DestructiveConfirmationDialog
        open={showRestartConfirm}
        title='Reiniciar Canvas'
        description='Isso irá limpar todo o conteúdo do canvas. Deseja continuar?'
        confirmLabel='Reiniciar Canvas'
        pendingLabel='Reiniciando…'
        onConfirm={onConfirmRestartDrawing}
        onOpenChange={open => {if (!open) onCloseRestartConfirm();}}
      />

      <RacPdfExportChecklistModal
        isMobile={isMobile}
        isOpen={isPdfExportChecklistOpen}
        checklist={pdfExportChecklist}
        isExporting={isPdfExporting}
        onConfirm={onConfirmPdfExport}
        onCancel={onCancelPdfExport}
      />

      <RacPdfPreviewModal
        isMobile={isMobile}
        isOpen={isPdfPreviewOpen}
        fileName={pdfPreviewFileName}
        pdfUrl={pdfPreviewUrl}
        pageCount={pdfPreviewPageCount}
        errorMessage={pdfPreviewError}
        isPreparing={isPdfPreviewPreparing}
        onRetry={onRetryPdfPreview}
        onDownload={onDownloadPdfPreview}
        onClose={onClosePdfPreview}
      />
    </>
  );
}
