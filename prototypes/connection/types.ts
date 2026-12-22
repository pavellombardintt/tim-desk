/*
 * Throwaway prototype for #28 ("Prototype: Connection section").
 * Three structurally different variants of Connection, switchable via ?variant=a|b|c
 * inside the real TIM Desk /next shell. Never merged to main.
 */

import type { ConnectionSnapshot, Theme } from "../../web/src/state/types";

export type ProtoVariantId = "a" | "b" | "c" | "d" | "e";

export type ProtoScenarioId =
  | "otp2"
  | "morning"
  | "all-up"
  | "drop-expired"
  | "error-pw"
  | "gcloud-code"
  | "desk-down";

export type LevelKey = "level1" | "level2" | "gcloud";

export interface LogLine {
  id: number;
  at: number;
  level: "info" | "warn" | "error";
  source: "strongSwan" | "openconnect" | "gcloud";
  text: string;
}

export interface ProtoPacState {
  state: "pending" | "ok" | "error";
  at: number | null;
  errorText: string | null;
}

export interface ProtoLevelDetail {
  state: "down" | "connecting" | "up" | "expired";
  since: number | null;
  address?: string | null;
  account?: string | null;
  /** True when the level went down unexpectedly (drop) rather than user disconnect. */
  dropped?: boolean;
  errorText?: string | null;
}

export interface ProtoStep {
  name: "psk" | "otp1" | "level2" | "gcloud";
  url?: string;
  passwordNeeded?: boolean;
}

export interface ConnectionProtoState {
  container: "up" | "down";
  deskStartedAt: number | null;
  levels: Record<LevelKey, ProtoLevelDetail>;
  step: ProtoStep | null;
  errorText: string | null;
  pac: ProtoPacState;
  savedPsk: boolean;
  savedPassword2: boolean;
  logs: LogLine[];
  logOpen: boolean;
  busy: boolean;
}

export interface ConnectionProtoController {
  variant: ProtoVariantId;
  setVariant: (v: ProtoVariantId) => void;
  scenario: ProtoScenarioId;
  setScenario: (s: ProtoScenarioId) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  state: ConnectionProtoState;
  now: number;
  /** Live snapshot shaped for the real Sidebar Status card. */
  connectionSnapshot: ConnectionSnapshot | null;
  setLogOpen: (open: boolean) => void;
  startConnect: (target?: LevelKey) => void;
  submitPsk: (psk: string) => void;
  submitOtp1: (otp: string) => void;
  submitLevel2: (otp: string, password?: string) => void;
  submitGcloud: (code: string) => void;
  skipGcloud: () => void;
  cancelStep: () => void;
  clearLogs: () => void;
  disconnectStep: (level: LevelKey) => void;
  disconnectAll: () => void;
}
