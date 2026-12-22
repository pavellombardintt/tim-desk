export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export type BodyMode = "none" | "json" | "raw" | "urlencoded" | "formdata";

export type AuthType = "inherit" | "noauth" | "bearer";

export type TimEnvironment = "collaudo" | "produzione" | null;

export interface KvRow {
  key: string;
  value: string;
  enabled: boolean;
  type?: "text" | "file";
  src?: string;
}

export interface PathVarRow {
  key: string;
  value: string;
}

export interface CallBody {
  mode: BodyMode;
  raw: string;
  form: KvRow[];
}

export interface CallAuth {
  type: AuthType;
  token: string;
}

export interface CallDefinition {
  method: HttpMethod;
  url: string;
  query: KvRow[];
  path_variables: PathVarRow[];
  headers: KvRow[];
  body: CallBody;
  auth: CallAuth;
}

export interface TreeCallNode {
  kind: "call";
  id: string;
  path: string;
  name: string;
  method: HttpMethod;
  /** Which session variable (if any) this call relies on, e.g. "Session Token" or "dcc_access_token". */
  usesSessionVar?: string;
  call: CallDefinition;
}

export interface TreeFolderNode {
  kind: "folder";
  path: string;
  name: string;
  items: TreeNode[];
}

export type TreeNode = TreeCallNode | TreeFolderNode;

export interface CollectionDoc {
  id: string;
  name: string;
  file: string;
  items: TreeNode[];
}

export interface EnvVariableRow {
  key: string;
  initial: string | null;
  current: string | null;
  secret: boolean;
  deskSecret: string | null;
}

export interface PostmanEnvDoc {
  name: string;
  file: string;
  targetEnvironment: TimEnvironment;
  variables: EnvVariableRow[];
}

export type ExpirySource = "duration" | "expires_in" | "jwt_exp" | "unknown";

export interface LoginSequence {
  id: string;
  name: string;
  collectionId: string;
  callPaths: string[];
  callLabels: string[];
  sessionVariable: string;
  /** Optional explicit duration in seconds; null means infer from expires_in / JWT exp / unknown. */
  durationSeconds: number | null;
}

export interface LoginSession {
  sequenceId: string;
  postmanEnvironment: string;
  /** Unix epoch seconds when the login ran, or null if never run yet. */
  loggedInAt: number | null;
  /** Unix epoch seconds when it expires, or null when unknown (shows "login alle HH:MM"). */
  expiresAt: number | null;
  expirySource: ExpirySource;
  /** Set when another sequence writing the same sessionVariable ran more recently. */
  supersededBy?: string | null;
}

export interface ResponseHeader {
  key: string;
  value: string;
  sensitive?: boolean;
  revealedValue?: string;
}

export interface ConsoleLine {
  level: "log" | "info" | "warn" | "error";
  text: string;
}

export interface ChangedVar {
  key: string;
  before: string | null;
  after: string;
  maskedBefore?: string | null;
  maskedAfter?: string;
}

export interface FilledSecret {
  variable: string;
  secret: string;
}

export interface CallResultEntry {
  id: number;
  at: number;
  collection: { id: string; name: string };
  item: { path: string; name: string };
  postmanEnvironment: string | null;
  destination: TimEnvironment;
  call: CallDefinition;
  sent: {
    method: HttpMethod;
    url: string;
    headers: ResponseHeader[];
    body: string;
  } | null;
  response: {
    status: number;
    reason: string;
    headers: ResponseHeader[];
    body: string;
    revealedBody?: string;
    size: number;
    cut?: boolean;
  } | null;
  durationMs: number;
  console: ConsoleLine[];
  changed: ChangedVar[];
  filled: FilledSecret[];
  transaction: string | null;
  error: string | null;
}

export type PrototypeVariant = "a" | "b" | "c" | "d" | "e";
export type PrototypeScenario = "normal" | "produzione" | "expired" | "empty";

export interface SelectedCallRef {
  collectionId: string;
  path: string;
  name: string;
}

export interface OpenCallTab {
  id: string;
  ref: SelectedCallRef;
  draftCall: CallDefinition;
  savedSnapshot: string | null;
  activeResult: CallResultEntry | null;
  resultRevealed: boolean;
  /** Optional subtitle when opened from a historical send. */
  fromHistoryAt?: number;
}
