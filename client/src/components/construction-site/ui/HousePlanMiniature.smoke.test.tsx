import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {HOUSE_2D_STYLE} from '@/shared/config.ts';
import {DEFAULT_HOUSE_PILOTI, getHouseSideLabel, type HouseState} from '@/shared/types/house.ts';
import {DEFAULT_RESILIENT_DEFINITION, getResilientGeometry} from '@/shared/types/resilient-house.ts';
import {getResilientPanelPoint, getResilientPlanSide, orientResilientPlanPoint} from '@/shared/lib/resilient-plan.ts';
import {HousePlanMiniature} from './HousePlanMiniature.tsx';

describe('mini planta da Resiliente', () => {
  it.each([
    {doorPanel: 'front-1', front: 'left', bathroomDock: 'rear', width: 14, height: 80},
    {doorPanel: 'left-1', front: 'right', bathroomDock: 'rear', width: 80, height: 14},
    {doorPanel: 'right-1', front: 'right', bathroomDock: 'left', width: 80, height: 14},
    {doorPanel: 'rear-1', front: 'left', bathroomDock: 'left', width: 14, height: 80},
  ] as const)('encosta a porta $doorPanel e contém os 16 pilotis no resumo', ({doorPanel, front, bathroomDock, width, height}) => {
    const houseDefinition = {...DEFAULT_RESILIENT_DEFINITION, doorPanel, bathroomDock};
    const {supports, panels, bathroom, body} = getResilientGeometry(houseDefinition);
    const house: Pick<HouseState, 'houseType' | 'houseDefinition' | 'sideMappings' | 'preAssignedSides'> = {
      houseType: 'resiliente18', houseDefinition,
      sideMappings: {top: null, bottom: null, left: null, right: null},
      preAssignedSides: {front},
    };
    const pilotis = Object.fromEntries(supports.map(({id}) => [id, DEFAULT_HOUSE_PILOTI]));
    render(<HousePlanMiniature house={house} pilotis={pilotis}/>);

    const panel = panels.find(({kind}) => kind === 'door')!;
    const side = getResilientPlanSide(panel.face, front);
    const description = getHouseSideLabel(side).toLowerCase();
    const plant = screen.getByRole('img', {name: `Mini planta da Casa Resiliente com banheiro e apoios, porta no lado ${description}`});
    expect(plant.querySelectorAll('circle')).toHaveLength(16);
    const [bodyRect, bathroomRect] = plant.querySelectorAll('rect');
    expect(bodyRect).toHaveAttribute('fill', 'white');
    expect(bathroomRect).toHaveAttribute('fill', HOUSE_2D_STYLE.bathroomPlanBackgroundColor);
    const door = plant.querySelector('rect[fill="#d4a574"]');
    expect(Number(door?.getAttribute('width'))).toBe(width);
    expect(Number(door?.getAttribute('height'))).toBe(height);
    const anchor = orientResilientPlanPoint(getResilientPanelPoint(panel, panel.openingOffset), front);
    const x = Number(door?.getAttribute('x'));
    const y = Number(door?.getAttribute('y'));
    if (side === 'left' || side === 'right') {
      expect(y + height / 2).toBeCloseTo(anchor.z);
      expect(side === 'left' ? x + width : x).toBeCloseTo(anchor.x);
    } else {
      expect(x + width / 2).toBeCloseTo(anchor.x);
      expect(side === 'top' ? y + height : y).toBeCloseTo(anchor.z);
    }
    const footprints = [body, orientResilientPlanPoint(bathroom, front)];
    for (const [index, circle] of [...plant.querySelectorAll('circle')].entries()) {
      const footprint = footprints[supports[index].id.startsWith('bathroom_') ? 1 : 0];
      const cx = Number(circle.getAttribute('cx'));
      const cy = Number(circle.getAttribute('cy'));
      const radius = Number(circle.getAttribute('r')) + Number(circle.getAttribute('stroke-width')) / 2;
      expect(Math.abs(cx - footprint.x) + radius).toBeLessThan(footprint.width / 2);
      expect(Math.abs(cy - footprint.z) + radius).toBeLessThan(footprint.depth / 2);
    }
  });
});
