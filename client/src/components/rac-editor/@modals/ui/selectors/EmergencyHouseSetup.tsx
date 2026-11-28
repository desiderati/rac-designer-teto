import {useId, useState} from 'react';
import {getEmergencyCanvasDoorSide} from '@/shared/types/house.ts';
import type {HouseSide} from '@/shared/types/house.ts';
import {EmergencySelectorDrawing} from './EmergencySelectorDrawing.tsx';
import type {EmergencyView} from './EmergencySelectorGeometry.ts';
import {HouseSetupModal} from './HouseSetupModal.tsx';
import {HouseSetupSteps} from './HouseSetupSteps.tsx';
import './EmergencyHouseSetup.css';

const STEPS = [
  {id: 'door', label: 'Definir Posição Porta'},
  {id: 'review', label: 'Revisão Geral'},
] as const;
type EmergencyStep = typeof STEPS[number]['id'];
const NEXT_VIEW = [1, 2, 3, 0] as const;

interface EmergencyHouseSetupProps {
  onClose: () => void;
  onConfirm: (type: 'tipo3' | 'tipo6', canvasDoorSide: HouseSide) => void;
}

export function EmergencyHouseSetup({onClose, onConfirm}: EmergencyHouseSetupProps) {
  const drawingId = useId();
  const [step, setStep] = useState<EmergencyStep>('door');
  const [localDoorSide, setLocalDoorSide] = useState<HouseSide>('bottom');
  const [view, setView] = useState<EmergencyView>(0);
  const houseType = localDoorSide === 'left' || localDoorSide === 'right' ? 'tipo3' : 'tipo6';

  return (
    <HouseSetupModal
      title='Configurar Emergencial'
      description={<>Moradia de 18 m² sem banheiro <span aria-live='polite'>· {houseType === 'tipo3' ? 'Tipo 3' : 'Tipo 6'}</span></>}
      onClose={onClose}
    >
      <HouseSetupSteps<EmergencyStep>
        steps={STEPS} activeStep={step} drawingId={drawingId} onStepChange={setStep}
        canConfirm={step === 'review'}
        onConfirm={() => onConfirm(houseType, getEmergencyCanvasDoorSide(localDoorSide, view))}
      />
      <EmergencySelectorDrawing id={drawingId} step={step} doorSide={localDoorSide}
        view={view} onRotate={() => setView(current => NEXT_VIEW[current])}
        onSelectDoor={setLocalDoorSide}/>
    </HouseSetupModal>
  );
}
