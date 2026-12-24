import type { UiKey } from "../../i18n/ui";

export type ConfigPart = "shared" | "personal";

export type ConfigGroup =
  | "level1"
  | "level2"
  | "corporate_network"
  | "collaudo"
  | "produzione"
  | "clients"
  | "personal";

export type FieldKind = "text" | "language" | "theme" | "list" | "domains" | "networks" | "clusters" | "hosts";

export interface ConfigFieldDef {
  path: string;
  part: ConfigPart;
  group: ConfigGroup;
  kind: FieldKind;
  mandatory?: boolean;
  placeholder?: string;
  hintKey?: UiKey;
}

export interface SecretSlot {
  environment: "collaudo" | "produzione" | null;
  set: boolean;
  missing: boolean;
  setAt: string | null;
  lastUsed: string | null;
  lastRejected: string | null;
}

export interface DeskSecretItem {
  name: string;
  purpose: string;
  network: boolean;
  mandatory: boolean;
  values: SecretSlot[];
}

export interface PostmanCandidate {
  id: string;
  where: string;
  key: string;
  value: string;
  name: string;
  environment: "collaudo" | "produzione";
  also: number;
  selected: boolean;
}

export interface HostClientItem {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  canAdd: boolean;
}

export interface GuidedSetupSummary {
  completedAt: string | null;
  open: boolean;
  resumeStep: string;
  missing: string[];
}
