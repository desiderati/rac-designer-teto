import {useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {PanelsTopLeft, LoaderCircle, Menu, RotateCw, X} from 'lucide-react';
import {EditorPortsContext} from '@/bootstrap/editor-bootstrap.ts';
import {HoverCard, HoverCardContent, HoverCardTrigger} from '@/components/ui/hover-card.tsx';
import {ModalFrame} from '@/components/ui/ModalFrame.tsx';
import {usePersistFn} from '@/hooks/usePersistFn.ts';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog.tsx';
import type {PersistedHouseRecord} from '@/shared/types/construction-site.ts';
import {
  clearHouseDrawingCanvasImageCache,
  renderHouseDrawingCanvasImageDataUrl,
} from '@/components/rac-editor/@canvas/ui/adapters/render-house-drawing-canvas-image.ts';

interface HousePhotoPreviewTriggerProps {
  house: PersistedHouseRecord;
  familyName: string;
  children: ReactNode;
  onOpenCanvas?: () => void | Promise<void>;
  guidedTourId?: string;
}

/**
 * Mantém o thumbnail compacto na listagem e oferece uma inspeção rápida do
 * Canvas persistido por hover, com uma visualização maior por clique.
 */
export function HousePhotoPreviewTrigger({
  house,
  familyName,
  children,
  onOpenCanvas,
  guidedTourId,
}: HousePhotoPreviewTriggerProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const settingsPort = useContext(EditorPortsContext)?.settingsPort;
  const showPilotiLabelsOnTopView = settingsPort?.getSettings?.().showPilotiLabelsOnTopView;
  const previewIdentity = useMemo(() => ({
    houseId: house.id, document: house.drawingDocument, updatedAt: house.updatedAt, version: house.version,
    showPilotiLabelsOnTopView,
  }),
    [house.id, house.updatedAt, house.version, house.drawingDocument, showPilotiLabelsOnTopView]);
  const [preview, setPreview] = useState({identity: previewIdentity, imageDataUrl: null as string | null, isLoading: false, loadError: false});
  const previewRequests = useRef({generation: 0});
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const normalizedFamilyName = familyName.trim() || 'casa';
  const previewLabel = `Pré-visualizar Canvas da casa ${normalizedFamilyName}`;
  const hasPersistedDrawing = house.drawingDocument.canvas.objects.length > 0;
  const currentPreview = preview.identity === previewIdentity
    ? preview
    : {identity: previewIdentity, imageDataUrl: null, isLoading: false, loadError: false};
  const {imageDataUrl: canvasImageDataUrl, isLoading, loadError} = currentPreview;

  const loadCanvasPreview = usePersistFn(async (force = false) => {
    if (isLoading || (canvasImageDataUrl && !force)) return;

    if (!hasPersistedDrawing) {
      setPreview({identity: previewIdentity, imageDataUrl: null, isLoading: false, loadError: false});
      return;
    }

    if (force) clearHouseDrawingCanvasImageCache();

    const generation = ++previewRequests.current.generation;
    setPreview({identity: previewIdentity, imageDataUrl: null, isLoading: true, loadError: false});
    try {
      const result = await renderHouseDrawingCanvasImageDataUrl(house, {showPilotiLabelsOnTopView});
      if (previewRequests.current.generation === generation) {
        setPreview({identity: previewIdentity, imageDataUrl: result.imageDataUrl, isLoading: false, loadError: false});
      }
    } catch (error) {
      if (previewRequests.current.generation === generation) {
        console.warn('[HousePhotoPreviewTrigger] Não foi possível renderizar a prévia do Canvas:', error);
        setPreview({identity: previewIdentity, imageDataUrl: null, isLoading: false, loadError: true});
      }
    }
  });

  useEffect(() => {
    const requests = previewRequests.current;
    ++requests.generation;
    setPreview({identity: previewIdentity, imageDataUrl: null, isLoading: false, loadError: false});
    setActionMenuOpen(false);
    return () => { ++requests.generation; };
  }, [previewIdentity]);

  useEffect(() => {
    if (dialogOpen) void loadCanvasPreview();
  }, [dialogOpen, loadCanvasPreview, previewIdentity]);

  const handleOpenCanvas = async () => {
    if (!onOpenCanvas) return;
    setActionMenuOpen(false);
    setDialogOpen(false);
    await onOpenCanvas();
  };

  const handleClosePreview = () => {
    setActionMenuOpen(false);
    setDialogOpen(false);
  };

  const retryCanvasPreview = () => {
    void loadCanvasPreview(true);
  };

  const previewSurface = (
    <div className='relative overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200/80'>
      {canvasImageDataUrl ? (
        <img
          src={canvasImageDataUrl}
          alt={`Canvas da casa ${normalizedFamilyName}`}
          className='block h-full w-full object-contain'
        />
      ) : (
        <div className='flex h-40 items-center justify-center px-4 text-center text-xs text-slate-500'>
          {isLoading ? (
            <span className='inline-flex items-center gap-2'>
              <LoaderCircle className='h-4 w-4 animate-spin' aria-hidden='true'/>
              Carregando Canvas…
            </span>
          ) : loadError ? (
            <span className='inline-flex flex-col items-center gap-2'>
              <span>Não foi possível carregar o Canvas.</span>
              <button type='button' className='inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 shadow-sm ring-1 ring-slate-200' onClick={(event) => { event.stopPropagation(); retryCanvasPreview(); }}>
                <RotateCw className='h-3.5 w-3.5' aria-hidden='true'/> Recarregar
              </button>
            </span>
          ) : (
            <span className='inline-flex flex-col items-center gap-1'>
              <strong className='font-semibold text-slate-700'>Desenho indisponível</strong>
              <span>Esta casa ainda não possui um desenho salvo.</span>
            </span>
          )}
        </div>
      )}
      <div className='pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-slate-950/35 px-2 py-1.5 text-center text-[11px] font-medium text-white'>
        Clique para ampliar
      </div>
    </div>
  );

  return (
    <>
      <HoverCard openDelay={320} closeDelay={120} onOpenChange={(open) => { if (open) void loadCanvasPreview(); }}>
        <HoverCardTrigger asChild>
          <button
            type='button'
            aria-label={previewLabel}
            data-guided-tour-id={guidedTourId}
            className='group block shrink-0 touch-manipulation rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2'
            onClick={(event) => {
              event.stopPropagation();
              setDialogOpen(true);
              void loadCanvasPreview();
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
            onTouchStart={(event) => event.stopPropagation()}
          >
            {children}
          </button>
        </HoverCardTrigger>
        <HoverCardContent
          side='right'
          align='start'
          className='w-64 overflow-hidden rounded-2xl border-slate-200 bg-white p-2 shadow-xl'
          onClick={(event) => {
            event.stopPropagation();
            setDialogOpen(true);
          }}
        >
          {previewSurface}
        </HoverCardContent>
      </HoverCard>

      <Dialog open={dialogOpen} onOpenChange={(open) => {
        setDialogOpen(open);
        if (!open) setActionMenuOpen(false);
      }}>
        <DialogContent
          hideCloseButton
          aria-describedby='house-canvas-preview-description'
          className='!min-w-0 w-[calc(100%-2rem)] max-w-5xl overflow-hidden rounded-2xl border-slate-200 bg-white p-2 sm:p-3'
          onClick={(event) => event.stopPropagation()}
        >
          <DialogTitle className='sr-only'>Canvas da casa {normalizedFamilyName}</DialogTitle>
          <DialogDescription id='house-canvas-preview-description' className='sr-only'>
            Prévia do desenho persistido da casa.
          </DialogDescription>
          <ModalFrame contentClassName='pt-4'><div className='relative overflow-hidden rounded-xl bg-slate-50'>
            <div className='flex max-h-[82vh] min-h-0 items-center justify-center overflow-hidden'>
              {canvasImageDataUrl ? (
                <img
                  src={canvasImageDataUrl}
                  alt={`Canvas da casa ${normalizedFamilyName}`}
                  className='block max-h-[82vh] w-full object-contain'
                />
              ) : (
                <div className='flex h-[min(70vh,32rem)] w-full items-center justify-center px-4 text-center text-sm text-slate-500'>
                  {isLoading ? 'Carregando Canvas…' : loadError ? (
                    <span className='flex flex-col items-center gap-3'>
                      <span>Não foi possível carregar o Canvas.</span>
                      <button type='button' onClick={retryCanvasPreview} className='inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'>
                        <RotateCw className='h-4 w-4' aria-hidden='true'/> Recarregar prévia
                      </button>
                    </span>
                  ) : (
                    <span className='flex flex-col items-center gap-1 text-center'>
                      <strong className='font-semibold text-slate-700'>Desenho indisponível</strong>
                      <span>Esta casa ainda não possui um desenho salvo.</span>
                      <button type='button' onClick={retryCanvasPreview} className='mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'>
                        <RotateCw className='h-4 w-4' aria-hidden='true'/> Recarregar
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className='absolute right-3 top-3 z-10 flex flex-col items-end gap-2'>
              {actionMenuOpen ? (
                <div
                  id='house-canvas-preview-actions'
                  role='menu'
                  data-testid='house-canvas-preview-actions'
                  className='order-2 flex w-52 flex-col rounded-xl border border-slate-200 bg-white/95 p-1 text-slate-700 shadow-xl backdrop-blur-md'
                  onClick={(event) => event.stopPropagation()}
                >
                  {onOpenCanvas ? (
                    <button
                      type='button'
                      role='menuitem'
                      aria-label='Ir pro Canvas'
                      title='Ir pro Canvas'
                      className='inline-flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-50 hover:text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400'
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleOpenCanvas();
                      }}
                    >
                      <PanelsTopLeft className='h-4 w-4 shrink-0' aria-hidden='true'/>
                      <span>Ir pro Canvas</span>
                    </button>
                  ) : null}
                  <button
                    type='button'
                    role='menuitem'
                    aria-label='Fechar Modal'
                    title='Fechar Modal'
                    className='inline-flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400'
                    onClick={(event) => {
                      event.stopPropagation();
                      handleClosePreview();
                    }}
                  >
                    <X className='h-4 w-4 shrink-0' aria-hidden='true'/>
                    <span>Fechar Modal</span>
                  </button>
                </div>
              ) : null}
              <button
                type='button'
                aria-label={actionMenuOpen ? 'Fechar menu da prévia do Canvas' : 'Abrir ações da prévia do Canvas'}
                aria-expanded={actionMenuOpen}
                aria-controls='house-canvas-preview-actions'
                className='order-1 grid h-11 w-11 place-items-center rounded-full border border-white/80 bg-white/95 text-slate-600 shadow-lg backdrop-blur-sm transition-colors hover:bg-white hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400'
                onClick={(event) => {
                  event.stopPropagation();
                  setActionMenuOpen((open) => !open);
                }}
              >
                <Menu className='h-5 w-5' aria-hidden='true'/>
              </button>
            </div>
          </div></ModalFrame>
        </DialogContent>
      </Dialog>
    </>
  );
}
