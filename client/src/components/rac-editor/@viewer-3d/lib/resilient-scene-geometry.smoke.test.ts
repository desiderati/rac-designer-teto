import {describe, expect, it} from 'vitest';
import {DEFAULT_HOUSE_PILOTI} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION, type ResilientDefinition} from '@/shared/types/resilient-house.ts';
import {buildResilientScenePlan, buildResilientStairs, placeResilientStairs} from './resilient-scene-geometry.ts';

describe('Escada 3D da Resiliente', () => {
  it('ancora no painel da lateral longa e usa o nível do lado físico após girar', () => {
    const definition: ResilientDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel: 'left-1'};
    const pilotis = Object.fromEntries(
      Array.from({length: 4}, (_, column) => [`piloti_${column}_2`, {...DEFAULT_HOUSE_PILOTI, nivel: 0.7}]),
    );

    const original = buildResilientScenePlan(definition, false);
    const originalStairs = buildResilientStairs({plan: original, pilotis});
    expect(originalStairs).toMatchObject({face: 'back', stairHeightMts: 0.8});
    expect(placeResilientStairs(original, originalStairs)).toMatchObject({
      position: {x: -61, z: -38},
      rotationY: Math.PI,
    });

    const rotated = buildResilientScenePlan(definition, true);
    const rotatedStairs = buildResilientStairs({plan: rotated, pilotis});
    expect(rotatedStairs).toMatchObject({face: 'front', stairHeightMts: 1.3, stepCount: 4});
    expect(placeResilientStairs(rotated, rotatedStairs)).toMatchObject({
      position: {x: 61, z: 38},
      rotationY: 0,
    });
  });

  it('posiciona a escada na porta traseira e inverte a saída após girar', () => {
    const definition: ResilientDefinition = {
      model: 'resiliente18', bathroomDock: 'left', doorPanel: 'rear-2', windows: ['front-2', 'right-4', 'rear-1'],
    };
    const pilotis = {};
    const original = buildResilientScenePlan(definition, false);
    expect(placeResilientStairs(original, buildResilientStairs({plan: original, pilotis}))).toMatchObject({
      position: {x: 76.75, z: 22.25},
      rotationY: Math.PI / 2,
    });

    const rotated = buildResilientScenePlan(definition, true);
    expect(placeResilientStairs(rotated, buildResilientStairs({plan: rotated, pilotis}))).toMatchObject({
      position: {x: -76.75, z: -22.25},
      rotationY: -Math.PI / 2,
    });
  });
});
