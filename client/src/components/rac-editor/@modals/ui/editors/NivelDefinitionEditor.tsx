import {useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faChevronLeft, faChevronRight} from '@fortawesome/free-solid-svg-icons';
import {Button} from '@/components/ui/button.tsx';
import {Switch} from '@/components/ui/switch.tsx';
import {Label} from '@/components/ui/label.tsx';
import {Separator} from '@/components/ui/separator.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {PilotiGridIcon} from '@/components/rac-editor/@modals/ui/editors/piloti/PilotiGridIcon.tsx';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {NivelSlider} from '@/components/rac-editor/@modals/ui/editors/NivelSlider.tsx';
import {ConfirmDialogModal} from '@/components/rac-editor/@modals/ui/ConfirmDialogModal.tsx';
import {
  clampNivel,
  formatPilotiHeight,
  getMaxNivelForAvailableHeights,
  getRecommendedHeight,
} from '@/shared/types/piloti.ts';
import {BATHROOM_PILOTI_IDS} from '@/shared/types/resilient-house.ts';
import {useEditorPorts} from '@/bootstrap/editor-bootstrap.ts';

const CORNER_ORDER = ['A1', 'A4', 'C1', 'C4'] as const;
const DEFAULT_NIVEL = DEFAULT_HOUSE_PILOTI.nivel;
type CornerName = typeof CORNER_ORDER[number];

const BATHROOM_LABELS = BATHROOM_PILOTI_IDS.map((_, index) => `BA${index + 1}`);

export interface NivelDefinition {
  nivel: number;
  isMaster: boolean;
}

interface NivelDefinitionProps {
  selectedPilotiHeights?: readonly number[];
  includeBathroom?: boolean;
  bathroomPilotiIds?: readonly string[];
  isOpen: boolean;
  onClose: () => void;
  onApply: (niveis: Record<string, NivelDefinition>) => void;
}

function cornerToId(name: string): string {
  const row = name.charCodeAt(0) - 65;
  const col = parseInt(name[1]) - 1;
  return `piloti_${col}_${row}`;
}

export function NivelDefinitionEditor(
  {isOpen, onClose, onApply, selectedPilotiHeights, includeBathroom = false, bathroomPilotiIds = BATHROOM_PILOTI_IDS}: NivelDefinitionProps
) {
  const {houseReadPort} = useEditorPorts();
  const isMobile = useIsMobile();
  const [currentIdx, setCurrentIdx] = useState(0);
  const steps = includeBathroom ? [...CORNER_ORDER, ...BATHROOM_LABELS] : CORNER_ORDER;
  const createEntries = (): Record<string, NivelDefinition & {visited: boolean}> =>
    Object.fromEntries(steps.map((step) => [step, {nivel: DEFAULT_NIVEL, isMaster: false, visited: false}]));
  const [entries, setEntries] = useState(createEntries);
  const appliedRef = useRef(false);

  const currentCorner = steps[currentIdx];
  const isBathroom = currentIdx >= CORNER_ORDER.length;
  const entry = entries[currentCorner];
  const selectedHeights = selectedPilotiHeights ?? houseReadPort.getSelectedPilotiHeights();
  const hasMaster = CORNER_ORDER.some((c) => entries[c].isMaster);
  const hasNavigatedAllCorners =
    steps.every(
      (corner, idx) => entries[corner].visited || idx === currentIdx
    );

  const masterCorner = CORNER_ORDER.find((c) => entries[c].isMaster);
  const canApply = hasMaster && hasNavigatedAllCorners;

  const handleNavigate = (direction: 'prev' | 'next') => {
    const newIdx = direction === 'next' ? currentIdx + 1 : currentIdx - 1;
    if (newIdx < 0 || newIdx >= steps.length) return;

    const fromCorner = steps[currentIdx];
    setEntries((prev) => ({
      ...prev,
      [fromCorner]: {...prev[fromCorner], visited: true},
    }));
    setCurrentIdx(newIdx);
  };

  const handleMasterChange = (checked: boolean) => {
    if (checked) {
      const updated = {...entries};
      const masterNivel = updated[currentCorner].nivel;
      for (const c of CORNER_ORDER) {
        if (c === currentCorner) {
          updated[c] = {...updated[c], isMaster: true};
        } else {
          updated[c] = {
            ...updated[c],
            isMaster: false,
            nivel: Math.max(updated[c].nivel, masterNivel)
          };
        }
      }
      setEntries(updated);
    } else {
      setEntries((prev) => ({
        ...prev,
        [currentCorner]: {...prev[currentCorner], isMaster: false}
      }));
    }
  };

  const handleNivelChange = (value: number) => {
    const clamped = clampNivel(
      value,
      !isBathroom && !entry.isMaster && masterCorner ? entries[masterCorner].nivel : DEFAULT_NIVEL,
      maxNivel,
    );
    setEntries((prev) => {
      const updated = {...prev};
      updated[currentCorner] = {...updated[currentCorner], nivel: clamped, visited: true};

      // If this is the master piloti and its nivel increased, raise other corners that are lower
      if (updated[currentCorner].isMaster) {
        for (const c of CORNER_ORDER) {
          if (c !== currentCorner && updated[c].nivel < clamped) {
            updated[c] = {...updated[c], nivel: clamped};
          }
        }
      }

      return updated;
    });
  };

  const handleNivelIncrement = (delta: number) => {
    const newVal = Math.round((entry.nivel + delta) * 100) / 100;
    handleNivelChange(newVal);
  };

  const handleApply = () => {
    if (!canApply) return;

    const result: Record<string, NivelDefinition> = {};
    steps.forEach((name, index) => {
      const id = bathroomPilotiIds[index - CORNER_ORDER.length] ?? cornerToId(name);
      const entry = entries[name];
      result[id] = {nivel: entry.nivel, isMaster: entry.isMaster};
    });
    appliedRef.current = !includeBathroom;
    onApply(result);
    if (!includeBathroom) resetState();
  };

  const resetState = () => {
    setCurrentIdx(0);
    setEntries(createEntries());
  };

  const handleClose = () => {
    if (appliedRef.current) {
      appliedRef.current = false;
      return;
    }
    resetState();
    onClose();
  };

  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx < steps.length - 1;
  const maxNivel = getMaxNivelForAvailableHeights(selectedHeights);
  const minNivel =
    !isBathroom && !entry.isMaster && masterCorner ? Math.max(entries[masterCorner].nivel, DEFAULT_NIVEL) : DEFAULT_NIVEL;

  const header = (
      <div className='flex items-center gap-3'>
        {isBathroom ? null : <PilotiGridIcon
          selectedPiloti={currentCorner as CornerName}
          masterPiloti={masterCorner}
          className='w-16 h-12 flex-shrink-0'/>}

        <span className='font-bold text-2xl flex-1 text-center'>Piloti {currentCorner}</span>

        <div className='flex items-center gap-1 select-none'>
          <Button
            variant='outline'
            size='icon'
            aria-label='Piloti anterior'
            onClick={() => handleNavigate('prev')}
            disabled={!hasPrev}
            className='h-8 w-8 rounded-full bg-white disabled:pointer-events-auto disabled:cursor-not-allowed'>

            <FontAwesomeIcon icon={faChevronLeft} className='h-3 w-3'/>
          </Button>
          <Button
            variant='outline'
            size='icon'
            aria-label='Próximo piloti'
            onClick={() => handleNavigate('next')}
            disabled={!hasNext}
            className='h-8 w-8 rounded-full bg-white disabled:pointer-events-auto disabled:cursor-not-allowed'>

            <FontAwesomeIcon icon={faChevronRight} className='h-3 w-3'/>
          </Button>
        </div>
      </div>
  );

  const content =
    <div className='flex flex-col gap-4'>
      {/* Central card */}
      <div className='bg-white rounded-xl px-4 space-y-4'>
        {/* Master toggle */}
        {!isBathroom && <div className='flex items-center justify-between'>
          <Label htmlFor='nivel-master' className='text-sm font-medium select-none'>
            Definir como Mestre?
          </Label>
          <Switch id='nivel-master' checked={entry.isMaster} onCheckedChange={handleMasterChange}/>
        </div>}

        {!isBathroom && <Separator/>}

        {/* Nivel section */}
        <NivelSlider
          autoFocusInput={isOpen}
          focusKey={currentCorner}
          nivel={entry.nivel}
          minNivel={minNivel}
          maxNivel={maxNivel}
          onNivelIncrement={handleNivelIncrement}
          onNivelChange={handleNivelChange}
          enableInput
          recommendedHeightText={`${formatPilotiHeight(getRecommendedHeight(entry.nivel, selectedHeights))}m`}
        />
      </div>

      {/* Progress indicators */}
      <div className='flex justify-center gap-2'>
        {steps.map((c, i) =>
          <div
            key={c}
            className={`w-2 h-2 rounded-full transition-colors ${
              i === currentIdx ?
                'bg-primary' :
                entries[c].visited ?
                  'bg-primary/40' :
                  'bg-muted-foreground/30'}`
            }/>
        )}
      </div>
    </div>;

  return (
    <ConfirmDialogModal
      isMobile={isMobile}
      isOpen={isOpen}
      title='Níveis dos pilotis'
      headerContent={header}
      headerTone='section'
      mainCardClassName='nivel-definition-content'
      content={content}
      confirmLabel='Inserir'
      isConfirmDisabled={!canApply}
      handleConfirm={handleApply}
      handleCancel={handleClose}
    />
  );
}
