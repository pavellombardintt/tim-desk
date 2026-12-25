import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatDateTime, formatMessage, formatPlural, type CodedMessage, type Locale } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import type { ConnectionSnapshot, SetupStatusSnapshot } from "../../state/types";
import {
  STEPS,
  isStepId,
  nextStepId,
  prevStepId,
  stepLabel,
  type HostClientItem,
  type LevelRuntime,
  type SecretMeta,
  type SetupConfigValues,
  type StepId,
  type StepState,
} from "./data";

export type SharedMode = "idle" | "import-preview" | "manual-1" | "manual-2";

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
  values: RawSecretSlot[];
}

interface RawHostClient {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  can_add: boolean;
}

interface RawConfigDoc {
  shared?: {
    level1?: { gateway?: string; group?: string; user_domain?: string; domains?: string[] };
    level2?: { server?: string; pins?: string[]; domains?: string[] };
    pac_url?: string;
    environments?: {
      collaudo?: { kibana?: string };
      produzione?: { kibana?: string };
    };
    clients?: { gitlab?: string; kube_clusters?: string[] };
  };
  personal?: {
    matricola?: string;
  };
}

export interface GuidedSetupController {
  activeStep: StepId;
  canExit: boolean;
  missingReason: string[];
  busy: boolean;
  busyMessage: string | null;
  error: string | null;

  config: SetupConfigValues;
  secrets: {
    psk: SecretMeta;
    password2: SecretMeta;
    kibanaCollaudo: SecretMeta;
    kibanaProduzione: SecretMeta;
  };
  runtime: LevelRuntime;
  stepStates: Record<StepId, StepState>;
  allMandatoryDone: boolean;

  sharedMode: SharedMode;
  importedDraft: Partial<SetupConfigValues> | null;
  importedFileName: string | null;
  pskDraft: string;
  pskEditing: boolean;
  otpDraft: string;
  password2Draft: string;
  password2Editing: boolean;
  gcloudCodeDraft: string;
  kibanaCollaudoSecretDraft: string;
  kibanaCollaudoEditing: boolean;
  kibanaProduzioneSecretDraft: string;
  kibanaProduzioneEditing: boolean;

  helperPresent: boolean;
  helperMessage: string;
  hostClients: HostClientItem[];
  selectedClients: Record<string, boolean>;
  hostBusy: boolean;
  hostOutput: string | null;
  hostError: string | null;

  goToStep: (step: StepId) => void;
  goBack: () => void;
  setConfigField: <K extends keyof SetupConfigValues>(key: K, value: SetupConfigValues[K]) => void;
  setSharedMode: (mode: SharedMode) => void;
  importSharedFile: (file: File) => void;
  setPskDraft: (v: string) => void;
  setPskEditing: (v: boolean) => void;
  setOtpDraft: (v: string) => void;
  setPassword2Draft: (v: string) => void;
  setPassword2Editing: (v: boolean) => void;
  setGcloudCodeDraft: (v: string) => void;
  setKibanaSecretDraft: (env: "collaudo" | "produzione", v: string) => void;
  setKibanaEditing: (env: "collaudo" | "produzione", v: boolean) => void;
  toggleClientSelection: (name: string) => void;

  continueCurrentStep: () => void;
  skipCurrentStep: () => void;
  skipAllOptional: () => void;
  submitLevelLogin: (level: "level1" | "level2") => void;
  confirmServerPin: () => void;
  startGcloudLogin: () => void;
  submitGcloudCode: () => void;
  runHostClients: (action: "add" | "remove") => void;
  refreshHostClients: () => void;
  exitToConfiguration: () => void;
  exitGuidedSetup: () => void;
  getStepSummary: (step: StepId) => string;
}

const EMPTY_CONFIG: SetupConfigValues = {
  level1Gateway: "",
  level1Group: "",
  level1UserDomain: "",
  level1Domains: [],
  level2Server: "",
  level2Pins: [],
  level2Domains: [],
  pacUrl: "",
  kibanaCollaudo: "",
  kibanaProduzione: "",
  gitlabHost: "",
  kubeClusters: "",
  matricola: "",
};

function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("File read failed"));
    reader.readAsText(file);
  });
}

function parseConfigDoc(doc: RawConfigDoc | null | undefined): SetupConfigValues {
  const sh = doc?.shared;
  const p = doc?.personal;
  return {
    level1Gateway: sh?.level1?.gateway ?? "",
    level1Group: sh?.level1?.group ?? "",
    level1UserDomain: sh?.level1?.user_domain ?? "",
    level1Domains: Array.isArray(sh?.level1?.domains) ? sh.level1.domains : [],
    level2Server: sh?.level2?.server ?? "",
    level2Pins: Array.isArray(sh?.level2?.pins) ? sh.level2.pins : [],
    level2Domains: Array.isArray(sh?.level2?.domains) ? sh.level2.domains : [],
    pacUrl: sh?.pac_url ?? "",
    kibanaCollaudo: sh?.environments?.collaudo?.kibana ?? "",
    kibanaProduzione: sh?.environments?.produzione?.kibana ?? "",
    gitlabHost: sh?.clients?.gitlab ?? "",
    kubeClusters: Array.isArray(sh?.clients?.kube_clusters) ? sh.clients.kube_clusters.join("\n") : "",
    matricola: p?.matricola ?? "",
  };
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

function formatTime(locale: Locale, epochSeconds: number): string {
  return new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(epochSeconds * 1000));
}

function findSecretMeta(
  locale: Locale,
  list: RawSecretItem[],
  name: string,
  env: "collaudo" | "produzione" | null,
): SecretMeta {
  const item = list.find((s) => s.name === name);
  const slot = item?.values.find((v) => v.environment === env);
  if (!slot || !slot.set) {
    return { set: false, setAt: null, rejected: false };
  }
  const rejected = Boolean(
    slot.last_rejected !== null && slot.last_rejected >= Math.max(slot.set_at ?? 0, slot.last_used ?? 0),
  );
  return {
    set: true,
    setAt: slot.set_at !== null ? formatDateTime(locale, slot.set_at) : null,
    rejected,
  };
}

function cleanServerHost(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

interface UseGuidedSetupOptions {
  onExitToConfiguration: () => void;
  onExit: () => void;
  onComplete: () => void;
}

export function useGuidedSetupState({
  onExitToConfiguration,
  onExit,
  onComplete,
}: UseGuidedSetupOptions): GuidedSetupController {
  const {
    locale,
    connection,
    setConnectionSnapshot,
    setup: contextSetup,
    setSetupSnapshot,
    showToast,
  } = useDesk();

  const [setupDoc, setSetupDoc] = useState<SetupStatusSnapshot | null>(contextSetup);
  const [activeStep, setActiveStep] = useState<StepId>(() =>
    contextSetup && contextSetup.open && isStepId(contextSetup.resume) ? contextSetup.resume : "benvenuto",
  );
  const initializedStepRef = useRef(false);

  const [savedConfig, setSavedConfig] = useState<SetupConfigValues>(EMPTY_CONFIG);
  const [config, setConfig] = useState<SetupConfigValues>(EMPTY_CONFIG);
  const [rawSecrets, setRawSecrets] = useState<RawSecretItem[]>([]);
  const [skipped, setSkipped] = useState<Set<StepId>>(() => new Set());

  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sharedMode, setSharedModeState] = useState<SharedMode>("idle");
  const [importedPayload, setImportedPayload] = useState<Record<string, unknown> | null>(null);
  const [importedDraft, setImportedDraft] = useState<Partial<SetupConfigValues> | null>(null);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);

  const [pskDraft, setPskDraft] = useState("");
  const [pskEditing, setPskEditing] = useState(false);
  const [otpDraft, setOtpDraft] = useState("");
  const [password2Draft, setPassword2Draft] = useState("");
  const [password2Editing, setPassword2Editing] = useState(false);
  const [gcloudCodeDraft, setGcloudCodeDraft] = useState("");
  const [kibanaCollaudoSecretDraft, setKibanaCollaudoSecretDraft] = useState("");
  const [kibanaCollaudoEditing, setKibanaCollaudoEditing] = useState(false);
  const [kibanaProduzioneSecretDraft, setKibanaProduzioneSecretDraft] = useState("");
  const [kibanaProduzioneEditing, setKibanaProduzioneEditing] = useState(false);

  const [helperPresent, setHelperPresent] = useState(false);
  const [rawHelperMessage, setRawHelperMessage] = useState<CodedMessage | string>("");
  const [hostClients, setHostClients] = useState<HostClientItem[]>([]);
  const [selectedClients, setSelectedClients] = useState<Record<string, boolean>>({});
  const [hostBusy, setHostBusy] = useState(false);
  const [hostOutput, setHostOutput] = useState<string | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);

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

  const applySetup = useCallback(
    (next: SetupStatusSnapshot) => {
      setSetupDoc(next);
      setSetupSnapshot(next);
    },
    [setSetupSnapshot],
  );

  const fetchConfig = useCallback(async () => {
    const res = await fetch("/api/config");
    if (!res.ok) return null;
    const parsed = parseConfigDoc((await res.json()) as RawConfigDoc);
    setSavedConfig(parsed);
    setConfig(parsed);
    return parsed;
  }, []);

  const fetchSecrets = useCallback(async () => {
    const res = await fetch("/api/secrets");
    if (!res.ok) return;
    const data = (await res.json()) as { secrets?: RawSecretItem[] };
    setRawSecrets(Array.isArray(data.secrets) ? data.secrets : []);
  }, []);

  const fetchSetup = useCallback(async (): Promise<SetupStatusSnapshot | null> => {
    const res = await fetch("/api/setup");
    if (!res.ok) return null;
    const data = (await res.json()) as SetupStatusSnapshot;
    applySetup(data);
    return data;
  }, [applySetup]);

  const fetchConnection = useCallback(async (): Promise<ConnectionSnapshot | null> => {
    const res = await fetch("/api/connection");
    if (!res.ok) return null;
    const data = (await res.json()) as ConnectionSnapshot;
    setConnectionSnapshot(data);
    return data;
  }, [setConnectionSnapshot]);

  const fetchClients = useCallback(async () => {
    try {
      const res = await fetch("/api/clients");
      if (!res.ok) {
        setHelperPresent(false);
        setHostClients([]);
        try {
          const errData = (await res.json()) as { error?: CodedMessage | string };
          setRawHelperMessage(errData?.error ?? "");
        } catch {
          setRawHelperMessage("");
        }
        return false;
      }
      const data = (await res.json()) as {
        helper?: boolean;
        clients?: RawHostClient[];
        message?: CodedMessage | string;
      };
      const present = Boolean(data.helper);
      setHelperPresent(present);
      setHostClients(mapRawClients(data.clients));
      setRawHelperMessage(present ? "" : (data.message ?? ""));
      return present;
    } catch {
      setHelperPresent(false);
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    // Host clients check runs PowerShell on the host and can take seconds: keep it off the initial step selection path.
    void fetchClients();
    const loadAll = async () => {
      const [cfg, , setupRes] = await Promise.all([
        fetchConfig(),
        fetchSecrets(),
        fetchSetup(),
        fetchConnection(),
      ]);
      if (!active || !setupRes || initializedStepRef.current) return;
      initializedStepRef.current = true;
      const resumeStep: StepId =
        setupRes.open && isStepId(setupRes.resume) ? setupRes.resume : "benvenuto";
      setActiveStep(resumeStep);
      const sharedStep = setupRes.steps.find((s) => s.name === "condivisa");
      if (
        resumeStep === "condivisa" &&
        sharedStep?.state !== "done" &&
        cfg &&
        Boolean(cfg.level1Gateway || cfg.level1Group || cfg.level1UserDomain || cfg.level2Server || cfg.pacUrl)
      ) {
        setSharedModeState("manual-1");
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep setup status in sync when live SSE updates connection levels.
  const connSignature = connection
    ? `${connection.levels.level1.state}|${connection.levels.level2.state}|${connection.levels.gcloud.state}`
    : "";
  const prevConnSigRef = useRef(connSignature);
  useEffect(() => {
    if (!connSignature || connSignature === prevConnSigRef.current) return;
    prevConnSigRef.current = connSignature;
    if (!busy) {
      void fetchSetup();
    }
  }, [connSignature, busy, fetchSetup]);

  const secrets = useMemo(
    () => ({
      psk: findSecretMeta(locale, rawSecrets, "PSK_1_LIVELLO", null),
      password2: findSecretMeta(locale, rawSecrets, "PASSWORD_2_LIVELLO", null),
      kibanaCollaudo: findSecretMeta(locale, rawSecrets, "KIBANA_API_KEY", "collaudo"),
      kibanaProduzione: findSecretMeta(locale, rawSecrets, "PASSWORD_TIM", "produzione"),
    }),
    [locale, rawSecrets],
  );

  const l1StepDoc = setupDoc?.steps.find((s) => s.name === "level1");
  const l2StepDoc = setupDoc?.steps.find((s) => s.name === "level2");

  const runtime = useMemo<LevelRuntime>(() => {
    const l1 = connection?.levels.level1;
    const l2 = connection?.levels.level2;
    const gc = connection?.levels.gcloud;
    const pac = connection?.pac;
    const step = connection?.step;

    return {
      level1Up: l1?.state === "up",
      level1Checked: l1StepDoc?.state === "done",
      level1Address: l1?.address ?? null,
      level1FreeCheck: Boolean(l1StepDoc?.free_check),
      pacAt: typeof pac?.at === "number" ? formatTime(locale, pac.at) : null,
      pacError: pac?.error ? formatMessage(locale, pac.error) : null,
      level2Up: l2?.state === "up",
      level2Checked: l2StepDoc?.state === "done",
      level2Address: l2?.address ?? null,
      level2FreeCheck: Boolean(l2StepDoc?.free_check),
      level2ServerPin: l2StepDoc?.server_pin ?? null,
      level2PinTrusted: l2StepDoc?.pin_trusted ?? true,
      level2SavedPins: l2StepDoc?.saved_pins ?? config.level2Pins,
      level2PasswordNeeded: Boolean(step?.name === "level2" && step.password),
      gcloudUp: gc?.state === "up",
      gcloudAccount: gc?.account ?? null,
      gcloudAuthUrl: step?.name === "gcloud" ? (step.url ?? null) : null,
    };
  }, [connection, l1StepDoc, l2StepDoc, config.level2Pins, locale]);

  const stepStates = useMemo<Record<StepId, StepState>>(() => {
    const byName = new Map((setupDoc?.steps ?? []).map((s) => [s.name, s.state]));
    const resolve = (id: StepId, skippable: boolean): StepState => {
      const raw = byName.get(id) ?? "todo";
      if (raw === "done" || raw === "redo") return raw;
      if (skippable && skipped.has(id)) return "skipped";
      return "todo";
    };
    return {
      benvenuto: resolve("benvenuto", false),
      condivisa: resolve("condivisa", false),
      matricola: resolve("matricola", false),
      psk: resolve("psk", false),
      level1: resolve("level1", false),
      level2: resolve("level2", false),
      gcloud: resolve("gcloud", true),
      kibana_collaudo: resolve("kibana_collaudo", true),
      kibana_produzione: resolve("kibana_produzione", true),
      client: resolve("client", true),
      riepilogo: resolve("riepilogo", false),
    };
  }, [setupDoc, skipped]);

  const mandatorySteps = useMemo(() => STEPS.filter((s) => s.mandatory), []);
  const optionalSteps = useMemo(() => STEPS.filter((s) => s.skippable), []);
  const allMandatoryDone = mandatorySteps.every((s) => stepStates[s.id] === "done");

  // Show the automatic-reopen banner only when guided setup was previously completed and mandatory data went missing.
  const missingReason = useMemo(() => {
    if (!setupDoc || setupDoc.completed === null || setupDoc.missing.length === 0) return [];
    return setupDoc.missing.map((m) => formatMessage(locale, m));
  }, [setupDoc, locale]);

  const canExit = Boolean(setupDoc && !setupDoc.open);

  const helperMessage = useMemo(
    () => (rawHelperMessage ? formatMessage(locale, rawHelperMessage) : ""),
    [locale, rawHelperMessage],
  );

  const goToStep = useCallback((step: StepId) => {
    initializedStepRef.current = true;
    setError(null);
    setOtpDraft("");
    setActiveStep(step);
  }, []);

  const setSharedMode = useCallback((mode: SharedMode) => {
    initializedStepRef.current = true;
    setError(null);
    setSharedModeState(mode);
    if (mode !== "import-preview") {
      setImportedPayload(null);
      setImportedDraft(null);
      setImportedFileName(null);
    }
  }, []);

  const setConfigField = useCallback(
    <K extends keyof SetupConfigValues>(key: K, value: SetupConfigValues[K]) => {
      setConfig((prev) => ({ ...prev, [key]: value }));
      setError(null);
    },
    [],
  );

  const importSharedFile = useCallback(
    (file: File) => {
      setError(null);
      void readFileText(file)
        .then((text) => {
          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(text) as Record<string, unknown>;
          } catch {
            setError(tUi(locale, "gsSharedErrBadJson"));
            return;
          }
          if (!parsed || typeof parsed.shared !== "object" || parsed.shared === null || Array.isArray(parsed.shared)) {
            setError(tUi(locale, "gsSharedErrNotExport"));
            return;
          }
          const sh = parsed.shared as RawConfigDoc["shared"];
          setImportedPayload(parsed);
          setImportedDraft({
            level1Gateway: sh?.level1?.gateway ?? "",
            level1Group: sh?.level1?.group ?? "",
            level1UserDomain: sh?.level1?.user_domain ?? "",
            level2Server: sh?.level2?.server ?? "",
            pacUrl: sh?.pac_url ?? "",
            kibanaCollaudo: sh?.environments?.collaudo?.kibana ?? "",
            kibanaProduzione: sh?.environments?.produzione?.kibana ?? "",
            gitlabHost: sh?.clients?.gitlab ?? "",
            kubeClusters: Array.isArray(sh?.clients?.kube_clusters) ? sh.clients.kube_clusters.join("\n") : "",
          });
          setImportedFileName(file.name);
          setSharedModeState("import-preview");
        })
        .catch(() => {
          setError(tUi(locale, "gsSharedErrBadJson"));
        });
    },
    [locale],
  );

  const runAction = useCallback(async (label: string, fn: () => Promise<StepId | null>) => {
    setBusy(true);
    setBusyMessage(label);
    setError(null);
    let next: StepId | null = null;
    try {
      next = await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setBusyMessage(null);
    }
    if (next) {
      setOtpDraft("");
      setActiveStep(next);
    }
  }, []);

  const goBack = useCallback(() => {
    initializedStepRef.current = true;
    setError(null);
    if (activeStep === "condivisa" && sharedMode === "manual-2") {
      setSharedModeState("manual-1");
      return;
    }
    const prev = prevStepId(activeStep);
    if (prev) {
      setOtpDraft("");
      setActiveStep(prev);
    }
  }, [activeStep, sharedMode]);

  const confirmServerPin = useCallback(() => {
    const pin = runtime.level2ServerPin;
    if (!pin || busy) return;
    void runAction(tUi(locale, "gsL2BusyDefault"), async () => {
      const res = await fetch("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shared: { level2: { pins: [pin] } } }),
      });
      if (!res.ok) throw new Error(await readError(res));
      await Promise.all([fetchConfig(), fetchSetup()]);
      showToast(tUi(locale, "gsL2PinSavedToast"));
      return null;
    });
  }, [runtime.level2ServerPin, busy, runAction, locale, readError, fetchConfig, fetchSetup, showToast]);

  const submitLevelLogin = useCallback(
    (level: "level1" | "level2") => {
      if (busy) return;
      const otp = otpDraft.trim();
      if (!otp) {
        setError(tUi(locale, "gsOtpErrEmpty"));
        return;
      }
      const askPassword =
        level === "level2" && (!secrets.password2.set || password2Editing || runtime.level2PasswordNeeded);
      if (askPassword && !password2Draft.trim()) {
        setError(tUi(locale, "gsL2ErrNoPassword"));
        return;
      }
      const label = level === "level1" ? tUi(locale, "gsL1BusyLogin") : tUi(locale, "gsL2BusyLogin");
      const body = level === "level1" ? { otp } : { otp, password: askPassword ? password2Draft : "" };

      void runAction(label, async () => {
        const res = await fetch(`/api/setup/${level}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          setOtpDraft("");
          throw new Error(await readError(res));
        }
        const data = (await res.json()) as SetupStatusSnapshot & { error?: CodedMessage | string | null };
        applySetup(data);
        await Promise.all([fetchConnection(), fetchSecrets()]);
        if (data.error) {
          setOtpDraft("");
          throw new Error(formatMessage(locale, data.error));
        }
        setOtpDraft("");
        if (level === "level2") {
          setPassword2Draft("");
          setPassword2Editing(false);
          showToast(tUi(locale, "gsL2ToastUp"));
        } else {
          showToast(tUi(locale, "gsL1ToastUp"));
        }
        return null;
      });
    },
    [
      busy,
      otpDraft,
      secrets.password2.set,
      password2Editing,
      runtime.level2PasswordNeeded,
      password2Draft,
      locale,
      runAction,
      readError,
      applySetup,
      fetchConnection,
      fetchSecrets,
      showToast,
    ],
  );

  const startGcloudLogin = useCallback(() => {
    if (busy) return;
    void runAction(tUi(locale, "gsGcloudBusyStart"), async () => {
      const res = await fetch("/api/connection/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error(await readError(res));
      const snap = (await res.json()) as ConnectionSnapshot;
      setConnectionSnapshot(snap);
      await fetchSetup();
      if (snap.error) throw new Error(formatMessage(locale, snap.error));
      return null;
    });
  }, [busy, runAction, locale, readError, setConnectionSnapshot, fetchSetup]);

  const submitGcloudCode = useCallback(() => {
    if (busy) return;
    const code = gcloudCodeDraft.trim();
    if (!code) {
      setError(tUi(locale, "gsGcloudErrEmptyCode"));
      return;
    }
    void runAction(tUi(locale, "gsGcloudBusyCode"), async () => {
      const res = await fetch("/api/connection/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const snap = (await res.json()) as ConnectionSnapshot;
      setConnectionSnapshot(snap);
      await fetchSetup();
      if (snap.error) throw new Error(formatMessage(locale, snap.error));
      setGcloudCodeDraft("");
      setSkipped((prev) => {
        const next = new Set(prev);
        next.delete("gcloud");
        return next;
      });
      showToast(tUi(locale, "gsGcloudToastUp"));
      return null;
    });
  }, [busy, gcloudCodeDraft, locale, runAction, readError, setConnectionSnapshot, fetchSetup, showToast]);

  const saveClientsConfigIfChanged = useCallback(async () => {
    const gitlab = config.gitlabHost.trim();
    const clusters = splitLines(config.kubeClusters);
    const savedClusters = splitLines(savedConfig.kubeClusters);
    const sameClusters =
      clusters.length === savedClusters.length && clusters.every((v, i) => v === savedClusters[i]);
    if (gitlab === savedConfig.gitlabHost.trim() && sameClusters) return;
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shared: { clients: { gitlab, kube_clusters: clusters } },
      }),
    });
    if (!res.ok) throw new Error(await readError(res));
    await Promise.all([fetchConfig(), fetchSetup()]);
  }, [config.gitlabHost, config.kubeClusters, savedConfig.gitlabHost, savedConfig.kubeClusters, readError, fetchConfig, fetchSetup]);

  const continueCurrentStep = useCallback(() => {
    if (busy) return;
    initializedStepRef.current = true;
    setError(null);
    const next = nextStepId(activeStep);

    if (activeStep === "benvenuto") {
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "condivisa") {
      if (sharedMode === "import-preview" && importedPayload) {
        void runAction(tUi(locale, "gsPrimaryImportAndContinue"), async () => {
          const res = await fetch("/api/config/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(importedPayload),
          });
          if (!res.ok) throw new Error(await readError(res));
          const freshCfg = await fetchConfig();
          const after = await fetchSetup();
          setImportedPayload(null);
          setImportedDraft(null);
          setImportedFileName(null);
          setSharedModeState("idle");
          if (after && after.steps.find((s) => s.name === "condivisa")?.state !== "done") {
            const sharedMissing: string[] = [];
            if (!freshCfg?.level1Gateway.trim()) sharedMissing.push(tUi(locale, "gsSharedKvGateway"));
            if (!freshCfg?.level1Group.trim()) sharedMissing.push(tUi(locale, "gsSharedKvGroup"));
            const l1Missing = sharedMissing.length > 0;
            if (!freshCfg?.level2Server.trim()) sharedMissing.push(tUi(locale, "gsSharedKvServer"));
            setSharedModeState(l1Missing ? "manual-1" : "manual-2");
            throw new Error(tUi(locale, "gsSharedErrStillMissing", { items: sharedMissing.join(", ") }));
          }
          showToast(tUi(locale, "gsSharedImportedToast"));
          return next;
        });
        return;
      }

      if (sharedMode === "manual-1") {
        const missing: string[] = [];
        if (!config.level1Gateway.trim()) missing.push(tUi(locale, "gsSharedFieldGateway"));
        if (!config.level1Group.trim()) missing.push(tUi(locale, "gsSharedFieldGroup"));
        if (missing.length) {
          setError(tUi(locale, "gsSharedErrWrite", { fields: missing.join(", ") }));
          return;
        }
        void runAction(tUi(locale, "gsPrimaryNextLevel2"), async () => {
          const res = await fetch("/api/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              shared: {
                level1: {
                  gateway: config.level1Gateway.trim(),
                  group: config.level1Group.trim(),
                  user_domain: config.level1UserDomain.trim(),
                },
              },
            }),
          });
          if (!res.ok) throw new Error(await readError(res));
          await Promise.all([fetchConfig(), fetchSetup()]);
          setSharedModeState("manual-2");
          return null;
        });
        return;
      }

      if (sharedMode === "manual-2") {
        const cleaned = cleanServerHost(config.level2Server);
        if (!cleaned) {
          setError(tUi(locale, "gsSharedErrWriteServer"));
          return;
        }
        void runAction(tUi(locale, "gsPrimarySaveAndContinue"), async () => {
          const res = await fetch("/api/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              shared: {
                level2: { server: cleaned },
                pac_url: config.pacUrl.trim(),
              },
            }),
          });
          if (!res.ok) throw new Error(await readError(res));
          const freshCfg = await fetchConfig();
          const after = await fetchSetup();
          setSharedModeState("idle");
          if (after && after.steps.find((s) => s.name === "condivisa")?.state !== "done") {
            const sharedMissing: string[] = [];
            if (!freshCfg?.level1Gateway.trim()) sharedMissing.push(tUi(locale, "gsSharedKvGateway"));
            if (!freshCfg?.level1Group.trim()) sharedMissing.push(tUi(locale, "gsSharedKvGroup"));
            const l1Missing = sharedMissing.length > 0;
            if (!freshCfg?.level2Server.trim()) sharedMissing.push(tUi(locale, "gsSharedKvServer"));
            setSharedModeState(l1Missing ? "manual-1" : "manual-2");
            throw new Error(tUi(locale, "gsSharedErrStillMissing", { items: sharedMissing.join(", ") }));
          }
          return next;
        });
        return;
      }

      if (stepStates.condivisa !== "done") {
        setError(tUi(locale, "gsSharedErrChoose"));
        return;
      }
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "matricola") {
      const value = config.matricola.trim();
      if (!value) {
        setError(tUi(locale, "gsMatricolaErrEmpty"));
        return;
      }
      void runAction(tUi(locale, "gsPrimaryContinue"), async () => {
        const res = await fetch("/api/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personal: { matricola: value } }),
        });
        if (!res.ok) throw new Error(await readError(res));
        await Promise.all([fetchConfig(), fetchSetup()]);
        return next;
      });
      return;
    }

    if (activeStep === "psk") {
      if (pskDraft.trim()) {
        void runAction(tUi(locale, "gsPrimaryContinue"), async () => {
          const res = await fetch("/api/secrets/PSK_1_LIVELLO", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ value: pskDraft.trim() }),
          });
          if (!res.ok) throw new Error(await readError(res));
          await Promise.all([fetchSecrets(), fetchSetup()]);
          setPskDraft("");
          setPskEditing(false);
          showToast(tUi(locale, "gsPskSavedToast"));
          return next;
        });
        return;
      }
      if (!secrets.psk.set) {
        setError(tUi(locale, "gsPskErrEmpty"));
        return;
      }
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "level1" || activeStep === "level2") {
      if (stepStates[activeStep] === "done") {
        if (next) setActiveStep(next);
        return;
      }
      if (activeStep === "level1" && !config.level1Gateway.trim()) {
        setError(tUi(locale, "gsL1ErrNoGateway"));
        return;
      }
      if (activeStep === "level2" && !runtime.level1Checked) {
        setError(tUi(locale, "gsL2ErrNeedLevel1"));
        return;
      }
      const busyLabel =
        activeStep === "level1"
          ? tUi(locale, "gsL1BusyCheck", { gateway: config.level1Gateway })
          : tUi(locale, "gsL2BusyCheck", { server: config.level2Server });
      void runAction(busyLabel, async () => {
        const res = await fetch(`/api/setup/${activeStep}/check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!res.ok) throw new Error(await readError(res));
        const data = (await res.json()) as SetupStatusSnapshot & { error?: CodedMessage | string | null };
        applySetup(data);
        await fetchConnection();
        if (data.error) throw new Error(formatMessage(locale, data.error));
        return null;
      });
      return;
    }

    if (activeStep === "gcloud") {
      if (runtime.gcloudUp) {
        if (next) setActiveStep(next);
        return;
      }
      setError(tUi(locale, "gsGcloudErrNeedSkip"));
      return;
    }

    if (activeStep === "kibana_collaudo" || activeStep === "kibana_produzione") {
      const env = activeStep === "kibana_collaudo" ? "collaudo" : "produzione";
      const secretName = env === "collaudo" ? "KIBANA_API_KEY" : "PASSWORD_TIM";
      const host = (env === "collaudo" ? config.kibanaCollaudo : config.kibanaProduzione).trim();
      const savedHost = (env === "collaudo" ? savedConfig.kibanaCollaudo : savedConfig.kibanaProduzione).trim();
      const draft = (env === "collaudo" ? kibanaCollaudoSecretDraft : kibanaProduzioneSecretDraft).trim();
      const meta = env === "collaudo" ? secrets.kibanaCollaudo : secrets.kibanaProduzione;
      const hostChanged = host !== savedHost;
      const alreadyDone = stepStates[activeStep] === "done";

      if (!host) {
        setError(tUi(locale, "gsKibanaErrNoHost"));
        return;
      }
      if (!draft && (!meta.set || meta.rejected)) {
        setError(
          tUi(locale, env === "collaudo" ? "gsKibanaErrNoSecretCollaudo" : "gsKibanaErrNoSecretProduzione"),
        );
        return;
      }
      if (alreadyDone && !hostChanged && !draft) {
        if (next) setActiveStep(next);
        return;
      }

      void runAction(tUi(locale, "gsKibanaBusy", { env }), async () => {
        if (hostChanged) {
          const cfgRes = await fetch("/api/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ shared: { environments: { [env]: { kibana: host } } } }),
          });
          if (!cfgRes.ok) throw new Error(await readError(cfgRes));
        }
        if (draft) {
          const secRes = await fetch(`/api/secrets/${secretName}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ environment: env, value: draft }),
          });
          if (!secRes.ok) throw new Error(await readError(secRes));
        }
        const testRes = await fetch(`/api/setup/kibana/${env}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!testRes.ok) {
          await Promise.all([fetchConfig(), fetchSecrets(), fetchSetup()]);
          throw new Error(await readError(testRes));
        }
        const data = (await testRes.json()) as SetupStatusSnapshot & { error?: CodedMessage | string | null };
        applySetup(data);
        await Promise.all([fetchConfig(), fetchSecrets()]);
        if (data.error) {
          if (env === "collaudo") setKibanaCollaudoSecretDraft("");
          else setKibanaProduzioneSecretDraft("");
          throw new Error(formatMessage(locale, data.error));
        }
        if (env === "collaudo") {
          setKibanaCollaudoSecretDraft("");
          setKibanaCollaudoEditing(false);
        } else {
          setKibanaProduzioneSecretDraft("");
          setKibanaProduzioneEditing(false);
        }
        setSkipped((prev) => {
          const s = new Set(prev);
          s.delete(activeStep);
          return s;
        });
        showToast(tUi(locale, "gsKibanaToastOk", { env }));
        return next;
      });
      return;
    }

    if (activeStep === "client") {
      void runAction(tUi(locale, "gsPrimaryContinue"), async () => {
        await saveClientsConfigIfChanged();
        setSkipped((prev) => {
          const s = new Set(prev);
          s.delete("client");
          return s;
        });
        return next;
      });
      return;
    }

    if (activeStep === "riepilogo") {
      if (!allMandatoryDone) {
        const missingNames = mandatorySteps
          .filter((s) => stepStates[s.id] !== "done")
          .map((s) => stepLabel(locale, s));
        setError(tUi(locale, "gsSummaryErrIncomplete", { steps: missingNames.join(", ") }));
        return;
      }
      void runAction(tUi(locale, "gsPrimaryGoToConnection"), async () => {
        const res = await fetch("/api/setup/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!res.ok) throw new Error(await readError(res));
        const data = (await res.json()) as SetupStatusSnapshot & { error?: CodedMessage | string | null };
        applySetup(data);
        if (data.error) throw new Error(formatMessage(locale, data.error));
        showToast(tUi(locale, "gsSummaryCompletedToast"));
        onComplete();
        return null;
      });
    }
  }, [
    busy,
    activeStep,
    sharedMode,
    importedPayload,
    config,
    savedConfig,
    stepStates,
    pskDraft,
    secrets,
    runtime.level1Checked,
    runtime.gcloudUp,
    kibanaCollaudoSecretDraft,
    kibanaProduzioneSecretDraft,
    allMandatoryDone,
    mandatorySteps,
    locale,
    runAction,
    readError,
    fetchConfig,
    fetchSetup,
    fetchSecrets,
    fetchConnection,
    applySetup,
    saveClientsConfigIfChanged,
    showToast,
    onComplete,
  ]);

  const cancelPendingGcloudStep = useCallback(async () => {
    if (connection?.step?.name === "gcloud") {
      const res = await fetch("/api/connection/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skip: true }),
      });
      if (res.ok) {
        setConnectionSnapshot((await res.json()) as ConnectionSnapshot);
      }
    }
  }, [connection?.step?.name, setConnectionSnapshot]);

  const skipCurrentStep = useCallback(() => {
    if (busy) return;
    initializedStepRef.current = true;
    setError(null);
    const next = nextStepId(activeStep);
    if (activeStep === "gcloud" && connection?.step?.name === "gcloud") {
      void runAction(tUi(locale, "gsGcloudBusyDefault"), async () => {
        await cancelPendingGcloudStep();
        setSkipped((prev) => new Set(prev).add("gcloud"));
        return next;
      });
      return;
    }
    setSkipped((prev) => new Set(prev).add(activeStep));
    if (next) setActiveStep(next);
  }, [busy, activeStep, connection?.step?.name, runAction, locale, cancelPendingGcloudStep]);

  const skipAllOptional = useCallback(() => {
    if (busy) return;
    initializedStepRef.current = true;
    setError(null);
    const finishSkip = () => {
      setSkipped((prev) => {
        const next = new Set(prev);
        for (const s of optionalSteps) {
          if (stepStates[s.id] !== "done") {
            next.add(s.id);
          }
        }
        return next;
      });
      setActiveStep("riepilogo");
      showToast(tUi(locale, "gsOptionalSkippedToast"));
    };
    if (connection?.step?.name === "gcloud") {
      void runAction(tUi(locale, "gsGcloudBusyDefault"), async () => {
        await cancelPendingGcloudStep();
        finishSkip();
        return null;
      });
      return;
    }
    finishSkip();
  }, [busy, optionalSteps, stepStates, showToast, locale, connection?.step?.name, runAction, cancelPendingGcloudStep]);

  const toggleClientSelection = useCallback((name: string) => {
    setHostError(null);
    setSelectedClients((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const runHostClients = useCallback(
    (action: "add" | "remove") => {
      if (hostBusy) return;
      const chosen = hostClients.filter(
        (c) => selectedClients[c.name] && (action === "add" ? c.canAdd : c.installed),
      );
      if (!chosen.length) {
        setHostError(tUi(locale, action === "add" ? "gsClientErrPickAdd" : "gsClientErrPickRemove"));
        return;
      }
      setHostBusy(true);
      setHostError(null);
      void (async () => {
        try {
          await saveClientsConfigIfChanged();
          const res = await fetch(`/api/clients/${action}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ clients: chosen.map((c) => c.name) }),
          });
          if (!res.ok) {
            setHostError(await readError(res));
            return;
          }
          const data = (await res.json()) as {
            ok?: boolean;
            output?: string;
            clients?: RawHostClient[];
          };
          if (Array.isArray(data.clients)) {
            setHostClients(mapRawClients(data.clients));
          }
          if (typeof data.output === "string" && data.output.trim()) {
            setHostOutput(data.output);
          }
          setSelectedClients({});
          await fetchSetup();
          showToast(
            formatPlural(locale, chosen.length, {
              one: tUi(locale, action === "add" ? "gsClientToastAddedOne" : "gsClientToastRemovedOne"),
              other: tUi(locale, action === "add" ? "gsClientToastAdded" : "gsClientToastRemoved", {
                count: chosen.length,
              }),
            }),
          );
        } catch (e) {
          setHostError(e instanceof Error ? e.message : tUi(locale, "cfgErrGeneric"));
        } finally {
          setHostBusy(false);
        }
      })();
    },
    [hostBusy, hostClients, selectedClients, locale, saveClientsConfigIfChanged, readError, fetchSetup, showToast],
  );

  const refreshHostClients = useCallback(() => {
    if (hostBusy) return;
    setHostBusy(true);
    setHostError(null);
    void (async () => {
      try {
        const present = await fetchClients();
        if (present) {
          showToast(tUi(locale, "gsClientToastRefreshed"));
        }
      } finally {
        setHostBusy(false);
      }
    })();
  }, [hostBusy, fetchClients, showToast, locale]);

  const setKibanaSecretDraft = useCallback((env: "collaudo" | "produzione", v: string) => {
    setError(null);
    if (env === "collaudo") setKibanaCollaudoSecretDraft(v);
    else setKibanaProduzioneSecretDraft(v);
  }, []);

  const setKibanaEditing = useCallback((env: "collaudo" | "produzione", v: boolean) => {
    if (env === "collaudo") setKibanaCollaudoEditing(v);
    else setKibanaProduzioneEditing(v);
  }, []);

  const getStepSummary = useCallback(
    (step: StepId): string => {
      switch (step) {
        case "benvenuto":
          return tUi(locale, "gsSumWelcome");
        case "condivisa":
          return stepStates.condivisa === "done"
            ? `${config.level1Gateway} · ${config.level2Server}`
            : tUi(locale, "gsSumSharedTodo");
        case "matricola":
          return config.matricola.trim() ? config.matricola.trim() : tUi(locale, "gsSumMatricolaTodo");
        case "psk":
          return secrets.psk.set
            ? tUi(locale, "gsSumPskDone", { at: secrets.psk.setAt ?? tUi(locale, "gsPskSavedFallback") })
            : tUi(locale, "gsSumPskTodo");
        case "level1":
          if (stepStates.level1 === "done") {
            return tUi(locale, "gsSumLevelDone", {
              addr: runtime.level1Address ?? tUi(locale, "gsSumLevelUpFallback"),
            });
          }
          if (stepStates.level1 === "redo") return tUi(locale, "gsSumLevelRedo");
          return runtime.level1FreeCheck ? tUi(locale, "gsSumLevel1Checked") : tUi(locale, "gsSumLevelTodo");
        case "level2":
          if (stepStates.level2 === "done") {
            return tUi(locale, "gsSumLevelDone", {
              addr: runtime.level2Address ?? tUi(locale, "gsSumLevelUpFallback"),
            });
          }
          if (stepStates.level2 === "redo") return tUi(locale, "gsSumLevelRedo");
          if (runtime.level2FreeCheck && !runtime.level2PinTrusted) return tUi(locale, "gsSumLevel2Pin");
          return runtime.level2FreeCheck ? tUi(locale, "gsSumLevel2Checked") : tUi(locale, "gsSumLevelTodo");
        case "gcloud":
          if (runtime.gcloudUp) return runtime.gcloudAccount ?? tUi(locale, "gsSumGcloudDoneFallback");
          return skipped.has("gcloud") ? tUi(locale, "gsSumGcloudSkipped") : tUi(locale, "gsSumGcloudTodo");
        case "kibana_collaudo":
        case "kibana_produzione": {
          const host = step === "kibana_collaudo" ? config.kibanaCollaudo : config.kibanaProduzione;
          const bare = host.replace(/^https?:\/\//, "");
          if (stepStates[step] === "done") return bare;
          if (skipped.has(step)) return tUi(locale, "gsSumKibanaSkipped");
          return host.trim() ? tUi(locale, "gsSumKibanaToVerify", { host: bare }) : tUi(locale, "gsSumKibanaTodo");
        }
        case "client": {
          const count = hostClients.filter((c) => c.installed).length;
          if (stepStates.client === "done") {
            return formatPlural(locale, count, {
              one: tUi(locale, "gsSumClientDoneOne"),
              other: tUi(locale, "gsSumClientDone", { count }),
            });
          }
          return skipped.has("client") ? tUi(locale, "gsSumClientSkipped") : tUi(locale, "gsSumClientTodo");
        }
        case "riepilogo":
          return allMandatoryDone ? tUi(locale, "gsSumSummaryReady") : tUi(locale, "gsSumSummaryWaiting");
      }
    },
    [locale, stepStates, config, secrets.psk, runtime, skipped, hostClients, allMandatoryDone],
  );

  return {
    activeStep,
    canExit,
    missingReason,
    busy,
    busyMessage,
    error,
    config,
    secrets,
    runtime,
    stepStates,
    allMandatoryDone,
    sharedMode,
    importedDraft,
    importedFileName,
    pskDraft,
    pskEditing,
    otpDraft,
    password2Draft,
    password2Editing,
    gcloudCodeDraft,
    kibanaCollaudoSecretDraft,
    kibanaCollaudoEditing,
    kibanaProduzioneSecretDraft,
    kibanaProduzioneEditing,
    helperPresent,
    helperMessage,
    hostClients,
    selectedClients,
    hostBusy,
    hostOutput,
    hostError,
    goToStep,
    goBack,
    setConfigField,
    setSharedMode,
    importSharedFile,
    setPskDraft,
    setPskEditing,
    setOtpDraft,
    setPassword2Draft,
    setPassword2Editing,
    setGcloudCodeDraft,
    setKibanaSecretDraft,
    setKibanaEditing,
    toggleClientSelection,
    continueCurrentStep,
    skipCurrentStep,
    skipAllOptional,
    submitLevelLogin,
    confirmServerPin,
    startGcloudLogin,
    submitGcloudCode,
    runHostClients,
    refreshHostClients,
    exitToConfiguration: onExitToConfiguration,
    exitGuidedSetup: onExit,
    getStepSummary,
  };
}
