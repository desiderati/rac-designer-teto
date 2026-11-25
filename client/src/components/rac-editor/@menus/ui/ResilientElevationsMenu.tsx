import {useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import type {ResilientElevationPart} from '@/shared/types/house.ts';
import {cn} from '@/components/rac-editor/lib/utils.ts';
import type {getResilientElevationMenuItems} from '../lib/menu-config.ts';
import {RailButton} from './RailButton.tsx';

export function ResilientElevationIcon({symbol, arrow, horizontal}: {
  symbol: IconDefinition;
  arrow: IconDefinition;
  horizontal: boolean;
}) {
  return <span aria-hidden='true' className={cn(
    'flex items-center justify-center gap-px',
    horizontal ? 'flex-col' : 'flex-row-reverse',
  )}>
    <FontAwesomeIcon icon={symbol} className='h-3.5 w-3.5'/>
    <FontAwesomeIcon icon={arrow} className='h-2.5 w-2.5'/>
  </span>;
}

type ElevationParts = ReturnType<typeof getResilientElevationMenuItems>;

export function ResilientElevationsMenu({trigger, open, parts, onDismiss, showLabels}: {
  trigger: ReactElement;
  open: boolean;
  parts: ElevationParts;
  onDismiss: () => void;
  showLabels: boolean;
}) {
  return <div className='relative'>
    {trigger}
    {open && <ElevationCapsules parts={parts} onDismiss={onDismiss} showLabels={showLabels}/>}
  </div>;
}

function ElevationCapsules({parts, onDismiss, showLabels}: {
  parts: ElevationParts;
  onDismiss: () => void;
  showLabels: boolean;
}) {
  const [selectedPart, setSelectedPart] = useState<ResilientElevationPart | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const categoriesRef = useRef<HTMLDivElement>(null);
  const viewsRef = useRef<HTMLDivElement>(null);
  const selected = parts.find(part => part.id === selectedPart);
  const pill = cn(
    'flex w-max max-w-full items-center gap-1 border border-slate-200 bg-white/90 shadow-md backdrop-blur-xl',
    showLabels
      ? 'h-[76px] overflow-x-auto overflow-y-hidden rounded-[24px] px-[5px] py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
      : 'h-12 rounded-full p-1',
  );

  useLayoutEffect(() => {
    if (!selectedPart) return;
    const row = viewsRef.current;
    const firstAvailable = row?.querySelector<HTMLButtonElement>('button:not(:disabled):not([aria-disabled="true"])');
    (firstAvailable ?? row?.querySelector('button'))?.focus();
  }, [selectedPart]);

  const focusTrigger = () => menuRef.current?.parentElement?.querySelector('button')?.focus();

  const handleEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    if (selected) {
      categoriesRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
      setSelectedPart(null);
    } else {
      focusTrigger();
      onDismiss();
    }
  };

  return <div ref={menuRef}
    className={cn(
      'absolute left-full top-1/2 z-50 ml-2 flex w-max max-w-[calc(100vw-7rem)] flex-col items-start gap-2',
      showLabels ? '-translate-y-[38px]' : '-translate-y-6',
    )}
    onKeyDown={handleEscape}
    onPointerDown={event => event.stopPropagation()}
    onClick={event => event.stopPropagation()}>
    <div ref={categoriesRef} role='group' aria-label='Peças da Resiliente'
      data-testid='rac-side-rail-submenu' className={pill}>
      {parts.map(part => <RailButton key={part.id} title={part.label} icon={part.icon}
        tooltipSide='bottom' showLabel={showLabels} labelVariant='submenu'
        isDisabled={part.disabled} isActive={selectedPart === part.id} isExpanded={selectedPart === part.id}
        onClick={() => setSelectedPart(selectedPart === part.id ? null : part.id)}/>)}
    </div>
    {selected && <div ref={viewsRef} role='group' aria-label={selected.groupLabel} className={pill}>
      {selected.children.map(view => <RailButton key={view.id} title={view.label} label={view.caption}
        tooltipSide='bottom' showLabel={showLabels} labelVariant='submenu'
        isDisabled={view.disabled} isAtLimit={view.atLimit} isUnavailable={view.atLimit}
        onClick={() => {
          focusTrigger();
          setSelectedPart(null);
          view.onSelect();
        }}>
        <ResilientElevationIcon symbol={selected.icon} arrow={view.arrow} horizontal={view.horizontal}/>
      </RailButton>)}
    </div>}
  </div>;
}
