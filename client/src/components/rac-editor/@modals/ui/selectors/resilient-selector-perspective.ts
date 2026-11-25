import type {ResilientFrontSide} from '@/shared/lib/resilient-plan.ts';

export type SpacePoint = readonly [x: number, z: number, elevation: number];

const screenX = [.88, -.56] as const;
const screenY = [.21, .34, -.88] as const;

export function projectResilientOblique([x, z, elevation]: SpacePoint, sin: number, cos: number): readonly [number, number] {
  const u = x * cos - z * sin;
  const v = x * sin + z * cos;
  return [u * screenX[0] + v * screenX[1], u * screenY[0] + v * screenY[1] + elevation * screenY[2]];
}

export function getResilientSightDirection(sin: number, cos: number): SpacePoint {
  // O produto vetorial das linhas da projeção aponta do desenho para a câmera.
  const u = screenX[1] * screenY[2];
  const v = -screenX[0] * screenY[2];
  return [u * cos + v * sin, v * cos - u * sin, screenX[0] * screenY[1] - screenX[1] * screenY[0]];
}

export function getResilientCanvasTopFace(view: number): ResilientFrontSide {
  const angle = view * Math.PI / 2;
  const [, rightNormalY] = projectResilientOblique([0, 1, 0], Math.sin(angle), Math.cos(angle));
  return rightNormalY < 0 ? 'right' : 'left';
}
