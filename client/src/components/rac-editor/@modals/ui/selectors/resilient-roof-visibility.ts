import type {SpacePoint} from './resilient-selector-perspective.ts';

const EDGES = [
  [0, 1, 'minZ', 'base'], [1, 2, 'maxX', 'base'], [2, 3, 'maxZ', 'base'], [3, 0, 'minX', 'base'],
  [4, 5, 'minZ', 'top'], [5, 6, 'maxX', 'top'], [6, 7, 'maxZ', 'top'], [7, 4, 'minX', 'top'],
  [0, 4, 'minX', 'minZ'], [1, 5, 'maxX', 'minZ'], [2, 6, 'maxX', 'maxZ'], [3, 7, 'minX', 'maxZ'],
] as const;

export function getResilientRoofEdges(corners: readonly SpacePoint[], [sightX, sightZ, sightElevation]: SpacePoint) {
  const slope = (corners[6][2] - corners[4][2]) / (corners[2][1] - corners[0][1]);
  const visibleFaces = {
    minX: sightX < 0,
    maxX: sightX > 0,
    minZ: sightZ < 0,
    maxZ: sightZ > 0,
    base: sightElevation < 0,
    top: sightElevation - slope * sightZ > 0,
  };

  // A aresta de um volume convexo aparece quando uma de suas faces aponta para a câmera.
  return EDGES.map(([from, to, firstFace, secondFace]) => ({
    from: corners[from], to: corners[to], hidden: !visibleFaces[firstFace] && !visibleFaces[secondFace],
  }));
}
