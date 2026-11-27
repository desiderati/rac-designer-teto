import {Canvas} from 'fabric';
import {describe, expect, it} from 'vitest';
import {getCanvasGroupObjects, removeCanvasGroupObjectsWhere, toCanvasGroup} from '../../canvas.ts';
import {createFabricCanvasDocumentPort} from '../../../ui/adapters/fabric-canvas-document-port.ts';
import type {HouseState} from '@/shared/types/house.ts';
import {HOUSE_DIMENSIONS} from '@/shared/types/house-dimensions.ts';
import {createHouseFrontBack} from './house-front-back.strategy.ts';
import {createHouseSide} from './house-side.strategy.ts';

describe('junções entre diagonal e capela da Emergencial', () => {
  it.each([true, false])('desenha duas juntas entre a cobertura e o piso (frontal: %s)', async (isFront) => {
    const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
    try {
      const group = createHouseFrontBack(canvas, isFront);
      const objects = getCanvasGroupObjects(group);
      const body = objects.find(({isHouseBody}) => isHouseBody)!;
      const seams = objects.filter(({isEmergencyPanelSeparator}) => isEmergencyPanelSeparator);
      expect(seams).toHaveLength(2);

      const {diagonalWidth, chapelWidth, bodyHeight, diagonalHeight} = HOUSE_DIMENSIONS.structure;
      const xScale = body.width / (2 * diagonalWidth + chapelWidth);
      const yScale = body.height / bodyHeight;
      const center = body.getRelativeCenterPoint();
      const yBottom = center.y + body.height / 2;
      const yTop = yBottom - diagonalHeight * yScale;
      seams.forEach((seam, index) => {
        const seamCenter = seam.getRelativeCenterPoint();
        expect(seamCenter.x).toBeCloseTo(center.x - body.width / 2 + (diagonalWidth + index * chapelWidth) * xScale);
        expect(seamCenter.y - seam.height / 2).toBeCloseTo(yTop);
        expect(seamCenter.y + seam.height / 2).toBeCloseTo(yBottom);
        expect(seam.selectable).toBe(false);
        expect(seam.evented).toBe(false);
        expect(objects.indexOf(seam)).toBeGreaterThan(objects.indexOf(body));
        if (isFront) {
          expect(objects.indexOf(seam)).toBeLessThan(objects.findIndex(({isHouseDoor}) => isHouseDoor));
        }
      });
    } finally {
      await canvas.dispose();
    }
  });

  it.each(['tipo6', 'tipo3'] as const)('atualiza a vista com capela salva no modelo %s preservando sua transformação', async (houseType) => {
    const canvas = new Canvas(document.createElement('canvas'), {width: 1000, height: 700});
    try {
      const viewType = houseType === 'tipo6' ? 'front' : 'back';
      const elevation = createHouseFrontBack(canvas, viewType === 'front');
      elevation.set({left: 280, top: 350, scaleX: 1.3, scaleY: 0.9, angle: 12});
      elevation.houseInstanceId = 'capela-salva';
      const side = createHouseSide(canvas, false);
      canvas.add(elevation, side);

      const house: HouseState = {
        id: 'emergencial', houseType, terrainType: 1, pilotis: {},
        views: {top: [], front: [], back: [], side1: [], side2: [], [viewType]: [{instanceId: 'capela-salva'}]},
        sideMappings: {top: null, bottom: null, left: null, right: null}, preAssignedSides: {},
      };
      const port = createFabricCanvasDocumentPort(canvas);
      port.applyHouseDefinition?.(house);
      removeCanvasGroupObjectsWhere(elevation, ({isEmergencyPanelSeparator}) => Boolean(isEmergencyPanelSeparator), {refresh: false});
      expect(await port.loadCanvasDocument(port.exportCanvasDocument())).toBe(true);

      const [restoredElevation, restoredSide] = canvas.getObjects().map(toCanvasGroup);
      const seams = () => getCanvasGroupObjects(restoredElevation).filter(({isEmergencyPanelSeparator}) => isEmergencyPanelSeparator);
      const facadeCorners = () => getCanvasGroupObjects(restoredElevation).find(({isHouseBody}) => isHouseBody)!.getCoords();
      const originalCorners = facadeCorners();
      expect(seams()).toHaveLength(0);
      port.applyHouseDefinition?.(house);
      port.applyHouseDefinition?.(house);
      expect(seams()).toHaveLength(2);
      expect(canvas.getObjects()[0]).toBe(restoredElevation);
      expect(restoredElevation).toMatchObject({scaleX: 1.3, scaleY: 0.9, angle: 12});
      facadeCorners().forEach((corner, index) => {
        expect(corner.x).toBeCloseTo(originalCorners[index].x, 1);
        expect(corner.y).toBeCloseTo(originalCorners[index].y, 1);
      });
      expect(getCanvasGroupObjects(restoredSide).some(({isEmergencyPanelSeparator}) => isEmergencyPanelSeparator)).toBe(false);

      const saved = port.exportCanvasDocument();
      expect(await port.loadCanvasDocument(saved)).toBe(true);
      port.applyHouseDefinition?.(house);
      const reopened = toCanvasGroup(canvas.getObjects()[0]);
      expect(getCanvasGroupObjects(reopened).filter(({isEmergencyPanelSeparator}) => isEmergencyPanelSeparator)).toHaveLength(2);
    } finally {
      await canvas.dispose();
    }
  });
});
