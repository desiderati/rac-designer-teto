import {useEffect, useId, useRef, useState} from 'react';
import type {CSSProperties} from 'react';
import {RotateCw} from 'lucide-react';
import {getEmergencyCanvasDoorSide, type HouseSide} from '@/shared/types/house.ts';
import {createEmergencyDrawing} from './EmergencySelectorGeometry.ts';
import type {EmergencyPoint, EmergencyView} from './EmergencySelectorGeometry.ts';

const PANEL_LABELS: Record<HouseSide, string> = {
  left: 'Quadrado da lateral esquerda',
  right: 'Quadrado da lateral direita',
  top: 'Diagonal direita da vista superior',
  bottom: 'Diagonal direita da vista inferior',
};
const DOOR_INSTRUCTION = 'Selecione no desenho o painel da porta.';
const REVIEW_INSTRUCTION = 'Confira a configuração e clique em Confirmar.';
const COMPASS_HELP = 'A seta indica o lado da casa voltado para o topo do canvas.';
const ROTATE_HELP = 'Gire a vista para a direita e veja os outros lados da casa.';

interface EmergencySelectorDrawingProps {
  id: string;
  step: 'door' | 'review';
  doorSide: HouseSide;
  view: EmergencyView;
  onRotate: () => void;
  onSelectDoor: (side: HouseSide) => void;
}

function useDrawingSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 860, height: 420});
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const {clientWidth: width, clientHeight: height} = element;
      if (width && height) setSize(current => current.width === width && current.height === height ? current : {width, height});
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return {ref, ...size};
}

const coord = (points: readonly EmergencyPoint[]) => points.map(([x, y]) => x + ',' + y).join(' ');

function targetStyle(points: readonly EmergencyPoint[], width: number, height: number, zIndex: number): CSSProperties {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const panelWidth = Math.max(1, Math.max(...xs) - left);
  const panelHeight = Math.max(1, Math.max(...ys) - top);
  const polygon = points.map(([x, y]) => (x - left) / panelWidth * 100 + '% ' + (y - top) / panelHeight * 100 + '%');
  return {
    left: left / width * 100 + '%',
    top: top / height * 100 + '%',
    width: panelWidth / width * 100 + '%',
    height: panelHeight / height * 100 + '%',
    clipPath: 'polygon(' + polygon.join(',') + ')',
    zIndex,
  };
}

export function EmergencySelectorDrawing({id, step, doorSide, view, onRotate, onSelectDoor}: EmergencySelectorDrawingProps) {
  const {ref, width, height} = useDrawingSize();
  const compassHelpId = useId();
  const rotateHelpId = useId();
  const [preview, setPreview] = useState<{side: HouseSide; source: 'pointer' | 'keyboard'}>();
  const [compassHelp, setCompassHelp] = useState(false);
  const [rotateHovered, setRotateHovered] = useState(false);
  const [rotateFocused, setRotateFocused] = useState(false);
  const compassHovered = useRef(false);
  const drawing = createEmergencyDrawing(width, height, view, doorSide);
  const showRotateHelp = rotateHovered || rotateFocused;
  const showCompassHelp = !showRotateHelp && compassHelp;
  const compassLabel = 'Topo do canvas na diagonal superior ' + (drawing.compassAngle < 0 ? 'esquerda' : 'direita');
  const compassStyle = {rotate: drawing.compassAngle + 'rad'};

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
            const style = targetStyle(panel.outline, width, height, index);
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
      <div className='resilient-drawing__feedback' data-conflict='false'>
        <p className='resilient-drawing__instruction' hidden={showCompassHelp || showRotateHelp}>
          {step === 'door' ? DOOR_INSTRUCTION : REVIEW_INSTRUCTION}
        </p>
        <p className='resilient-drawing__help' id={compassHelpId} hidden={!showCompassHelp}>{COMPASS_HELP}</p>
        <p className='resilient-drawing__help' id={rotateHelpId} hidden={!showRotateHelp}>{ROTATE_HELP}</p>
      </div>
      <button type='button' className='resilient-drawing__tool resilient-drawing__compass'
        aria-label={compassLabel} aria-expanded={showCompassHelp} aria-controls={compassHelpId}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') {
            compassHovered.current = true;
            setCompassHelp(true);
          }
        }}
        onPointerLeave={() => {
          if (compassHovered.current) {
            compassHovered.current = false;
            setCompassHelp(false);
          }
        }}
        onBlur={() => setCompassHelp(false)}
        onKeyDown={event => {
          if (event.key === 'Escape' && compassHelp) {
            event.stopPropagation();
            setCompassHelp(false);
          }
        }}
        onClick={() => setCompassHelp(open => compassHovered.current || !open)}>
        <span className='resilient-drawing__needle' style={compassStyle} aria-hidden='true'/>
      </button>
      <span className='resilient-drawing__tool resilient-drawing__compass-static' role='img' aria-label={compassLabel}>
        <span className='resilient-drawing__needle' style={compassStyle} aria-hidden='true'/>
      </span>
      <button type='button' className='resilient-drawing__tool resilient-drawing__rotate' aria-label='Girar vista'
        aria-describedby={rotateHelpId}
        onPointerEnter={event => {if (event.pointerType === 'mouse') setRotateHovered(true);}}
        onPointerLeave={() => setRotateHovered(false)}
        onFocus={event => setRotateFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setRotateFocused(false)}
        onClick={() => {onRotate(); setPreview(undefined);}}>
        <RotateCw aria-hidden='true' size={18}/>
      </button>
    </div>
  );
}
