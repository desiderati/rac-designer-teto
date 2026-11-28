import {useRef, type ReactElement} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import {faHouseChimneyWindow} from '@fortawesome/free-solid-svg-icons';
import {cn} from '@/components/rac-editor/lib/utils.ts';
import type {getDirectionalElevationMenuItems} from '../lib/menu-config.ts';
import {RailButton} from './RailButton.tsx';

export function DirectionalElevationIcon({arrow, horizontal}: {
  arrow: IconDefinition;
  horizontal: boolean;
}) {
  return <span aria-hidden='true' className={cn(
    'flex items-center justify-center gap-px',
    horizontal ? 'flex-col' : 'flex-row-reverse',
  )}>
    <FontAwesomeIcon icon={faHouseChimneyWindow} className='h-3.5 w-3.5'/>
    <FontAwesomeIcon icon={arrow} className='h-2.5 w-2.5'/>
  </span>;
}

export function DirectionalElevationsMenu({trigger, open, label, views, onDismiss, showLabels}: {
  trigger: ReactElement;
  open: boolean;
  label: string;
  views: NonNullable<ReturnType<typeof getDirectionalElevationMenuItems>>;
  onDismiss: () => void;
  showLabels: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const focusTrigger = () => rootRef.current?.querySelector('button')?.focus();

  return <div ref={rootRef} className='relative' onKeyDown={event => {
    if (!open || event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    focusTrigger();
    onDismiss();
  }}>
    {trigger}
    {open && <div role='group' aria-label={label} data-testid='rac-side-rail-submenu'
      className={cn(
        'absolute left-full top-1/2 z-50 ml-2 flex w-max max-w-[calc(100vw-7rem)] -translate-y-1/2 items-center gap-1 border border-slate-200 bg-white/90 shadow-md backdrop-blur-xl',
        showLabels
          ? 'h-[76px] overflow-x-auto overflow-y-hidden rounded-[24px] px-[5px] py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
          : 'h-12 rounded-full p-1',
      )}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => event.stopPropagation()}>
      {views.map(view => <RailButton key={view.id} title={view.label}
        description={view.atLimit ? 'Já no Canvas' : undefined}
        tooltipSide='bottom' showLabel={showLabels} labelVariant='submenu'
        isDisabled={view.disabled} isAtLimit={view.atLimit} isUnavailable={view.atLimit}
        onClick={() => {
          focusTrigger();
          view.onSelect();
        }}>
        <DirectionalElevationIcon arrow={view.arrow} horizontal={view.horizontal}/>
      </RailButton>)}
    </div>}
  </div>;
}
