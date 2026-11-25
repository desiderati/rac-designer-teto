import {useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faDoorOpen, faHome} from '@fortawesome/free-solid-svg-icons';
import {TwoCardSelector} from './TwoCardSelector.tsx';
import {ResilientHouseSetup} from './ResilientHouseSetup.tsx';
import type {HouseType} from '@/shared/types/house.ts';
import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';
import type {ResilientFrontSide} from '@/shared/lib/resilient-plan.ts';

export interface ResilientSetupSelection {
  definition: ResilientDefinition;
  frontSide: ResilientFrontSide;
}

export type SelectHouseType = (type: HouseType, definition?: ResilientDefinition, frontSide?: ResilientFrontSide) => void;

interface HouseTypeSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: SelectHouseType;
  resilientToRedefine?: ResilientSetupSelection;
}

export function HouseTypeSelector({isOpen, ...props}: HouseTypeSelectorProps) {
  return isOpen ? <OpenHouseTypeSelector {...props}/> : null;
}

function OpenHouseTypeSelector({onClose, onSelectType, resilientToRedefine}: Omit<HouseTypeSelectorProps, 'isOpen'>) {
  const [step, setStep] = useState<'model' | 'emergency' | 'resilient'>('model');
  const handleSelect: SelectHouseType = (type, definition, frontSide) => {
    onSelectType(type, definition, frontSide);
    onClose();
  };

  if (step === 'resilient') {
    return <ResilientHouseSetup onClose={onClose} initialDefinition={resilientToRedefine?.definition}
      initialFrontSide={resilientToRedefine?.frontSide}
      onConfirm={(definition, frontSide) => handleSelect('resiliente18', definition, frontSide)}/>;
  }

  if (step === 'emergency') {
    return (
      <TwoCardSelector
        isOpen
        onClose={onClose}
        title='Escolha o Tipo de Casa'
        left={{
          label: 'Casa Tipo 6',
          icon: <FontAwesomeIcon icon={faHome} className='text-4xl text-primary'/>,
          onClick: () => handleSelect('tipo6'),
        }}
        right={{
          label: 'Casa Tipo 3',
          icon: <FontAwesomeIcon icon={faDoorOpen} className='text-4xl text-primary'/>,
          onClick: () => handleSelect('tipo3'),
        }}
      />
    );
  }

  return (
    <TwoCardSelector
      isOpen
      onClose={onClose}
      title='Modelo da casa'
      left={{
        label: 'Emergencial',
        subtext: '18 m² sem banheiro',
        icon: <FontAwesomeIcon icon={faHome} className='text-4xl text-primary'/>,
        onClick: () => setStep('emergency'),
      }}
      right={{
        label: 'Resiliente',
        subtext: '18 m² com banheiro',
        icon: <FontAwesomeIcon icon={faDoorOpen} className='text-4xl text-primary'/>,
        onClick: () => setStep('resilient'),
      }}
    />
  );
}
