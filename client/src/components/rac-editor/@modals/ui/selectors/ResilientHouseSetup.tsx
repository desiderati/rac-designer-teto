import {useRef, useState} from 'react';
import {Button} from '@/components/ui/button.tsx';
import {ConfirmDialogModal} from '@/components/rac-editor/@modals/ui/ConfirmDialogModal.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {
  DEFAULT_RESILIENT_DEFINITION,
  DEFAULT_RESILIENT_DOOR_PANEL,
  getResilientPanels,
  getResilientGeometry,
  type ResilientRect,
  isResilientDefinition,
  type ResilientDefinition,
} from '@/shared/types/resilient-house.ts';

type BathroomDock = ResilientDefinition['bathroomDock'];
type OpeningMode = 'door' | 'windows';

const DOCKS = [
  {id: 'rear', label: 'Traseira'},
  {id: 'left', label: 'Lateral esquerda'},
  {id: 'right', label: 'Lateral direita'},
] as const;

const FACE_LABELS = {
  front: 'Frente',
  rear: 'Traseira',
  left: 'Lateral esquerda',
  right: 'Lateral direita',
} as const;

interface ResilientHouseSetupProps {
  onClose: () => void;
  onConfirm: (definition: ResilientDefinition) => void;
}

function footprintBounds({x, z, width, depth}: ResilientRect) {
  return {
    left: `${50 + (x - width / 2) * 100 / 1000}%`,
    top: `${50 + (z - depth / 2) * 100 / 600}%`,
    width: `${width * 100 / 1000}%`,
    height: `${depth * 100 / 600}%`,
  };
}

function ResilientFootprint({definition}: {definition: ResilientDefinition}) {
  const {body, bathroom, panels} = getResilientGeometry(definition);
  return (
    <figure className='m-0'>
      <div aria-hidden='true' className='relative mx-auto aspect-[5/3] w-full max-w-64'>
        <div style={footprintBounds(body)} className='absolute grid place-items-center border-2 border-foreground/70 bg-muted/25 text-xs font-medium'>Casa</div>
        <div style={footprintBounds(bathroom)} className='absolute border-2 border-primary bg-primary/10'/>
        {panels.filter((panel) => panel.openingWidth > 0).map((panel) => {
          const endWall = panel.face === 'front' || panel.face === 'rear';
          const isEntry = panel.kind === 'door' && panel.zone === 'body';
          const box = {
            x: panel.x + (endWall ? 0 : panel.openingOffset),
            z: panel.z + (endWall ? panel.openingOffset : 0),
            width: endWall ? 12 : panel.openingWidth,
            depth: endWall ? panel.openingWidth : 12,
          };
          return (
            <span
              key={panel.id}
              style={footprintBounds(box)}
              className={`absolute ${panel.kind === 'window' ? 'bg-primary' : 'bg-background'} ${isEntry ? 'ring-1 ring-primary' : ''}`}
            />
          );
        })}
      </div>
      <figcaption className='text-center text-xs text-muted-foreground'>Contorno na abertura da entrada. Traço cheio nas janelas.</figcaption>
    </figure>
  );
}

export function ResilientHouseSetup({onClose, onConfirm}: ResilientHouseSetupProps) {
  const isMobile = useIsMobile();
  const [definition, setDefinition] = useState<ResilientDefinition>(DEFAULT_RESILIENT_DEFINITION);
  const [openingMode, setOpeningMode] = useState<OpeningMode>('windows');
  const [openingNotice, setOpeningNotice] = useState('');
  const windowsModeButton = useRef<HTMLButtonElement>(null);
  const doorPanel = definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL;
  const panels = getResilientPanels(definition.bathroomDock, doorPanel);
  const entry = panels.find((panel) => panel.id === doorPanel);
  const canConfirm = isResilientDefinition(definition);

  function chooseDock(dock: BathroomDock) {
    const nextPanels = getResilientPanels(dock, doorPanel);
    const compatibleDoor = nextPanels.some((panel) => panel.id === doorPanel && panel.canHostOpening);
    const nextDoor = compatibleDoor ? doorPanel : nextPanels.find((panel) =>
      panel.canHostOpening && !definition.windows.includes(panel.id))?.id ?? doorPanel;
    const available = new Set(getResilientPanels(dock, nextDoor).filter((panel) => panel.available).map((panel) => panel.id));
    const windows = definition.windows.filter((id) => available.has(id));
    setDefinition({...definition, bathroomDock: dock, doorPanel: nextDoor, windows});
    const notices = [];
    if (nextDoor !== doorPanel) notices.push('A porta mudou para um painel livre.');
    if (windows.length !== definition.windows.length) notices.push('Escolha novos painéis para as janelas afetadas.');
    setOpeningNotice(notices.join(' '));
  }

  function chooseDoor(id: string) {
    const replacesWindow = definition.windows.includes(id);
    setDefinition({...definition, doorPanel: id, windows: definition.windows.filter((window) => window !== id)});
    if (replacesWindow) {
      setOpeningMode('windows');
      windowsModeButton.current?.focus();
    }
    setOpeningNotice(replacesWindow ? 'A porta passou a ocupar o painel de uma janela. Escolha outro painel para ela.' : '');
  }

  function toggleWindow(id: string) {
    setDefinition((previous) => {
      const windows = previous.windows.includes(id)
        ? previous.windows.filter((selected) => selected !== id)
        : [...previous.windows, id];
      return {...previous, windows};
    });
    setOpeningNotice('');
  }

  return (
    <ConfirmDialogModal
      isOpen
      isMobile={isMobile}
      title='Configurar Resiliente'
      dialogContentClassName='sm:max-w-lg'
      confirmLabel='Continuar'
      isConfirmDisabled={!canConfirm}
      handleConfirm={() => {if (canConfirm) onConfirm(definition);}}
      handleCancel={onClose}
      content={
        <div className='space-y-4'>
          <fieldset className='space-y-2'>
            <legend className='text-sm font-semibold'>Posição do banheiro</legend>
            <div className='flex flex-wrap gap-2'>
              {DOCKS.map(({id, label}) => (
                <label key={id} className='inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10'>
                  <input type='radio' name='resilient-bathroom-dock' checked={definition.bathroomDock === id} onChange={() => chooseDock(id)}/>
                  {label}
                </label>
              ))}
            </div>
            <ResilientFootprint definition={definition}/>
          </fieldset>

          <fieldset className='space-y-2'>
            <legend className='text-sm font-semibold'>Aberturas</legend>
            <div className='flex flex-wrap gap-2'>
              <Button type='button' size='sm' variant={openingMode === 'door' ? 'default' : 'outline'}
                aria-pressed={openingMode === 'door'} onClick={() => setOpeningMode('door')}>Porta de entrada</Button>
              <Button ref={windowsModeButton} type='button' size='sm' variant={openingMode === 'windows' ? 'default' : 'outline'}
                aria-pressed={openingMode === 'windows'} onClick={() => setOpeningMode('windows')}>Janelas</Button>
            </div>
            <div className='text-sm text-muted-foreground' role='status'>
              {entry && <p>Entrada na {FACE_LABELS[entry.face].toLowerCase()}, painel {entry.index}</p>}
              <p>{definition.windows.length} de 3 janelas selecionadas</p>
              {openingNotice && <p>{openingNotice}</p>}
            </div>
            {openingMode === 'windows' && definition.windows.length === 3 && (
              <p className='text-xs text-muted-foreground'>Para mover uma janela, desmarque seu painel e escolha outro.</p>
            )}
            {Object.entries(FACE_LABELS).map(([face, label]) => (
              <div key={face} className='flex flex-wrap items-center gap-1.5'>
                <span className='w-full text-xs font-medium sm:w-28'>{label}</span>
                {panels.filter((panel) => panel.face === face && panel.index > 0).map((panel) => {
                  const editingDoor = openingMode === 'door';
                  const pressed = editingDoor ? panel.id === doorPanel : definition.windows.includes(panel.id);
                  const occupied = editingDoor ? !panel.canHostOpening : !panel.available;
                  const panelLabel = `${label}, painel ${panel.index}`;
                  const openingLabel = editingDoor ? `Porta de entrada, ${panelLabel}` : panelLabel;
                  return (
                    <Button
                      key={panel.id}
                      type='button'
                      size='sm'
                      className='h-9 min-w-9'
                      variant={pressed ? 'default' : 'outline'}
                      aria-label={occupied ? `${openingLabel}, ocupado` : openingLabel}
                      aria-pressed={pressed}
                      disabled={occupied || (!editingDoor && !pressed && definition.windows.length === 3)}
                      onClick={() => editingDoor ? chooseDoor(panel.id) : toggleWindow(panel.id)}>
                      {panel.index}
                    </Button>
                  );
                })}
              </div>
            ))}
          </fieldset>
        </div>
      }
    />
  );
}
