import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {EditorPortsContext, type EditorPorts} from '@/bootstrap/editor-bootstrap.ts';
import {createDefaultSettingsPort} from '@/bootstrap/editor-infra-ports.ts';
import {HOUSE_2D_STYLE, PILOTI_MASTER_STYLE} from '@/shared/config.ts';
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
    expect(screen.getAllByText('0,20')).toHaveLength(16);
    for (const id of ['BA1', 'BA2', 'BA3', 'BA4']) expect(screen.getByText(id)).toBeVisible();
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
    const circles = [...plant.querySelectorAll('circle')];
    for (const [index, circle] of circles.entries()) {
      const {id} = supports[index];
      const isBathroom = id.startsWith('bathroom_');
      const footprint = footprints[isBathroom ? 1 : 0];
      const cx = Number(circle.getAttribute('cx'));
      const cy = Number(circle.getAttribute('cy'));
      const radius = Number(circle.getAttribute('r')) + Number(circle.getAttribute('stroke-width')) / 2;
      expect(Math.abs(cx - footprint.x) + radius).toBeLessThan(footprint.width / 2);
      expect(Math.abs(cy - footprint.z) + radius).toBeLessThan(footprint.depth / 2);
      const wallHalf = 1.5;
      if (isBathroom) {
        const nominal = orientResilientPlanPoint(supports[index], front);
        if (footprint.width < footprint.depth) {
          expect(Math.abs(cx - footprint.x) + radius + wallHalf).toBeCloseTo(footprint.width / 2);
          expect(cy).toBeCloseTo(nominal.z);
        } else {
          expect(Math.abs(cy - footprint.z) + radius + wallHalf).toBeCloseTo(footprint.depth / 2);
          expect(cx).toBeCloseTo(nominal.x);
        }
      } else if (!id.endsWith('_1')) {
        expect(Math.abs(cy - footprint.z) + radius + wallHalf).toBeCloseTo(footprint.depth / 2);
      }
      const label = circle.parentElement!.querySelector('rect')!;
      const labelX = Number(label.getAttribute('x'));
      const labelY = Number(label.getAttribute('y'));
      const labelWidth = Number(label.getAttribute('width'));
      const labelHeight = Number(label.getAttribute('height'));
      expect(Math.abs(labelX + labelWidth / 2 - footprint.x) + labelWidth / 2).toBeLessThan(footprint.width / 2);
      expect(Math.abs(labelY + labelHeight / 2 - footprint.z) + labelHeight / 2).toBeLessThan(footprint.depth / 2);
      for (const neighbor of circles) {
        const neighborX = Number(neighbor.getAttribute('cx'));
        const neighborY = Number(neighbor.getAttribute('cy'));
        const nearestX = Math.max(labelX, Math.min(neighborX, labelX + labelWidth));
        const nearestY = Math.max(labelY, Math.min(neighborY, labelY + labelHeight));
        expect(Math.hypot(nearestX - neighborX, nearestY - neighborY)).toBeGreaterThan(radius);
      }
    }
  });
});

it('aplica a preferência apenas aos IDs e mantém as duas medidas no círculo do resumo', () => {
  const settingsPort = createDefaultSettingsPort();
  const previous = settingsPort.getSettings().showPilotiLabelsOnTopView;
  const ports = {settingsPort} as EditorPorts;
  const plan = <EditorPortsContext.Provider value={ports}>
    <HousePlanMiniature pilotis={{piloti_0_0: {height: 3, nivel: 1.19, isMaster: true}}}/>
  </EditorPortsContext.Provider>;
  try {
    settingsPort.updateSetting('showPilotiLabelsOnTopView', true);
    const opened = render(plan);
    expect(screen.getByText('A1')).toBeVisible();
    opened.unmount();
    settingsPort.updateSetting('showPilotiLabelsOnTopView', false);
    render(plan);
    const circle = screen.getByRole('img').querySelector('circle')!;
    const size = screen.getByText('3,0');
    const nivel = screen.getByText('1,19');
    expect(screen.queryByText('A1')).not.toBeInTheDocument();
    expect(size.getAttribute('x')).toBe(circle.getAttribute('cx'));
    expect(nivel.getAttribute('x')).toBe(circle.getAttribute('cx'));
    expect(Number(size.getAttribute('y'))).toBeLessThan(Number(circle.getAttribute('cy')));
    expect(Number(nivel.getAttribute('y'))).toBeGreaterThan(Number(circle.getAttribute('cy')));
    expect(Number(nivel.getAttribute('font-size'))).toBeLessThan(Number(size.getAttribute('font-size')));
    expect(nivel).toHaveAttribute('fill', PILOTI_MASTER_STYLE.strokeColor);
  } finally {
    settingsPort.updateSetting('showPilotiLabelsOnTopView', previous);
  }
});
