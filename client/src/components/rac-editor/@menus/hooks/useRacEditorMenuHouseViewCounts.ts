import type {HouseReadPort} from '@/components/rac-editor/ports/HouseReadPort.ts';
import type {HouseSide, HouseViewType} from '@/shared/types/house.ts';
import {hasResilientElevationForSide} from '@/shared/lib/resilient-plan.ts';
import type {ResilientElevationAvailability} from '../lib/menu-config.ts';
import {canExportDefinedHouse} from '@/components/rac-editor/lib/house-export-availability.ts';

export function useRacEditorMenuHouseViewCounts(houseReadPort: HouseReadPort) {
  const currentHouseType = houseReadPort.getCurrentHouseType();

  const getMenuViewCount =
    (viewType: HouseViewType) => houseReadPort.getViewCount(viewType);

  const frontViewCount = getMenuViewCount('front');
  const backViewCount = getMenuViewCount('back');
  const side1ViewCount = getMenuViewCount('side1');
  const side2ViewCount = getMenuViewCount('side2');
  const resilient = houseReadPort.getResilientViewState?.();
  const available = (side: HouseSide) => !resilient || !hasResilientElevationForSide(resilient, side);
  const resilientElevationAvailability: ResilientElevationAvailability | undefined = resilient && {
    left: available('left'), top: available('top'), right: available('right'), bottom: available('bottom'),
  };
  const canExportPDF = canExportDefinedHouse(houseReadPort);

  return {
    currentHouseType,
    frontViewCount,
    backViewCount,
    side1ViewCount,
    side2ViewCount,
    resilientElevationAvailability,
    emergencyViewState: houseReadPort.getEmergencyViewState?.(),
    canExportPDF,
  };
}
