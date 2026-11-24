import {describe, expect, it} from 'vitest';
import {
  DEFAULT_RESILIENT_DEFINITION, getResilientGeometry, getResilientPanels, isResilientDefinition,
} from './resilient-house.ts';

describe('geometria da Resiliente de 18 m²', () => {
  it.each(['rear', 'left', 'right'] as const)('mantém passagem interna e quatro apoios próprios no encaixe %s', dock => {
    const slots = getResilientPanels(dock).filter(slot => slot.available);
    const definition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: dock, windows: slots.slice(0, 3).map(slot => slot.id)};
    expect(isResilientDefinition(definition)).toBe(true);
    const {panels, body, bathroom, supports, fixtures} = getResilientGeometry(definition);
    const bodyPassage = panels.filter(panel => panel.zone === 'body' && panel.kind === 'passage');
    const innerDoor = panels.find(panel => panel.zone === 'bathroom' && panel.kind === 'passage')!;
    expect(body).toMatchObject({width: 610, depth: 300});
    expect([bathroom.width, bathroom.depth].sort((a, b) => a - b)).toEqual([122, 244]);
    const normal = dock === 'rear' ? 'x' : 'z';
    const along = dock === 'rear' ? 'z' : 'x';
    const segments = bodyPassage.map(panel => {
      expect(panel[normal]).toBe(innerDoor[normal]);
      const center = panel[along] + panel.openingOffset;
      return [center - panel.openingWidth / 2, center + panel.openingWidth / 2];
    }).sort(([a], [b]) => a - b);
    expect(segments[0][0]).toBe(innerDoor[along] - innerDoor.openingWidth / 2);
    expect(segments.at(-1)?.[1]).toBe(innerDoor[along] + innerDoor.openingWidth / 2);
    segments.slice(1).forEach(([start], index) => expect(start).toBe(segments[index][1]));
    expect(panels.filter(panel => panel.zone === 'body' && panel.kind === 'window').map(panel => panel.id)).toEqual(definition.windows);
    expect(panels.filter(panel => panel.zone === 'bathroom' && panel.kind === 'window')).toHaveLength(1);
    expect(new Set(supports.map(support => support.id)).size).toBe(16);
    expect(fixtures.map(fixture => fixture.kind).sort()).toEqual(['shower', 'sink', 'toilet']);
  });

  it.each(['front-2', 'rear-2', 'left-1', 'right-5'])('move a entrada e libera o painel frontal ao escolher %s', doorPanel => {
    const dock = 'left';
    const windows = ['front-1', 'rear-1', 'right-2'];
    const definition = {...DEFAULT_RESILIENT_DEFINITION, bathroomDock: dock, doorPanel, windows} as const;
    expect(isResilientDefinition(definition)).toBe(true);
    const {panels} = getResilientGeometry(definition);
    expect(panels.filter(panel => panel.kind === 'door').map(panel => panel.id)).toEqual([doorPanel]);
    expect(panels.find(panel => panel.id === 'front-1')?.kind).toBe('window');
  });

  it.each(['front-2', 'front-0', 'rear-1', 'bathroom-front', '', null])('recusa entrada sobre janela, ajuste ou banheiro (%s)', doorPanel => {
    expect(isResilientDefinition({...DEFAULT_RESILIENT_DEFINITION, doorPanel})).toBe(false);
  });

  it('reabre um documento anterior à seleção da porta no primeiro painel frontal', () => {
    const definition = {model: 'resiliente18', bathroomDock: 'rear', windows: ['front-2', 'left-1', 'right-3']} as const;
    expect(isResilientDefinition(definition)).toBe(true);
    const panels = getResilientGeometry({...definition, windows: [...definition.windows]}).panels;
    expect(panels.find(panel => panel.kind === 'door')?.id).toBe('front-1');
  });

  it.each([
    ['front-2', 'front-2', 'left-1'],
    ['left-2', 'right-2'],
    ['front-1', 'left-1', 'right-1'],
    ['rear-1', 'left-1', 'right-1'],
    ['front-0', 'left-1', 'right-1'],
  ])('recusa quantidade, repetição e painéis incompatíveis (%s, %s, %s)', (...windows) => {
    expect(isResilientDefinition({...DEFAULT_RESILIENT_DEFINITION, windows})).toBe(false);
  });
});
