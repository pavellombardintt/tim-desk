import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import styles from "./shared.module.css";
import type {
  AuthType,
  BodyMode,
  CallDefinition,
  CallResultEntry,
  CollectionDoc,
  HttpMethod,
  KvRow,
  LoginSequence,
  TimEnvironment,
  TreeNode,
} from "./types";
import {
  formatHhMmSs,
  listAllCalls,
  type CallsPrototypeController,
  type LoginSessionView,
} from "./useCallsPrototype";

export const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

const BODY_MODES: Array<[BodyMode, string]> = [
  ["none", "Nessuno"],
  ["json", "JSON"],
  ["raw", "Testo"],
  ["urlencoded", "Form urlencoded"],
  ["formdata", "Form-data"],
];

const AUTH_TYPES: Array<[AuthType, string]> = [
  ["inherit", "Eredita dalla cartella"],
  ["noauth", "Nessuna"],
  ["bearer", "Bearer token"],
];

export function MethodBadge({ method }: { method: HttpMethod }) {
  return <span className={`${styles.method} ${styles[`m${method}`]}`}>{method}</span>;
}

export function EnvBadge({ env }: { env: TimEnvironment }) {
  if (env === "produzione") {
    return (
      <span className={`${styles.envPill} ${styles.envProduzione}`}>
        <AlertTriangle size={13} aria-hidden="true" />
        produzione
      </span>
    );
  }
  if (env === "collaudo") {
    return (
      <span className={`${styles.envPill} ${styles.envCollaudo}`}>
        <CheckCircle2 size={13} aria-hidden="true" />
        collaudo
      </span>
    );
  }
  return (
    <span className={`${styles.envPill} ${styles.envUnknown}`}>
      <CircleDashed size={13} aria-hidden="true" />
      nessun ambiente · senza segreti
    </span>
  );
}

export function HttpStatusBadge({ status, reason }: { status: number | null; reason?: string }) {
  if (status === null) {
    return (
      <span className={`${styles.statusPill} ${styles.stBad}`}>
        <AlertTriangle size={13} aria-hidden="true" />
        errore
      </span>
    );
  }
  const cls = status < 300 ? styles.stGood : status < 500 ? styles.stWarn : styles.stBad;
  const Icon = status < 300 ? CheckCircle2 : status < 500 ? Clock : AlertTriangle;
  return (
    <span className={`${styles.statusPill} ${cls}`}>
      <Icon size={13} aria-hidden="true" />
      {status}
      {reason ? ` ${reason}` : ""}
    </span>
  );
}

export function LoginStatusIcon({ status, size = 15 }: { status: LoginSessionView["status"]; size?: number }) {
  switch (status) {
    case "valid":
      return <CheckCircle2 size={size} className={styles.loginValid} aria-hidden="true" />;
    case "expiring":
      return <Clock size={size} className={styles.loginWarn} aria-hidden="true" />;
    case "expired":
      return <AlertTriangle size={size} className={styles.loginBad} aria-hidden="true" />;
    case "unknown":
      return <Clock size={size} className={styles.loginMuted} aria-hidden="true" />;
    case "superseded":
      return <RefreshCw size={size} className={styles.loginMuted} aria-hidden="true" />;
    case "missing":
      return <CircleDashed size={size} className={styles.loginMuted} aria-hidden="true" />;
  }
}

/* Lightweight WCAG AA JSON + {{variable}} highlighter */
function highlightJson(text: string): ReactNode[] {
  const tokenRe =
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\{\{[^{}]+\}\})/g;
  const parts: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const m of text.matchAll(tokenRe)) {
    const start = m.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    const tok = m[0];
    let cls = "";
    if (tok.startsWith("{{")) {
      cls = styles.tokVar;
    } else if (tok.startsWith('"')) {
      cls = m[2] ? styles.tokKey : styles.tokStr;
    } else if (tok === "true" || tok === "false" || tok === "null") {
      cls = styles.tokBool;
    } else {
      cls = styles.tokNum;
    }
    if (cls === styles.tokStr && tok.includes("{{")) {
      const inner = tok.split(/(\{\{[^{}]+\}\})/g).map((seg, i) =>
        seg.startsWith("{{") ? (
          <span key={i} className={styles.tokVar}>
            {seg}
          </span>
        ) : (
          seg
        ),
      );
      parts.push(
        <span key={idx++} className={cls}>
          {inner}
        </span>,
      );
    } else {
      parts.push(
        <span key={idx++} className={cls}>
          {tok}
        </span>,
      );
    }
    last = start + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function JsonCodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const highlighted = useMemo(() => highlightJson(code), [code]);

  const copy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className={styles.codeFrame}>
      <div className={styles.codeBar}>
        <span>{label ?? "JSON"}</span>
        <button type="button" className={`${styles.smallBtn} ${styles.smallBtnQuiet}`} onClick={copy}>
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          {copied ? "Copiato" : "Copia"}
        </button>
      </div>
      <pre className={styles.codePre}>{highlighted}</pre>
    </div>
  );
}

/* Searchable Collection Tree */
export function CollectionTree({
  collections,
  selectedCollectionId,
  selectedPath,
  dirty,
  onSelect,
}: {
  collections: CollectionDoc[];
  selectedCollectionId: string | null;
  selectedPath: string | null;
  dirty: boolean;
  onSelect: (collectionId: string, path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [closedMap, setClosedMap] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();

  const toggle = (key: string) => setClosedMap((prev) => ({ ...prev, [key]: !prev[key] }));

  const filterNodes = (nodes: TreeNode[]): TreeNode[] => {
    if (!q) return nodes;
    const out: TreeNode[] = [];
    for (const n of nodes) {
      if (n.kind === "call") {
        if (n.name.toLowerCase().includes(q) || n.method.toLowerCase().includes(q) || n.call.url.toLowerCase().includes(q)) {
          out.push(n);
        }
      } else {
        const kids = filterNodes(n.items);
        if (kids.length || n.name.toLowerCase().includes(q)) {
          out.push({ ...n, items: kids.length ? kids : n.items });
        }
      }
    }
    return out;
  };

  const renderNodes = (colId: string, nodes: TreeNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      const pad = { paddingLeft: `${8 + depth * 14}px` };
      if (node.kind === "folder") {
        const key = `${colId}:${node.path}`;
        const open = q ? true : !closedMap[key];
        return (
          <div key={key}>
            <button
              type="button"
              className={styles.treeGroupBtn}
              style={pad}
              aria-expanded={open}
              onClick={() => toggle(key)}
            >
              {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
              {open ? <FolderOpen size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />}
              <span className={styles.treeCallName}>{node.name}</span>
            </button>
            {open ? renderNodes(colId, node.items, depth + 1) : null}
          </div>
        );
      }
      const isSelected = selectedCollectionId === colId && selectedPath === node.path;
      return (
        <button
          key={node.id}
          type="button"
          className={`${styles.treeCallBtn} ${isSelected ? styles.treeCallSelected : ""}`}
          style={pad}
          aria-current={isSelected ? "true" : undefined}
          title={node.name}
          onClick={() => onSelect(colId, node.path)}
        >
          <MethodBadge method={node.method} />
          <span className={styles.treeCallName}>{node.name}</span>
          {isSelected && dirty ? <span className={styles.dirtyDot} title="Modificata" aria-label="Modificata" /> : null}
        </button>
      );
    });

  return (
    <div className={styles.treeWrap}>
      <div className={styles.searchBox}>
        <Search size={14} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Filtra chiamate…"
          aria-label="Filtra chiamate nelle collection"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query ? (
          <button
            type="button"
            className={styles.searchClear}
            aria-label="Pulisci filtro"
            onClick={() => setQuery("")}
          >
            <X size={13} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className={styles.treeList} role="tree" aria-label="Collection Postman">
        {collections.map((col) => {
          const items = filterNodes(col.items);
          if (q && items.length === 0) return null;
          const open = q ? true : !closedMap[col.id];
          return (
            <div key={col.id}>
              <button
                type="button"
                className={styles.treeGroupBtn}
                title={col.file}
                aria-expanded={open}
                onClick={() => toggle(col.id)}
              >
                {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                <span className={styles.treeCallName}>{col.name}</span>
              </button>
              {open ? renderNodes(col.id, items, 1) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Editable key-value table */
function KvTable({
  rows,
  onChange,
  keyPlaceholder = "chiave",
  valPlaceholder = "valore",
}: {
  rows: KvRow[];
  onChange: (next: KvRow[]) => void;
  keyPlaceholder?: string;
  valPlaceholder?: string;
}) {
  const patch = (i: number, part: Partial<KvRow>) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, ...part } : r));
    onChange(next);
  };
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));
  const add = () => onChange([...rows, { key: "", value: "", enabled: true }]);

  return (
    <div>
      {rows.length > 0 ? (
        <table className={styles.kvTable}>
          <thead>
            <tr>
              <th className={styles.kvCheck}>
                <span className="sr-only">Attivo</span>
              </th>
              <th>Chiave</th>
              <th>Valore</th>
              <th className={styles.kvAct}>
                <span className="sr-only">Rimuovi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className={row.enabled ? undefined : styles.kvDisabled}>
                <td className={styles.kvCheck}>
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    aria-label={`Attiva ${row.key || `riga ${i + 1}`}`}
                    onChange={(e) => patch(i, { enabled: e.target.checked })}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className={styles.kvInput}
                    value={row.key}
                    placeholder={keyPlaceholder}
                    spellCheck={false}
                    onChange={(e) => patch(i, { key: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className={styles.kvInput}
                    value={row.value}
                    placeholder={valPlaceholder}
                    spellCheck={false}
                    onChange={(e) => patch(i, { value: e.target.value })}
                  />
                </td>
                <td className={styles.kvAct}>
                  <button
                    type="button"
                    className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                    aria-label={`Rimuovi ${row.key || `riga ${i + 1}`}`}
                    onClick={() => remove(i)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <button type="button" className={`${styles.smallBtn} ${styles.smallBtnQuiet}`} style={{ marginTop: 6 }} onClick={add}>
        <Plus size={14} aria-hidden="true" />
        Aggiungi
      </button>
    </div>
  );
}

/* Request editor sub-tabs (Params / Header / Body / Auth) */
export function CallRequestTabs({
  call,
  onUpdateCall,
  onUpdateQuery,
  onFormatJson,
}: {
  call: CallDefinition;
  onUpdateCall: (updater: (prev: CallDefinition) => CallDefinition) => void;
  onUpdateQuery: (next: KvRow[]) => void;
  onFormatJson: () => void;
}) {
  const [tab, setTab] = useState<"params" | "headers" | "body" | "auth">("body");
  const activeParamsCount = call.query.filter((q) => q.enabled).length + call.path_variables.length;
  const activeHeadersCount = call.headers.filter((h) => h.enabled).length;

  return (
    <div>
      <div className={styles.subTabs} role="tablist" aria-label="Parti della chiamata">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "params"}
          className={`${styles.subTab} ${tab === "params" ? styles.subTabActive : ""}`}
          onClick={() => setTab("params")}
        >
          Params
          {activeParamsCount > 0 ? <span className={styles.tabCount}>{activeParamsCount}</span> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "headers"}
          className={`${styles.subTab} ${tab === "headers" ? styles.subTabActive : ""}`}
          onClick={() => setTab("headers")}
        >
          Header
          {activeHeadersCount > 0 ? <span className={styles.tabCount}>{activeHeadersCount}</span> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "body"}
          className={`${styles.subTab} ${tab === "body" ? styles.subTabActive : ""}`}
          onClick={() => setTab("body")}
        >
          Body
          {call.body.mode !== "none" ? <span className={styles.tabCount}>{call.body.mode.toUpperCase()}</span> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "auth"}
          className={`${styles.subTab} ${tab === "auth" ? styles.subTabActive : ""}`}
          onClick={() => setTab("auth")}
        >
          Auth
        </button>
      </div>

      {tab === "params" ? (
        <div>
          <KvTable rows={call.query} onChange={onUpdateQuery} keyPlaceholder="parametro" valPlaceholder="valore" />
          {call.path_variables.length > 0 ? (
            <>
              <div className={styles.sectionMiniLabel}>Variabili di percorso</div>
              <table className={styles.kvTable}>
                <tbody>
                  {call.path_variables.map((pv, i) => (
                    <tr key={pv.key}>
                      <td style={{ width: "34%" }}>
                        <code className="mono">:{pv.key}</code>
                      </td>
                      <td>
                        <input
                          type="text"
                          className={styles.kvInput}
                          value={pv.value}
                          placeholder="valore"
                          spellCheck={false}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateCall((prev) => ({
                              ...prev,
                              path_variables: prev.path_variables.map((row, idx) =>
                                idx === i ? { ...row, value: val } : row,
                              ),
                            }));
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === "headers" ? (
        <KvTable
          rows={call.headers}
          onChange={(next) => onUpdateCall((prev) => ({ ...prev, headers: next }))}
          keyPlaceholder="Header"
          valPlaceholder="valore"
        />
      ) : null}

      {tab === "body" ? (
        <div>
          <div className={styles.bodyModeBar}>
            <div className={styles.radioGroup} role="radiogroup" aria-label="Tipo di body">
              {BODY_MODES.map(([mode, label]) => (
                <label key={mode} className={styles.radioLabel}>
                  <input
                    type="radio"
                    name="calls-body-mode"
                    checked={call.body.mode === mode}
                    onChange={() => onUpdateCall((prev) => ({ ...prev, body: { ...prev.body, mode } }))}
                  />
                  {label}
                </label>
              ))}
            </div>
            {call.body.mode === "json" ? (
              <button type="button" className={styles.smallBtn} onClick={onFormatJson}>
                <Sparkles size={13} aria-hidden="true" />
                Formatta
              </button>
            ) : null}
          </div>

          {call.body.mode === "json" || call.body.mode === "raw" ? (
            <textarea
              className={styles.textarea}
              rows={9}
              spellCheck={false}
              aria-label="Corpo della chiamata"
              value={call.body.raw}
              onChange={(e) => onUpdateCall((prev) => ({ ...prev, body: { ...prev.body, raw: e.target.value } }))}
            />
          ) : call.body.mode === "urlencoded" || call.body.mode === "formdata" ? (
            <KvTable
              rows={call.body.form}
              onChange={(next) => onUpdateCall((prev) => ({ ...prev, body: { ...prev.body, form: next } }))}
              keyPlaceholder="campo"
              valPlaceholder="valore"
            />
          ) : (
            <p className={styles.hint}>Questa chiamata parte senza body.</p>
          )}
        </div>
      ) : null}

      {tab === "auth" ? (
        <div>
          <div className={styles.authRow}>
            <select
              className={styles.select}
              style={{ maxWidth: 240 }}
              aria-label="Tipo di autenticazione"
              value={call.auth.type}
              onChange={(e) =>
                onUpdateCall((prev) => ({
                  ...prev,
                  auth: { ...prev.auth, type: e.target.value as AuthType },
                }))
              }
            >
              {AUTH_TYPES.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            {call.auth.type === "bearer" ? (
              <input
                type="text"
                className={`${styles.input} mono`}
                style={{ flex: 1, minWidth: 200 }}
                placeholder="es. {{Session Token}}"
                aria-label="Bearer token"
                spellCheck={false}
                value={call.auth.token}
                onChange={(e) =>
                  onUpdateCall((prev) => ({
                    ...prev,
                    auth: { ...prev.auth, token: e.target.value },
                  }))
                }
              />
            ) : null}
          </div>
          {call.auth.type === "inherit" ? (
            <p className={styles.hint}>Usa l&apos;autorizzazione della cartella o della collection.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* Response Inspector (Body, Header, Inviata, Console, Variabili + reveal secrets eye) */
export function ResponseInspector({
  entry,
  revealed,
  onToggleReveal,
  onOpenTransaction,
  extraActions,
}: {
  entry: CallResultEntry;
  revealed: boolean;
  onToggleReveal: () => void;
  onOpenTransaction?: (txId: string) => void;
  extraActions?: ReactNode;
}) {
  const [tab, setTab] = useState<"body" | "headers" | "sent" | "console" | "vars">("body");
  const r = entry.response;

  return (
    <div className={styles.respWrap}>
      <div className={styles.respMeta}>
        <HttpStatusBadge status={r?.status ?? null} reason={r?.reason} />
        <span className={styles.respMetric}>
          {entry.durationMs} ms{r ? ` · ${r.size} B` : ""}
        </span>
        <EnvBadge env={entry.destination} />
        {entry.transaction ? (
          <button
            type="button"
            className={styles.txLink}
            title="Apri come transaction in esame"
            onClick={() => onOpenTransaction?.(entry.transaction!)}
          >
            <Route size={13} aria-hidden="true" />
            {entry.transaction}
          </button>
        ) : null}
        <span className={styles.grow} />
        <span className={styles.respMetric}>
          {entry.postmanEnvironment || "senza variabili d'ambiente"} · {formatHhMmSs(entry.at)}
        </span>
        <button
          type="button"
          className={styles.smallBtn}
          aria-pressed={revealed}
          title={revealed ? "Nascondi i valori segreti" : "Mostra i valori segreti"}
          onClick={onToggleReveal}
        >
          {revealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          {revealed ? "Nascondi" : "Mostra segreti"}
        </button>
        {extraActions}
      </div>

      {entry.error ? (
        <div className={styles.errorBox} role="alert">
          <AlertTriangle size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{entry.error}</span>
        </div>
      ) : null}

      <div className={styles.subTabs} role="tablist" aria-label="Dettagli risposta">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "body"}
          className={`${styles.subTab} ${tab === "body" ? styles.subTabActive : ""}`}
          onClick={() => setTab("body")}
        >
          Body
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "headers"}
          className={`${styles.subTab} ${tab === "headers" ? styles.subTabActive : ""}`}
          onClick={() => setTab("headers")}
        >
          Header
          {r ? <span className={styles.tabCount}>{r.headers.length}</span> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sent"}
          className={`${styles.subTab} ${tab === "sent" ? styles.subTabActive : ""}`}
          onClick={() => setTab("sent")}
        >
          Inviata
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "console"}
          className={`${styles.subTab} ${tab === "console" ? styles.subTabActive : ""}`}
          onClick={() => setTab("console")}
        >
          Console
          {entry.console.length > 0 ? <span className={styles.tabCount}>{entry.console.length}</span> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "vars"}
          className={`${styles.subTab} ${tab === "vars" ? styles.subTabActive : ""}`}
          onClick={() => setTab("vars")}
        >
          Variabili
          {entry.changed.length + entry.filled.length > 0 ? (
            <span className={styles.tabCount}>{entry.changed.length + entry.filled.length}</span>
          ) : null}
        </button>
      </div>

      {tab === "body" ? (
        r ? (
          <JsonCodeBlock
            code={revealed && r.revealedBody ? r.revealedBody : r.body}
            label={revealed ? "Body JSON (valori in chiaro)" : "Body JSON (segreti mascherati)"}
          />
        ) : (
          <p className={styles.hint}>Nessuna risposta ricevuta.</p>
        )
      ) : null}

      {tab === "headers" ? (
        r && r.headers.length > 0 ? (
          <table className={styles.kvReadTable}>
            <tbody>
              {r.headers.map((h, i) => (
                <tr key={i}>
                  <td className={styles.kvReadKey}>{h.key}</td>
                  <td className={styles.kvReadVal}>{revealed && h.revealedValue ? h.revealedValue : h.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={styles.hint}>Nessun header di risposta.</p>
        )
      ) : null}

      {tab === "sent" ? (
        entry.sent ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="mono" style={{ fontSize: 12.5, wordBreak: "break-all" }}>
              <strong>{entry.sent.method}</strong> {entry.sent.url}
            </div>
            {entry.sent.headers.length > 0 ? (
              <table className={styles.kvReadTable}>
                <tbody>
                  {entry.sent.headers.map((h, i) => (
                    <tr key={i}>
                      <td className={styles.kvReadKey}>{h.key}</td>
                      <td className={styles.kvReadVal}>{revealed && h.revealedValue ? h.revealedValue : h.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {entry.sent.body ? <JsonCodeBlock code={entry.sent.body} label="Body inviato" /> : null}
          </div>
        ) : (
          <p className={styles.hint}>La chiamata non è partita.</p>
        )
      ) : null}

      {tab === "console" ? (
        entry.console.length > 0 ? (
          <pre className={styles.consolePre}>
            {entry.console.map((line, i) => (
              <div key={i} className={styles[`lvl_${line.level}`]}>
                {line.text}
              </div>
            ))}
          </pre>
        ) : (
          <p className={styles.hint}>Gli script non hanno scritto nulla.</p>
        )
      ) : null}

      {tab === "vars" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {entry.changed.length > 0 ? (
            <table className={styles.kvReadTable}>
              <tbody>
                {entry.changed.map((c, i) => (
                  <tr key={i}>
                    <td className={styles.kvReadKey}>{c.key}</td>
                    <td className={styles.kvReadVal}>
                      {revealed ? c.before || "—" : c.maskedBefore ?? (c.before || "—")}{" "}
                      <ArrowRight size={12} style={{ verticalAlign: "middle" }} aria-hidden="true" />{" "}
                      {revealed ? c.after : c.maskedAfter ?? c.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={styles.hint}>Gli script non hanno cambiato variabili d&apos;ambiente.</p>
          )}
          {entry.filled.length > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12.5 }}>
              <Lock size={13} className={styles.loginValid} aria-hidden="true" />
              <span>Dai segreti del Desk:</span>
              {entry.filled.map((f, i) => (
                <span key={i} className={styles.secretBadge}>
                  {f.variable} ← {f.secret}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* Current Values (Valori correnti) */
export function CurrentValuesPanel({ ctrl }: { ctrl: CallsPrototypeController }) {
  const ask = useConfirmDialog();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  if (!ctrl.selectedEnv) {
    return <p className={styles.hint}>Scegli le variabili d&apos;ambiente per vedere i valori correnti.</p>;
  }

  const handleReset = async () => {
    const ok = await ask({
      title: `Azzerare i valori correnti di ${ctrl.selectedEnv!.name}?`,
      body: "Restano i valori iniziali del file; i token scritti dagli script vanno rifatti con i login.",
      confirmLabel: "Azzera",
      danger: true,
    });
    if (ok) ctrl.resetEnvCurrentVars();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong>{ctrl.selectedEnv.name}</strong>
        <EnvBadge env={ctrl.selectedEnv.targetEnvironment} />
        <span className={styles.grow} />
        <button type="button" className={styles.smallBtn} aria-pressed={ctrl.varsRevealed} onClick={ctrl.toggleVarsReveal}>
          {ctrl.varsRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          {ctrl.varsRevealed ? "Nascondi segreti" : "Mostra segreti"}
        </button>
        <button type="button" className={`${styles.smallBtn} ${styles.smallBtnDanger}`} onClick={() => void handleReset()}>
          Azzera i valori correnti
        </button>
      </div>
      <p className={styles.hint} style={{ marginTop: 0 }}>
        I valori correnti restano nel Desk, mai nei file. Un segreto del Desk con lo stesso nome ha precedenza all&apos;invio.
      </p>
      <table className={styles.varsTable}>
        <thead>
          <tr>
            <th>Variabile</th>
            <th>Valore iniziale (file)</th>
            <th>Valore corrente (Desk)</th>
            <th style={{ width: 120 }} />
          </tr>
        </thead>
        <tbody>
          {ctrl.selectedEnv.variables.map((v) => {
            const hide = !ctrl.varsRevealed && v.secret;
            const initialShown = v.initial ? (hide ? "***" : v.initial) : "—";
            const currentShown = v.current !== null ? (hide && v.current ? "***" : v.current) : null;
            const isEditing = editingKey === v.key;
            return (
              <tr key={v.key}>
                <td>
                  <div className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                    {v.key}
                  </div>
                  {v.deskSecret ? (
                    <span className={styles.secretBadge}>
                      <Lock size={11} aria-hidden="true" />
                      dal segreto {v.deskSecret}
                    </span>
                  ) : null}
                </td>
                <td>
                  <span className={styles.valCode}>{initialShown}</span>
                </td>
                <td>
                  {isEditing ? (
                    <input
                      type="text"
                      className={styles.kvInput}
                      value={editVal}
                      autoFocus
                      spellCheck={false}
                      onChange={(e) => setEditVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          ctrl.setVarCurrent(v.key, editVal);
                          setEditingKey(null);
                        } else if (e.key === "Escape") {
                          setEditingKey(null);
                        }
                      }}
                    />
                  ) : currentShown !== null ? (
                    <span className={styles.valCode}>{currentShown}</span>
                  ) : (
                    <span style={{ color: "var(--muted)" }}>—</span>
                  )}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {isEditing ? (
                    <span style={{ display: "inline-flex", gap: 4 }}>
                      <button
                        type="button"
                        className={`${styles.smallBtn} ${styles.smallBtnPrimary}`}
                        onClick={() => {
                          ctrl.setVarCurrent(v.key, editVal);
                          setEditingKey(null);
                        }}
                      >
                        Salva
                      </button>
                      <button
                        type="button"
                        className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                        onClick={() => setEditingKey(null)}
                      >
                        Annulla
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                      onClick={() => {
                        setEditingKey(v.key);
                        setEditVal(hide ? "" : v.current ?? v.initial ?? "");
                      }}
                    >
                      Cambia
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* Login Sequences Configuration Panel */
export function LoginSequencesPanel({ ctrl }: { ctrl: CallsPrototypeController }) {
  const allCalls = useMemo(() => listAllCalls(ctrl.collections), [ctrl.collections]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [sessionVariable, setSessionVariable] = useState("");
  const [durationMin, setDurationMin] = useState("");
  const [selectedCallKey, setSelectedCallKey] = useState(() =>
    allCalls[0] ? `${allCalls[0].collectionId}::${allCalls[0].path}` : "",
  );

  const handleAdd = () => {
    if (!name.trim() || !sessionVariable.trim() || !selectedCallKey) return;
    const [collectionId, callPath] = selectedCallKey.split("::");
    const picked = allCalls.find((c) => c.collectionId === collectionId && c.path === callPath);
    const parsedMin = Number(durationMin);
    const seq: LoginSequence = {
      id: `seq-${Date.now()}`,
      name: name.trim(),
      collectionId,
      callPaths: [callPath],
      callLabels: [picked?.name ?? callPath],
      sessionVariable: sessionVariable.trim(),
      durationSeconds: Number.isFinite(parsedMin) && parsedMin > 0 ? Math.round(parsedMin * 60) : null,
    };
    ctrl.saveLoginSequence(seq);
    setName("");
    setSessionVariable("");
    setDurationMin("");
    setAdding(false);
  };

  return (
    <div className={styles.seqList}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <p className={styles.hint} style={{ margin: 0, flex: 1 }}>
          Salvate nella configurazione condivisa. Due sequenze che scrivono la stessa variabile si escludono a vicenda; nessun rinnovo automatico.
        </p>
        <button type="button" className={`${styles.smallBtn} ${styles.smallBtnPrimary}`} onClick={() => setAdding((v) => !v)}>
          <Plus size={14} aria-hidden="true" />
          Nuova sequenza di login
        </button>
      </div>

      {adding ? (
        <div className={styles.seqForm}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Nome sequenza</span>
            <input
              type="text"
              className={styles.input}
              placeholder="es. Login Billing"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Variabile di sessione</span>
            <input
              type="text"
              className={`${styles.input} mono`}
              placeholder="es. Session Token"
              value={sessionVariable}
              onChange={(e) => setSessionVariable(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Chiamata della collection (in ordine)</span>
            <select
              className={styles.select}
              value={selectedCallKey}
              onChange={(e) => setSelectedCallKey(e.target.value)}
            >
              {allCalls.map((c) => (
                <option key={`${c.collectionId}::${c.path}`} value={`${c.collectionId}::${c.path}`}>
                  {c.collectionName} › [{c.method}] {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Durata opzionale (minuti)</span>
            <input
              type="number"
              min={1}
              className={styles.input}
              placeholder="vuoto = expires_in o JWT exp"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
            />
          </label>
          <div className={styles.fieldFull} style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className={styles.smallBtn} onClick={() => setAdding(false)}>
              Annulla
            </button>
            <button type="button" className={`${styles.smallBtn} ${styles.smallBtnPrimary}`} onClick={handleAdd}>
              Salva sequenza
            </button>
          </div>
        </div>
      ) : null}

      {ctrl.sequences.map((seq) => {
        const peers = ctrl.sequences.filter((o) => o.id !== seq.id && o.sessionVariable === seq.sessionVariable);
        return (
          <div key={seq.id} className={styles.seqCard}>
            <div className={styles.seqHeader}>
              <KeyRound size={15} aria-hidden="true" />
              <strong>{seq.name}</strong>
              <code className="mono" style={{ fontSize: 12, color: "var(--accent-text)" }}>
                {seq.sessionVariable}
              </code>
              {peers.length > 0 ? (
                <span className={styles.conflictChip}>
                  <ShieldAlert size={12} aria-hidden="true" />
                  esclude {peers.map((p) => p.name).join(", ")}
                </span>
              ) : null}
              <span className={styles.grow} />
              <button
                type="button"
                className={styles.smallBtn}
                disabled={!ctrl.selectedEnvName || ctrl.runningLoginId === seq.id}
                onClick={() => ctrl.runLoginSequence(seq.id)}
              >
                <RefreshCw size={13} className={ctrl.runningLoginId === seq.id ? "spin" : undefined} aria-hidden="true" />
                Rifai login
              </button>
              <button
                type="button"
                className={`${styles.smallBtn} ${styles.smallBtnQuiet} ${styles.smallBtnDanger}`}
                aria-label={`Elimina ${seq.name}`}
                onClick={() => ctrl.deleteLoginSequence(seq.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.seqMeta}>
              <span>Chiamate: {seq.callLabels.join(" → ")}</span>
              <span>·</span>
              <span>
                Scadenza:{" "}
                {seq.durationSeconds !== null
                  ? `${Math.round(seq.durationSeconds / 60)} min (configurata)`
                  : "da expires_in, JWT exp o ora del login"}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* Expired Login Dialog triggered by Invia (#16 acceptance criteria) */
export function ExpiredLoginDialog({ ctrl }: { ctrl: CallsPrototypeController }) {
  const prompt = ctrl.expiredPrompt;
  return (
    <Dialog.Root open={prompt !== null} onOpenChange={(open) => !open && ctrl.dismissExpiredPrompt()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay}>
          <Dialog.Content className={styles.dialogContent}>
            <div className={styles.dialogTitleRow}>
              <AlertTriangle size={20} className={styles.loginBad} aria-hidden="true" />
              <Dialog.Title className={styles.dialogTitle}>Login scaduto</Dialog.Title>
            </div>
            <Dialog.Description className={styles.dialogBody}>
              {prompt ? (
                <>
                  La sessione <strong>{prompt.sessionView.summaryLine}</strong> è scaduta (variabile{" "}
                  <code className="mono">{prompt.sessionView.sequence.sessionVariable}</code>). Vuoi rifare il login
                  prima di inviare la chiamata?
                </>
              ) : null}
            </Dialog.Description>
            <div className={styles.dialogActions}>
              <button type="button" className="btn quiet" onClick={ctrl.dismissExpiredPrompt}>
                Annulla
              </button>
              <button type="button" className="btn" onClick={() => ctrl.sendNow("send_anyway")}>
                Invia comunque
              </button>
              <button type="button" className="btn primary" onClick={() => ctrl.sendNow("relogin_and_send")}>
                <RefreshCw size={15} aria-hidden="true" />
                Rifai il login e invia
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* Empty Collections State */
export function EmptyCollectionsState({ onImport }: { onImport: () => void }) {
  return (
    <div className={styles.emptyBox}>
      <FolderOpen size={30} style={{ color: "var(--muted)" }} aria-hidden="true" />
      <h2 className={styles.emptyTitle}>Nessuna collection disponibile</h2>
      <p className={styles.emptyText}>
        Imposta le <strong>Cartelle Postman</strong> in Configurazione per leggere le collection dal disco, oppure
        importa file Postman v2.1 direttamente nel Desk.
      </p>
      <div className={styles.emptyActions}>
        <a href="#/configuration" className="btn">
          Apri Configurazione
        </a>
        <button type="button" className="btn primary" onClick={onImport}>
          <Upload size={15} aria-hidden="true" />
          Importa…
        </button>
      </div>
    </div>
  );
}

export function FeedbackBanner({
  banner,
  onClose,
}: {
  banner: { kind: "ok" | "err"; text: string } | null;
  onClose: () => void;
}) {
  if (!banner) return null;
  return (
    <div className={`${styles.banner} ${banner.kind === "ok" ? styles.bannerOk : styles.bannerErr}`} role="status">
      <span>{banner.text}</span>
      <button type="button" className={`${styles.smallBtn} ${styles.smallBtnQuiet}`} aria-label="Chiudi avviso" onClick={onClose}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
