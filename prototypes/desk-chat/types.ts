import type { ConfirmationItem, EnvironmentName, Theme } from "../../web/src/state/types";

export type VariantKey = "a" | "b" | "c" | "d";
export type SurfaceMode = "section" | "right" | "bottom" | "closed";
export type ScenarioId =
  | "diagnosi-completa"
  | "versione-mancante-e-tag"
  | "attesa-conferma-e-stream"
  | "nuova-chat-e-cambio-tx"
  | "copilot-scollegato"
  | "repo-non-trovato";

export interface ChatModel {
  id: string;
  label: string;
  note: string;
}

export interface LinkedTransaction {
  id: string;
  environment: EnvironmentName;
  bff: string | null;
  deployedVersion: string | null;
  tagRewrittenWarning?: string;
  recordCount: number;
  firstBadSummary: string;
  atLabel: string;
  proxy?: string;
}

export interface ToolStep {
  id: string;
  tool: "kibana" | "gitlab" | "kubernetes" | "http" | "page";
  label: string;
  detail: string;
  durationMs?: number;
  status: "done" | "running" | "waiting_confirmation" | "warning";
  evidenceId?: string;
  confirmationId?: number;
}

export interface EvidenceItem {
  id: string;
  kind: "kibana" | "gitlab" | "kubernetes";
  title: string;
  subtitle: string;
  versionTag?: string;
  snippet: string;
  messageId: string;
}

export interface VersionChoicePrompt {
  bff: string;
  environment: EnvironmentName;
  proposedVersion: string;
  proposedSeenLabel: string;
  resolvedChoice?: string;
}

export interface CodeExcerpt {
  file: string;
  line: number;
  tag: string;
  code: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  time: string;
  text: string;
  summary?: string;
  bullets?: string[];
  codeBlock?: CodeExcerpt;
  warning?: string;
  steps?: ToolStep[];
  versionPrompt?: VersionChoicePrompt;
  pageUpdateNote?: string;
  streaming?: boolean;
}

export interface HandOverReport {
  goal: string;
  facts: Array<{ label: string; value: string; mono?: boolean }>;
  findings: Array<{ claim: string; evidence: string }>;
  hypotheses: Array<{ text: string; check: string }>;
  openQuestions: string[];
  firstStep: string;
  reportPath: string;
  transcriptPath: string;
  localRepoFound: boolean;
  localRepoName?: string;
  localRepoPath?: string;
  localGitDescribe?: string;
  cliForkAvailable: boolean;
  cliCommand?: string;
}

export interface SavedChat {
  id: string;
  title: string;
  updatedLabel: string;
  group: "today" | "week";
  expiresInDays: number;
  archived?: boolean;
  transaction: LinkedTransaction | null;
  messages: ChatMessage[];
  evidence: EvidenceItem[];
  handOver: HandOverReport | null;
  pageTransactionMismatch?: LinkedTransaction | null;
}

export interface PrototypeActions {
  onSelectChat: (chatId: string) => void;
  onNewChat: (withPageTransaction: boolean) => void;
  onRenameChat: (chatId: string, title: string) => void;
  onArchiveChat: (chatId: string) => void;
  onRestoreChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onSelectModel: (modelId: string) => void;
  onSetDefaultModel: (modelId: string) => void;
  onResolveVersionChoice: (messageId: string, choice: string) => void;
  onDetachTransaction: () => void;
  onAttachPageTransaction: () => void;
  onDismissMismatch: () => void;
  onSimulateTxChange: () => void;
  onOpenConfirmations: () => void;
  onOpenTransactionSection: () => void;
  onLaunchHandOverVsCode: () => void;
  onCopyHandOverCli: () => void;
  onCopyText: (text: string, label: string) => void;
  onConnectCopilotDone: () => void;
}

export interface VariantProps {
  surface: SurfaceMode;
  dockPosition: "right" | "bottom";
  chats: SavedChat[];
  activeChat: SavedChat;
  pageTransaction: LinkedTransaction | null;
  models: ChatModel[];
  activeModelId: string;
  defaultModelId: string;
  copilotConnected: boolean;
  isStreaming: boolean;
  pendingConfirmations: ConfirmationItem[];
  actions: PrototypeActions;
  // Shell controls for section vs panel
  onExpandSection: () => void;
  onOpenInPanel: () => void;
  onToggleDockPosition: () => void;
  onClosePanel: () => void;
  // Unified top-bar controls when in full section
  locale: "it" | "en";
  onLocaleChange: (loc: "it" | "en") => void;
  theme: Theme;
}
