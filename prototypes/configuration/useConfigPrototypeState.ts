import { useCallback, useEffect, useMemo, useState } from "react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import { useDesk } from "../../web/src/state/DeskContext";
import {
  FIELDS,
  SAMPLE_POSTMAN_CANDIDATES,
  SAMPLE_SHARED_IMPORT,
  SCENARIOS,
  parsePostmanJsonFile,
  validateField,
} from "./data";
import type {
  ConfigGroup,
  DeskSecretItem,
  GuidedSetupSummary,
  HostClientItem,
  PostmanCandidate,
  ScenarioKey,
} from "./types";

const SECRET_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

export function slotKey(name: string, env: "collaudo" | "produzione" | null): string {
  return `${name}|${env ?? ""}`;
}

function nowLabel(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `oggi, ${hh}:${mm}`;
}

export function useConfigPrototypeState(scenarioKey: ScenarioKey, resetToken: number) {
  const { showToast } = useDesk();
  const confirm = useConfirmDialog();

  const base = SCENARIOS[scenarioKey];

  const [savedValues, setSavedValues] = useState<Record<string, string>>(() => ({ ...base.values }));
  const [draft, setDraft] = useState<Record<string, string>>(() => ({ ...base.values }));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [secrets, setSecrets] = useState<DeskSecretItem[]>(() => structuredClone(base.secrets));
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [setup, setSetup] = useState<GuidedSetupSummary>(() => ({ ...base.setup, missing: [...base.setup.missing] }));
  const [clients, setClients] = useState<HostClientItem[]>(() => base.clients.map((c) => ({ ...c })));
  const [hostHelperPresent, setHostHelperPresent] = useState<boolean>(base.hostHelperPresent);
  const [hostHelperMessage, setHostHelperMessage] = useState<string>(base.hostHelperMessage);
  const [selectedClients, setSelectedClients] = useState<Record<string, boolean>>({});
  const [clientBusy, setClientBusy] = useState(false);
  const [clientOutput, setClientOutput] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [pageKeyRegeneratedAt, setPageKeyRegeneratedAt] = useState<string | null>(null);

  // Postman scanner state
  const [pmCandidates, setPmCandidates] = useState<PostmanCandidate[]>([]);
  const [pmMessage, setPmMessage] = useState<string | null>(null);
  const [pmError, setPmError] = useState<string | null>(null);

  useEffect(() => {
    const next = SCENARIOS[scenarioKey];
    setSavedValues({ ...next.values });
    setDraft({ ...next.values });
    setFieldErrors({});
    setSecrets(structuredClone(next.secrets));
    setRevealed({});
    setCopiedKey(null);
    setSetup({ ...next.setup, missing: [...next.setup.missing] });
    setClients(next.clients.map((c) => ({ ...c })));
    setHostHelperPresent(next.hostHelperPresent);
    setHostHelperMessage(next.hostHelperMessage);
    setSelectedClients({});
    setClientBusy(false);
    setClientOutput(null);
    setClientError(null);
    setPageKeyRegeneratedAt(null);
    setPmCandidates([]);
    setPmMessage(null);
    setPmError(null);
  }, [scenarioKey, resetToken]);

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

  const missingMandatoryFields = useMemo(() => {
    return FIELDS.filter((f) => f.mandatory && !(savedValues[f.path] ?? "").trim());
  }, [savedValues]);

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

  const updateDraft = useCallback((path: string, value: string) => {
    setDraft((prev) => ({ ...prev, [path]: value }));
    setFieldErrors((prev) => {
      if (!prev[path]) return prev;
      const copy = { ...prev };
      delete copy[path];
      return copy;
    });
  }, []);

  const discardDraft = useCallback(
    (paths?: string[]) => {
      if (!paths) {
        setDraft({ ...savedValues });
        setFieldErrors({});
        return;
      }
      setDraft((prev) => {
        const next = { ...prev };
        for (const p of paths) next[p] = savedValues[p] ?? "";
        return next;
      });
      setFieldErrors((prev) => {
        const next = { ...prev };
        for (const p of paths) delete next[p];
        return next;
      });
    },
    [savedValues],
  );

  const saveConfig = useCallback(
    (onlyPaths?: string[]): boolean => {
      const targetFields = onlyPaths ? FIELDS.filter((f) => onlyPaths.includes(f.path)) : FIELDS;
      const errors: Record<string, string> = {};
      for (const f of targetFields) {
        const err = validateField(f, draft[f.path] ?? "");
        if (err) errors[f.path] = err;
      }
      if (Object.keys(errors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...errors }));
        showToast("Controlla i campi evidenziati prima di salvare");
        return false;
      }
      let changedCount = 0;
      const nextSaved = { ...savedValues };
      for (const f of targetFields) {
        const val = draft[f.path] ?? "";
        if (val !== (savedValues[f.path] ?? "")) {
          nextSaved[f.path] = val;
          changedCount += 1;
        }
      }
      setSavedValues(nextSaved);
      setFieldErrors((prev) => {
        const next = { ...prev };
        for (const f of targetFields) delete next[f.path];
        return next;
      });
      showToast(changedCount > 0 ? "Configurazione salvata" : "Nessun cambiamento");
      return true;
    },
    [draft, savedValues, showToast],
  );

  const exportShared = useCallback(() => {
    const sharedDoc: Record<string, unknown> = { shared: {} };
    for (const f of FIELDS) {
      if (f.part !== "shared") continue;
      const keys = f.path.split(".");
      let cursor = sharedDoc;
      for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i]!;
        cursor[k] = (cursor[k] as Record<string, unknown>) ?? {};
        cursor = cursor[k] as Record<string, unknown>;
      }
      const raw = savedValues[f.path] ?? "";
      cursor[keys[keys.length - 1]!] =
        f.kind === "text" || f.kind === "language"
          ? raw.trim()
          : raw
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean);
    }
    const blob = new Blob([JSON.stringify(sharedDoc, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tim-desk-condivisa.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Configurazione condivisa esportata (senza segreti né dati personali)");
  }, [savedValues, showToast]);

  const importSharedMap = useCallback(
    async (incoming: Record<string, string>, sourceLabel: string) => {
      const hasShared = FIELDS.some((f) => f.part === "shared" && (savedValues[f.path] ?? "").trim().length > 0);
      if (hasShared) {
        const ok = await confirm({
          title: "Sostituire la configurazione condivisa?",
          body: `Verranno caricati i valori di ${sourceLabel}. La configurazione personale e i segreti del Desk restano invariati.`,
          confirmLabel: "Sostituisci",
        });
        if (!ok) return false;
      }
      const nextSaved = { ...savedValues };
      const nextDraft = { ...draft };
      for (const f of FIELDS) {
        if (f.part !== "shared") continue;
        const val = incoming[f.path] ?? "";
        nextSaved[f.path] = val;
        nextDraft[f.path] = val;
      }
      setSavedValues(nextSaved);
      setDraft(nextDraft);
      setFieldErrors({});
      showToast("Configurazione condivisa importata");
      return true;
    },
    [confirm, draft, savedValues, showToast],
  );

  const importSharedFromFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const doc = JSON.parse(text) as Record<string, unknown>;
        if (!doc || typeof doc.shared !== "object" || Array.isArray(doc.shared)) {
          showToast("Non è una configurazione condivisa esportata da TIM Desk");
          return false;
        }
        const extracted: Record<string, string> = {};
        for (const f of FIELDS) {
          if (f.part !== "shared") continue;
          const val = f.path.split(".").reduce<unknown>((acc, k) => {
            if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[k];
            return undefined;
          }, doc);
          if (Array.isArray(val)) extracted[f.path] = val.map(String).join("\n");
          else if (typeof val === "string") extracted[f.path] = val;
          else extracted[f.path] = "";
        }
        return await importSharedMap(extracted, file.name);
      } catch {
        showToast("Il file selezionato non è un JSON valido");
        return false;
      }
    },
    [importSharedMap, showToast],
  );

  const importSampleShared = useCallback(() => {
    return importSharedMap(SAMPLE_SHARED_IMPORT, "tim-desk-condivisa.json (esempio)");
  }, [importSharedMap]);

  // ---- Secrets actions ----

  const toggleReveal = useCallback((name: string, env: "collaudo" | "produzione" | null) => {
    const k = slotKey(name, env);
    setRevealed((prev) => ({ ...prev, [k]: !prev[k] }));
  }, []);

  const copyPlaceholder = useCallback(
    (name: string) => {
      const token = `{{secret:${name}}}`;
      void navigator.clipboard?.writeText(token).catch(() => {});
      setCopiedKey(name);
      showToast(`Segnaposto ${token} copiato`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === name ? null : prev));
      }, 1800);
    },
    [showToast],
  );

  const setSecretValue = useCallback(
    (name: string, env: "collaudo" | "produzione" | null, value: string): string | null => {
      if (!value.trim()) return "Il valore è vuoto";
      setSecrets((prev) =>
        prev.map((s) => {
          if (s.name !== name) return s;
          return {
            ...s,
            values: s.values.map((slot) =>
              slot.environment === env
                ? {
                    ...slot,
                    set: true,
                    missing: false,
                    setAt: nowLabel(),
                    lastRejected: null,
                    value,
                  }
                : slot,
            ),
          };
        }),
      );
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[slotKey(name, env)];
        return next;
      });
      showToast(env ? `Segreto ${name} salvato per ${env}` : `Segreto ${name} salvato`);
      return null;
    },
    [showToast],
  );

  const deleteSecretValue = useCallback(
    async (name: string, env: "collaudo" | "produzione" | null) => {
      const ok = await confirm({
        title: `Cancellare ${name}${env ? ` per ${env}` : ""}?`,
        body: "Il valore non si recupera: per riaverlo andrà inserito di nuovo.",
        confirmLabel: "Cancella",
        danger: true,
      });
      if (!ok) return false;
      setSecrets((prev) =>
        prev
          .map((s) => {
            if (s.name !== name) return s;
            const nextValues = s.values.map((slot) =>
              slot.environment === env
                ? {
                    ...slot,
                    set: false,
                    missing: s.mandatory,
                    setAt: null,
                    lastUsed: null,
                    lastRejected: null,
                    value: undefined,
                  }
                : slot,
            );
            return { ...s, values: nextValues };
          })
          .filter((s) => s.mandatory || s.values.some((v) => v.set)),
      );
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[slotKey(name, env)];
        return next;
      });
      showToast(env ? `Segreto ${name} cancellato per ${env}` : `Segreto ${name} cancellato`);
      return true;
    },
    [confirm, showToast],
  );

  const addCustomSecret = useCallback(
    (nameRaw: string, purposeRaw: string, env: "collaudo" | "produzione", value: string): string | null => {
      const name = nameRaw.trim();
      const purpose = purposeRaw.trim();
      if (!SECRET_NAME_RE.test(name)) {
        return "Il nome può contenere solo lettere, cifre, '_', '-' e '.'.";
      }
      if (!value.trim()) return "Il valore è vuoto.";
      const existing = secrets.find((s) => s.name === name);
      if (existing?.network) {
        return `${name} è un segreto di rete: non ha ambienti.`;
      }
      if (!existing && !purpose) {
        return "Scrivi brevemente a cosa serve il segreto.";
      }
      setSecrets((prev) => {
        if (prev.some((s) => s.name === name)) {
          return prev.map((s) =>
            s.name !== name
              ? s
              : {
                  ...s,
                  purpose: purpose || s.purpose,
                  values: s.values.map((v) =>
                    v.environment === env
                      ? { ...v, set: true, missing: false, setAt: nowLabel(), lastRejected: null, value }
                      : v,
                  ),
                },
          );
        }
        return [
          ...prev,
          {
            name,
            purpose,
            network: false,
            mandatory: false,
            values: (["collaudo", "produzione"] as const).map((e) =>
              e === env
                ? { environment: e, set: true, missing: false, setAt: nowLabel(), lastUsed: null, lastRejected: null, value }
                : { environment: e, set: false, missing: false, setAt: null, lastUsed: null, lastRejected: null },
            ),
          },
        ];
      });
      showToast(`Segreto ${name} aggiunto per ${env}`);
      return null;
    },
    [secrets, showToast],
  );

  // ---- Postman secret import ----

  const loadSamplePostman = useCallback(() => {
    setPmCandidates(SAMPLE_POSTMAN_CANDIDATES.map((c) => ({ ...c })));
    setPmError(null);
    setPmMessage("Trovati 4 possibili segreti dai file di esempio (letti nel browser, nulla inviato al Desk).");
  }, []);

  const loadPostmanFiles = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const all: PostmanCandidate[] = [];
    const skipped: string[] = [];
    for (const f of list) {
      const text = await f.text();
      const found = parsePostmanJsonFile(text, f.name);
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
    if (result.length === 0) notes.push("Nessun campo segreto trovato.");
    if (skipped.length > 0) notes.push(`File non Postman ignorati: ${skipped.join(", ")}.`);
    setPmMessage(notes.join(" ") || `Trovati ${result.length} campi segreti.`);
  }, []);

  const updatePmCandidate = useCallback((id: string, patch: Partial<PostmanCandidate>) => {
    setPmCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setPmError(null);
  }, []);

  const clearPostman = useCallback(() => {
    setPmCandidates([]);
    setPmError(null);
    setPmMessage(null);
  }, []);

  const savePostmanCandidates = useCallback((): boolean => {
    const chosen = pmCandidates.filter((c) => c.selected);
    if (chosen.length === 0) {
      setPmError("Spunta almeno un campo da salvare.");
      return false;
    }
    const seen = new Set<string>();
    for (const c of chosen) {
      const name = c.name.trim();
      if (!SECRET_NAME_RE.test(name)) {
        setPmError(`Nome non valido: "${name}".`);
        return false;
      }
      const key = `${name}|${c.environment}`;
      if (seen.has(key)) {
        setPmError(`Due campi spuntati puntano allo stesso segreto ${name} (${c.environment}): rinominalo.`);
        return false;
      }
      seen.add(key);
    }
    setSecrets((prev) => {
      const next = structuredClone(prev);
      for (const c of chosen) {
        const name = c.name.trim();
        const existing = next.find((s) => s.name === name);
        if (existing) {
          existing.values = existing.values.map((v) =>
            v.environment === c.environment
              ? { ...v, set: true, missing: false, setAt: nowLabel(), lastRejected: null, value: c.value }
              : v,
          );
        } else {
          next.push({
            name,
            purpose: `Da Postman: ${c.where}`,
            network: false,
            mandatory: false,
            values: (["collaudo", "produzione"] as const).map((e) =>
              e === c.environment
                ? {
                    environment: e,
                    set: true,
                    missing: false,
                    setAt: nowLabel(),
                    lastUsed: null,
                    lastRejected: null,
                    value: c.value,
                  }
                : { environment: e, set: false, missing: false, setAt: null, lastUsed: null, lastRejected: null },
            ),
          });
        }
      }
      return next;
    });
    setPmCandidates([]);
    setPmError(null);
    setPmMessage(`Salvati ${chosen.length} segreti nel Desk.`);
    showToast(`Salvati ${chosen.length} segreti da Postman`);
    return true;
  }, [pmCandidates, showToast]);

  const wouldReplaceSecret = useCallback(
    (name: string, env: "collaudo" | "produzione") => {
      const trimmed = name.trim();
      return secrets.some((s) => s.name === trimmed && s.values.some((v) => v.environment === env && v.set));
    },
    [secrets],
  );

  // ---- Host clients ----

  const toggleClient = useCallback((name: string) => {
    setSelectedClients((prev) => ({ ...prev, [name]: !prev[name] }));
    setClientError(null);
  }, []);

  const refreshClients = useCallback(() => {
    setClientBusy(true);
    setClientError(null);
    window.setTimeout(() => {
      setClientBusy(false);
      showToast(hostHelperPresent ? "Stato client sull'host aggiornato" : "Aiutante sull'host non raggiungibile");
    }, 350);
  }, [hostHelperPresent, showToast]);

  const runHostClients = useCallback(
    async (action: "add" | "remove") => {
      const chosen = clients.filter((c) => selectedClients[c.name] && (action === "add" ? c.canAdd : c.installed));
      if (chosen.length === 0) {
        setClientError(
          action === "add"
            ? "Spunta almeno un client configurabile."
            : "Spunta almeno un client già configurato da rimuovere.",
        );
        return;
      }
      if (action === "remove") {
        const ok = await confirm({
          title: "Rimuovere da questo PC?",
          body: `${chosen.map((c) => c.label).join(", ")}. Configurazione, log e segreti del Desk restano invariati.`,
          confirmLabel: "Rimuovi",
          danger: true,
        });
        if (!ok) return;
      }
      setClientBusy(true);
      setClientError(null);
      window.setTimeout(() => {
        const names = new Set(chosen.map((c) => c.name));
        setClients((prev) =>
          prev
            .map((c) => (names.has(c.name) ? { ...c, installed: action === "add" } : c))
            .filter((c) => c.canAdd || c.installed),
        );
        setSelectedClients({});
        const logLines = chosen.map((c) =>
          action === "add"
            ? `[OK] ${c.name}: ${c.label} configurato su questo PC`
            : `[OK] ${c.name}: ${c.label} rimosso`,
        );
        setClientOutput(logLines.join("\n"));
        setClientBusy(false);
        showToast(
          action === "add"
            ? `Configurati ${chosen.length} client sull'host`
            : `Rimossi ${chosen.length} client sull'host`,
        );
      }, 550);
    },
    [clients, confirm, selectedClients, showToast],
  );

  // ---- Page key & Guided setup ----

  const regeneratePageKey = useCallback(async () => {
    const ok = await confirm({
      title: "Rigenerare la chiave della pagina?",
      body: "Gli altri browser aperti perderanno subito l'accesso e andranno riaperti da Apri TIM Desk; questo browser resta dentro.",
      confirmLabel: "Rigenera",
      danger: true,
    });
    if (!ok) return;
    setPageKeyRegeneratedAt(nowLabel());
    showToast("Chiave della pagina rigenerata");
  }, [confirm, showToast]);

  const openGuidedSetup = useCallback(
    (mode: "resume" | "restart") => {
      showToast(
        mode === "resume"
          ? `Apertura configurazione guidata dal passo "${setup.resumeStep}" (simulato nel prototipo)`
          : "Apertura configurazione guidata dall'inizio (simulato nel prototipo)",
      );
    },
    [setup.resumeStep, showToast],
  );

  return {
    savedValues,
    draft,
    fieldErrors,
    dirtyPaths,
    dirtyGroups,
    missingMandatoryFields,
    secrets,
    secretAlerts,
    revealed,
    copiedKey,
    setup,
    clients,
    hostHelperPresent,
    hostHelperMessage,
    selectedClients,
    clientBusy,
    clientOutput,
    clientError,
    pageKeyRegeneratedAt,
    pmCandidates,
    pmMessage,
    pmError,
    updateDraft,
    discardDraft,
    saveConfig,
    exportShared,
    importSharedFromFile,
    importSampleShared,
    toggleReveal,
    copyPlaceholder,
    setSecretValue,
    deleteSecretValue,
    addCustomSecret,
    loadSamplePostman,
    loadPostmanFiles,
    updatePmCandidate,
    clearPostman,
    savePostmanCandidates,
    wouldReplaceSecret,
    toggleClient,
    refreshClients,
    runHostClients,
    regeneratePageKey,
    openGuidedSetup,
  };
}

export type ConfigPrototypeState = ReturnType<typeof useConfigPrototypeState>;
