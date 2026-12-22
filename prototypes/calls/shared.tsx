import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDashed,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  KeyRound,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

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
  PostmanEnvDoc,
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
  dirtyKeys,
  onSelect,
}: {
  collections: CollectionDoc[];
  selectedCollectionId: string | null;
  selectedPath: string | null;
  dirty: boolean;
  dirtyKeys?: Set<string>;
  onSelect: (collectionId: string, path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [closedMap, setClosedMap] = useState<Record<string, boolean>>({});
  const [filterClosedMap, setFilterClosedMap] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();

  const onQueryChange = (next: string) => {
    setQuery(next);
    setFilterClosedMap({});
  };

  const activeClosed = q ? filterClosedMap : closedMap;
  const setActiveClosed = q ? setFilterClosedMap : setClosedMap;

  const toggle = (key: string) => setActiveClosed((prev) => ({ ...prev, [key]: !prev[key] }));

  const allFolderKeys = useMemo(() => {
    const keys: string[] = [];
    const walk = (colId: string, nodes: TreeNode[]) => {
      for (const n of nodes) {
        if (n.kind === "folder") {
          keys.push(`${colId}:${n.path}`);
          walk(colId, n.items);
        }
      }
    };
    for (const c of collections) {
      keys.push(c.id);
      walk(c.id, c.items);
    }
    return keys;
  }, [collections]);

  const expandAll = () => setActiveClosed({});
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const k of allFolderKeys) next[k] = true;
    setActiveClosed(next);
  };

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

  const renderNodes = (colId: string, nodes: TreeNode[]): ReactNode =>
    nodes.map((node) => {
      if (node.kind === "folder") {
        const key = `${colId}:${node.path}`;
        const open = !activeClosed[key];
        return (
          <div key={key} className={styles.treeBranch}>
            <button
              type="button"
              className={styles.treeGroupBtn}
              aria-expanded={open}
              onClick={() => toggle(key)}
            >
              {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
              {open ? <FolderOpen size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />}
              <span className={styles.treeCallName}>{node.name}</span>
            </button>
            {open ? <div className={styles.treeChildren}>{renderNodes(colId, node.items)}</div> : null}
          </div>
        );
      }
      const isSelected = selectedCollectionId === colId && selectedPath === node.path;
      const isNodeDirty = dirtyKeys ? dirtyKeys.has(`${colId}:${node.path}`) : isSelected && dirty;
      return (
        <button
          key={node.id}
          type="button"
          className={`${styles.treeCallBtn} ${isSelected ? styles.treeCallSelected : ""}`}
          aria-current={isSelected ? "true" : undefined}
          title={node.name}
          onClick={() => onSelect(colId, node.path)}
        >
          <MethodBadge method={node.method} />
          <span className={styles.treeCallName}>{node.name}</span>
          {isNodeDirty ? <span className={styles.dirtyDot} title="Modificata" aria-label="Modificata" /> : null}
        </button>
      );
    });

  return (
    <div className={styles.treeWrap}>
      <div className={styles.treeTools}>
        <div className={styles.searchBox}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Filtra chiamate…"
            aria-label="Filtra chiamate nelle collection"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
          />
          {query ? (
            <button
              type="button"
              className={styles.searchClear}
              aria-label="Pulisci filtro"
              onClick={() => onQueryChange("")}
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          className={styles.treeIconAct}
          title="Espandi tutto"
          aria-label="Espandi tutte le cartelle"
          onClick={expandAll}
        >
          <ChevronsUpDown size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.treeIconAct}
          title="Comprimi tutto"
          aria-label="Comprimi tutte le cartelle"
          onClick={collapseAll}
        >
          <ChevronsDownUp size={14} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.treeList} role="tree" aria-label="Collection Postman">
        {collections.map((col) => {
          const items = filterNodes(col.items);
          if (q && items.length === 0) return null;
          const open = !activeClosed[col.id];
          return (
            <div key={col.id} className={styles.treeBranch}>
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
              {open ? <div className={styles.treeChildren}>{renderNodes(col.id, items)}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type VarTone = "file" | "current" | "empty" | "path";

export interface ResolvedVarInfo {
  name: string;
  kind: "env" | "path";
  found: boolean;
  tone: VarTone;
  value: string;
  editableValue: string;
  editable: boolean;
  secret?: boolean;
  sourceLabel: string;
}

export interface VarLookup {
  envVars: Map<string, ResolvedVarInfo>;
  pathVars: Map<string, ResolvedVarInfo>;
  hasActiveEnv: boolean;
  onSaveEnvVar?: (name: string, nextValue: string) => void;
  onSavePathVar?: (name: string, nextValue: string) => void;
}

export function buildVarLookup(
  env: PostmanEnvDoc | null,
  call: CallDefinition | null,
  revealed = false,
  handlers?: {
    onSaveEnvVar?: (name: string, nextValue: string) => void;
    onSavePathVar?: (name: string, nextValue: string) => void;
  },
): VarLookup {
  const envVars = new Map<string, ResolvedVarInfo>();
  if (env) {
    for (const v of env.variables) {
      const hasCurrent = v.current !== null && v.current !== "";
      const hasInitial = v.initial !== null && v.initial !== "";
      let value = "(vuota)";
      let sourceLabel = "Vuota";
      let tone: VarTone = "empty";
      let editableValue = "";
      let editable = true;
      if (v.deskSecret) {
        value = revealed ? `dal segreto ${v.deskSecret}` : `*** (segreto ${v.deskSecret})`;
        sourceLabel = "Segreto del Desk";
        tone = "file";
        editable = false;
      } else if (hasCurrent) {
        value = v.secret && !revealed ? "*** (valore corrente segreto)" : v.current!;
        editableValue = v.secret && !revealed ? "" : v.current!;
        sourceLabel = "Valore corrente (Desk)";
        tone = "current";
      } else if (hasInitial) {
        value = v.secret && !revealed ? "*** (valore file segreto)" : v.initial!;
        editableValue = v.secret && !revealed ? "" : v.initial!;
        sourceLabel = "Valore iniziale (file)";
        tone = "file";
      }
      envVars.set(v.key, {
        name: v.key,
        kind: "env",
        found: true,
        tone,
        value,
        editableValue,
        editable,
        secret: v.secret,
        sourceLabel,
      });
    }
  }
  const pathVars = new Map<string, ResolvedVarInfo>();
  if (call) {
    for (const pv of call.path_variables) {
      const hasVal = pv.value.trim() !== "";
      pathVars.set(pv.key, {
        name: pv.key,
        kind: "path",
        found: true,
        tone: hasVal ? "path" : "empty",
        value: hasVal ? pv.value : "(vuota)",
        editableValue: pv.value,
        editable: true,
        sourceLabel: hasVal ? "Variabile di percorso" : "Percorso vuoto",
      });
    }
  }
  return {
    envVars,
    pathVars,
    hasActiveEnv: env !== null,
    onSaveEnvVar: handlers?.onSaveEnvVar,
    onSavePathVar: handlers?.onSavePathVar,
  };
}

const EMPTY_VAR_LOOKUP: VarLookup = { envVars: new Map(), pathVars: new Map(), hasActiveEnv: false };

function toneTokenClass(tone: VarTone): string {
  switch (tone) {
    case "file":
      return styles.urlVarFile;
    case "current":
      return styles.urlVarEnv;
    case "path":
      return styles.urlVarPath;
    case "empty":
      return styles.urlVarMissing;
  }
}

function renderVarTokens(text: string, lookup: VarLookup, includePathVars: boolean): ReactNode[] {
  const tokenRe = includePathVars
    ? /(\{\{[^{}]+\}\}|(?<=\/):[A-Za-z0-9_.-]+(?=\/|\?|$))/g
    : /(\{\{[^{}]+\}\})/g;
  const out: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const m of text.matchAll(tokenRe)) {
    const start = m.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const tok = m[0];
    if (tok.startsWith("{{")) {
      const varName = tok.slice(2, -2);
      const info = lookup.envVars.get(varName);
      const tone: VarTone = info ? info.tone : "empty";
      out.push(
        <span
          key={idx++}
          data-var-kind="env"
          data-var-name={varName}
          className={toneTokenClass(tone)}
        >
          {tok}
        </span>,
      );
    } else {
      const varName = tok.slice(1);
      const info = lookup.pathVars.get(varName);
      const tone: VarTone = info ? info.tone : "empty";
      out.push(
        <span
          key={idx++}
          data-var-kind="path"
          data-var-name={varName}
          className={toneTokenClass(tone)}
        >
          {tok}
        </span>,
      );
    }
    last = start + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

interface HoveredVarState {
  info: ResolvedVarInfo;
  x: number;
  y: number;
}

function VarHoverPopover({
  popoverRef,
  hovered,
  lookup,
  editing,
  draft,
  onStartEdit,
  onDraftChange,
  onSave,
  onCancel,
  onPopoverEnter,
  onPopoverLeave,
}: {
  popoverRef: React.RefObject<HTMLDivElement | null>;
  hovered: HoveredVarState | null;
  lookup: VarLookup;
  editing: boolean;
  draft: string;
  onStartEdit: () => void;
  onDraftChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onPopoverEnter: () => void;
  onPopoverLeave: () => void;
}) {
  if (!hovered || typeof document === "undefined") return null;
  const { info, x, y } = hovered;
  const canEdit =
    info.editable &&
    ((info.kind === "path" && Boolean(lookup.onSavePathVar)) ||
      (info.kind === "env" && lookup.hasActiveEnv && Boolean(lookup.onSaveEnvVar)));

  return createPortal(
    <div
      ref={popoverRef}
      className={styles.varPopover}
      style={{ left: x, top: y }}
      role="dialog"
      aria-label={`Valore di ${info.name}`}
      onMouseEnter={onPopoverEnter}
      onMouseLeave={onPopoverLeave}
    >
      <div className={styles.varPopoverHead}>
        <span className={styles.varPopoverName}>
          {info.kind === "env" ? `{{${info.name}}}` : `:${info.name}`}
        </span>
        <span className={`${styles.varPopoverSource} ${!info.found ? styles.varPopoverSourceBad : ""}`}>
          {info.sourceLabel}
        </span>
      </div>

      {editing ? (
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <input
            type="text"
            className={styles.kvInput}
            style={{ fontSize: 12, padding: "4px 7px", flex: 1, minWidth: 0 }}
            placeholder={info.secret ? "nuovo valore segreto…" : "nuovo valore…"}
            autoFocus
            spellCheck={false}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSave();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancel();
              }
            }}
          />
          <button
            type="button"
            className={`${styles.popIconBtn} ${styles.popConfirmBtn}`}
            title="Salva (Invio)"
            aria-label="Salva"
            onClick={onSave}
          >
            <Check size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.popIconBtn} ${styles.popCancelBtn}`}
            title="Annulla (Esc)"
            aria-label="Annulla"
            onClick={onCancel}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div className={styles.varPopoverVal} style={{ flex: 1 }}>
            {info.value}
          </div>
          {canEdit ? (
            <button
              type="button"
              className={styles.popIconBtn}
              title="Modifica"
              aria-label={`Modifica ${info.name}`}
              onClick={onStartEdit}
            >
              <Pencil size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}
    </div>,
    document.body,
  );
}

function useVarHoverDetector(backdropRef: React.RefObject<HTMLDivElement | null>, lookup: VarLookup) {
  const [hovered, setHovered] = useState<HoveredVarState | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const overPopoverRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const closeNow = () => {
    clearCloseTimer();
    overPopoverRef.current = false;
    setEditing(false);
    setHovered(null);
  };

  const scheduleBridgeClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      if (!overPopoverRef.current && !editing) {
        setHovered(null);
      }
    }, 90);
  };

  useEffect(() => () => clearCloseTimer(), []);

  // Clicking anywhere outside the popover closes & cancels immediately.
  useEffect(() => {
    if (!hovered) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (popoverRef.current && popoverRef.current.contains(ev.target as Node)) return;
      closeNow();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") closeNow();
    };
    window.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hovered]);

  // Keep displayed value in sync after saving.
  useEffect(() => {
    if (!hovered) return;
    const { kind, name } = hovered.info;
    const refreshed =
      kind === "path" ? lookup.pathVars.get(name) : lookup.envVars.get(name);
    if (refreshed && refreshed.value !== hovered.info.value) {
      setHovered((prev) => (prev ? { ...prev, info: refreshed } : null));
    }
  }, [lookup, hovered]);

  const onMouseMove = (e: ReactMouseEvent) => {
    if (editing) return;
    const el = backdropRef.current;
    if (!el) return;
    const spans = el.querySelectorAll<HTMLElement>("[data-var-name]");
    for (const span of spans) {
      const r = span.getBoundingClientRect();
      if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) {
        clearCloseTimer();
        const kind = span.dataset.varKind === "path" ? "path" : "env";
        const name = span.dataset.varName ?? "";
        const info: ResolvedVarInfo =
          kind === "path"
            ? lookup.pathVars.get(name) ?? {
                name,
                kind: "path",
                found: false,
                tone: "empty",
                value: "(vuota)",
                editableValue: "",
                editable: true,
                sourceLabel: "Variabile di percorso",
              }
            : lookup.envVars.get(name) ?? {
                name,
                kind: "env",
                found: false,
                tone: "empty",
                value: "Non definita nell'ambiente selezionato",
                editableValue: "",
                editable: lookup.hasActiveEnv,
                sourceLabel: "Non definita",
              };
        setHovered({ info, x: Math.round((r.left + r.right) / 2), y: Math.round(r.top) });
        return;
      }
    }
    if (hovered) scheduleBridgeClose();
  };

  const onMouseLeave = () => {
    if (hovered && !editing) scheduleBridgeClose();
  };

  const onPopoverEnter = () => {
    overPopoverRef.current = true;
    clearCloseTimer();
  };

  const onPopoverLeave = () => {
    overPopoverRef.current = false;
    if (!editing) {
      clearCloseTimer();
      setHovered(null);
    }
  };

  const onStartEdit = () => {
    if (!hovered) return;
    clearCloseTimer();
    setDraft(hovered.info.editableValue);
    setEditing(true);
  };

  const onSave = () => {
    if (!hovered) return;
    if (hovered.info.kind === "path") {
      lookup.onSavePathVar?.(hovered.info.name, draft);
    } else {
      lookup.onSaveEnvVar?.(hovered.info.name, draft);
    }
    closeNow();
  };

  const onCancel = () => {
    closeNow();
  };

  return {
    popoverRef,
    hovered,
    editing,
    draft,
    setDraft,
    onMouseMove,
    onMouseLeave,
    onPopoverEnter,
    onPopoverLeave,
    onStartEdit,
    onSave,
    onCancel,
  };
}

export function VarHighlightInput({
  value,
  onChange,
  lookup = EMPTY_VAR_LOOKUP,
  includePathVars = false,
  variant = "kv",
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  lookup?: VarLookup;
  includePathVars?: boolean;
  variant?: "url" | "kv" | "single";
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [scrollLeft, setScrollLeft] = useState(0);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const tokens = useMemo(() => renderVarTokens(value, lookup, includePathVars), [value, lookup, includePathVars]);
  const pop = useVarHoverDetector(backdropRef, lookup);

  const wrapCls =
    variant === "url" ? styles.urlFieldWrap : variant === "single" ? styles.singleFieldWrap : styles.kvFieldWrap;
  const backCls =
    variant === "url" ? styles.urlBackdrop : variant === "single" ? styles.singleBackdrop : styles.kvBackdrop;
  const inpCls =
    variant === "url" ? styles.urlInputOverlay : variant === "single" ? styles.singleInputOverlay : styles.kvInputOverlay;

  return (
    <div className={wrapCls}>
      <div
        ref={backdropRef}
        className={backCls}
        aria-hidden="true"
        style={{ transform: `translateX(${-scrollLeft}px)` }}
      >
        {value ? tokens : <span style={{ color: "var(--muted)", opacity: 0.65 }}>{placeholder}</span>}
      </div>
      <input
        type="text"
        className={inpCls}
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onMouseMove={pop.onMouseMove}
        onMouseLeave={pop.onMouseLeave}
      />
      <VarHoverPopover
        popoverRef={pop.popoverRef}
        hovered={pop.hovered}
        lookup={lookup}
        editing={pop.editing}
        draft={pop.draft}
        onStartEdit={pop.onStartEdit}
        onDraftChange={pop.setDraft}
        onSave={pop.onSave}
        onCancel={pop.onCancel}
        onPopoverEnter={pop.onPopoverEnter}
        onPopoverLeave={pop.onPopoverLeave}
      />
    </div>
  );
}

function isValidJsonTemplate(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    // Allow unquoted {{var}} tokens in JSON values (e.g. "limit": {{pageSize}}) to still count as valid JSON.
    const substituted = trimmed.replace(/(?<!")\{\{[^{}]+\}\}(?!")/g, "0");
    try {
      JSON.parse(substituted);
      return true;
    } catch {
      return false;
    }
  }
}

function renderJsonWithVars(text: string, lookup: VarLookup): ReactNode[] {
  const tokenRe =
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\{\{[^{}]+\}\})/g;
  const out: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const m of text.matchAll(tokenRe)) {
    const start = m.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const tok = m[0];
    if (tok.startsWith("{{")) {
      const varName = tok.slice(2, -2);
      const info = lookup.envVars.get(varName);
      const tone: VarTone = info ? info.tone : "empty";
      out.push(
        <span
          key={idx++}
          data-var-kind="env"
          data-var-name={varName}
          className={toneTokenClass(tone)}
        >
          {tok}
        </span>,
      );
    } else if (tok.startsWith('"')) {
      const cls = m[2] ? styles.tokKey : styles.tokStr;
      if (tok.includes("{{")) {
        out.push(
          <span key={idx++} className={cls}>
            {renderVarTokens(tok, lookup, false)}
          </span>,
        );
      } else {
        out.push(
          <span key={idx++} className={cls}>
            {tok}
          </span>,
        );
      }
    } else if (tok === "true" || tok === "false" || tok === "null") {
      out.push(
        <span key={idx++} className={styles.tokBool}>
          {tok}
        </span>,
      );
    } else {
      out.push(
        <span key={idx++} className={styles.tokNum}>
          {tok}
        </span>,
      );
    }
    last = start + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function VarHighlightTextarea({
  value,
  onChange,
  lookup = EMPTY_VAR_LOOKUP,
  jsonHighlight = false,
  rows = 9,
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  lookup?: VarLookup;
  jsonHighlight?: boolean;
  rows?: number;
  ariaLabel?: string;
}) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const validJson = useMemo(() => (jsonHighlight ? isValidJsonTemplate(value) : false), [jsonHighlight, value]);
  const tokens = useMemo(
    () => (jsonHighlight && validJson ? renderJsonWithVars(value, lookup) : renderVarTokens(value, lookup, false)),
    [jsonHighlight, validJson, value, lookup],
  );
  const pop = useVarHoverDetector(backdropRef, lookup);

  return (
    <div className={styles.areaWrap}>
      <div ref={backdropRef} className={styles.areaBackdrop} aria-hidden="true">
        {tokens}
        {"\n"}
      </div>
      <textarea
        className={styles.areaInputOverlay}
        rows={rows}
        spellCheck={false}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (backdropRef.current) {
            backdropRef.current.scrollTop = e.currentTarget.scrollTop;
            backdropRef.current.scrollLeft = e.currentTarget.scrollLeft;
          }
        }}
        onMouseMove={pop.onMouseMove}
        onMouseLeave={pop.onMouseLeave}
      />
      <VarHoverPopover
        popoverRef={pop.popoverRef}
        hovered={pop.hovered}
        lookup={lookup}
        editing={pop.editing}
        draft={pop.draft}
        onStartEdit={pop.onStartEdit}
        onDraftChange={pop.setDraft}
        onSave={pop.onSave}
        onCancel={pop.onCancel}
        onPopoverEnter={pop.onPopoverEnter}
        onPopoverLeave={pop.onPopoverLeave}
      />
    </div>
  );
}

/* Editable key-value table */
function KvTable({
  rows,
  onChange,
  lookup = EMPTY_VAR_LOOKUP,
  keyPlaceholder = "chiave",
  valPlaceholder = "valore",
}: {
  rows: KvRow[];
  onChange: (next: KvRow[]) => void;
  lookup?: VarLookup;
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
                  <VarHighlightInput
                    variant="kv"
                    value={row.value}
                    lookup={lookup}
                    placeholder={valPlaceholder}
                    ariaLabel={`Valore ${row.key || `riga ${i + 1}`}`}
                    onChange={(val) => patch(i, { value: val })}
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
  varLookup = EMPTY_VAR_LOOKUP,
  onUpdateCall,
  onUpdateQuery,
  onFormatJson,
}: {
  call: CallDefinition;
  varLookup?: VarLookup;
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
          <KvTable
            rows={call.query}
            lookup={varLookup}
            onChange={onUpdateQuery}
            keyPlaceholder="parametro"
            valPlaceholder="valore"
          />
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
                        <VarHighlightInput
                          variant="kv"
                          value={pv.value}
                          lookup={varLookup}
                          placeholder="valore"
                          ariaLabel={`Valore variabile di percorso ${pv.key}`}
                          onChange={(val) => {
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
          lookup={varLookup}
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
              <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                {call.body.raw.trim() ? (
                  isValidJsonTemplate(call.body.raw) ? (
                    <span className={`${styles.jsonStatus} ${styles.jsonValid}`}>
                      <CheckCircle2 size={13} aria-hidden="true" />
                      JSON valido
                    </span>
                  ) : (
                    <span className={`${styles.jsonStatus} ${styles.jsonInvalid}`}>
                      <AlertTriangle size={13} aria-hidden="true" />
                      JSON non valido
                    </span>
                  )
                ) : null}
                <button type="button" className={styles.smallBtn} onClick={onFormatJson}>
                  <Sparkles size={13} aria-hidden="true" />
                  Formatta
                </button>
              </div>
            ) : null}
          </div>

          {call.body.mode === "json" || call.body.mode === "raw" ? (
            <VarHighlightTextarea
              rows={9}
              lookup={varLookup}
              jsonHighlight={call.body.mode === "json"}
              ariaLabel="Corpo della chiamata"
              value={call.body.raw}
              onChange={(val) => onUpdateCall((prev) => ({ ...prev, body: { ...prev.body, raw: val } }))}
            />
          ) : call.body.mode === "urlencoded" || call.body.mode === "formdata" ? (
            <KvTable
              rows={call.body.form}
              lookup={varLookup}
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
              <VarHighlightInput
                variant="single"
                lookup={varLookup}
                placeholder="es. {{Session Token}}"
                ariaLabel="Bearer token"
                value={call.auth.token}
                onChange={(val) =>
                  onUpdateCall((prev) => ({
                    ...prev,
                    auth: { ...prev.auth, token: val },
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
      title: `Svuotare i valori correnti di ${ctrl.selectedEnv!.name}?`,
      body: "Restano i valori iniziali del file; i token scritti dagli script vanno rifatti con i login.",
      confirmLabel: "Svuota",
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
          Svuota i valori correnti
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
                      Modifica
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

/* Login Sequences Configuration Panel (full page & compact right-panel mode, with edit + live session status) */
export function LoginSequencesPanel({
  ctrl,
  compact = false,
}: {
  ctrl: CallsPrototypeController;
  compact?: boolean;
}) {
  const allCalls = useMemo(() => listAllCalls(ctrl.collections), [ctrl.collections]);
  const [formMode, setFormMode] = useState<{ kind: "new" } | { kind: "edit"; id: string } | null>(null);
  const [name, setName] = useState("");
  const [sessionVariable, setSessionVariable] = useState("");
  const [durationMin, setDurationMin] = useState("");
  const [selectedCallKey, setSelectedCallKey] = useState(() =>
    allCalls[0] ? `${allCalls[0].collectionId}::${allCalls[0].path}` : "",
  );

  const openNew = () => {
    setFormMode({ kind: "new" });
    setName("");
    setSessionVariable("");
    setDurationMin("");
    setSelectedCallKey(allCalls[0] ? `${allCalls[0].collectionId}::${allCalls[0].path}` : "");
  };

  const openEdit = (seq: LoginSequence) => {
    setFormMode({ kind: "edit", id: seq.id });
    setName(seq.name);
    setSessionVariable(seq.sessionVariable);
    setDurationMin(seq.durationSeconds !== null ? String(Math.round(seq.durationSeconds / 60)) : "");
    setSelectedCallKey(`${seq.collectionId}::${seq.callPaths[0] ?? ""}`);
  };

  const handleSave = () => {
    if (!formMode || !name.trim() || !sessionVariable.trim() || !selectedCallKey) return;
    const [collectionId, callPath] = selectedCallKey.split("::");
    const picked = allCalls.find((c) => c.collectionId === collectionId && c.path === callPath);
    const parsedMin = Number(durationMin);
    const seq: LoginSequence = {
      id: formMode.kind === "edit" ? formMode.id : `seq-${Date.now()}`,
      name: name.trim(),
      collectionId,
      callPaths: [callPath],
      callLabels: [picked?.name ?? callPath],
      sessionVariable: sessionVariable.trim(),
      durationSeconds: Number.isFinite(parsedMin) && parsedMin > 0 ? Math.round(parsedMin * 60) : null,
    };
    ctrl.saveLoginSequence(seq);
    setFormMode(null);
  };

  const sessionBySeq = useMemo(() => {
    const map = new Map<string, LoginSessionView>();
    for (const sv of ctrl.sessionViews) map.set(sv.sequence.id, sv);
    return map;
  }, [ctrl.sessionViews]);

  const statusPillClass = (status: LoginSessionView["status"]) => {
    switch (status) {
      case "valid":
        return styles.seqStatusOk;
      case "expiring":
        return styles.seqStatusWarn;
      case "expired":
        return styles.seqStatusBad;
      default:
        return styles.seqStatusMuted;
    }
  };

  const statusText = (sv: LoginSessionView) => {
    const parts = sv.summaryLine.split(" · ");
    const tail = parts.slice(2).join(" · ");
    if (sv.status === "valid" || sv.status === "expiring") return `attivo · ${tail}`;
    return tail || "mai eseguito";
  };

  return (
    <div className={styles.seqList}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {compact ? (
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", flex: 1 }}>
            {ctrl.selectedEnvName ? `Ambiente ${ctrl.selectedEnvName}` : "Nessun ambiente"}
          </span>
        ) : (
          <p className={styles.hint} style={{ margin: 0, flex: 1 }}>
            Salvate nella configurazione condivisa. Due sequenze che scrivono la stessa variabile si escludono a vicenda; nessun rinnovo automatico.
          </p>
        )}
        <button
          type="button"
          className={`${styles.smallBtn} ${styles.smallBtnPrimary}`}
          onClick={() => (formMode ? setFormMode(null) : openNew())}
        >
          <Plus size={14} aria-hidden="true" />
          {compact ? "Nuova" : "Nuova sequenza di login"}
        </button>
      </div>

      {formMode ? (
        <div
          className={styles.seqForm}
          style={compact ? { gridTemplateColumns: "1fr", padding: 10, gap: 8 } : undefined}
        >
          <div className={styles.fieldFull} style={{ fontSize: 12.5, fontWeight: 700 }}>
            {formMode.kind === "edit" ? "Modifica sequenza di login" : "Nuova sequenza di login"}
          </div>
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
            <span className={styles.fieldLabel}>Chiamata della collection</span>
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
              placeholder="vuoto = expires_in / JWT exp"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
            />
          </label>
          <div className={styles.fieldFull} style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
            <button type="button" className={styles.smallBtn} onClick={() => setFormMode(null)}>
              Annulla
            </button>
            <button type="button" className={`${styles.smallBtn} ${styles.smallBtnPrimary}`} onClick={handleSave}>
              Salva
            </button>
          </div>
        </div>
      ) : null}

      {ctrl.sequences.map((seq) => {
        const peers = ctrl.sequences.filter((o) => o.id !== seq.id && o.sessionVariable === seq.sessionVariable);
        const sv = sessionBySeq.get(seq.id) ?? null;
        const busy = ctrl.runningLoginId === seq.id;
        const isExpired = sv?.status === "expired";
        const isSuperseded = sv?.status === "superseded";
        return (
          <div
            key={seq.id}
            className={`${styles.seqCard} ${compact ? styles.seqCardCompact : ""} ${
              isExpired ? styles.seqCardExpired : ""
            } ${isSuperseded ? styles.seqCardSuperseded : ""}`}
          >
            <div className={styles.seqTopRow}>
              <div className={styles.seqTitleGroup}>
                {sv ? (
                  <LoginStatusIcon status={sv.status} size={15} />
                ) : (
                  <KeyRound size={15} aria-hidden="true" />
                )}
                <span className={styles.seqName} title={seq.name}>
                  {seq.name}
                </span>
              </div>

              <div className={styles.seqActions}>
                <button
                  type="button"
                  className={`${styles.smallBtn} ${isExpired ? styles.smallBtnPrimary : ""}`}
                  style={compact ? { height: 26, padding: "0 8px", fontSize: 11.5 } : undefined}
                  disabled={!ctrl.selectedEnvName || busy}
                  onClick={() => ctrl.runLoginSequence(seq.id)}
                >
                  <RefreshCw size={12} className={busy ? "spin" : undefined} aria-hidden="true" />
                  Rifai login
                </button>
                <button
                  type="button"
                  className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                  style={{ height: compact ? 26 : 30, padding: "0 7px" }}
                  title={`Modifica ${seq.name}`}
                  aria-label={`Modifica ${seq.name}`}
                  onClick={() => openEdit(seq)}
                >
                  <Pencil size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${styles.smallBtn} ${styles.smallBtnQuiet} ${styles.smallBtnDanger}`}
                  style={{ height: compact ? 26 : 30, padding: "0 7px" }}
                  title={`Elimina ${seq.name}`}
                  aria-label={`Elimina ${seq.name}`}
                  onClick={() => ctrl.deleteLoginSequence(seq.id)}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className={styles.seqBadgesRow}>
              {sv ? (
                <span className={`${styles.seqStatusPill} ${statusPillClass(sv.status)}`}>
                  {statusText(sv)}
                </span>
              ) : null}
              <code className="mono" style={{ fontSize: 11.5, color: "var(--accent-text)" }}>
                {seq.sessionVariable}
              </code>
              {peers.length > 0 ? (
                <span className={styles.conflictChip}>
                  <ShieldAlert size={11} aria-hidden="true" />
                  esclude {peers.map((p) => p.name).join(", ")}
                </span>
              ) : null}
            </div>

            {!compact ? (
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
            ) : null}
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

/* Reusable Login Dropdown Selector (from Variant B) */
export function LoginDropdownSelector({
  ctrl,
  onOpenSequences,
}: {
  ctrl: CallsPrototypeController;
  onOpenSequences: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!ctrl.selectedEnvName || ctrl.collections.length === 0) return null;

  const expiredCount = ctrl.sessionViews.filter((s) => s.status === "expired").length;
  const activeCount = ctrl.sessionViews.filter(
    (s) => s.status === "valid" || s.status === "expiring" || s.status === "unknown",
  ).length;

  return (
    <div className={styles.loginPopoverWrap} ref={wrapRef}>
      <button
        type="button"
        className={`${styles.loginTrigger} ${expiredCount > 0 ? styles.loginTriggerAlert : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {expiredCount > 0 ? <AlertTriangle size={14} aria-hidden="true" /> : <KeyRound size={14} aria-hidden="true" />}
        <span>
          Login: {activeCount} {activeCount === 1 ? "attivo" : "attivi"}
          {expiredCount > 0 ? ` · ${expiredCount} scadut${expiredCount === 1 ? "o" : "i"}` : ""}
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open ? (
        <div className={styles.loginPopover} role="dialog" aria-label="Sessioni di login">
          <div className={styles.popoverHead}>
            <span>Login · {ctrl.selectedEnvName}</span>
            <button
              type="button"
              className="btn quiet"
              style={{ height: 28, padding: "0 10px", fontSize: 12 }}
              onClick={() => {
                setOpen(false);
                onOpenSequences();
              }}
            >
              Configura sequenze…
            </button>
          </div>

          {ctrl.sessionViews.map((sv) => {
            const busy = ctrl.runningLoginId === sv.sequence.id;
            const expired = sv.status === "expired";
            const superseded = sv.status === "superseded";
            return (
              <div
                key={sv.sequence.id}
                className={`${styles.sessionRow} ${expired ? styles.sessionRowExpired : ""} ${
                  superseded ? styles.sessionRowSuperseded : ""
                }`}
              >
                <LoginStatusIcon status={sv.status} size={16} />
                <div className={styles.sessionRowInfo}>
                  <span className={styles.sessionRowLine}>{sv.summaryLine}</span>
                  <span className={styles.sessionRowSub}>
                    Variabile <code className="mono">{sv.sequence.sessionVariable}</code>
                    {sv.conflictsWith.length > 0
                      ? ` · esclude ${sv.conflictsWith.map((c) => c.name).join(", ")}`
                      : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className={`btn ${expired ? "danger solid" : ""}`}
                  style={{ height: 30, padding: "0 11px", fontSize: 12 }}
                  disabled={busy}
                  onClick={() => ctrl.runLoginSequence(sv.sequence.id)}
                >
                  <RefreshCw size={12} className={busy ? "spin" : undefined} aria-hidden="true" />
                  Rifai login
                </button>
              </div>
            );
          })}

          <div className={styles.popoverFoot}>
            Nessun rinnovo automatico. All&apos;invio con login scaduto il Desk chiede conferma.
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* Compact History view for collapsible right panel */
export function CompactHistoryPane({
  ctrl,
  onOpenTransaction,
  onReopened,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
  onReopened?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = selectedId !== null ? ctrl.filteredHistory.find((h) => h.id === selectedId) ?? null : null;

  return (
    <div className={styles.compactStack}>
      <div className={styles.compactFilterGrid}>
        <input
          type="text"
          className={`${styles.compactInput} ${styles.compactFilterFull}`}
          placeholder="Filtra per transaction id…"
          aria-label="Filtra cronologia per transaction id"
          value={ctrl.historyFilter.transaction}
          onChange={(e) => ctrl.setHistoryFilter({ transaction: e.target.value })}
        />
        <input
          type="text"
          className={styles.compactInput}
          placeholder="percorso (/token)"
          aria-label="Filtra cronologia per percorso"
          value={ctrl.historyFilter.path}
          onChange={(e) => ctrl.setHistoryFilter({ path: e.target.value })}
        />
        <input
          type="text"
          className={styles.compactInput}
          placeholder="stato (200, 4xx)"
          aria-label="Filtra cronologia per stato"
          value={ctrl.historyFilter.status}
          onChange={(e) => ctrl.setHistoryFilter({ status: e.target.value })}
        />
      </div>

      <span className={styles.hint} style={{ marginTop: 0 }}>
        {ctrl.filteredHistory.length} chiamate · restano 30 giorni
      </span>

      {ctrl.filteredHistory.map((h) => {
        const isOpen = selected?.id === h.id;
        return (
          <div key={h.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              type="button"
              className={`${styles.compactHistCard} ${isOpen ? styles.compactHistCardSelected : ""}`}
              onClick={() => setSelectedId(isOpen ? null : h.id)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--muted)" }}>
                <HttpStatusBadge status={h.response?.status ?? null} />
                <span className="mono">{formatHhMmSs(h.at)}</span>
                <span className={styles.grow} />
                <span>{h.postmanEnvironment}</span>
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <span className="mono">{h.sent?.method ?? h.call.method}</span> {h.item.name}
              </div>
              {h.transaction ? (
                <div className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                  {h.transaction}
                </div>
              ) : null}
            </button>

            {isOpen && selected ? (
              <div className={styles.compactHistDetail}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={`${styles.smallBtn} ${styles.smallBtnPrimary}`}
                    onClick={() => {
                      ctrl.reopenFromHistory(selected.id);
                      onReopened?.();
                    }}
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    Riapri nell&apos;editor
                  </button>
                  <button type="button" className={styles.smallBtn} onClick={() => ctrl.saveFromHistory(selected.id)}>
                    <Save size={12} aria-hidden="true" />
                    Salva nella collection
                  </button>
                </div>
                <ResponseInspector
                  entry={selected}
                  revealed={ctrl.resultRevealed}
                  onToggleReveal={ctrl.toggleResultReveal}
                  onOpenTransaction={onOpenTransaction}
                />
              </div>
            ) : null}
          </div>
        );
      })}
      {ctrl.filteredHistory.length === 0 ? <p className={styles.hint}>Nessuna chiamata con questi filtri.</p> : null}
    </div>
  );
}

/* Custom Radix Method Dropdown + Live-highlighted URL Composer ({{envVar}} and :pathVar + hover preview) */
export function CallUrlBar({
  method,
  url,
  varLookup = EMPTY_VAR_LOOKUP,
  onMethodChange,
  onUrlChange,
}: {
  method: HttpMethod;
  url: string;
  varLookup?: VarLookup;
  onMethodChange: (next: HttpMethod) => void;
  onUrlChange: (next: string) => void;
}) {
  return (
    <div className={styles.urlComposer}>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className={styles.methodTrigger}
            aria-label={`Metodo HTTP: ${method}`}
          >
            <MethodBadge method={method} />
            <ChevronDown size={13} style={{ color: "var(--muted)" }} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content className={styles.methodMenuContent} align="start" sideOffset={6}>
            <DropdownMenu.RadioGroup
              value={method}
              onValueChange={(v) => onMethodChange(v as HttpMethod)}
            >
              {METHODS.map((m) => (
                <DropdownMenu.RadioItem key={m} value={m} className={styles.methodMenuItem}>
                  <MethodBadge method={m} />
                  <DropdownMenu.ItemIndicator>
                    <Check size={14} style={{ color: "var(--accent-text)" }} aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <VarHighlightInput
        variant="url"
        value={url}
        lookup={varLookup}
        includePathVars
        ariaLabel="URL della chiamata"
        onChange={onUrlChange}
      />
    </div>
  );
}

/* Custom Radix Dropdown for Postman Environment (Variabili d'ambiente) */
export function PostmanEnvDropdown({ ctrl }: { ctrl: CallsPrototypeController }) {
  const active = ctrl.selectedEnv;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={styles.envTrigger}
          aria-label={`Variabili d'ambiente: ${active ? active.name : "nessuna"}`}
        >
          <Layers size={15} style={{ color: "var(--muted)" }} aria-hidden="true" />
          <span className={styles.envTriggerLabel}>Variabili d&apos;ambiente</span>
          {active ? (
            <>
              <span
                className={`${styles.envDot} ${
                  active.targetEnvironment === "produzione" ? styles.envDotProduzione : styles.envDotCollaudo
                }`}
                aria-hidden="true"
              />
              <span className={styles.envTriggerVal}>{active.name}</span>
              <EnvBadge env={active.targetEnvironment} />
            </>
          ) : (
            <span className={styles.envTriggerVal}>nessuna</span>
          )}
          <ChevronDown size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.envMenuContent} align="start" sideOffset={8}>
          <DropdownMenu.Label className={styles.envMenuLabel}>
            Variabili d&apos;ambiente
          </DropdownMenu.Label>

          <DropdownMenu.RadioGroup value={ctrl.selectedEnvName} onValueChange={(v) => ctrl.selectEnv(v)}>
            {ctrl.postmanEnvs.map((env) => (
              <DropdownMenu.RadioItem key={env.name} value={env.name} className={styles.envMenuItem}>
                <span className={styles.envMenuCheck}>
                  <DropdownMenu.ItemIndicator>
                    <Check size={14} aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </span>
                <div className={styles.envMenuMain}>
                  <div className={styles.envMenuTop}>
                    <span className={styles.envMenuName}>{env.name}</span>
                    <EnvBadge env={env.targetEnvironment} />
                  </div>
                  <span className={styles.envMenuFile} title={env.file}>
                    {env.file.split("›").pop()?.trim() ?? env.file}
                  </span>
                </div>
              </DropdownMenu.RadioItem>
            ))}

            <DropdownMenu.Separator className={styles.envMenuSep} />

            <DropdownMenu.RadioItem value="" className={styles.envMenuItem}>
              <span className={styles.envMenuCheck}>
                <DropdownMenu.ItemIndicator>
                  <Check size={14} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </span>
              <div className={styles.envMenuMain}>
                <span className={styles.envMenuName} style={{ color: "var(--muted)" }}>
                  Nessuna variabile d&apos;ambiente
                </span>
              </div>
            </DropdownMenu.RadioItem>
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* Extract {{envVar}} names referenced anywhere in a CallDefinition (order preserved, deduplicated). */
function extractUsedEnvVars(call: CallDefinition | null): string[] {
  if (!call) return [];
  const texts: string[] = [call.url];
  for (const q of call.query) {
    if (q.enabled) texts.push(q.key, q.value);
  }
  for (const pv of call.path_variables) texts.push(pv.value);
  for (const h of call.headers) {
    if (h.enabled) texts.push(h.key, h.value);
  }
  if (call.body.mode === "json" || call.body.mode === "raw") {
    texts.push(call.body.raw);
  } else if (call.body.mode === "urlencoded" || call.body.mode === "formdata") {
    for (const f of call.body.form) {
      if (f.enabled) texts.push(f.key, f.value);
    }
  }
  if (call.auth.type === "bearer") texts.push(call.auth.token);

  const seen = new Set<string>();
  const out: string[] = [];
  const re = /\{\{([^{}]+)\}\}/g;
  for (const t of texts) {
    for (const m of t.matchAll(re)) {
      const name = m[1];
      if (!seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
  }
  return out;
}

/* Compact Current Values view for collapsible right panel:
   when `onlyUsedInActiveCall` is true, displays ONLY variables referenced by the active call. */
export function CompactCurrentValuesPane({
  ctrl,
  onlyUsedInActiveCall = false,
  onOpenAll,
}: {
  ctrl: CallsPrototypeController;
  onlyUsedInActiveCall?: boolean;
  onOpenAll?: () => void;
}) {
  const ask = useConfirmDialog();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingPathKey, setEditingPathKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  const usedEnvKeys = useMemo(
    () => (onlyUsedInActiveCall ? extractUsedEnvVars(ctrl.draftCall) : []),
    [onlyUsedInActiveCall, ctrl.draftCall],
  );

  // Clear inline edit state when switching active call.
  useEffect(() => {
    setEditingKey(null);
    setEditingPathKey(null);
  }, [ctrl.activeTabId]);

  if (!ctrl.selectedEnv) {
    return <p className={styles.hint}>Scegli le variabili d&apos;ambiente in alto.</p>;
  }

  const envMap = new Map(ctrl.selectedEnv.variables.map((v) => [v.key, v]));
  const rowsToShow = onlyUsedInActiveCall
    ? usedEnvKeys.map((key) => ({
        key,
        row: envMap.get(key) ?? null,
      }))
    : ctrl.selectedEnv.variables.map((v) => ({ key: v.key, row: v }));

  const pathVars = onlyUsedInActiveCall ? ctrl.draftCall?.path_variables ?? [] : [];

  const handleReset = async () => {
    const ok = await ask({
      title: `Svuotare i valori correnti di ${ctrl.selectedEnv!.name}?`,
      body: "Restano i valori iniziali del file; i token scritti dagli script vanno rifatti con i login.",
      confirmLabel: "Svuota",
      danger: true,
    });
    if (ok) ctrl.resetEnvCurrentVars();
  };

  return (
    <div className={styles.compactStack} style={{ gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 2 }}>
        <strong style={{ fontSize: 13 }}>{ctrl.selectedEnv.name}</strong>
        <EnvBadge env={ctrl.selectedEnv.targetEnvironment} />
        <span className={styles.grow} />
        <button
          type="button"
          className={styles.smallBtn}
          style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
          aria-pressed={ctrl.varsRevealed}
          onClick={ctrl.toggleVarsReveal}
        >
          {ctrl.varsRevealed ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
          {ctrl.varsRevealed ? "Nascondi" : "Mostra"}
        </button>
        {!onlyUsedInActiveCall ? (
          <button
            type="button"
            className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
            style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
            onClick={() => void handleReset()}
          >
            Svuota
          </button>
        ) : null}
      </div>

      {onlyUsedInActiveCall ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 11.5, color: "var(--muted)" }}>
          <span>Usate in questa chiamata ({rowsToShow.length + pathVars.length})</span>
          {onOpenAll ? (
            <button
              type="button"
              className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
              style={{ height: 22, padding: "0 6px", fontSize: 11.5, color: "var(--accent-text)" }}
              onClick={onOpenAll}
            >
              Tutte ({ctrl.selectedEnv.variables.length}) →
            </button>
          ) : null}
        </div>
      ) : null}

      {rowsToShow.length === 0 && pathVars.length === 0 ? (
        <p className={styles.hint} style={{ marginTop: 4 }}>
          Nessuna variabile usata in questa chiamata.
        </p>
      ) : null}

      {rowsToShow.map(({ key, row: v }) => {
        const hide = !ctrl.varsRevealed && Boolean(v?.secret);
        const hasCurrent = v !== null && v.current !== null && v.current !== "";
        const hasInitial = v !== null && v.initial !== null && v.initial !== "";
        const shownCurrent = hasCurrent ? (hide ? "***" : v!.current) : null;
        const shownInit = hasInitial ? (hide ? "***" : v!.initial) : null;
        const isEditing = editingKey === key;
        const missing = v === null;
        const tone: VarTone = v?.deskSecret
          ? "file"
          : hasCurrent
            ? "current"
            : hasInitial
              ? "file"
              : "empty";
        const originCls =
          tone === "file"
            ? styles.varOriginFile
            : tone === "current"
              ? styles.varOriginCurrent
              : styles.varOriginEmpty;
        const originText = v?.deskSecret
          ? "segreto"
          : missing
            ? "non definita"
            : hasCurrent
              ? "corrente"
              : hasInitial
                ? "file"
                : "vuota";
        return (
          <div key={key} className={styles.compactVarRow}>
            <div className={styles.compactVarTop}>
              <code
                className={`${styles.varTokenChip} ${toneTokenClass(tone)}`}
                title={key}
              >
                {`{{${key}}}`}
              </code>
              <span
                className={`${styles.varOriginBadge} ${originCls}`}
                title={v?.deskSecret ? `dal segreto ${v.deskSecret}` : undefined}
              >
                {v?.deskSecret ? <Lock size={10} aria-hidden="true" /> : null}
                {originText}
              </span>
              <span className={styles.grow} />
              {!isEditing && !v?.deskSecret ? (
                <button
                  type="button"
                  className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                  style={{ height: 24, padding: "0 7px", fontSize: 11.5 }}
                  onClick={() => {
                    setEditingKey(key);
                    setEditingPathKey(null);
                    setEditVal(hide ? "" : v?.current ?? v?.initial ?? "");
                  }}
                >
                  Modifica
                </button>
              ) : null}
            </div>
            {isEditing ? (
              <div style={{ display: "flex", gap: 5, marginTop: 3 }}>
                <input
                  type="text"
                  className={styles.kvInput}
                  style={{ padding: "4px 7px", fontSize: 12 }}
                  value={editVal}
                  autoFocus
                  spellCheck={false}
                  onChange={(e) => setEditVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      ctrl.setVarCurrent(key, editVal);
                      setEditingKey(null);
                    } else if (e.key === "Escape") {
                      setEditingKey(null);
                    }
                  }}
                />
                <button
                  type="button"
                  className={`${styles.smallBtn} ${styles.smallBtnPrimary}`}
                  style={{ height: 26, padding: "0 9px", fontSize: 11.5 }}
                  onClick={() => {
                    ctrl.setVarCurrent(key, editVal);
                    setEditingKey(null);
                  }}
                >
                  Salva
                </button>
                <button
                  type="button"
                  className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                  style={{ height: 26, padding: "0 7px", fontSize: 11.5 }}
                  onClick={() => setEditingKey(null)}
                >
                  Annulla
                </button>
              </div>
            ) : (
              <div className={styles.compactVarVals}>
                {v?.deskSecret ? (
                  <span>dal segreto {v.deskSecret}</span>
                ) : shownCurrent !== null ? (
                  <span>
                    Corrente: <code className={styles.valCode} style={{ color: "var(--text)", fontSize: 11.5 }}>{shownCurrent}</code>
                  </span>
                ) : shownInit ? (
                  <span>
                    File: <code className={styles.valCode} style={{ fontSize: 11.5 }}>{shownInit}</code>
                  </span>
                ) : (
                  <span>—</span>
                )}
              </div>
            )}
          </div>
        );
      })}

      {pathVars.length > 0 ? (
        <>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--muted)", marginTop: 4 }}>
            Variabili di percorso
          </div>
          {pathVars.map((pv) => {
            const isEditing = editingPathKey === pv.key;
            const hasVal = pv.value.trim() !== "";
            const tone: VarTone = hasVal ? "path" : "empty";
            return (
              <div key={pv.key} className={styles.compactVarRow}>
                <div className={styles.compactVarTop}>
                  <code className={`${styles.varTokenChip} ${toneTokenClass(tone)}`}>
                    :{pv.key}
                  </code>
                  <span className={`${styles.varOriginBadge} ${hasVal ? styles.varOriginPath : styles.varOriginEmpty}`}>
                    {hasVal ? "percorso" : "vuota"}
                  </span>
                  <span className={styles.grow} />
                  {!isEditing ? (
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                      style={{ height: 24, padding: "0 7px", fontSize: 11.5 }}
                      onClick={() => {
                        setEditingPathKey(pv.key);
                        setEditingKey(null);
                        setEditVal(pv.value);
                      }}
                    >
                      Modifica
                    </button>
                  ) : null}
                </div>
                {isEditing ? (
                  <div style={{ display: "flex", gap: 5, marginTop: 3 }}>
                    <input
                      type="text"
                      className={styles.kvInput}
                      style={{ padding: "4px 7px", fontSize: 12 }}
                      value={editVal}
                      autoFocus
                      spellCheck={false}
                      onChange={(e) => setEditVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          ctrl.updateCall((prev) => ({
                            ...prev,
                            path_variables: prev.path_variables.map((x) =>
                              x.key === pv.key ? { ...x, value: editVal } : x,
                            ),
                          }));
                          setEditingPathKey(null);
                        } else if (e.key === "Escape") {
                          setEditingPathKey(null);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnPrimary}`}
                      style={{ height: 26, padding: "0 9px", fontSize: 11.5 }}
                      onClick={() => {
                        ctrl.updateCall((prev) => ({
                          ...prev,
                          path_variables: prev.path_variables.map((x) =>
                            x.key === pv.key ? { ...x, value: editVal } : x,
                          ),
                        }));
                        setEditingPathKey(null);
                      }}
                    >
                      Salva
                    </button>
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnQuiet}`}
                      style={{ height: 26, padding: "0 7px", fontSize: 11.5 }}
                      onClick={() => setEditingPathKey(null)}
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <div className={styles.compactVarVals}>
                    <code className={styles.valCode} style={{ color: "var(--text)", fontSize: 11.5 }}>
                      {pv.value || "—"}
                    </code>
                  </div>
                )}
              </div>
            );
          })}
        </>
      ) : null}
    </div>
  );
}

/* Full-page Master-Detail History View (shared by D and E full-page mode) */
export function FullHistoryView({
  ctrl,
  onOpenTransaction,
  onReopenedToEditor,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
  onReopenedToEditor: () => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(() => ctrl.history[0]?.id ?? null);
  const active = ctrl.filteredHistory.find((h) => h.id === selectedId) ?? ctrl.filteredHistory[0] ?? null;

  return (
    <div className={styles.historyView}>
      <div className={styles.historyFilters}>
        <input
          type="text"
          className={styles.filterInput}
          placeholder="transaction id"
          aria-label="Filtra per transaction id"
          value={ctrl.historyFilter.transaction}
          onChange={(e) => ctrl.setHistoryFilter({ transaction: e.target.value })}
        />
        <input
          type="text"
          className={styles.filterInput}
          placeholder="percorso, es. /token"
          aria-label="Filtra per percorso"
          value={ctrl.historyFilter.path}
          onChange={(e) => ctrl.setHistoryFilter({ path: e.target.value })}
        />
        <input
          type="text"
          className={styles.filterInput}
          style={{ minWidth: 150 }}
          placeholder="stato: 200, 4xx, errore"
          aria-label="Filtra per stato"
          value={ctrl.historyFilter.status}
          onChange={(e) => ctrl.setHistoryFilter({ status: e.target.value })}
        />
        <span className={styles.grow} />
        <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
          {ctrl.filteredHistory.length} chiamate · restano 30 giorni
        </span>
      </div>

      <div className={styles.masterDetail}>
        <div className={styles.masterList} role="listbox" aria-label="Cronologia chiamate">
          {ctrl.filteredHistory.map((h) => {
            const sel = active?.id === h.id;
            return (
              <button
                key={h.id}
                type="button"
                role="option"
                aria-selected={sel}
                className={`${styles.masterItem} ${sel ? styles.masterItemSelected : ""}`}
                onClick={() => setSelectedId(h.id)}
              >
                <div className={styles.masterTop}>
                  <span className="mono">{formatHhMmSs(h.at)}</span>
                  <HttpStatusBadge status={h.response?.status ?? null} />
                  <EnvBadge env={h.destination} />
                  <span className={styles.grow} />
                  <span>{h.postmanEnvironment}</span>
                </div>
                <div className={styles.masterUrl}>
                  <strong>{h.sent?.method ?? h.call.method}</strong> {h.sent?.url ?? h.call.url}
                </div>
                {h.transaction ? (
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>
                    {h.transaction}
                  </div>
                ) : null}
              </button>
            );
          })}
          {ctrl.filteredHistory.length === 0 ? (
            <p style={{ padding: 18, color: "var(--muted)", fontSize: 13.5 }}>Nessuna chiamata con questi filtri.</p>
          ) : null}
        </div>

        {active ? (
          <div className={styles.fullCard}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                {active.collection.name} › {active.item.name}
              </span>
              <span className={styles.grow} />
              <button
                type="button"
                className="btn"
                onClick={() => {
                  ctrl.reopenFromHistory(active.id);
                  onReopenedToEditor();
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Riapri nell&apos;editor
              </button>
              <button type="button" className="btn" onClick={() => ctrl.saveFromHistory(active.id)}>
                <Save size={14} aria-hidden="true" />
                Salva nella collection
              </button>
            </div>
            <ResponseInspector
              entry={active}
              revealed={ctrl.resultRevealed}
              onToggleReveal={ctrl.toggleResultReveal}
              onOpenTransaction={onOpenTransaction}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
