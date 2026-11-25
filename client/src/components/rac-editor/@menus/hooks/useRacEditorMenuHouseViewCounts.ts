import type {HouseReadPort} from '@/components/rac-editor/ports/HouseReadPort.ts';
import type {HouseSide, HouseViewType, ResilientElevationPart} from '@/shared/types/house.ts';
import {hasResilientElevation, isResilientContactSide} from '@/shared/lib/resilient-plan.ts';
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
  const available = (part: ResilientElevationPart): ResilientElevationAvailability[ResilientElevationPart] => {
    const status = (side: HouseSide) => {
      if (!resilient) return true;
      if (isResilientContactSide(resilient, part, side)) return 'contact' as const;
      return !hasResilientElevation(resilient, part, side);
    };
    return {left: status('left'), top: status('top'), right: status('right'), bottom: status('bottom')};
  };
  const canExportPDF = canExportDefinedHouse(houseReadPort);

  return {
    currentHouseType,
    frontViewCount,
    backViewCount,
    side1ViewCount,
    side2ViewCount,
    resilientElevationAvailability: resilient ? {main: available('main'), bathroom: available('bathroom')} : undefined,
    canExportPDF,
  };
}
