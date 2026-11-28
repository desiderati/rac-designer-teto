import {useId, useState} from 'react';
import type {ResilientFrontSide} from '@/shared/lib/resilient-plan.ts';
import {
  DEFAULT_RESILIENT_DOOR_PANEL,
  DEFAULT_RESILIENT_LAYOUT,
  getEffectiveResilientRoofSlope,
  getResilientBathroomDocks,
  getResilientLayoutIssue,
  getResilientLayoutPanels,
  isResilientShortFace,
  type ResilientAdjustmentPosition,
  type ResilientDefinition,
  type ResilientLayoutDefinition,
  type ResilientRoofSlope,
} from '@/shared/types/resilient-house.ts';
import {ResilientSelectorDrawing} from './ResilientSelectorDrawing.tsx';
import type {ResilientSelectorTarget} from './ResilientSelectorDrawing.tsx';
import {getResilientCanvasTopFace} from './resilient-selector-perspective.ts';
import {HouseSetupModal} from './HouseSetupModal.tsx';
import {HouseSetupSteps} from './HouseSetupSteps.tsx';

const STEPS = [
  {id: 'door', label: 'Definir Posição Porta'},
  {id: 'windows', label: 'Ajustar Janelas'},
  {id: 'adjustment', label: 'Posicionar Painel de Ajuste'},
  {id: 'bathroom', label: 'Definir Banheiro'},
  {id: 'slope', label: 'Definir Caimento'},
  {id: 'review', label: 'Revisão Geral'},
] as const;

export type ResilientSelectorStep = typeof STEPS[number]['id'];

export const RESILIENT_FACE_LABELS = {
  front: 'Frente',
  rear: 'Traseira',
  left: 'Lateral esquerda',
  right: 'Lateral direita',
} as const;

const ADJUSTMENT_POSITION_LABELS = ['Ponta esquerda', 'Meio', 'Ponta direita'] as const;
const ADJUSTMENT_POSITIONS = [0, 1, 2] as const;

interface ResilientHouseSetupProps {
  onClose: () => void;
  onConfirm: (definition: ResilientDefinition, frontSide: ResilientFrontSide) => void;
  initialDefinition?: ResilientDefinition;
  initialFrontSide?: ResilientFrontSide;
  stairDepth?: number;
}

function initialLayout(definition?: ResilientDefinition): ResilientLayoutDefinition {
  if (!definition) return DEFAULT_RESILIENT_LAYOUT;
  if (definition.adjustments && definition.bathroomSlot !== undefined && definition.roofSlope) {
    return {...definition, bathroomSlot: definition.bathroomSlot, adjustments: definition.adjustments, roofSlope: definition.roofSlope};
  }

  const adjustments = DEFAULT_RESILIENT_LAYOUT.adjustments;
  for (const dock of getResilientBathroomDocks(adjustments)) {
    if (dock.face !== definition.bathroomDock) continue;
    const layout = {...definition, bathroomSlot: dock.slot, adjustments};
    const candidate: ResilientLayoutDefinition = {
      ...layout, roofSlope: getEffectiveResilientRoofSlope(layout),
    };
    if (!getResilientLayoutIssue(candidate)) return candidate;
  }
  return DEFAULT_RESILIENT_LAYOUT;
}

export function ResilientHouseSetup({onClose, onConfirm, initialDefinition, initialFrontSide, stairDepth}: ResilientHouseSetupProps) {
  const drawingId = useId();
  const [definition, setDefinition] = useState(() => initialLayout(initialDefinition));
  const [freeSlope, setFreeSlope] = useState<ResilientRoofSlope>(definition.roofSlope);
  const [step, setStep] = useState<ResilientSelectorStep>('door');
  const [view, setView] = useState(initialFrontSide === 'right' ? 1 : 0);
  const [conflict, setConflict] = useState('');
  const slopeLocked = !isResilientShortFace(definition.bathroomDock);
  const door = definition.doorPanel ?? DEFAULT_RESILIENT_DOOR_PANEL;
  const issue = getResilientLayoutIssue(definition, {stairDepth});
  const canReview = !issue;
  const steps = STEPS.map(({id, label}) => ({
    id,
    label: id === 'windows' ? `${label} ${definition.windows.length}/3` : label,
    disabled: id === 'review' && !canReview,
  }));

  function apply(next: ResilientLayoutDefinition, reason: string | null) {
    if (reason) {
      setConflict(reason);
      return;
    }
    setDefinition(next);
    setConflict('');
  }

  function openingTarget(panel: ReturnType<typeof getResilientLayoutPanels>[number]): ResilientSelectorTarget {
    const selected = step === 'door' ? panel.id === door : definition.windows.includes(panel.id);
    const windows = selected
      ? definition.windows.filter(id => id !== panel.id)
      : [...definition.windows, panel.id];
    const next = step === 'door' ? {...definition, doorPanel: panel.id} : {...definition, windows};
    const reason = step === 'windows' && windows.length > 3
      ? 'Remova uma das três janelas para escolher este painel.'
      : getResilientLayoutIssue(next, {stairDepth, allowIncompleteWindows: true});

    return {
      kind: 'panel', id: panel.id, face: panel.face, selected, reason,
      from: panel.along - panel.width / 2, to: panel.along + panel.width / 2,
      label: (step === 'door' ? 'Porta de entrada' : 'Janela') + ' · ' + RESILIENT_FACE_LABELS[panel.face] + ' · Painel ' + panel.index,
      choose: () => apply(next, reason),
    };
  }

  function adjustmentTarget(face: 'front' | 'rear', position: ResilientAdjustmentPosition): ResilientSelectorTarget {
    const panels = getResilientLayoutPanels(definition).filter(panel => panel.face === face);
    const panel = [...panels].sort((a, b) => a.along - b.along)[position];
    const selected = definition.adjustments[face] === position;
    const next = {...definition, adjustments: {...definition.adjustments, [face]: position}};
    const reason = !selected && definition.bathroomDock === face
      ? 'Mova o banheiro para outra parede para liberar este ajuste.'
      : getResilientLayoutIssue(next, {stairDepth, allowIncompleteWindows: true});

    return {
      kind: 'adjustment', id: face + '-adjustment-' + position, face, selected, reason,
      from: panel.along - panel.width / 2, to: panel.along + panel.width / 2,
      label: 'Ajuste · ' + RESILIENT_FACE_LABELS[face] + ' · ' + ADJUSTMENT_POSITION_LABELS[position]
        + (selected && definition.bathroomDock === face ? ' · Ajuste fixo' : ''),
      choose: () => apply(next, reason),
    };
  }

  const docks = getResilientBathroomDocks(definition.adjustments);
  const targets: ResilientSelectorTarget[] = [];
  if (step === 'door' || step === 'windows') {
    targets.push(...getResilientLayoutPanels(definition).filter(panel => panel.index !== 0).map(openingTarget));
  }
  if (step === 'adjustment') {
    for (const face of ['front', 'rear'] as const) {
      targets.push(...ADJUSTMENT_POSITIONS.map(position => adjustmentTarget(face, position)));
    }
  }
  if (step === 'bathroom') {
    targets.push(...docks.map((dock, index) => {
      const next: ResilientLayoutDefinition = {
        ...definition, bathroomDock: dock.face, bathroomSlot: dock.slot,
        roofSlope: isResilientShortFace(dock.face) ? freeSlope : dock.face === 'left' ? 'right' : 'left',
      };
      const reason = getResilientLayoutIssue(next, {stairDepth, allowIncompleteWindows: true});
      return {
        ...dock, kind: 'dock' as const, id: dock.face + '-bath-' + dock.slot,
        selected: definition.bathroomDock === dock.face && definition.bathroomSlot === dock.slot,
        label: 'Encaixe ' + (index + 1) + ' para o banheiro · ' + RESILIENT_FACE_LABELS[dock.face],
        reason, choose: () => apply(next, reason),
      };
    }));
  }

  function flipSlope() {
    if (slopeLocked) return;
    const roofSlope = definition.roofSlope === 'left' ? 'right' : 'left';
    setFreeSlope(roofSlope);
    apply({...definition, roofSlope}, null);
  }

  const instructions = {
    door: 'Selecione no desenho o painel da porta.',
    windows: definition.windows.length === 3
      ? 'Selecione uma janela para liberar outra posição.'
      : 'Selecione no desenho os painéis para as janelas.',
    adjustment: 'Selecione o painel de ajuste em uma parede curta.',
    bathroom: 'Selecione nos painéis onde encaixar o banheiro.',
    slope: slopeLocked ? 'Caimento fixo para o lado oposto ao banheiro.' : 'Clique no telhado para definir o lado do caimento.',
    review: 'Confira a configuração e clique em Confirmar.',
  };

  return (
    <HouseSetupModal title='Configurar Resiliente' description='Moradia de 18 m²' onClose={onClose}>
      <HouseSetupSteps
        steps={steps} activeStep={step} drawingId={drawingId}
        onStepChange={key => {setStep(key); setConflict('');}}
        canConfirm={canReview && step === 'review'}
        onConfirm={() => {if (canReview && step === 'review') onConfirm(definition, getResilientCanvasTopFace(view));}}
      />
      <ResilientSelectorDrawing
        id={drawingId} step={step} view={view} setView={setView}
        definition={definition} targets={targets} instruction={instructions[step]}
        conflict={conflict} clearConflict={() => setConflict('')} slopeLocked={slopeLocked} flipSlope={flipSlope}
        stairDepth={stairDepth}
      />
    </HouseSetupModal>
  );
}
