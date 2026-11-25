import {useId, useState} from 'react';
import type {ReactNode} from 'react';
import {X} from 'lucide-react';
import {Button} from '@/components/ui/button.tsx';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog.tsx';
import {Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle} from '@/components/ui/drawer.tsx';
import {ModalFrame} from '@/components/ui/ModalFrame.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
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
import './ResilientHouseSetup.css';

const STEPS = [
  ['door', 'Definir Posição Porta'],
  ['windows', 'Ajustar Janelas'],
  ['adjustment', 'Posicionar Painel de Ajuste'],
  ['bathroom', 'Definir Banheiro'],
  ['slope', 'Definir Caimento'],
  ['review', 'Revisão Geral'],
] as const;

export type ResilientSelectorStep = typeof STEPS[number][0];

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

function SelectorModal({isMobile, onClose, children}: {isMobile: boolean; onClose: () => void; children: ReactNode}) {
  const Header = isMobile ? DrawerHeader : DialogHeader;
  const Title = isMobile ? DrawerTitle : DialogTitle;
  const Description = isMobile ? DrawerDescription : DialogDescription;
  const frame = (
    <ModalFrame
      header={
        <Header className='resilient-setup__header'>
          <div>
            <Title>Configurar Resiliente</Title>
            <Description>Moradia de 18 m²</Description>
          </div>
          <Button type='button' size='icon' variant='ghost' aria-label='Cancelar' onClick={onClose}>
            <X aria-hidden='true'/>
          </Button>
        </Header>
      }>
      {children}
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

export function ResilientHouseSetup({onClose, onConfirm, initialDefinition, initialFrontSide, stairDepth}: ResilientHouseSetupProps) {
  const isMobile = useIsMobile();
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
    review: 'Confira a configuração e clique em Revisar seleção.',
  };

  return (
    <SelectorModal isMobile={isMobile} onClose={onClose}>
      <nav className='resilient-setup__steps' aria-label='Etapas da configuração'>
        <ol>
          {STEPS.map(([key, label], index) => {
            const active = step === key;
            const visibleLabel = key === 'windows' ? label + ' ' + definition.windows.length + '/3' : label;
            return (
              <li key={key}>
                <button
                  type='button'
                  aria-label={'Etapa ' + (index + 1) + ' de 6, ' + visibleLabel}
                  aria-current={active ? 'step' : undefined}
                  aria-controls={drawingId}
                  disabled={key === 'review' && !canReview}
                  onClick={() => {setStep(key); setConflict('');}}>
                  <span aria-hidden='true'>{index + 1}</span>
                  <span className='resilient-setup__step-label' aria-hidden='true'>{visibleLabel}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <Button type='button' className='resilient-setup__review' disabled={!canReview || step !== 'review'}
          onClick={() => {if (canReview && step === 'review') onConfirm(definition, getResilientCanvasTopFace(view));}}>
          Revisar seleção
        </Button>
        <p className='resilient-setup__step-caption' aria-hidden='true'>
          {STEPS.find(([key]) => key === step)?.[1]}{step === 'windows' ? ' ' + definition.windows.length + '/3' : ''}
        </p>
      </nav>
      <ResilientSelectorDrawing
        id={drawingId} step={step} view={view} setView={setView}
        definition={definition} targets={targets} instruction={instructions[step]}
        conflict={conflict} clearConflict={() => setConflict('')} slopeLocked={slopeLocked} flipSlope={flipSlope}
        stairDepth={stairDepth}
      />
    </SelectorModal>
  );
}
