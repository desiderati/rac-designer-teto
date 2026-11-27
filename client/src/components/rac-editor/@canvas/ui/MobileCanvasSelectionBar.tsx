import {Move, Pencil, Scaling} from 'lucide-react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faTrash} from '@fortawesome/free-solid-svg-icons';

interface MobileCanvasSelectionBarProps {
  count: number;
  transforming: boolean;
  canTransform: boolean;
  rotationAngle?: number | null;
  canEdit: boolean;
  onEdit: () => void;
  onEditBathroom?: () => void;
  onToggleTransform: () => void;
  onDelete?: () => void;
}

export function MobileCanvasSelectionBar({
  count, transforming, canTransform, rotationAngle, canEdit, onEdit, onEditBathroom, onToggleTransform, onDelete,
}: MobileCanvasSelectionBarProps) {
  if (!count) return null;
  const showRotationAngle = count === 1 && rotationAngle != null;
  const buttonClasses = 'flex h-11 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed';
  const actionWidth = onEditBathroom ? 'w-24' : 'w-28';
  const modeClasses = (active: boolean) => `${buttonClasses} disabled:opacity-40 ${active ? 'border-blue-600 bg-blue-600 text-white' : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'}`;
  return <div
    aria-label='Ações da seleção'
    className='fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-30 flex w-max max-w-[calc(100vw_-_32px_-_env(safe-area-inset-left)_-_env(safe-area-inset-right))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-2 pl-4 text-slate-900 shadow-lg backdrop-blur-xl'
    onMouseDown={event => event.stopPropagation()}
    onTouchStart={event => event.stopPropagation()}
  >
    <p role='status' className='min-w-0 text-xs font-semibold leading-snug'>
      {transforming ? <span className='grid'>
        <span aria-hidden={showRotationAngle} className={`col-start-1 row-start-1${showRotationAngle ? ' invisible' : ''}`}>
          {count === 1 ? 'Arraste os pontos para redimensionar ou a alça ↻ para girar.' : 'Arraste os pontos para redimensionar.'}
        </span>
        {showRotationAngle ? <output aria-label='Ângulo de rotação' className='col-start-1 row-start-1 tabular-nums'>Rotação: {rotationAngle}°</output> : null}
      </span>
        : count === 1 ? 'Item selecionado. Arraste para movê-lo.' : 'Itens selecionados. Arraste para movê-los.'}
    </p>
    <div className='flex shrink-0 items-center gap-2'>
      {count === 1 ? <button type='button' disabled={!canEdit} onClick={onEdit}
        title={canEdit ? 'Editar item selecionado' : 'Este item não possui editor associado'}
        className={`${buttonClasses} ${actionWidth} border-blue-600 bg-blue-600 text-white hover:bg-blue-700 disabled:border-slate-100 disabled:bg-slate-100 disabled:text-slate-400`}>
        <Pencil aria-hidden='true' className='size-4'/>Editar
      </button> : null}
      {count === 1 && onEditBathroom ? <button type='button' aria-label='Editar pilotis do banheiro' onClick={onEditBathroom}
        className={modeClasses(false)}>
        Banheiro
      </button> : null}
      <button type='button' aria-pressed={transforming} disabled={!transforming && !canTransform} onClick={onToggleTransform}
        className={`${modeClasses(transforming)} ${actionWidth}`}>
        {transforming ? <Move aria-hidden='true' className='size-4'/> : <Scaling aria-hidden='true' className='size-4'/>}
        {transforming ? 'Mover' : 'Transformar'}
      </button>
      <button type='button' aria-label='Excluir seleção' title='Excluir seleção' disabled={!onDelete} onClick={onDelete}
        className='flex size-11 shrink-0 items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40'>
        <FontAwesomeIcon icon={faTrash} aria-hidden='true' className='size-4'/>
      </button>
    </div>
  </div>;
}
