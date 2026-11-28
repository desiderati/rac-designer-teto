import {useId, useState} from 'react';
import {X} from 'lucide-react';
import {Button} from '@/components/ui/button.tsx';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog.tsx';
import {Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle} from '@/components/ui/drawer.tsx';
import {ModalFrame} from '@/components/ui/ModalFrame.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import {getEmergencyCanvasDoorSide} from '@/shared/types/house.ts';
import type {HouseSide} from '@/shared/types/house.ts';
import {EmergencySelectorDrawing} from './EmergencySelectorDrawing.tsx';
import type {EmergencyView} from './EmergencySelectorGeometry.ts';
import './ResilientHouseSetup.css';
import './EmergencyHouseSetup.css';

const STEPS = [
  ['door', 'Definir Posição Porta'],
  ['review', 'Revisão Geral'],
] as const;
type EmergencyStep = typeof STEPS[number][0];
const NEXT_VIEW = [1, 2, 3, 0] as const;

interface EmergencyHouseSetupProps {
  onClose: () => void;
  onConfirm: (type: 'tipo3' | 'tipo6', canvasDoorSide: HouseSide) => void;
}

export function EmergencyHouseSetup({onClose, onConfirm}: EmergencyHouseSetupProps) {
  const isMobile = useIsMobile();
  const drawingId = useId();
  const [step, setStep] = useState<EmergencyStep>('door');
  const [localDoorSide, setLocalDoorSide] = useState<HouseSide>('bottom');
  const [view, setView] = useState<EmergencyView>(0);
  const houseType = localDoorSide === 'left' || localDoorSide === 'right' ? 'tipo3' : 'tipo6';
  const Header = isMobile ? DrawerHeader : DialogHeader;
  const Title = isMobile ? DrawerTitle : DialogTitle;
  const Description = isMobile ? DrawerDescription : DialogDescription;
  const frame = (
    <ModalFrame
      header={
        <Header className='resilient-setup__header'>
          <div>
            <Title>Configurar Emergencial</Title>
            <Description>
              Moradia de 18 m² sem banheiro <span aria-live='polite'>· {houseType === 'tipo3' ? 'Tipo 3' : 'Tipo 6'}</span>
            </Description>
          </div>
          <Button type='button' size='icon' variant='ghost' aria-label='Cancelar' onClick={onClose}>
            <X aria-hidden='true'/>
          </Button>
        </Header>
      }>
      <nav className='resilient-setup__steps' aria-label='Etapas da configuração'>
        <ol>
          {STEPS.map(([key, label], index) => (
            <li key={key}>
              <button type='button' aria-label={'Etapa ' + (index + 1) + ' de 2, ' + label}
                aria-controls={drawingId} aria-current={step === key ? 'step' : undefined} onClick={() => setStep(key)}>
                <span aria-hidden='true'>{index + 1}</span>
                <span className='resilient-setup__step-label' aria-hidden='true'>{label}</span>
              </button>
            </li>
          ))}
        </ol>
        <Button type='button' className='resilient-setup__review' disabled={step !== 'review'}
          onClick={() => onConfirm(houseType, getEmergencyCanvasDoorSide(localDoorSide, view))}>
          Confirmar
        </Button>
        <p className='resilient-setup__step-caption' aria-hidden='true'>
          {step === 'door' ? STEPS[0][1] : STEPS[1][1]}
        </p>
      </nav>
      <EmergencySelectorDrawing id={drawingId} step={step} doorSide={localDoorSide}
        view={view} onRotate={() => setView(current => NEXT_VIEW[current])}
        onSelectDoor={setLocalDoorSide}/>
    </ModalFrame>
  );

  if (isMobile) return (
    <Drawer open onOpenChange={open => {if (!open) onClose();}}>
      <DrawerContent className='resilient-setup-shell' data-vaul-no-drag>{frame}</DrawerContent>
    </Drawer>
  );

  return (
    <Dialog open onOpenChange={open => {if (!open) onClose();}}>
      <DialogContent className='resilient-setup-shell sm:max-w-4xl' hideCloseButton>{frame}</DialogContent>
    </Dialog>
  );
}
