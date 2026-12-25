import type { Locale } from "../../i18n";
import { tUi, type UiKey } from "../../i18n/ui";

export type StepId =
  | "benvenuto"
  | "condivisa"
  | "matricola"
  | "psk"
  | "level1"
  | "level2"
  | "gcloud"
  | "kibana_collaudo"
  | "kibana_produzione"
  | "client"
  | "riepilogo";

export type StepState = "todo" | "done" | "redo" | "skipped";

export type PhaseId = "preparazione" | "rete" | "facoltativi" | "chiusura";

export interface PhaseMeta {
  id: PhaseId;
  labelKey: UiKey;
}

export interface StepMeta {
  id: StepId;
  labelKey: UiKey;
  phase: PhaseId;
  mandatory: boolean;
  skippable: boolean;
}

export const PHASES: readonly PhaseMeta[] = [
  { id: "preparazione", labelKey: "gsPhasePreparation" },
  { id: "rete", labelKey: "gsPhaseNetwork" },
  { id: "facoltativi", labelKey: "gsPhaseOptional" },
  { id: "chiusura", labelKey: "gsPhaseSummary" },
];

export const STEPS: readonly StepMeta[] = [
  { id: "benvenuto", labelKey: "gsStepBenvenuto", phase: "preparazione", mandatory: false, skippable: false },
  { id: "condivisa", labelKey: "gsStepCondivisa", phase: "preparazione", mandatory: true, skippable: false },
  { id: "matricola", labelKey: "gsStepMatricola", phase: "preparazione", mandatory: true, skippable: false },
  { id: "psk", labelKey: "gsStepPsk", phase: "preparazione", mandatory: true, skippable: false },
  { id: "level1", labelKey: "gsStepLevel1", phase: "rete", mandatory: true, skippable: false },
  { id: "level2", labelKey: "gsStepLevel2", phase: "rete", mandatory: true, skippable: false },
  { id: "gcloud", labelKey: "gsStepGcloud", phase: "facoltativi", mandatory: false, skippable: true },
  { id: "kibana_collaudo", labelKey: "gsStepKibanaCollaudo", phase: "facoltativi", mandatory: false, skippable: true },
  { id: "kibana_produzione", labelKey: "gsStepKibanaProduzione", phase: "facoltativi", mandatory: false, skippable: true },
  { id: "client", labelKey: "gsStepClient", phase: "facoltativi", mandatory: false, skippable: true },
  { id: "riepilogo", labelKey: "gsStepRiepilogo", phase: "chiusura", mandatory: false, skippable: false },
];

export const FIELD_HELP_KEYS: Record<string, UiKey> = {
  "shared.level1.gateway": "gsHelpGateway",
  "shared.level1.group": "gsHelpGroup",
  "shared.level1.user_domain": "gsHelpUserDomain",
  "shared.level2.server": "gsHelpLevel2Server",
  "shared.pac_url": "gsHelpPacUrl",
  "shared.clients.gitlab": "gsHelpGitlab",
  "shared.clients.kube_clusters": "gsHelpKubeClusters",
};

export function fieldHelpText(locale: Locale, helpKey?: string): string | undefined {
  if (!helpKey) return undefined;
  const uiKey = FIELD_HELP_KEYS[helpKey];
  return uiKey ? tUi(locale, uiKey) : undefined;
}

export function stepLabel(locale: Locale, step: StepMeta): string {
  return tUi(locale, step.labelKey);
}

export function phaseLabel(locale: Locale, phase: PhaseMeta): string {
  return tUi(locale, phase.labelKey);
}

export function isStepId(value: string): value is StepId {
  return STEPS.some((s) => s.id === value);
}

export function stepIndex(id: StepId): number {
  return STEPS.findIndex((s) => s.id === id);
}

export function nextStepId(id: StepId): StepId | null {
  const i = stepIndex(id);
  return i >= 0 && i < STEPS.length - 1 ? STEPS[i + 1]!.id : null;
}

export function prevStepId(id: StepId): StepId | null {
  const i = stepIndex(id);
  return i > 0 ? STEPS[i - 1]!.id : null;
}

export interface SecretMeta {
  set: boolean;
  setAt: string | null;
  rejected: boolean;
}

export interface HostClientItem {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  canAdd: boolean;
}

export interface SetupConfigValues {
  level1Gateway: string;
  level1Group: string;
  level1UserDomain: string;
  level1Domains: string[];
  level2Server: string;
  level2Pins: string[];
  level2Domains: string[];
  pacUrl: string;
  kibanaCollaudo: string;
  kibanaProduzione: string;
  gitlabHost: string;
  kubeClusters: string;
  matricola: string;
}

export interface LevelRuntime {
  level1Up: boolean;
  level1Checked: boolean;
  level1Address: string | null;
  level1FreeCheck: boolean;
  pacAt: string | null;
  pacError: string | null;
  level2Up: boolean;
  level2Checked: boolean;
  level2Address: string | null;
  level2FreeCheck: boolean;
  level2ServerPin: string | null;
  level2PinTrusted: boolean;
  level2SavedPins: string[];
  level2PasswordNeeded: boolean;
  gcloudUp: boolean;
  gcloudAccount: string | null;
  gcloudAuthUrl: string | null;
}
