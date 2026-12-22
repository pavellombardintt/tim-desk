import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createCollections,
  createInitialHistory,
  createLoginSequences,
  createLoginSessions,
  createPostmanEnvs,
  scenarioDefaults,
} from "./fakeData";
import type {
  CallDefinition,
  CallResultEntry,
  CollectionDoc,
  KvRow,
  LoginSequence,
  LoginSession,
  OpenCallTab,
  PostmanEnvDoc,
  PrototypeScenario,
  SelectedCallRef,
  TimEnvironment,
  TreeCallNode,
  TreeNode,
} from "./types";

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function findCallNode(
  collections: CollectionDoc[],
  collectionId: string | null,
  path: string | null,
): { collection: CollectionDoc; node: TreeCallNode } | null {
  if (!collectionId || !path) return null;
  const col = collections.find((c) => c.id === collectionId);
  if (!col) return null;
  const walk = (nodes: TreeNode[]): TreeCallNode | null => {
    for (const n of nodes) {
      if (n.kind === "call" && n.path === path) return n;
      if (n.kind === "folder") {
        const hit = walk(n.items);
        if (hit) return hit;
      }
    }
    return null;
  };
  const found = walk(col.items);
  return found ? { collection: col, node: found } : null;
}

export function listAllCalls(collections: CollectionDoc[]): Array<{
  collectionId: string;
  collectionName: string;
  path: string;
  name: string;
  method: TreeCallNode["method"];
}> {
  const out: Array<{
    collectionId: string;
    collectionName: string;
    path: string;
    name: string;
    method: TreeCallNode["method"];
  }> = [];
  const walk = (col: CollectionDoc, nodes: TreeNode[]) => {
    for (const n of nodes) {
      if (n.kind === "call") {
        out.push({
          collectionId: col.id,
          collectionName: col.name,
          path: n.path,
          name: n.name,
          method: n.method,
        });
      } else {
        walk(col, n.items);
      }
    }
  };
  for (const c of collections) walk(c, c.items);
  return out;
}

function parseQuery(url: string): KvRow[] {
  const clean = url.split("#")[0] ?? "";
  const idx = clean.indexOf("?");
  if (idx < 0 || idx === clean.length - 1) return [];
  return clean
    .slice(idx + 1)
    .split("&")
    .map((p) => {
      const eq = p.indexOf("=");
      return {
        key: eq < 0 ? p : p.slice(0, eq),
        value: eq < 0 ? "" : p.slice(eq + 1),
        enabled: true,
      };
    });
}

function syncUrlFromQuery(url: string, query: KvRow[]): string {
  const base = url.split("?")[0] ?? url;
  const active = query.filter((q) => q.enabled);
  if (!active.length) return base;
  const qs = active.map((q) => (q.value === "" ? q.key : `${q.key}=${q.value}`)).join("&");
  return `${base}?${qs}`;
}

function syncPathVars(url: string, prev: CallDefinition["path_variables"]): CallDefinition["path_variables"] {
  const path = url.split("?")[0] ?? "";
  const names = [...path.matchAll(/\/:([A-Za-z0-9_.-]+)(?=\/|$)/g)].map((m) => m[1]);
  return names.map((k) => prev.find((v) => v.key === k) ?? { key: k, value: "" });
}

export interface LoginSessionView {
  sequence: LoginSequence;
  session: LoginSession | null;
  status: "valid" | "expiring" | "expired" | "unknown" | "superseded" | "missing";
  remainingSeconds: number | null;
  /** Exact glossary label example: "Login Mailbot · EVO · scade fra 14:32" */
  summaryLine: string;
  /** Mutual exclusion peers sharing the same session variable. */
  conflictsWith: LoginSequence[];
}

export function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function formatHhMm(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatHhMmSs(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export interface ResolvedDestination {
  url: string;
  host: string | null;
  destination: TimEnvironment;
}

export interface ExpiredSendPrompt {
  sessionView: LoginSessionView;
}

export interface CallsPrototypeController {
  now: number;
  scenario: PrototypeScenario;
  collections: CollectionDoc[];
  postmanEnvs: PostmanEnvDoc[];
  selectedEnvName: string;
  selectedEnv: PostmanEnvDoc | null;
  selectEnv: (name: string) => void;

  selectedRef: SelectedCallRef | null;
  selectedCallNode: TreeCallNode | null;
  draftCall: CallDefinition | null;
  dirty: boolean;
  openTabs: OpenCallTab[];
  activeTabId: string | null;
  dirtyCallKeys: Set<string>;
  openCallInTab: (collectionId: string, path: string) => void;
  activateTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  saveTabById: (tabId: string) => void;
  isTabDirty: (tab: OpenCallTab) => boolean;
  selectCall: (collectionId: string, path: string, force?: boolean) => void;
  updateCall: (updater: (prev: CallDefinition) => CallDefinition) => void;
  updateUrl: (nextUrl: string) => void;
  updateQuery: (nextQuery: KvRow[]) => void;
  formatJsonBody: () => void;
  saveDraft: () => void;

  destination: ResolvedDestination | null;
  sending: boolean;
  runningLoginId: string | null;
  expiredPrompt: ExpiredSendPrompt | null;
  dismissExpiredPrompt: () => void;
  requestSend: () => void;
  sendNow: (mode: "normal" | "relogin_and_send" | "send_anyway") => void;

  activeResult: CallResultEntry | null;
  setActiveResult: (entry: CallResultEntry | null) => void;
  resultRevealed: boolean;
  toggleResultReveal: () => void;

  history: CallResultEntry[];
  historyFilter: { transaction: string; path: string; status: string };
  setHistoryFilter: (patch: Partial<{ transaction: string; path: string; status: string }>) => void;
  filteredHistory: CallResultEntry[];
  reopenFromHistory: (entryId: number) => void;
  saveFromHistory: (entryId: number) => void;

  varsRevealed: boolean;
  toggleVarsReveal: () => void;
  setVarCurrent: (key: string, value: string) => void;
  resetEnvCurrentVars: () => void;

  sequences: LoginSequence[];
  sessionViews: LoginSessionView[];
  activeCallSession: LoginSessionView | null;
  runLoginSequence: (sequenceId: string) => void;
  saveLoginSequence: (seq: LoginSequence) => void;
  deleteLoginSequence: (sequenceId: string) => void;

  importMockFile: () => void;
  banner: { kind: "ok" | "err"; text: string } | null;
  clearBanner: () => void;
}

function isTabDirtyFn(tab: OpenCallTab): boolean {
  return tab.savedSnapshot === null || JSON.stringify(tab.draftCall) !== tab.savedSnapshot;
}

function buildInitialTabs(
  scenario: PrototypeScenario,
  cols: CollectionDoc[],
  hist: CallResultEntry[],
): OpenCallTab[] {
  const d = scenarioDefaults(scenario);
  if (!d.hasCollections || !d.selectedCollectionId || !d.selectedPath) return [];
  const found = findCallNode(cols, d.selectedCollectionId, d.selectedPath);
  if (!found) return [];
  const cloned = deepClone(found.node.call);
  const initialRes = d.initialResultId !== null ? hist.find((h) => h.id === d.initialResultId) ?? null : null;
  return [
    {
      id: `${found.collection.id}:${found.node.path}`,
      ref: { collectionId: found.collection.id, path: found.node.path, name: found.node.name },
      draftCall: cloned,
      savedSnapshot: JSON.stringify(cloned),
      activeResult: initialRes,
      resultRevealed: false,
    },
  ];
}

export function useCallsPrototype(
  scenario: PrototypeScenario,
  onTransactionChange?: (txId: string, env: "collaudo" | "produzione") => void,
  onToast?: (msg: string) => void,
): CallsPrototypeController {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [collections, setCollections] = useState<CollectionDoc[]>(() =>
    scenarioDefaults(scenario).hasCollections ? createCollections() : [],
  );
  const [postmanEnvs, setPostmanEnvs] = useState<PostmanEnvDoc[]>(() =>
    scenarioDefaults(scenario).hasCollections ? createPostmanEnvs() : [],
  );
  const [selectedEnvName, setSelectedEnvName] = useState<string>(() => scenarioDefaults(scenario).envName);

  const [sequences, setSequences] = useState<LoginSequence[]>(() => createLoginSequences());
  const [sessions, setSessions] = useState<LoginSession[]>(() =>
    createLoginSessions(Math.floor(Date.now() / 1000)),
  );
  const [history, setHistory] = useState<CallResultEntry[]>(() => {
    const d = scenarioDefaults(scenario);
    return d.hasCollections ? createInitialHistory(Math.floor(Date.now() / 1000)) : [];
  });

  const [openTabs, setOpenTabs] = useState<OpenCallTab[]>(() => {
    const d = scenarioDefaults(scenario);
    const cols = d.hasCollections ? createCollections() : [];
    const hist = d.hasCollections ? createInitialHistory(Math.floor(Date.now() / 1000)) : [];
    return buildInitialTabs(scenario, cols, hist);
  });
  const [activeTabId, setActiveTabId] = useState<string | null>(() => {
    const d = scenarioDefaults(scenario);
    if (!d.hasCollections || !d.selectedCollectionId || !d.selectedPath) return null;
    return `${d.selectedCollectionId}:${d.selectedPath}`;
  });

  const [varsRevealed, setVarsRevealed] = useState(false);
  const [historyFilter, setHistoryFilterState] = useState({ transaction: "", path: "", status: "" });
  const [sending, setSending] = useState(false);
  const [runningLoginId, setRunningLoginId] = useState<string | null>(null);
  const [expiredPrompt, setExpiredPrompt] = useState<ExpiredSendPrompt | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Reset state cleanly when scenario switches in the prototype bar.
  useEffect(() => {
    const freshNow = Math.floor(Date.now() / 1000);
    setNow(freshNow);
    const d = scenarioDefaults(scenario);
    const cols = d.hasCollections ? createCollections() : [];
    const envs = d.hasCollections ? createPostmanEnvs() : [];
    const hist = d.hasCollections ? createInitialHistory(freshNow) : [];
    const tabs = buildInitialTabs(scenario, cols, hist);
    setCollections(cols);
    setPostmanEnvs(envs);
    setSelectedEnvName(d.envName);
    setSequences(createLoginSequences());
    setSessions(createLoginSessions(freshNow));
    setHistory(hist);
    setOpenTabs(tabs);
    setActiveTabId(tabs[0]?.id ?? null);
    setVarsRevealed(false);
    setExpiredPrompt(null);
    setBanner(null);
    setHistoryFilterState({ transaction: "", path: "", status: "" });
  }, [scenario]);

  // Live 1-second clock for login countdowns.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeTab = useMemo(
    () => openTabs.find((t) => t.id === activeTabId) ?? openTabs[0] ?? null,
    [openTabs, activeTabId],
  );

  const selectedRef = activeTab?.ref ?? null;
  const draftCall = activeTab?.draftCall ?? null;
  const activeResult = activeTab?.activeResult ?? null;
  const resultRevealed = activeTab?.resultRevealed ?? false;
  const dirty = activeTab ? isTabDirtyFn(activeTab) : false;

  const dirtyCallKeys = useMemo(() => {
    const set = new Set<string>();
    for (const tab of openTabs) {
      if (isTabDirtyFn(tab)) set.add(`${tab.ref.collectionId}:${tab.ref.path}`);
    }
    return set;
  }, [openTabs]);

  const patchActiveTab = useCallback(
    (updater: (tab: OpenCallTab) => OpenCallTab) => {
      setOpenTabs((prev) => {
        const targetId = activeTab?.id;
        if (!targetId) return prev;
        return prev.map((t) => (t.id === targetId ? updater(t) : t));
      });
    },
    [activeTab?.id],
  );

  const setActiveResult = useCallback(
    (entry: CallResultEntry | null) => {
      patchActiveTab((t) => ({ ...t, activeResult: entry, resultRevealed: false }));
    },
    [patchActiveTab],
  );

  const toggleResultReveal = useCallback(() => {
    patchActiveTab((t) => ({ ...t, resultRevealed: !t.resultRevealed }));
  }, [patchActiveTab]);

  const selectedEnv = useMemo(
    () => postmanEnvs.find((e) => e.name === selectedEnvName) ?? null,
    [postmanEnvs, selectedEnvName],
  );

  const selectedCallNode = useMemo(() => {
    if (!selectedRef) return null;
    return findCallNode(collections, selectedRef.collectionId, selectedRef.path)?.node ?? null;
  }, [collections, selectedRef]);

  // Multi-tab open: focuses existing tab if open, otherwise appends a new tab without touching other drafts.
  const openCallInTab = useCallback(
    (collectionId: string, path: string) => {
      const tabId = `${collectionId}:${path}`;
      const existing = openTabs.find((t) => t.id === tabId);
      if (existing) {
        setActiveTabId(existing.id);
        setBanner(null);
        return;
      }
      const found = findCallNode(collections, collectionId, path);
      if (!found) return;
      const cloned = deepClone(found.node.call);
      const lastForItem = history.find((h) => h.collection.id === collectionId && h.item.path === path) ?? null;
      const nextTab: OpenCallTab = {
        id: tabId,
        ref: { collectionId: found.collection.id, path: found.node.path, name: found.node.name },
        draftCall: cloned,
        savedSnapshot: JSON.stringify(cloned),
        activeResult: lastForItem,
        resultRevealed: false,
      };
      setOpenTabs((prev) => [...prev, nextTab]);
      setActiveTabId(tabId);
      setBanner(null);
    },
    [openTabs, collections, history],
  );

  const closeTab = useCallback(
    (tabId: string) => {
      setOpenTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === tabId);
        if (idx === -1) return prev;
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback?.id ?? null);
        }
        return next;
      });
    },
    [activeTabId],
  );

  // Single-call replace (kept for Variants A-D backwards compatibility).
  const selectCall = useCallback(
    (collectionId: string, path: string) => {
      const found = findCallNode(collections, collectionId, path);
      if (!found) return;
      const cloned = deepClone(found.node.call);
      const tabId = `${collectionId}:${path}`;
      const lastForItem = history.find((h) => h.collection.id === collectionId && h.item.path === path) ?? null;
      setOpenTabs([
        {
          id: tabId,
          ref: { collectionId: found.collection.id, path: found.node.path, name: found.node.name },
          draftCall: cloned,
          savedSnapshot: JSON.stringify(cloned),
          activeResult: lastForItem,
          resultRevealed: false,
        },
      ]);
      setActiveTabId(tabId);
      setBanner(null);
    },
    [collections, history],
  );

  const updateCall = useCallback(
    (updater: (prev: CallDefinition) => CallDefinition) => {
      patchActiveTab((t) => ({ ...t, draftCall: updater(t.draftCall) }));
    },
    [patchActiveTab],
  );

  const updateUrl = useCallback(
    (nextUrl: string) => {
      patchActiveTab((t) => {
        const prev = t.draftCall;
        const parsed = parseQuery(nextUrl);
        const nextQuery: KvRow[] = [];
        let idx = 0;
        for (const q of prev.query) {
          if (!q.enabled) {
            nextQuery.push(q);
          } else if (idx < parsed.length) {
            nextQuery.push(parsed[idx++]);
          }
        }
        while (idx < parsed.length) nextQuery.push(parsed[idx++]);
        return {
          ...t,
          draftCall: {
            ...prev,
            url: nextUrl,
            query: nextQuery,
            path_variables: syncPathVars(nextUrl, prev.path_variables),
          },
        };
      });
    },
    [patchActiveTab],
  );

  const updateQuery = useCallback(
    (nextQuery: KvRow[]) => {
      patchActiveTab((t) => ({
        ...t,
        draftCall: {
          ...t.draftCall,
          query: nextQuery,
          url: syncUrlFromQuery(t.draftCall.url, nextQuery),
        },
      }));
    },
    [patchActiveTab],
  );

  const formatJsonBody = useCallback(() => {
    patchActiveTab((t) => {
      try {
        const pretty = JSON.stringify(JSON.parse(t.draftCall.body.raw), null, 2);
        setBanner(null);
        return { ...t, draftCall: { ...t.draftCall, body: { ...t.draftCall.body, raw: pretty } } };
      } catch (err) {
        setBanner({ kind: "err", text: `Il body non è JSON valido: ${(err as Error).message}` });
        return t;
      }
    });
  }, [patchActiveTab]);

  const saveTabById = useCallback(
    (tabId: string) => {
      const target = openTabs.find((t) => t.id === tabId);
      if (!target) return;
      const updatedCall = deepClone(target.draftCall);
      const updateTree = (nodes: TreeNode[]): TreeNode[] =>
        nodes.map((n) => {
          if (n.kind === "call" && n.path === target.ref.path) {
            return { ...n, method: updatedCall.method, call: updatedCall };
          }
          if (n.kind === "folder") return { ...n, items: updateTree(n.items) };
          return n;
        });
      setCollections((prev) =>
        prev.map((c) => (c.id === target.ref.collectionId ? { ...c, items: updateTree(c.items) } : c)),
      );
      setOpenTabs((prev) =>
        prev.map((t) => (t.id === tabId ? { ...t, savedSnapshot: JSON.stringify(updatedCall) } : t)),
      );
      setBanner({ kind: "ok", text: `«${target.ref.name}» salvata nella collection.` });
      onToast?.(`«${target.ref.name}» salvata nella collection`);
    },
    [openTabs, onToast],
  );

  const saveDraft = useCallback(() => {
    if (!activeTab) return;
    saveTabById(activeTab.id);
  }, [activeTab, saveTabById]);

  // Resolve URL against selected Postman environment variables + path variables.
  const destination = useMemo<ResolvedDestination | null>(() => {
    if (!draftCall) return null;
    const scope: Record<string, string> = {};
    if (selectedEnv) {
      for (const v of selectedEnv.variables) {
        scope[v.key] = v.current !== null ? v.current : v.initial ?? "";
      }
    }
    let resolved = draftCall.url.replace(/\{\{([^{}]+)\}\}/g, (m, key: string) =>
      key in scope && scope[key] !== "" ? scope[key] : m,
    );
    for (const pv of draftCall.path_variables) {
      if (pv.value) {
        resolved = resolved.replace(new RegExp(`/:${pv.key}(?=/|\\?|$)`), `/${pv.value}`);
      }
    }
    let host: string | null = null;
    try {
      host = new URL(resolved.includes("://") ? resolved : `https://${resolved}`).hostname;
    } catch {
      host = null;
    }
    let env: TimEnvironment = null;
    if (host) {
      if (host === "api.tim.it" || host.includes("prod") || host.includes("green")) {
        env = "produzione";
      } else if (host.includes("evo") || host.includes("collaudo")) {
        env = "collaudo";
      }
    }
    return { url: resolved, host, destination: env };
  }, [draftCall, selectedEnv]);

  // Compute LoginSessionView for each sequence in the chosen Postman environment.
  const sessionViews = useMemo<LoginSessionView[]>(() => {
    if (!selectedEnvName) return [];
    return sequences.map((seq) => {
      const conflictsWith = sequences.filter(
        (other) => other.id !== seq.id && other.sessionVariable === seq.sessionVariable,
      );
      const sess =
        sessions.find(
          (s) => s.sequenceId === seq.id && s.postmanEnvironment === selectedEnvName,
        ) ?? null;

      if (!sess || sess.loggedInAt === null) {
        return {
          sequence: seq,
          session: sess,
          status: "missing",
          remainingSeconds: null,
          summaryLine: `${seq.name} · ${selectedEnvName} · mai eseguito`,
          conflictsWith,
        };
      }

      if (sess.supersededBy) {
        const winner = sequences.find((x) => x.id === sess.supersededBy)?.name ?? "altra sequenza";
        return {
          sequence: seq,
          session: sess,
          status: "superseded",
          remainingSeconds: null,
          summaryLine: `${seq.name} · ${selectedEnvName} · sostituito da ${winner}`,
          conflictsWith,
        };
      }

      if (sess.expiresAt === null) {
        return {
          sequence: seq,
          session: sess,
          status: "unknown",
          remainingSeconds: null,
          summaryLine: `${seq.name} · ${selectedEnvName} · login alle ${formatHhMm(sess.loggedInAt)}`,
          conflictsWith,
        };
      }

      const rem = sess.expiresAt - now;
      if (rem <= 0) {
        return {
          sequence: seq,
          session: sess,
          status: "expired",
          remainingSeconds: 0,
          summaryLine: `${seq.name} · ${selectedEnvName} · scaduto alle ${formatHhMm(sess.expiresAt)}`,
          conflictsWith,
        };
      }

      const status = rem <= 180 ? "expiring" : "valid";
      return {
        sequence: seq,
        session: sess,
        status,
        remainingSeconds: rem,
        summaryLine: `${seq.name} · ${selectedEnvName} · scade fra ${formatMmSs(rem)}`,
        conflictsWith,
      };
    });
  }, [sequences, sessions, selectedEnvName, now]);

  // Identify which login session the currently open call uses (by Bearer {{var}} or node metadata).
  const activeCallSession = useMemo<LoginSessionView | null>(() => {
    if (!draftCall || !selectedEnvName) return null;
    const tokenMatch = draftCall.auth.type === "bearer" ? draftCall.auth.token.match(/\{\{([^{}]+)\}\}/) : null;
    const varName = tokenMatch?.[1] ?? selectedCallNode?.usesSessionVar ?? null;
    if (!varName) return null;
    const candidates = sessionViews.filter((sv) => sv.sequence.sessionVariable === varName);
    if (!candidates.length) return null;
    return candidates.find((sv) => sv.status !== "superseded") ?? candidates[0];
  }, [draftCall, selectedCallNode, selectedEnvName, sessionViews]);

  const executeLogin = useCallback(
    (sequenceId: string, onDone?: () => void) => {
      if (!selectedEnvName) return;
      const seq = sequences.find((s) => s.id === sequenceId);
      if (!seq) return;
      setRunningLoginId(sequenceId);
      window.setTimeout(() => {
        const ts = Math.floor(Date.now() / 1000);
        const duration =
          seq.durationSeconds !== null
            ? seq.durationSeconds
            : seq.id === "seq-dcc"
              ? 1800
              : null;
        const expirySource =
          seq.durationSeconds !== null
            ? "duration"
            : seq.id === "seq-dcc"
              ? "expires_in"
              : "unknown";

        setSessions((prev) => {
          const peers = new Set(
            sequences
              .filter((other) => other.id !== seq.id && other.sessionVariable === seq.sessionVariable)
              .map((o) => o.id),
          );
          const next = prev
            .filter((s) => !(s.sequenceId === seq.id && s.postmanEnvironment === selectedEnvName))
            .map((s) =>
              s.postmanEnvironment === selectedEnvName && peers.has(s.sequenceId)
                ? { ...s, supersededBy: seq.id }
                : s,
            );
          next.push({
            sequenceId: seq.id,
            postmanEnvironment: selectedEnvName,
            loggedInAt: ts,
            expiresAt: duration !== null ? ts + duration : null,
            expirySource,
            supersededBy: null,
          });
          return next;
        });

        // Update current value of sessionVariable in the chosen Postman environment.
        const freshToken = `tok_${seq.id.replace("seq-", "")}_${selectedEnvName.toLowerCase().replace(/\s+/g, "")}_${ts.toString(36)}`;
        setPostmanEnvs((prev) =>
          prev.map((env) =>
            env.name !== selectedEnvName
              ? env
              : {
                  ...env,
                  variables: env.variables.map((v) =>
                    v.key === seq.sessionVariable ? { ...v, current: freshToken } : v,
                  ),
                },
          ),
        );

        setRunningLoginId(null);
        onToast?.(`${seq.name} · ${selectedEnvName} aggiornato`);
        onDone?.();
      }, 420);
    },
    [selectedEnvName, sequences, onToast],
  );

  const performSend = useCallback(
    (forceExpiredFailure: boolean) => {
      if (!selectedRef || !draftCall || !destination) return;
      setSending(true);
      setBanner(null);

      window.setTimeout(() => {
        const ts = Math.floor(Date.now() / 1000);
        const nextId = Math.max(100, ...history.map((h) => h.id)) + 1;
        const txHeader = draftCall.headers.find(
          (h) => h.enabled && ["transactionid", "xtransactionid"].includes(h.key.toLowerCase().replace(/[-_]/g, "")),
        );
        const txId = txHeader?.value.trim() || `tx-20261222-${nextId.toString(16)}a4`;
        const col = collections.find((c) => c.id === selectedRef.collectionId);
        const is401 = forceExpiredFailure;
        const entry: CallResultEntry = {
          id: nextId,
          at: ts,
          collection: { id: selectedRef.collectionId, name: col?.name ?? "Collection" },
          item: { path: selectedRef.path, name: selectedRef.name },
          postmanEnvironment: selectedEnvName || null,
          destination: destination.destination,
          call: deepClone(draftCall),
          sent: {
            method: draftCall.method,
            url: destination.url,
            headers: [
              ...draftCall.headers
                .filter((h) => h.enabled && h.key.trim())
                .map((h) => ({
                  key: h.key,
                  value: /key|auth|secret|token/i.test(h.key) ? "***" : h.value,
                  sensitive: /key|auth|secret|token/i.test(h.key),
                  revealedValue: h.value,
                })),
              ...(draftCall.auth.type === "bearer"
                ? [
                    {
                      key: "Authorization",
                      value: "Bearer ***",
                      sensitive: true,
                      revealedValue: `Bearer ${draftCall.auth.token}`,
                    },
                  ]
                : []),
            ],
            body: draftCall.body.mode === "json" || draftCall.body.mode === "raw" ? draftCall.body.raw : "",
          },
          response: is401
            ? {
                status: 401,
                reason: "Unauthorized",
                headers: [
                  { key: "content-type", value: "application/json" },
                  { key: "www-authenticate", value: 'Bearer error="invalid_token"' },
                ],
                body: JSON.stringify(
                  {
                    error: "token_expired",
                    message: "Token scaduto: rifai il login prima di inviare.",
                    transactionId: txId,
                  },
                  null,
                  2,
                ),
                size: 128,
              }
            : {
                status: draftCall.method === "POST" ? 201 : 200,
                reason: draftCall.method === "POST" ? "Created" : "OK",
                headers: [
                  { key: "content-type", value: "application/json; charset=utf-8" },
                  { key: "x-bff-version", value: destination.destination === "produzione" ? "3.13.9" : "3.14.2-evo" },
                  { key: "x-transaction-id", value: txId },
                ],
                body: JSON.stringify(
                  {
                    ok: true,
                    endpoint: selectedRef.name,
                    environment: destination.destination ?? "esterno",
                    transactionId: txId,
                    sessionRef: activeCallSession ? `{{${activeCallSession.sequence.sessionVariable}}}` : undefined,
                    timestamp: new Date(ts * 1000).toISOString(),
                  },
                  null,
                  2,
                ),
                revealedBody: JSON.stringify(
                  {
                    ok: true,
                    endpoint: selectedRef.name,
                    environment: destination.destination ?? "esterno",
                    transactionId: txId,
                    sessionRef: "tok_live_unmasked_99210af34c",
                    timestamp: new Date(ts * 1000).toISOString(),
                  },
                  null,
                  2,
                ),
                size: 248,
              },
          durationMs: is401 ? 86 : 194,
          console: is401
            ? [{ level: "warn", text: "[test] HTTP 401 — inviata comunque con login scaduto" }]
            : [{ level: "info", text: `[pre-request] TransactionId: ${txId}` }],
          changed: [],
          filled:
            draftCall.headers.some((h) => h.value.includes("DCC Api Key"))
              ? [{ variable: "DCC Api Key", secret: "DCC_API_KEY" }]
              : [],
          transaction: txId,
          error: null,
        };

        setHistory((prev) => [entry, ...prev]);
        setActiveResult(entry);
        setSending(false);
        if (destination.destination) {
          onTransactionChange?.(txId, destination.destination);
        }
        onToast?.(
          is401
            ? "401 Unauthorized (token scaduto)"
            : `${entry.response?.status} ${entry.response?.reason} · ${entry.durationMs} ms`,
        );
      }, 360);
    },
    [
      selectedRef,
      draftCall,
      destination,
      history,
      collections,
      selectedEnvName,
      activeCallSession,
      onTransactionChange,
      onToast,
    ],
  );

  const requestSend = useCallback(() => {
    if (sending || !draftCall) return;
    if (activeCallSession && activeCallSession.status === "expired") {
      setExpiredPrompt({ sessionView: activeCallSession });
      return;
    }
    performSend(false);
  }, [sending, draftCall, activeCallSession, performSend]);

  const sendNow = useCallback(
    (mode: "normal" | "relogin_and_send" | "send_anyway") => {
      const prompt = expiredPrompt;
      setExpiredPrompt(null);
      if (mode === "relogin_and_send" && prompt) {
        executeLogin(prompt.sessionView.sequence.id, () => performSend(false));
      } else if (mode === "send_anyway") {
        performSend(true);
      } else {
        performSend(false);
      }
    },
    [expiredPrompt, executeLogin, performSend],
  );

  const setHistoryFilter = useCallback(
    (patch: Partial<{ transaction: string; path: string; status: string }>) => {
      setHistoryFilterState((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const filteredHistory = useMemo(() => {
    const fTx = historyFilter.transaction.trim().toLowerCase();
    const fPath = historyFilter.path.trim().toLowerCase();
    const fStatus = historyFilter.status.trim().toLowerCase();
    return history.filter((entry) => {
      if (fTx && !(entry.transaction ?? "").toLowerCase().includes(fTx)) return false;
      if (fPath) {
        const rawUrl = entry.sent?.url ?? entry.call.url ?? "";
        if (!rawUrl.toLowerCase().includes(fPath)) return false;
      }
      if (fStatus) {
        const st = entry.response?.status ?? null;
        if (fStatus === "errore" || fStatus === "error") {
          if (st !== null) return false;
        } else if (st === null) {
          return false;
        } else if (fStatus.length === 3 && fStatus.endsWith("xx")) {
          if (String(st)[0] !== fStatus[0]) return false;
        } else if (String(st) !== fStatus) {
          return false;
        }
      }
      return true;
    });
  }, [history, historyFilter]);

  const reopenFromHistory = useCallback(
    (entryId: number) => {
      const entry = history.find((h) => h.id === entryId);
      if (!entry) return;
      const tabId = `hist:${entry.id}`;
      const existing = openTabs.find((t) => t.id === tabId);
      if (existing) {
        setActiveTabId(tabId);
      } else {
        const nextTab: OpenCallTab = {
          id: tabId,
          ref: {
            collectionId: entry.collection.id,
            path: entry.item.path,
            name: entry.item.name,
          },
          draftCall: deepClone(entry.call),
          savedSnapshot: null,
          activeResult: entry,
          resultRevealed: false,
          fromHistoryAt: entry.at,
        };
        setOpenTabs((prev) => [...prev, nextTab]);
        setActiveTabId(tabId);
      }
      if (entry.postmanEnvironment) {
        setSelectedEnvName(entry.postmanEnvironment);
      }
      setBanner({
        kind: "ok",
        text: `Riaperta la chiamata delle ${formatHhMmSs(entry.at)} in una nuova scheda: Salva la scrive nella collection.`,
      });
      onToast?.("Chiamata riaperta in una nuova scheda");
    },
    [history, openTabs, onToast],
  );

  const saveFromHistory = useCallback(
    (entryId: number) => {
      const entry = history.find((h) => h.id === entryId);
      if (!entry) return;
      setBanner({ kind: "ok", text: `«${entry.item.name}» salvata nella collection ${entry.collection.name}.` });
      onToast?.("Salvata nella collection");
    },
    [history, onToast],
  );

  const setVarCurrent = useCallback(
    (key: string, value: string) => {
      if (!selectedEnvName) return;
      setPostmanEnvs((prev) =>
        prev.map((env) => {
          if (env.name !== selectedEnvName) return env;
          const exists = env.variables.some((v) => v.key === key);
          return {
            ...env,
            variables: exists
              ? env.variables.map((v) => (v.key === key ? { ...v, current: value } : v))
              : [
                  ...env.variables,
                  { key, initial: null, current: value, secret: false, deskSecret: null },
                ],
          };
        }),
      );
      onToast?.(`Valore corrente di ${key} salvato`);
    },
    [selectedEnvName, onToast],
  );

  const resetEnvCurrentVars = useCallback(() => {
    if (!selectedEnvName) return;
    setPostmanEnvs((prev) =>
      prev.map((env) =>
        env.name !== selectedEnvName
          ? env
          : { ...env, variables: env.variables.map((v) => ({ ...v, current: null })) },
      ),
    );
    setSessions((prev) => prev.filter((s) => s.postmanEnvironment !== selectedEnvName));
    onToast?.(`Valori correnti di ${selectedEnvName} svuotati`);
  }, [selectedEnvName, onToast]);

  const saveLoginSequence = useCallback(
    (seq: LoginSequence) => {
      setSequences((prev) => {
        const exists = prev.some((s) => s.id === seq.id);
        return exists ? prev.map((s) => (s.id === seq.id ? seq : s)) : [...prev, seq];
      });
      onToast?.(`Sequenza «${seq.name}» salvata`);
    },
    [onToast],
  );

  const deleteLoginSequence = useCallback(
    (sequenceId: string) => {
      setSequences((prev) => prev.filter((s) => s.id !== sequenceId));
      setSessions((prev) => prev.filter((s) => s.sequenceId !== sequenceId));
      onToast?.("Sequenza di login rimossa");
    },
    [onToast],
  );

  const importMockFile = useCallback(() => {
    if (collections.length === 0) {
      const freshNow = Math.floor(Date.now() / 1000);
      const cols = createCollections();
      const envs = createPostmanEnvs();
      setCollections(cols);
      setPostmanEnvs(envs);
      setSelectedEnvName("EVO");
      setSessions(createLoginSessions(freshNow));
      const found = findCallNode(cols, "wf-bff", "1.0.0");
      if (found) {
        const cloned = deepClone(found.node.call);
        const tabId = `${found.collection.id}:${found.node.path}`;
        setOpenTabs([
          {
            id: tabId,
            ref: { collectionId: found.collection.id, path: found.node.path, name: found.node.name },
            draftCall: cloned,
            savedSnapshot: JSON.stringify(cloned),
            activeResult: null,
            resultRevealed: false,
          },
        ]);
        setActiveTabId(tabId);
      }
      setBanner({ kind: "ok", text: "Importati e tenuti dal Desk: wonderful-bff.json, EVO.postman_environment.json" });
      onToast?.("Collection e variabili importate");
      return;
    }
    setBanner({ kind: "ok", text: "Importato e tenuto dal Desk: mailbot-smoke.postman_collection.json" });
    onToast?.("File Postman importato");
  }, [collections.length, onToast]);

  return {
    now,
    scenario,
    collections,
    postmanEnvs,
    selectedEnvName,
    selectedEnv,
    selectEnv: setSelectedEnvName,

    selectedRef,
    selectedCallNode,
    draftCall,
    dirty,
    openTabs,
    activeTabId,
    dirtyCallKeys,
    openCallInTab,
    activateTab: setActiveTabId,
    closeTab,
    saveTabById,
    isTabDirty: isTabDirtyFn,
    selectCall,
    updateCall,
    updateUrl,
    updateQuery,
    formatJsonBody,
    saveDraft,

    destination,
    sending,
    runningLoginId,
    expiredPrompt,
    dismissExpiredPrompt: () => setExpiredPrompt(null),
    requestSend,
    sendNow,

    activeResult,
    setActiveResult,
    resultRevealed,
    toggleResultReveal,

    history,
    historyFilter,
    setHistoryFilter,
    filteredHistory,
    reopenFromHistory,
    saveFromHistory,

    varsRevealed,
    toggleVarsReveal: () => setVarsRevealed((v) => !v),
    setVarCurrent,
    resetEnvCurrentVars,

    sequences,
    sessionViews,
    activeCallSession,
    runLoginSequence: (id) => executeLogin(id),
    saveLoginSequence,
    deleteLoginSequence,

    importMockFile,
    banner,
    clearBanner: () => setBanner(null),
  };
}
