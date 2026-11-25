import {describe, expect, it} from 'vitest';
import {getResilientRoofEdges} from './resilient-roof-visibility.ts';
import {getResilientSightDirection, projectResilientOblique, type SpacePoint} from './resilient-selector-perspective.ts';

function roof([minX, minZ, base]: SpacePoint, [maxX, maxZ, top]: SpacePoint, topAtMaxZ = top): SpacePoint[] {
  return [
    [minX, minZ, base], [maxX, minZ, base], [maxX, maxZ, base], [minX, maxZ, base],
    [minX, minZ, top], [maxX, minZ, top], [maxX, maxZ, topAtMaxZ], [minX, maxZ, topAtMaxZ],
  ];
}

describe('Visibilidade das arestas da cobertura da Resiliente', () => {
  it.each([0, 1, 2, 3])('conserva a posição projetada ao avançar em direção à câmera na vista %s', (view) => {
    const angle = view * Math.PI / 2;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const sight = getResilientSightDirection(sin, cos);
    for (const coordinate of projectResilientOblique(sight, sin, cos)) {
      expect(coordinate).toBeCloseTo(0);
    }
  });

  it('distingue uma aresta vista dentro da silhueta e outra encoberta pelo próprio telhado', () => {
    const edges = getResilientRoofEdges(roof([0, 0, 0], [2, 2, 2]), [1, 1, 1]);

    expect(edges).toHaveLength(12);
    expect(edges.filter(edge => edge.hidden)).toHaveLength(3);
    expect(edges).toContainEqual({from: [2, 2, 0], to: [2, 2, 2], hidden: false});
    expect(edges).toContainEqual({from: [0, 0, 0], to: [0, 0, 2], hidden: true});
  });

  it('considera a inclinação da cobertura ao classificar as arestas da face superior', () => {
    const pitchedRoof = roof([0, 0, 0], [2, 2, 2], 4);
    const edges = getResilientRoofEdges(pitchedRoof, [1, 1, .25]);

    expect(edges).toContainEqual({from: [0, 0, 2], to: [2, 0, 2], hidden: true});
    expect(edges).toContainEqual({from: [2, 2, 4], to: [0, 2, 4], hidden: false});
  });
});
