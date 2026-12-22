// Throwaway UI prototype for #33 ("Prototype: Configuration section").
// Three structurally distinct variants of the Configuration section, switchable via ?variant=a|b|c on #/configuration.

export type VariantKey = "a" | "b" | "c";

export type ScenarioKey = "normale" | "attenzioni" | "primo-uso" | "senza-aiutante";

export type ConfigPart = "shared" | "personal";

export type ConfigGroup =
  | "level1"
  | "level2"
  | "corporate_network"
  | "collaudo"
  | "produzione"
  | "clients"
  | "personal";

export type FieldKind = "text" | "language" | "list" | "domains" | "networks" | "clusters" | "hosts";

export interface ConfigFieldDef {
  path: string;
  part: ConfigPart;
  group: ConfigGroup;
  label: string;
  kind: FieldKind;
  mandatory?: boolean;
  placeholder?: string;
  hint?: string;
}

export interface SecretSlot {
  environment: "collaudo" | "produzione" | null;
  set: boolean;
  missing: boolean;
  setAt: string | null;
  lastUsed: string | null;
  lastRejected: string | null;
  value?: string;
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

export interface ScenarioData {
  key: ScenarioKey;
  label: string;
  summary: string;
  setup: GuidedSetupSummary;
  values: Record<string, string>;
  secrets: DeskSecretItem[];
  hostHelperPresent: boolean;
  hostHelperMessage: string;
  clients: HostClientItem[];
}
