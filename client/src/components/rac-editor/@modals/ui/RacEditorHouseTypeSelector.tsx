import {HouseTypeSelector, type ResilientSetupSelection, type SelectHouseType} from '@/components/rac-editor/@modals/ui/selectors/HouseTypeSelector.tsx';
import {
  NivelDefinition,
  NivelDefinitionEditor
} from '@/components/rac-editor/@modals/ui/editors/NivelDefinitionEditor.tsx';
import {PilotisSetupModal, PilotisSetupResult} from '@/components/rac-editor/@modals/ui/editors/PilotisSetupModal.tsx';

interface RacEditorHouseTypeSelectorProps {
  pilotisSetupOpen: boolean;
  onPilotisSetupClose: () => void;
  onPilotisSetupConfirm: (result: PilotisSetupResult) => void;
  houseTypeSelectorOpen: boolean;
  onHouseTypeSelectorClose: () => void;
  onHouseTypeSelected: SelectHouseType;
  resilientToRedefine?: ResilientSetupSelection;
  isResilientSetup?: boolean;
  bathroomPilotiIds?: readonly string[];
  selectedSetupPilotiHeights?: readonly number[];
  nivelDefinitionOpen: boolean;
  onCloseNivelDefinition: () => void;
  onApplyNiveis: (niveis: Record<string, NivelDefinition>) => void;
}

export function RacEditorHouseTypeSelector({
  pilotisSetupOpen,
  onPilotisSetupClose,
  onPilotisSetupConfirm,
  houseTypeSelectorOpen,
  onHouseTypeSelectorClose,
  onHouseTypeSelected,
  resilientToRedefine,
  isResilientSetup,
  bathroomPilotiIds,
  selectedSetupPilotiHeights,
  nivelDefinitionOpen,
  onCloseNivelDefinition,
  onApplyNiveis,
}: RacEditorHouseTypeSelectorProps) {
  return (
    <>
      <PilotisSetupModal
        isOpen={pilotisSetupOpen}
        onClose={onPilotisSetupClose}
        onConfirm={onPilotisSetupConfirm}
      />

      <HouseTypeSelector
        isOpen={houseTypeSelectorOpen}
        resilientToRedefine={resilientToRedefine}
        onClose={onHouseTypeSelectorClose}
        onSelectType={onHouseTypeSelected}/>

      {nivelDefinitionOpen && <NivelDefinitionEditor
        key={isResilientSetup ? 'resilient' : 'emergency'}
        isOpen
        includeBathroom={isResilientSetup}
        bathroomPilotiIds={bathroomPilotiIds}
        selectedPilotiHeights={selectedSetupPilotiHeights}
        onClose={onCloseNivelDefinition}
        onApply={onApplyNiveis}/>}
    </>
  );
}
