import {useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faDoorOpen, faHome} from '@fortawesome/free-solid-svg-icons';
import {TwoCardSelector} from './TwoCardSelector.tsx';
import {ResilientHouseSetup} from './ResilientHouseSetup.tsx';
import type {HouseType} from '@/shared/types/house.ts';
import type {ResilientDefinition} from '@/shared/types/resilient-house.ts';

interface HouseTypeSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: (type: HouseType, definition?: ResilientDefinition) => void;
  resilientToRedefine?: ResilientDefinition;
}

export function HouseTypeSelector({isOpen, ...props}: HouseTypeSelectorProps) {
  return isOpen ? <OpenHouseTypeSelector {...props}/> : null;
}

function OpenHouseTypeSelector({onClose, onSelectType, resilientToRedefine}: Omit<HouseTypeSelectorProps, 'isOpen'>) {
  const [step, setStep] = useState<'model' | 'emergency' | 'resilient'>('model');
  const handleSelect = (type: HouseType, definition?: ResilientDefinition) => {
    onSelectType(type, definition);
    onClose();
  };

  if (step === 'resilient') {
    return <ResilientHouseSetup onClose={onClose} initialDefinition={resilientToRedefine}
      onConfirm={(definition) => handleSelect('resiliente18', definition)}/>;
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
