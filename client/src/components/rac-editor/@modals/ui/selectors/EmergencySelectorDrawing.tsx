import {useState} from 'react';
import {getEmergencyCanvasDoorSide, type HouseSide} from '@/shared/types/house.ts';
import {createEmergencyDrawing} from './EmergencySelectorGeometry.ts';
import type {EmergencyPoint, EmergencyView} from './EmergencySelectorGeometry.ts';
import {HouseSelectorDrawingControls} from './HouseSelectorDrawingControls.tsx';
import {getDrawingTargetStyle, useDrawingSize} from './house-selector-drawing-layout.ts';

const PANEL_LABELS: Record<HouseSide, string> = {
  left: 'Quadrado da lateral esquerda',
  right: 'Quadrado da lateral direita',
  top: 'Diagonal direita da vista superior',
  bottom: 'Diagonal direita da vista inferior',
};
const DOOR_INSTRUCTION = 'Selecione no desenho o painel da porta.';
const REVIEW_INSTRUCTION = 'Confira a configuração e clique em Confirmar.';

interface EmergencySelectorDrawingProps {
  id: string;
  step: 'door' | 'review';
  doorSide: HouseSide;
  view: EmergencyView;
  onRotate: () => void;
  onSelectDoor: (side: HouseSide) => void;
}

const coord = (points: readonly EmergencyPoint[]) => points.map(([x, y]) => x + ',' + y).join(' ');

export function EmergencySelectorDrawing({id, step, doorSide, view, onRotate, onSelectDoor}: EmergencySelectorDrawingProps) {
  const {ref, width, height} = useDrawingSize('client');
  const [preview, setPreview] = useState<{side: HouseSide; source: 'pointer' | 'keyboard'}>();
  const drawing = createEmergencyDrawing(width, height, view, doorSide);

  function previewWithPointer(side: HouseSide) {
    if (preview?.side !== side || preview.source !== 'pointer') setPreview({side, source: 'pointer'});
  }

  return (
    <div ref={ref} id={id} className='resilient-drawing emergency-drawing' data-perspective={view} data-selector-step={step}>
      <svg aria-hidden='true' className='resilient-drawing__svg' viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio='none'>
        <polygon className='resilient-drawing__floor' points={coord(drawing.floor)}/>
        {drawing.seams.map((seam, index) => (
          <polyline key={index} className='resilient-drawing__seam' points={coord(seam)}/>
        ))}
        {drawing.panels.map(panel => (
          <g key={panel.id} data-facing={panel.exterior} data-emergency-panel={panel.id} data-emergency-selected={panel.selected}>
            {panel.entry && <polygon className='resilient-drawing__entry' data-selected='true' points={coord(panel.entry)}/>}
            <polygon className='resilient-drawing__panel' points={coord(panel.outline)}/>
            {panel.window && <polygon className='resilient-drawing__opening emergency-drawing__window' points={coord(panel.window)}/>}
            {panel.door && <polygon className='resilient-drawing__opening emergency-drawing__door' points={coord(panel.door)}/>}
            {step === 'door' && panel.candidate && !panel.selected && preview?.side === panel.face && (
              <polygon className='resilient-drawing__candidate' points={coord(panel.candidate)}/>
            )}
          </g>
        ))}
      </svg>
      {step === 'door' && (
        <div className='resilient-drawing__targets' role='group' aria-label='Painéis da casa em perspectiva'>
          {drawing.panels.map((panel, index) => {
            const style = {...getDrawingTargetStyle(panel.outline, width, height), zIndex: index};
            if (!panel.selectable) {
              return <span key={panel.id} aria-hidden='true' className='resilient-drawing__target emergency-drawing__occlusion' style={style}/>;
            }
            return (
              <button key={panel.id} type='button' className='resilient-drawing__target'
                style={style} aria-label={PANEL_LABELS[getEmergencyCanvasDoorSide(panel.face, view)]}
                aria-pressed={panel.selected}
                onPointerEnter={event => {
                  if (event.pointerType !== 'touch' && preview?.source !== 'keyboard') previewWithPointer(panel.face);
                }}
                onPointerMove={event => {
                  if (event.pointerType !== 'touch') previewWithPointer(panel.face);
                }}
                onPointerLeave={() => {
                  if (preview?.side === panel.face && preview.source === 'pointer') setPreview(undefined);
                }}
                onFocus={event => {
                  if (event.currentTarget.matches(':focus-visible')) setPreview({side: panel.face, source: 'keyboard'});
                }}
                onBlur={() => {
                  if (preview?.side === panel.face && preview.source === 'keyboard') setPreview(undefined);
                }}
                onClick={() => {setPreview(undefined); onSelectDoor(panel.face);}}/>
            );
          })}
        </div>
      )}
      <HouseSelectorDrawingControls compassAngle={drawing.compassAngle}
        instruction={step === 'door' ? DOOR_INSTRUCTION : REVIEW_INSTRUCTION}
        onRotate={() => {onRotate(); setPreview(undefined);}}/>
    </div>
  );
}
