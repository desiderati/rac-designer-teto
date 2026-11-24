import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {
  DEFAULT_HOUSE_PILOTI, type HouseSide, type HouseState,
} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
import {HousePlanMiniature} from './HousePlanMiniature.tsx';

describe('mini planta da Resiliente', () => {
  it.each([
    {doorPanel: 'front-1', front: 'left', description: 'esquerdo', width: 14, height: 80},
    {doorPanel: 'left-1', front: 'right', description: 'inferior', width: 80, height: 14},
  ] as const)('mantém a abertura $doorPanel orientada como no terreno', ({doorPanel, front, description, width, height}) => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel};
    const supports = getResilientGeometry(houseDefinition).supports;
    const house: Pick<HouseState, 'houseType' | 'houseDefinition' | 'sideMappings' | 'preAssignedSides'> = {
      houseType: 'resiliente18', houseDefinition,
      sideMappings: {top: null, bottom: null, left: null, right: null},
      preAssignedSides: {front: front as HouseSide},
    };
    const pilotis = Object.fromEntries(supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
    render(<HousePlanMiniature house={house} pilotis={pilotis}/>);

    const plant = screen.getByRole('img', {name: `Mini planta da Casa Resiliente com banheiro e apoios, porta no lado ${description}`});
    expect(plant.querySelectorAll('circle')).toHaveLength(16);
    const door = plant.querySelector('rect[fill="#d4a574"]');
    expect(Number(door?.getAttribute('width'))).toBe(width);
    expect(Number(door?.getAttribute('height'))).toBe(height);
  });
});
