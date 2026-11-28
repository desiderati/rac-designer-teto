import {Button} from '@/components/ui/button.tsx';

interface HouseSetupStepsProps<StepId extends string> {
  steps: readonly {id: StepId; label: string; disabled?: boolean}[];
  activeStep: StepId;
  drawingId: string;
  onStepChange: (step: StepId) => void;
  canConfirm: boolean;
  onConfirm: () => void;
}

export function HouseSetupSteps<StepId extends string>({
  steps, activeStep, drawingId, onStepChange, canConfirm, onConfirm,
}: HouseSetupStepsProps<StepId>) {
  return (
    <nav className='resilient-setup__steps' aria-label='Etapas da configuração'>
      <ol>
        {steps.map(({id, label, disabled}, index) => (
          <li key={id}>
            <button
              type='button'
              aria-label={`Etapa ${index + 1} de ${steps.length}, ${label}`}
              aria-current={activeStep === id ? 'step' : undefined}
              aria-controls={drawingId}
              disabled={disabled}
              onClick={() => onStepChange(id)}>
              <span aria-hidden='true'>{index + 1}</span>
              <span className='resilient-setup__step-label' aria-hidden='true'>{label}</span>
            </button>
          </li>
        ))}
      </ol>
      <Button type='button' className='resilient-setup__review' disabled={!canConfirm} onClick={onConfirm}>
        Confirmar
      </Button>
      <p className='resilient-setup__step-caption' aria-hidden='true'>
        {steps.find(({id}) => id === activeStep)?.label}
      </p>
    </nav>
  );
}
