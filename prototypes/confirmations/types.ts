import type { CodedMessage } from "../../web/src/i18n";
import type { ConfirmationItem, ConfirmationRequestDetails, Theme } from "../../web/src/state/types";

export interface PrototypeRequestDetails extends ConfirmationRequestDetails {
  headers?: [string, string][];
  body_cut?: boolean;
  guard?: CodedMessage | string;
}

export interface PrototypeConfirmationItem extends Omit<ConfirmationItem, "request"> {
  request?: PrototypeRequestDetails;
  environment?: "collaudo" | "produzione";
  actionKind?: "write" | "read";
}

export type VariantKey = "a" | "b" | "c" | "d";

export interface ConfirmationsVariantProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: PrototypeConfirmationItem[];
  decided: PrototypeConfirmationItem[];
  serverNow: number;
  theme: Theme;
  answeringId: number | null;
  focusId: number | null;
  focusNotice: string | null;
  onAnswer: (id: number, yes: boolean) => void;
  onOpenActivity: (confirmationId: number) => void;
  onCopyText: (text: string, label: string) => void;
}
