import {useId, useRef, useState} from 'react';
import {RotateCw} from 'lucide-react';

const COMPASS_HELP = 'A seta indica o lado da casa voltado para o topo do canvas.';
const ROTATE_HELP = 'Gire a vista para a direita e veja os outros lados da casa.';

interface HouseSelectorDrawingControlsProps {
  compassAngle: number;
  instruction: string;
  conflict?: {message: string | null | undefined; announcement: string};
  onRotate: () => void;
}

export function HouseSelectorDrawingControls({
  compassAngle, instruction, conflict, onRotate,
}: HouseSelectorDrawingControlsProps) {
  const compassHelpId = useId();
  const rotateHelpId = useId();
  const [compassHelp, setCompassHelp] = useState(false);
  const [rotateHovered, setRotateHovered] = useState(false);
  const [rotateFocused, setRotateFocused] = useState(false);
  const compassHovered = useRef(false);
  const hasConflict = Boolean(conflict?.message);
  const showRotateHelp = !hasConflict && (rotateHovered || rotateFocused);
  const showCompassHelp = !hasConflict && !showRotateHelp && compassHelp;
  const compassLabel = 'Topo do canvas na diagonal superior ' + (compassAngle < 0 ? 'esquerda' : 'direita');
  const compassStyle = {rotate: compassAngle + 'rad'};

  return (
    <>
      <div className='resilient-drawing__feedback' data-conflict={hasConflict}>
        <p className='resilient-drawing__instruction' hidden={hasConflict || showCompassHelp || showRotateHelp}>{instruction}</p>
        {conflict && <p className='resilient-drawing__conflict' aria-hidden='true' hidden={!hasConflict}>{conflict.message}</p>}
        <p className='resilient-drawing__help' id={compassHelpId} hidden={!showCompassHelp}>{COMPASS_HELP}</p>
        <p className='resilient-drawing__help' id={rotateHelpId} hidden={!showRotateHelp}>{ROTATE_HELP}</p>
      </div>
      {conflict && <span role='status' className='sr-only'>{conflict.announcement}</span>}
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
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') setRotateHovered(true);
        }}
        onPointerLeave={() => setRotateHovered(false)}
        onFocus={event => setRotateFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setRotateFocused(false)}
        onClick={onRotate}>
        <RotateCw aria-hidden='true' size={18}/>
      </button>
    </>
  );
}
