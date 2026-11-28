import {describe, expect, it} from 'vitest';
import {
  createViewGroupControlsVisibilityPatch,
  createViewGroupMetadataPatch,
  extractViewGroupRemovalHints,
  getElevationViewLabelForHouseType,
  getEmergencyElevationForSide,
  getViewLabelForHouseType,
} from './house-view.ts';
import type {HouseSideMapping} from '@/shared/types/house.ts';

describe('house-view.ts', () => {
  it('creates metadata and controls patches', () => {
    expect(createViewGroupMetadataPatch({viewType: 'top', instanceId: 'top_1'})).toEqual({
      houseViewType: 'top',
      houseInstanceId: 'top_1',
      houseSide: undefined,
    });
    expect(createViewGroupControlsVisibilityPatch()).toEqual({mt: false, mb: false, ml: false, mr: false});
  });

  it('extracts removal hints from metadata', () => {
    expect(extractViewGroupRemovalHints({houseViewType: 'front', houseInstanceId: 'front_1'})).toEqual({
      viewType: 'front',
      instanceId: 'front_1',
    });
  });

  it('recupera a orientação da Emergencial quando só a fachada oposta foi inserida', () => {
    const house = {
      houseType: 'tipo6',
      sideMappings: {top: 'back', bottom: null, left: null, right: null},
      preAssignedSides: {},
    } as const;
    expect(getEmergencyElevationForSide(house, 'bottom')).toEqual({viewType: 'front', label: 'Vista frontal'});
    expect(getEmergencyElevationForSide(house, 'left')).toEqual({viewType: 'side1', label: 'Lateral esquerda'});
    expect(getEmergencyElevationForSide({...house, sideMappings: {...house.sideMappings, top: null}}, 'bottom'))
      .toBeUndefined();
  });

  it('maps view labels according to house type', () => {
    expect(getViewLabelForHouseType('back', 'tipo3')).toBe('Lateral');
    expect(getViewLabelForHouseType('back', 'tipo6')).toBe('Posterior');
    expect(getViewLabelForHouseType('side1', 'tipo6')).toBe('Lateral');
  });

  it('recupera o título da lateral quando apenas a fachada oposta à porta é conhecida', () => {
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'left',
      sideMappings: {top: null, bottom: 'back', left: 'side1', right: null},
    })).toBe('Lateral Direita');
  });

  it('mantém o título relativo ao mapeamento legado da porta fora do eixo atual', () => {
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'top',
      sideMappings: {top: 'side1', bottom: null, left: null, right: 'front'},
    })).toBe('Lateral Direita');
  });

  it('mantém o rótulo legado quando o lado da lateral coincide com o da porta inferida', () => {
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'top',
      sideMappings: {top: 'side1', bottom: 'back', left: null, right: null},
    })).toBe('Lateral Esquerda');
  });

  it('maps elevation labels using house type and plant side', () => {
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'front',
      side: 'bottom',
    })).toBe('Frontal');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'left',
    })).toBe('Lateral Esquerda');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'side2',
      side: 'right',
    })).toBe('Quadrado Aberto');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'back',
      side: 'bottom',
    })).toBe('Lateral Direita');
  });

  it('maps laterals relative to door or front orientation when side mappings are known', () => {
    const tipo3DoorOnRight: HouseSideMapping = {
      top: 'back',
      bottom: 'back',
      left: 'side1',
      right: 'side2',
    };

    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'back',
      side: 'bottom',
      sideMappings: tipo3DoorOnRight,
    })).toBe('Lateral Esquerda');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'back',
      side: 'top',
      sideMappings: tipo3DoorOnRight,
    })).toBe('Lateral Direita');

    const tipo6FrontOnTop: HouseSideMapping = {
      top: 'front',
      bottom: 'back',
      left: 'side1',
      right: 'side1',
    };

    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'right',
      sideMappings: tipo6FrontOnTop,
    })).toBe('Lateral Esquerda');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'left',
      sideMappings: tipo6FrontOnTop,
    })).toBe('Lateral Direita');

    const tipo6FrontOnBottom: HouseSideMapping = {
      top: 'back',
      bottom: 'front',
      left: 'side1',
      right: 'side1',
    };

    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'left',
      sideMappings: tipo6FrontOnBottom,
    })).toBe('Lateral Esquerda');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo6',
      viewType: 'side1',
      side: 'right',
      sideMappings: tipo6FrontOnBottom,
    })).toBe('Lateral Direita');

    const tipo3DoorOnLeft: HouseSideMapping = {
      top: 'back',
      bottom: 'back',
      left: 'side2',
      right: 'side1',
    };

    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'back',
      side: 'top',
      sideMappings: tipo3DoorOnLeft,
    })).toBe('Lateral Esquerda');
    expect(getElevationViewLabelForHouseType({
      houseType: 'tipo3',
      viewType: 'back',
      side: 'bottom',
      sideMappings: tipo3DoorOnLeft,
    })).toBe('Lateral Direita');
  });

});

