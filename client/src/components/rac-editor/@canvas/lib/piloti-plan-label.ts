import {HOUSE_DEFAULTS, PILOTI_MASTER_STYLE} from '@/shared/config.ts';
import {getPlanPilotiValueLayout, PLAN_PILOTI_RADIUS_FACTOR} from '@/shared/lib/piloti-plan-layout.ts';
import {formatNivel} from '@/shared/types/piloti.ts';
import type {CanvasObject} from './canvas.ts';

export function setPlanPilotiNivelLabel(
  levelLabel: CanvasObject,
  value: number,
  {circle}: {circle?: CanvasObject},
): void {
  const radius = circle?.radius ?? HOUSE_DEFAULTS.pilotiRadius * HOUSE_DEFAULTS.viewScale * PLAN_PILOTI_RADIUS_FACTOR;
  const {levelOffsetY, levelFontSize} = getPlanPilotiValueLayout(radius);
  const center = circle?.getRelativeCenterPoint?.() ?? {x: circle?.left ?? levelLabel.left, y: circle?.top ?? levelLabel.top};
  levelLabel.set({
    text: formatNivel(value),
    visible: true,
    backgroundColor: '',
    fontSize: levelFontSize,
    fill: PILOTI_MASTER_STYLE.strokeColor,
    evented: false,
    left: center.x,
    top: circle ? center.y + levelOffsetY : center.y,
    originX: 'center',
    originY: 'center',
  });
  levelLabel.setCoords?.();
}
