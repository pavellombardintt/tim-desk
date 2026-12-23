/**
 * Throwaway UI prototype types for the Transaction section (#34).
 * Mirrors tim_desk/transaction_path.py and tim_desk/under_review.py.
 */

export type EnvironmentName = "collaudo" | "produzione";

export type TimeWindowName = "around" | "24h" | "7d" | "30d";

export type ExchangeKind = "gateway" | "bff" | "provider";

export type VariantId = "a" | "b" | "c" | "d";

export type ScenarioId =
  | "wonderful-login"
  | "wonderful-sim"
  | "retry-200"
  | "prod-multi-bff"
  | "parallelo"
  | "catena-lunga"
  | "gateway-refusal"
  | "in-arrivo"
  | "vuota-e-errori"
  | "tanti-record";

export type EmptySubState = "no-tx" | "no-records" | "level-down" | "kibana-401";

export interface TransactionRow {
  at: number; // epoch seconds (float with ms)
  who: string;
  what: string;
  attempt: number | null;
  status: number | null;
  error_code: string | null;
  elapsed: number | null; // ms
  level: string | null;
  records: string[];
  bad: boolean;
  logTypes?: string[];
  deployedVersion?: string;
}

export interface TransactionExchange {
  kind: ExchangeKind;
  name: string;
  deployedVersion?: string;
  rows: TransactionRow[];
}

export interface TransactionPathData {
  environment: EnvironmentName;
  id: string;
  window: { name: TimeWindowName; from: number; to: number };
  total: number;
  cut: boolean;
  exchanges: TransactionExchange[];
  first_bad: string | null;
  messages: { kind: "gateway_refused" | "bff_missing"; text: string }[];
  missing: string[];
  wider: TimeWindowName | null;
}

export interface TransactionRecordFields {
  key: string;
  logType: string;
  at: number;
  fields: Record<string, string | number | boolean | null>;
}

export interface TransactionRecordBodies {
  key: string;
  headers_req: Record<string, string> | null;
  body_req: string | null;
  headers_res: Record<string, string> | null;
  body_res: string | null;
}

export interface FindCandidate {
  id: string;
  at: number;
  environment: EnvironmentName;
  proxy: string;
  method: string;
  url: string;
  status: number | null;
  error_code: string | null;
  scenarioId: ScenarioId;
}

export interface LinkedCall {
  id: string;
  at: number;
  method: string;
  path: string;
  status: number | null;
  postmanEnv: string;
}

export interface TransactionPrototypeState {
  environment: EnvironmentName;
  window: TimeWindowName;
  typedId: string;
  activeId: string | null;
  activeAt: number | null;
  data: TransactionPathData | null;
  error: { kind: "level_down" | "kibana_401" | "generic"; text: string; actionLabel?: string; actionHref?: string } | null;
  busy: boolean;
  incoming: boolean;
  incomingSecondsLeft: number;
  linkedCalls: LinkedCall[];
  copiedSummary: boolean;
  copiedId: boolean;
  scenario: ScenarioId;
  emptySubState: EmptySubState;
}

export interface TransactionActions {
  onTypedIdChange: (value: string) => void;
  onExamine: (id: string, env?: EnvironmentName, at?: number | null) => void;
  onEnvironmentChange: (env: EnvironmentName) => void;
  onWindowChange: (win: TimeWindowName) => void;
  onRefresh: () => void;
  onCopySummary: () => void;
  onCopyId: () => void;
  onPickCandidate: (candidate: FindCandidate) => void;
  onSimulateLogsArrived: () => void;
  onEmptySubStateChange: (sub: EmptySubState) => void;
  onOpenChat: () => void;
  onOpenConfirmations: () => void;
  onNotify: (msg: string) => void;
}
