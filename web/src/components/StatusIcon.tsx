import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Loader2 } from "lucide-react";

import type { LightState } from "../state/types";

interface StatusIconProps {
  state: LightState;
  size?: number;
  className?: string;
}

/** Distinct icon shape per state so status is never told by colour alone (WCAG AA). */
export function StatusIcon({ state, size = 16, className = "" }: StatusIconProps) {
  const props = { size, "aria-hidden": true as const, strokeWidth: 2 };
  switch (state) {
    case "up":
      return <CheckCircle2 {...props} className={className} />;
    case "otp":
    case "code":
    case "psk":
      return <Clock {...props} className={className} />;
    case "connecting":
      return <Loader2 {...props} className={`spin ${className}`.trim()} />;
    case "expired":
      return <AlertTriangle {...props} className={className} />;
    case "down":
      return <CircleDashed {...props} className={className} />;
  }
}
