import type { CodedMessage, Locale } from "../i18n";

export type Theme = "light" | "dark";
export type ThemePreference = "" | Theme;
export type EnvironmentName = "collaudo" | "produzione";

export type RawLevelState = "down" | "connecting" | "up" | "expired";
export type LightState = RawLevelState | "otp" | "code" | "psk";
export type LightKey = "container" | "level1" | "level2" | "gcloud" | "proxy";

export interface LevelInfo {
  state: RawLevelState;
  since: number | null;
  address?: string | null;
  account?: string | null;
  error?: CodedMessage | null;
}

export interface ConnectStep {
  name: "psk" | "otp1" | "level2" | "gcloud";
  url?: string;
  password?: boolean;
}

export interface ConnectionSnapshot {
  levels: {
    level1: LevelInfo;
    level2: LevelInfo;
    gcloud: LevelInfo;
  };
  step: ConnectStep | null;
  error: CodedMessage | null;
  pac: {
    at?: number | null;
    state?: string;
    error?: CodedMessage | null;
  } | null;
}

export interface SetupStepSnapshot {
  name: string;
  mandatory: boolean;
  skippable: boolean;
  state: "todo" | "done" | "redo";
  free_check?: boolean;
  server_pin?: string | null;
  pin_trusted?: boolean;
  saved_pins?: string[];
}

export interface SetupStatusSnapshot {
  open: boolean;
  completed: number | null;
  resume: string;
  missing: Array<CodedMessage | string>;
  steps: SetupStepSnapshot[];
}

export interface ConfirmationRequestDetails {
  method?: string;
  url?: string;
  headers?: Record<string, string> | [string, string][];
  body?: string | null;
  rule?: string;
  caller?: string;
}

export interface ConfirmationItem {
  id: number;
  rev?: number;
  asked_at: number;
  expires_at: number;
  sentence: CodedMessage | string;
  technical: string;
  request?: ConfirmationRequestDetails;
  closed: null | "confirmed" | "refused" | "expired" | "withdrawn";
  closed_at: number | null;
  result?: {
    verdict?: string;
    status?: number | null;
    reason?: CodedMessage | string | null;
  } | null;
}

export interface ConfirmationsSnapshot {
  now: number;
  pending: ConfirmationItem[];
  decided: ConfirmationItem[];
}

export interface TransactionUnderReview {
  id: string;
  environment: EnvironmentName;
  at: number | null;
  call?: number | null;
}

export interface ActivityRow {
  at: number;
  kind: string;
  message: CodedMessage;
  call?: number | null;
}

export interface ConfigSnapshot {
  shared: Record<string, unknown>;
  personal: {
    language?: string;
    theme?: string;
    [key: string]: unknown;
  };
}

export interface StatusLightView {
  key: LightKey;
  label: string;
  state: LightState;
  stateWord: string;
  detail: string;
}

export interface DeskContextValue {
  locale: Locale;
  setLanguage: (locale: Locale) => Promise<void>;
  applyLocale: (locale: Locale) => void;
  theme: Theme;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  saveThemePreference: (pref: ThemePreference) => Promise<void>;
  containerState: "connecting" | "up" | "down";
  connection: ConnectionSnapshot | null;
  setConnectionSnapshot: (next: ConnectionSnapshot) => void;
  setup: SetupStatusSnapshot | null;
  setSetupSnapshot: (next: SetupStatusSnapshot) => void;
  statusLights: StatusLightView[];
  pendingConfirmations: ConfirmationItem[];
  decidedConfirmations: ConfirmationItem[];
  answerConfirmation: (id: number, yes: boolean) => Promise<void>;
  answeringId: number | null;
  serverNow: number;
  transaction: TransactionUnderReview | null;
  locked: boolean;
  toastMessage: string;
  showToast: (text: string) => void;
}
