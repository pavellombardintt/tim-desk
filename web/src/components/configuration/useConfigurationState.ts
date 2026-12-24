import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatDateTime, formatMessage, resolveLanguage, type CodedMessage } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import type { ThemePreference } from "../../state/types";
import { useConfirmDialog } from "../ConfirmDialog";
import {
  FIELDS,
  RESTART_REQUIRED_PATHS,
  buildConfigPayload,
  flattenConfigDoc,
  parsePostmanJsonFile,
  validateField,
} from "./fields";
import type {
  ConfigGroup,
  DeskSecretItem,
  GuidedSetupSummary,
  HostClientItem,
  PostmanCandidate,
} from "./types";

const SECRET_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

interface RawSecretSlot {
  environment: "collaudo" | "produzione" | null;
  set: boolean;
  missing: boolean;
  set_at: number | null;
  last_used: number | null;
  last_rejected: number | null;
}

interface RawSecretItem {
  name: string;
  purpose: CodedMessage | string;
  network: boolean;
  mandatory: boolean;
  values: RawSecretSlot[];
}

interface RawSetupStatus {
  open: boolean;
  completed: number | null;
  resume: string;
  missing: Array<CodedMessage | string>;
}

interface RawHostClient {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  can_add: boolean;
}

export function slotKey(name: string, env: "collaudo" | "produzione" | null): string {
  return `${name}|${env ?? ""}`;
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("File read failed"));
    reader.readAsText(file);
  });
}

function mapRawClients(list: RawHostClient[] | undefined): HostClientItem[] {
  if (!Array.isArray(list)) return [];
  return list.map((c) => ({
    name: c.name,
    label: c.label,
    description: c.description,
    installed: Boolean(c.installed),
    canAdd: Boolean(c.can_add),
  }));
}

export function useConfigurationState() {
  const { locale, applyLocale, setLanguage, setThemePreference, saveThemePreference, showToast } = useDesk();
  const confirm = useConfirmDialog();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedValues, setSavedValues] = useState<Record<string, string>>(() => flattenConfigDoc({}));
  const [draft, setDraft] = useState<Record<string, string>>(() => flattenConfigDoc({}));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [rawSecrets, setRawSecrets] = useState<RawSecretItem[]>([]);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rawSetup, setRawSetup] = useState<RawSetupStatus>({
    open: false,
    completed: null,
    resume: "benvenuto",
    missing: [],
  });
  const [clients, setClients] = useState<HostClientItem[]>([]);
  const [clientsLoaded, setClientsLoaded] = useState(false);
  const [hostHelperPresent, setHostHelperPresent] = useState<boolean>(false);
  const [rawHelperMessage, setRawHelperMessage] = useState<CodedMessage | string>("");
  const [selectedClients, setSelectedClients] = useState<Record<string, boolean>>({});
  const [clientBusy, setClientBusy] = useState(false);
  const [clientOutput, setClientOutput] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [pageKeyRegeneratedAt, setPageKeyRegeneratedAt] = useState<number | null>(null);
  const [restartNoticePaths, setRestartNoticePaths] = useState<string[]>([]);

  // Postman scanner state
  const [pmCandidates, setPmCandidates] = useState<PostmanCandidate[]>([]);
  const [pmMessage, setPmMessage] = useState<string | null>(null);
  const [pmError, setPmError] = useState<string | null>(null);

  const savedThemeRef = useRef<ThemePreference>("");
  const draftThemeRef = useRef<ThemePreference>("");

  const readError = useCallback(
    async (res: Response): Promise<string> => {
      try {
        const data = (await res.json()) as { error?: CodedMessage | string };
        if (data?.error) return formatMessage(locale, data.error);
      } catch {
        // Non-JSON error body
      }
      return tUi(locale, "cfgErrGeneric");
    },
    [locale],
  );

  const fetchConfig = useCallback(async () => {
    const res = await fetch("/api/config");
    if (!res.ok) return null;
    const doc = (await res.json()) as Record<string, unknown>;
    const flat = flattenConfigDoc(doc);
    setSavedValues(flat);
    setDraft(flat);
    setFieldErrors({});
    const themePref = (flat["personal.theme"] === "light" || flat["personal.theme"] === "dark"
      ? flat["personal.theme"]
      : "") as ThemePreference;
    savedThemeRef.current = themePref;
    draftThemeRef.current = themePref;
    setThemePreference(themePref);
    return flat;
  }, [setThemePreference]);

  const fetchSecrets = useCallback(async () => {
    const res = await fetch("/api/secrets");
    if (!res.ok) return;
    const data = (await res.json()) as { secrets?: RawSecretItem[] };
    setRawSecrets(Array.isArray(data.secrets) ? data.secrets : []);
  }, []);

  const fetchSetup = useCallback(async () => {
    const res = await fetch("/api/setup");
    if (!res.ok) return;
    const data = (await res.json()) as RawSetupStatus;
    setRawSetup({
      open: Boolean(data.open),
      completed: typeof data.completed === "number" ? data.completed : null,
      resume: typeof data.resume === "string" ? data.resume : "benvenuto",
      missing: Array.isArray(data.missing) ? data.missing : [],
    });
  }, []);

  const fetchClients = useCallback(async () => {
    try {
      const res = await fetch("/api/clients");
      if (!res.ok) {
        setHostHelperPresent(false);
        setClients([]);
        let rawErr: CodedMessage | string = "";
        try {
          const errData = (await res.json()) as { error?: CodedMessage | string };
          if (errData?.error) rawErr = errData.error;
        } catch {
          // Non-JSON error body
        }
        setRawHelperMessage(rawErr);
        return { helper: false, clients: [] as HostClientItem[] };
      }
      const data = (await res.json()) as {
        helper?: boolean;
        clients?: RawHostClient[];
        message?: CodedMessage | string;
      };
      const helper = Boolean(data.helper);
      const mapped = mapRawClients(data.clients);
      setHostHelperPresent(helper);
      setClients(mapped);
      setRawHelperMessage(helper ? "" : (data.message ?? ""));
      return { helper, clients: mapped };
    } finally {
      setClientsLoaded(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        await Promise.all([fetchConfig(), fetchSecrets(), fetchSetup(), fetchClients()]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
      // Restore saved theme if user navigated away with an unsaved live preview.
      if (draftThemeRef.current !== savedThemeRef.current) {
        setThemePreference(savedThemeRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derive localized views from raw backend responses so switching IT/EN updates immediately.
  const secrets = useMemo<DeskSecretItem[]>(() => {
    const fmt = (ts: number | null) => (ts !== null ? formatDateTime(locale, ts) : null);
    return rawSecrets.map((s) => ({
      name: s.name,
      purpose: formatMessage(locale, s.purpose),
      network: s.network,
      mandatory: s.mandatory,
      values: s.values.map((v) => ({
        environment: v.environment,
        set: v.set,
        missing: v.missing,
        setAt: fmt(v.set_at),
        lastUsed: fmt(v.last_used),
        lastRejected: fmt(v.last_rejected),
      })),
    }));
  }, [locale, rawSecrets]);

  const setup = useMemo<GuidedSetupSummary>(() => {
    return {
      open: rawSetup.open,
      completedAt: rawSetup.completed !== null ? formatDateTime(locale, rawSetup.completed) : null,
      resumeStep: rawSetup.resume,
      missing: rawSetup.missing.map((item) => formatMessage(locale, item)),
    };
  }, [locale, rawSetup]);

  const hostHelperMessage = useMemo(
    () => (rawHelperMessage ? formatMessage(locale, rawHelperMessage) : tUi(locale, "cfgClientsOfflineToast")),
    [locale, rawHelperMessage],
  );

  const pageKeyRegeneratedLabel = useMemo(
    () => (pageKeyRegeneratedAt !== null ? formatDateTime(locale, pageKeyRegeneratedAt) : null),
    [locale, pageKeyRegeneratedAt],
  );

  const dirtyPaths = useMemo(() => {
    return FIELDS.filter((f) => (draft[f.path] ?? "") !== (savedValues[f.path] ?? "")).map((f) => f.path);
  }, [draft, savedValues]);

  const dirtyGroups = useMemo(() => {
    const set = new Set<ConfigGroup>();
    for (const f of FIELDS) {
      if ((draft[f.path] ?? "") !== (savedValues[f.path] ?? "")) {
        set.add(f.group);
      }
    }
    return set;
  }, [draft, savedValues]);

  const secretAlerts = useMemo(() => {
    let missingCount = 0;
    let rejectedCount = 0;
    for (const s of secrets) {
      for (const slot of s.values) {
        if (slot.missing) missingCount += 1;
        if (slot.lastRejected) rejectedCount += 1;
      }
    }
    return { missingCount, rejectedCount, total: missingCount + rejectedCount };
  }, [secrets]);

  const updateDraft = useCallback(
    (path: string, value: string) => {
      setDraft((prev) => ({ ...prev, [path]: value }));
      setFieldErrors((prev) => {
        if (!prev[path]) return prev;
        const copy = { ...prev };
        delete copy[path];
        return copy;
      });
      if (path === "personal.theme") {
        const pref = (value === "light" || value === "dark" ? value : "") as ThemePreference;
        draftThemeRef.current = pref;
        setThemePreference(pref);
      }
    },
    [setThemePreference],
  );

  const discardDraft = useCallback(() => {
    setDraft({ ...savedValues });
    setFieldErrors({});
    draftThemeRef.current = savedThemeRef.current;
    setThemePreference(savedThemeRef.current);
  }, [savedValues, setThemePreference]);

  const changeLanguageFromTopBar = useCallback(
    async (nextLocale: "it" | "en") => {
      await setLanguage(nextLocale);
      setSavedValues((prev) => ({ ...prev, "personal.language": nextLocale }));
      setDraft((prev) =>
        (prev["personal.language"] ?? "") === (savedValues["personal.language"] ?? "")
          ? { ...prev, "personal.language": nextLocale }
          : prev,
      );
    },
    [savedValues, setLanguage],
  );

  const changeThemeFromTopBar = useCallback(
    async (nextTheme: ThemePreference) => {
      await saveThemePreference(nextTheme);
      savedThemeRef.current = nextTheme;
      const wasClean = (draft["personal.theme"] ?? "") === (savedValues["personal.theme"] ?? "");
      setSavedValues((prev) => ({ ...prev, "personal.theme": nextTheme }));
      if (wasClean) {
        draftThemeRef.current = nextTheme;
        setDraft((prev) => ({ ...prev, "personal.theme": nextTheme }));
      }
    },
    [draft, saveThemePreference, savedValues],
  );

  const postSaveEffects = useCallback(
    async (changedPaths: string[], activeLocale: "it" | "en") => {
      const restartNeeded = changedPaths.filter((p) => RESTART_REQUIRED_PATHS.has(p));
      if (restartNeeded.length > 0) {
        setRestartNoticePaths((prev) => Array.from(new Set([...prev, ...restartNeeded])));
      }

      const toReapply: string[] = [];
      if (changedPaths.includes("shared.clients.gitlab")) {
        if (clients.some((c) => c.name === "git" && c.installed && c.canAdd)) {
          toReapply.push("git");
        }
      }
      if (
        changedPaths.includes("shared.level1.domains") ||
        changedPaths.includes("shared.level2.domains")
      ) {
        for (const c of clients) {
          if (c.name.startsWith("browser-") && c.installed && c.canAdd && !toReapply.includes(c.name)) {
            toReapply.push(c.name);
          }
        }
      }

      if (hostHelperPresent && toReapply.length > 0) {
        try {
          const res = await fetch("/api/clients/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ clients: toReapply }),
          });
          if (res.ok) {
            const data = (await res.json()) as { ok?: boolean; clients?: RawHostClient[]; output?: string };
            if (Array.isArray(data.clients)) setClients(mapRawClients(data.clients));
            if (data.ok) {
              showToast(tUi(activeLocale, "cfgSavedReappliedToast", { clients: toReapply.join(", ") }));
              return true;
            }
          }
        } catch {
          // Fall through to failure toast below.
        }
        showToast(tUi(activeLocale, "cfgSavedReapplyFailedToast", { clients: toReapply.join(", ") }));
        return true;
      }

      return false;
    },
    [clients, hostHelperPresent, showToast],
  );

  const saveConfig = useCallback(async (): Promise<boolean> => {
    const errors: Record<string, string> = {};
    for (const f of FIELDS) {
      const err = validateField(f, draft[f.path] ?? "", locale);
      if (err) errors[f.path] = err;
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      showToast(tUi(locale, "cfgSaveCheckFieldsToast"));
      return false;
    }

    const dirtyTarget = FIELDS.filter((f) => (draft[f.path] ?? "") !== (savedValues[f.path] ?? "")).map((f) => f.path);
    if (dirtyTarget.length === 0) {
      showToast(tUi(locale, "cfgNoChangeToast"));
      return true;
    }

      setSaving(true);
      try {
        const payload = buildConfigPayload(draft, dirtyTarget);
        const res = await fetch("/api/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          showToast(await readError(res));
          return false;
        }
        const data = (await res.json()) as { ok?: boolean; changed?: string[] };
        const changed = Array.isArray(data.changed) ? data.changed : dirtyTarget;

        // Re-read canonical normalized values from backend (e.g. domains stripped of https://).
        const fresh = await fetchConfig();
        const activeLocale = resolveLanguage(fresh?.["personal.language"] ?? draft["personal.language"]);
        if (changed.includes("personal.language")) {
          applyLocale(activeLocale);
        }
        await fetchSetup();

        const handledToast = await postSaveEffects(changed, activeLocale);
        if (!handledToast) {
          showToast(changed.length > 0 ? tUi(activeLocale, "cfgSavedToast") : tUi(activeLocale, "cfgNoChangeToast"));
        }
        return true;
      } finally {
        setSaving(false);
      }
    },
    [applyLocale, draft, fetchConfig, fetchSetup, locale, postSaveEffects, readError, savedValues, showToast],
  );

  const exportShared = useCallback(async () => {
    try {
      const res = await fetch("/api/config/export");
      if (!res.ok) {
        showToast(await readError(res));
        return;
      }
      const text = await res.text();
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "tim-desk-configurazione-condivisa.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast(tUi(locale, "cfgExportToast"));
    } catch {
      showToast(tUi(locale, "cfgErrGeneric"));
    }
  }, [locale, readError, showToast]);

  const importSharedFromFile = useCallback(
    async (file: File): Promise<boolean> => {
      let doc: Record<string, unknown>;
      try {
        doc = JSON.parse(await readFileText(file)) as Record<string, unknown>;
      } catch {
        showToast(tUi(locale, "cfgImportErrBadJson"));
        return false;
      }
      if (!doc || typeof doc.shared !== "object" || Array.isArray(doc.shared)) {
        showToast(tUi(locale, "cfgImportErrNotShared"));
        return false;
      }

      const hasShared = FIELDS.some(
        (f) => f.part === "shared" && (savedValues[f.path] ?? "").trim().length > 0,
      );
      if (hasShared) {
        const ok = await confirm({
          title: tUi(locale, "cfgImportConfirmTitle"),
          body: tUi(locale, "cfgImportConfirmBody", { source: file.name }),
          confirmLabel: tUi(locale, "cfgImportConfirmBtn"),
        });
        if (!ok) return false;
      }

      const prevSaved = { ...savedValues };
      const res = await fetch("/api/config/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shared: doc.shared }),
      });
      if (!res.ok) {
        showToast(await readError(res));
        return false;
      }

      const fresh = await fetchConfig();
      await fetchSetup();
      const changedShared = fresh
        ? FIELDS.filter((f) => f.part === "shared" && (fresh[f.path] ?? "") !== (prevSaved[f.path] ?? "")).map(
            (f) => f.path,
          )
        : [];
      const handledToast = await postSaveEffects(changedShared, locale);
      if (!handledToast) {
        showToast(tUi(locale, "cfgImportToast"));
      }
      return true;
    },
    [confirm, fetchConfig, fetchSetup, locale, postSaveEffects, readError, savedValues, showToast],
  );

  // ---- Secrets actions ----

  const revealSecretFromApi = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null): Promise<string | null> => {
      const res = await fetch(`/api/secrets/${encodeURIComponent(name)}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environment: env }),
      });
      if (!res.ok) {
        showToast(await readError(res));
        return null;
      }
      const data = (await res.json()) as { value?: string };
      return typeof data.value === "string" ? data.value : null;
    },
    [readError, showToast],
  );

  const toggleReveal = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null) => {
      const k = slotKey(name, env);
      if (revealed[k] !== undefined) {
        setRevealed((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        return;
      }
      const value = await revealSecretFromApi(name, env);
      if (value !== null) {
        setRevealed((prev) => ({ ...prev, [k]: value }));
      }
    },
    [revealSecretFromApi, revealed],
  );

  const copySecretValue = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null) => {
      const k = slotKey(name, env);
      const value = revealed[k] ?? (await revealSecretFromApi(name, env));
      if (value === null) return;
      void navigator.clipboard?.writeText(value).catch(() => {});
      showToast(
        env
          ? tUi(locale, "cfgSecretCopiedValueEnvToast", { name, env })
          : tUi(locale, "cfgSecretCopiedValueToast", { name }),
      );
    },
    [locale, revealSecretFromApi, revealed, showToast],
  );

  const copyPlaceholder = useCallback(
    (name: string) => {
      const token = `{{secret:${name}}}`;
      void navigator.clipboard?.writeText(token).catch(() => {});
      setCopiedKey(name);
      showToast(tUi(locale, "cfgSecretCopiedPlaceholderToast", { token }));
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === name ? null : prev));
      }, 1800);
    },
    [locale, showToast],
  );

  const setSecretValue = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null, value: string): Promise<string | null> => {
      if (!value.trim()) return tUi(locale, "cfgSecretErrEmpty");
      const res = await fetch(`/api/secrets/${encodeURIComponent(name)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environment: env, value }),
      });
      if (!res.ok) {
        return await readError(res);
      }
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[slotKey(name, env)];
        return next;
      });
      await Promise.all([fetchSecrets(), fetchSetup()]);
      showToast(
        env
          ? tUi(locale, "cfgSecretSavedEnvToast", { name, env })
          : tUi(locale, "cfgSecretSavedToast", { name }),
      );
      return null;
    },
    [fetchSecrets, fetchSetup, locale, readError, showToast],
  );

  const deleteSecretValue = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null): Promise<boolean> => {
      const ok = await confirm({
        title: env
          ? tUi(locale, "cfgSecretDeleteConfirmEnvTitle", { name, env })
          : tUi(locale, "cfgSecretDeleteConfirmTitle", { name }),
        body: tUi(locale, "cfgSecretDeleteConfirmBody"),
        confirmLabel: tUi(locale, "cfgSecretDeleteConfirmBtn"),
        danger: true,
      });
      if (!ok) return false;
      const qs = env ? `?environment=${encodeURIComponent(env)}` : "";
      const res = await fetch(`/api/secrets/${encodeURIComponent(name)}${qs}`, { method: "DELETE" });
      if (!res.ok) {
        showToast(await readError(res));
        return false;
      }
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[slotKey(name, env)];
        return next;
      });
      await Promise.all([fetchSecrets(), fetchSetup()]);
      showToast(
        env
          ? tUi(locale, "cfgSecretDeletedEnvToast", { name, env })
          : tUi(locale, "cfgSecretDeletedToast", { name }),
      );
      return true;
    },
    [confirm, fetchSecrets, fetchSetup, locale, readError, showToast],
  );

  const addCustomSecret = useCallback(
    async (
      nameRaw: string,
      purposeRaw: string,
      env: "collaudo" | "produzione",
      value: string,
    ): Promise<string | null> => {
      const name = nameRaw.trim();
      const purpose = purposeRaw.trim();
      if (!SECRET_NAME_RE.test(name)) {
        return tUi(locale, "cfgSecretErrInvalidName");
      }
      if (!value.trim()) return tUi(locale, "cfgSecretErrEmpty");
      const existing = rawSecrets.find((s) => s.name === name);
      if (existing?.network) {
        return tUi(locale, "cfgSecretErrNetworkNoEnv", { name });
      }
      if (!existing && !purpose) {
        return tUi(locale, "cfgSecretErrMissingPurpose");
      }
      const res = await fetch(`/api/secrets/${encodeURIComponent(name)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environment: env, value, purpose: purpose || undefined }),
      });
      if (!res.ok) {
        return await readError(res);
      }
      await Promise.all([fetchSecrets(), fetchSetup()]);
      showToast(tUi(locale, "cfgSecretAddedEnvToast", { name, env }));
      return null;
    },
    [fetchSecrets, fetchSetup, locale, rawSecrets, readError, showToast],
  );

  // ---- Postman secret import ----

  const loadPostmanFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      const all: PostmanCandidate[] = [];
      const skipped: string[] = [];
      for (const f of list) {
        const text = await readFileText(f);
        const found = parsePostmanJsonFile(text, f.name, locale);
        if (found) all.push(...found);
        else skipped.push(f.name);
      }
      const dedup = new Map<string, PostmanCandidate>();
      for (const item of all) {
        const k = `${item.environment}|${item.value}`;
        const existing = dedup.get(k);
        if (existing) existing.also += 1;
        else dedup.set(k, item);
      }
      const result = Array.from(dedup.values());
      setPmCandidates(result);
      setPmError(null);
      const notes: string[] = [];
      if (result.length === 0) notes.push(tUi(locale, "cfgPmNoneFound"));
      if (skipped.length > 0) notes.push(tUi(locale, "cfgPmSkippedFiles", { files: skipped.join(", ") }));
      setPmMessage(notes.join(" ") || tUi(locale, "cfgPmFoundCount", { count: result.length }));
    },
    [locale],
  );

  const updatePmCandidate = useCallback((id: string, patch: Partial<PostmanCandidate>) => {
    setPmCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setPmError(null);
  }, []);

  const clearPostman = useCallback(() => {
    setPmCandidates([]);
    setPmError(null);
    setPmMessage(null);
  }, []);

  const savePostmanCandidates = useCallback(async (): Promise<boolean> => {
    const chosen = pmCandidates.filter((c) => c.selected);
    if (chosen.length === 0) {
      setPmError(tUi(locale, "cfgPmErrPickOne"));
      return false;
    }
    const seen = new Set<string>();
    for (const c of chosen) {
      const name = c.name.trim();
      if (!SECRET_NAME_RE.test(name)) {
        setPmError(tUi(locale, "cfgPmErrInvalidName", { name }));
        return false;
      }
      const key = `${name}|${c.environment}`;
      if (seen.has(key)) {
        setPmError(tUi(locale, "cfgPmErrDuplicate", { name, env: c.environment }));
        return false;
      }
      seen.add(key);
    }

    for (const c of chosen) {
      const name = c.name.trim();
      const res = await fetch(`/api/secrets/${encodeURIComponent(name)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          environment: c.environment,
          value: c.value,
          purpose: `Postman: ${c.where}`,
        }),
      });
      if (!res.ok) {
        setPmError(await readError(res));
        return false;
      }
    }

    await Promise.all([fetchSecrets(), fetchSetup()]);
    setPmCandidates([]);
    setPmError(null);
    setPmMessage(tUi(locale, "cfgPmSavedCount", { count: chosen.length }));
    showToast(tUi(locale, "cfgPmSavedToast", { count: chosen.length }));
    return true;
  }, [fetchSecrets, fetchSetup, locale, pmCandidates, readError, showToast]);

  const wouldReplaceSecret = useCallback(
    (name: string, env: "collaudo" | "produzione") => {
      const trimmed = name.trim();
      return rawSecrets.some((s) => s.name === trimmed && s.values.some((v) => v.environment === env && v.set));
    },
    [rawSecrets],
  );

  // ---- Host clients & native Windows pickers ----

  const toggleClient = useCallback((name: string) => {
    setSelectedClients((prev) => ({ ...prev, [name]: !prev[name] }));
    setClientError(null);
  }, []);

  const refreshClients = useCallback(async () => {
    setClientBusy(true);
    setClientError(null);
    try {
      const res = await fetchClients();
      showToast(res.helper ? tUi(locale, "cfgClientsRefreshedToast") : tUi(locale, "cfgClientsOfflineToast"));
    } finally {
      setClientBusy(false);
    }
  }, [fetchClients, locale, showToast]);

  const runHostClients = useCallback(
    async (action: "add" | "remove") => {
      const chosen = clients.filter((c) => selectedClients[c.name] && (action === "add" ? c.canAdd : c.installed));
      if (chosen.length === 0) {
        setClientError(
          action === "add" ? tUi(locale, "cfgClientsErrPickAdd") : tUi(locale, "cfgClientsErrPickRemove"),
        );
        return;
      }
      if (action === "remove") {
        const ok = await confirm({
          title: tUi(locale, "cfgClientsRemoveConfirmTitle"),
          body: tUi(locale, "cfgClientsRemoveConfirmBody", {
            labels: chosen.map((c) => c.label).join(", "),
          }),
          confirmLabel: tUi(locale, "cfgClientsRemoveConfirmBtn"),
          danger: true,
        });
        if (!ok) return;
      }
      setClientBusy(true);
      setClientError(null);
      try {
        const res = await fetch(`/api/clients/${action}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clients: chosen.map((c) => c.name) }),
        });
        if (!res.ok) {
          setClientError(await readError(res));
          return;
        }
        const data = (await res.json()) as { ok?: boolean; output?: string; clients?: RawHostClient[] };
        if (Array.isArray(data.clients)) setClients(mapRawClients(data.clients));
        setSelectedClients({});
        setClientOutput(data.output || null);
        if (data.ok) {
          showToast(
            action === "add"
              ? tUi(locale, "cfgClientsAddedToast", { count: chosen.length })
              : tUi(locale, "cfgClientsRemovedToast", { count: chosen.length }),
          );
        } else {
          setClientError(tUi(locale, "cfgErrGeneric"));
        }
      } finally {
        setClientBusy(false);
      }
    },
    [clients, confirm, locale, readError, selectedClients, showToast],
  );

  const pickHostPath = useCallback(
    async (kind: "pick-folder" | "pick-file"): Promise<string | null> => {
      try {
        const res = await fetch(`/api/clients/${kind}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!res.ok) {
          showToast(await readError(res));
          return null;
        }
        const data = (await res.json()) as { ok?: boolean; path?: string | null; output?: string };
        if (!data.ok) {
          showToast(data.output || tUi(locale, "cfgErrGeneric"));
          return null;
        }
        return typeof data.path === "string" && data.path.trim() ? data.path.trim() : null;
      } catch {
        showToast(tUi(locale, "cfgClientsOfflineToast"));
        return null;
      }
    },
    [locale, readError, showToast],
  );

  const pickFolder = useCallback(() => pickHostPath("pick-folder"), [pickHostPath]);
  const pickFile = useCallback(() => pickHostPath("pick-file"), [pickHostPath]);

  // ---- Guided setup & Page key ----

  const openGuidedSetup = useCallback(() => {
    window.location.hash = "#/guided-setup";
  }, []);

  const regeneratePageKey = useCallback(async () => {
    const ok = await confirm({
      title: tUi(locale, "cfgPageKeyConfirmTitle"),
      body: tUi(locale, "cfgPageKeyConfirmBody"),
      confirmLabel: tUi(locale, "cfgPageKeyConfirmBtn"),
      danger: true,
    });
    if (!ok) return;
    const res = await fetch("/api/page-key/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      showToast(await readError(res));
      return;
    }
    setPageKeyRegeneratedAt(Math.floor(Date.now() / 1000));
    showToast(tUi(locale, "cfgPageKeyToast"));
  }, [confirm, locale, readError, showToast]);

  const dismissRestartNotice = useCallback(() => {
    setRestartNoticePaths([]);
  }, []);

  return {
    loading,
    saving,
    savedValues,
    draft,
    fieldErrors,
    dirtyPaths,
    dirtyGroups,
    secrets,
    secretAlerts,
    revealed,
    copiedKey,
    setup,
    clients,
    clientsLoaded,
    hostHelperPresent,
    hostHelperMessage,
    selectedClients,
    clientBusy,
    clientOutput,
    clientError,
    pageKeyRegeneratedAt: pageKeyRegeneratedLabel,
    restartNoticePaths,
    dismissRestartNotice,
    pmCandidates,
    pmMessage,
    pmError,
    updateDraft,
    discardDraft,
    saveConfig,
    changeLanguageFromTopBar,
    changeThemeFromTopBar,
    exportShared,
    importSharedFromFile,
    toggleReveal,
    copySecretValue,
    copyPlaceholder,
    setSecretValue,
    deleteSecretValue,
    addCustomSecret,
    loadPostmanFiles,
    updatePmCandidate,
    clearPostman,
    savePostmanCandidates,
    wouldReplaceSecret,
    toggleClient,
    refreshClients,
    runHostClients,
    pickFolder,
    pickFile,
    openGuidedSetup,
    regeneratePageKey,
  };
}

export type ConfigurationState = ReturnType<typeof useConfigurationState>;
