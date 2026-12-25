import { useGuidedSetupState } from "./useGuidedSetupState";
import { VariantD } from "./VariantD";

interface GuidedSetupSectionProps {
  onExitToConfiguration: () => void;
  onComplete: () => void;
}

export function GuidedSetupSection({
  onExitToConfiguration,
  onComplete,
}: GuidedSetupSectionProps) {
  const ctrl = useGuidedSetupState({ onExitToConfiguration, onComplete });
  return <VariantD ctrl={ctrl} />;
}
