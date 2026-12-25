import { useGuidedSetupState } from "./useGuidedSetupState";
import { VariantD } from "./VariantD";

interface GuidedSetupSectionProps {
  onExitToConfiguration: () => void;
  onExit: () => void;
  onComplete: () => void;
}

export function GuidedSetupSection({
  onExitToConfiguration,
  onExit,
  onComplete,
}: GuidedSetupSectionProps) {
  const ctrl = useGuidedSetupState({ onExitToConfiguration, onExit, onComplete });
  return <VariantD ctrl={ctrl} />;
}
