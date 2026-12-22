import { useCallback, useEffect, useMemo, useState } from "react";

import {
  SAMPLE_SHARED_JSON,
  SCENARIOS,
  SERVER_PIN_STANDARD,
  STEPS,
  nextStepId,
  prevStepId,
  type HostClientItem,
  type LevelRuntime,
  type ScenarioId,
  type SecretMeta,
  type SetupConfigValues,
  type StepId,
  type StepState,
} from "./data";

export type SharedMode = "idle" | "import-preview" | "manual-1" | "manual-2";

export interface GuidedSetupController {
  scenarioId: ScenarioId;
  activeStep: StepId;
  completedAt: string | null;
  missingReason: string[];
  finished: boolean;
  exitedManual: boolean;
  busy: boolean;
  busyMessage: string | null;
  error: string | null;
  toast: string | null;

  config: SetupConfigValues;
  secrets: {
    psk: SecretMeta;
    password2: SecretMeta;
    kibanaCollaudo: SecretMeta;
    kibanaProduzione: SecretMeta;
  };
  runtime: LevelRuntime;
  stepStates: Record<StepId, StepState>;
  mandatoryDoneCount: number;
  mandatoryTotal: number;
  optionalDoneCount: number;
  optionalTotal: number;
  allMandatoryDone: boolean;

  // Step-specific draft inputs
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

  // Host clients
  helperPresent: boolean;
  hostClients: HostClientItem[];
  selectedClients: Record<string, boolean>;
  hostBusy: boolean;
  hostOutput: string | null;
  hostError: string | null;

  // Setters & navigation
  goToStep: (step: StepId) => void;
  goBack: () => void;
  setConfigField: <K extends keyof SetupConfigValues>(key: K, value: SetupConfigValues[K]) => void;
  setSharedMode: (mode: SharedMode) => void;
  loadSampleSharedImport: () => void;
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

  // Actions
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
  resumeAfterExit: () => void;
  resetScenario: () => void;
  getStepSummary: (step: StepId) => string;
}

function nowTime(): string {
  return new Date().toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function cloneScenario(id: ScenarioId) {
  const s = SCENARIOS[id];
  return {
    initialStep: s.initialStep,
    completedAt: s.completedAt,
    missingReason: [...s.missingReason],
    config: {
      ...s.config,
      level1Domains: [...s.config.level1Domains],
      level2Pins: [...s.config.level2Pins],
      level2Domains: [...s.config.level2Domains],
    },
    secrets: {
      psk: { ...s.secrets.psk },
      password2: { ...s.secrets.password2 },
      kibanaCollaudo: { ...s.secrets.kibanaCollaudo },
      kibanaProduzione: { ...s.secrets.kibanaProduzione },
    },
    kibanaTested: { ...s.kibanaTested },
    runtime: { ...s.runtime },
    skipped: new Set<StepId>(s.skipped),
    hostClients: s.hostClients.map((c) => ({ ...c })),
    helperPresent: s.helperPresent,
  };
}

export function useGuidedSetupState(scenarioId: ScenarioId): GuidedSetupController {
  const initial = useMemo(() => cloneScenario(scenarioId), [scenarioId]);

  const [activeStep, setActiveStep] = useState<StepId>(initial.initialStep);
  const [completedAt, setCompletedAt] = useState<string | null>(initial.completedAt);
  const [missingReason, setMissingReason] = useState<string[]>(initial.missingReason);
  const [finished, setFinished] = useState(false);
  const [exitedManual, setExitedManual] = useState(false);

  const [config, setConfig] = useState<SetupConfigValues>(initial.config);
  const [secrets, setSecrets] = useState(initial.secrets);
  const [kibanaTested, setKibanaTested] = useState(initial.kibanaTested);
  const [runtime, setRuntime] = useState<LevelRuntime>(initial.runtime);
  const [skipped, setSkipped] = useState<Set<StepId>>(initial.skipped);

  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [sharedMode, setSharedModeState] = useState<SharedMode>("idle");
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

  const [helperPresent, setHelperPresent] = useState(initial.helperPresent);
  const [hostClients, setHostClients] = useState<HostClientItem[]>(initial.hostClients);
  const [selectedClients, setSelectedClients] = useState<Record<string, boolean>>({});
  const [hostBusy, setHostBusy] = useState(false);
  const [hostOutput, setHostOutput] = useState<string | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);

  const resetToScenario = useCallback((id: ScenarioId) => {
    const fresh = cloneScenario(id);
    setActiveStep(fresh.initialStep);
    setCompletedAt(fresh.completedAt);
    setMissingReason(fresh.missingReason);
    setFinished(false);
    setExitedManual(false);
    setConfig(fresh.config);
    setSecrets(fresh.secrets);
    setKibanaTested(fresh.kibanaTested);
    setRuntime(fresh.runtime);
    setSkipped(fresh.skipped);
    setBusy(false);
    setBusyMessage(null);
    setError(null);
    setToast(null);
    setSharedModeState("idle");
    setImportedDraft(null);
    setImportedFileName(null);
    setPskDraft("");
    setPskEditing(false);
    setOtpDraft("");
    setPassword2Draft("");
    setPassword2Editing(false);
    setGcloudCodeDraft("");
    setKibanaCollaudoSecretDraft("");
    setKibanaCollaudoEditing(false);
    setKibanaProduzioneSecretDraft("");
    setKibanaProduzioneEditing(false);
    setHelperPresent(fresh.helperPresent);
    setHostClients(fresh.hostClients);
    setSelectedClients({});
    setHostBusy(false);
    setHostOutput(null);
    setHostError(null);
  }, []);

  useEffect(() => {
    resetToScenario(scenarioId);
  }, [scenarioId, resetToScenario]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const sharedDone = Boolean(
    config.level1Gateway.trim() && config.level1Group.trim() && config.level2Server.trim(),
  );

  const stepStates = useMemo<Record<StepId, StepState>>(() => {
    const l1: StepState = runtime.level1Checked
      ? "done"
      : runtime.level1Up
        ? "redo"
        : "todo";
    const l2: StepState = runtime.level2Checked
      ? "done"
      : runtime.level2Up
        ? "redo"
        : "todo";

    const optState = (id: StepId, isDone: boolean): StepState =>
      isDone ? "done" : skipped.has(id) ? "skipped" : "todo";

    const clientConfigured = Boolean(
      config.gitlabHost.trim() ||
        config.kubeClusters.trim() ||
        hostClients.some((c) => c.installed && c.name !== "start-menu"),
    );

    return {
      benvenuto: sharedDone ? "done" : "todo",
      condivisa: sharedDone ? "done" : "todo",
      matricola: config.matricola.trim() ? "done" : "todo",
      psk: secrets.psk.set ? "done" : "todo",
      level1: l1,
      level2: l2,
      gcloud: optState("gcloud", runtime.gcloudUp),
      kibana_collaudo: optState(
        "kibana_collaudo",
        Boolean(config.kibanaCollaudo.trim()) && kibanaTested.collaudo,
      ),
      kibana_produzione: optState(
        "kibana_produzione",
        Boolean(config.kibanaProduzione.trim()) && kibanaTested.produzione,
      ),
      client: optState("client", clientConfigured),
      riepilogo: finished ? "done" : "todo",
    };
  }, [config, secrets, runtime, kibanaTested, skipped, hostClients, sharedDone, finished]);

  const mandatorySteps = useMemo(() => STEPS.filter((s) => s.mandatory), []);
  const optionalSteps = useMemo(() => STEPS.filter((s) => s.skippable), []);

  const mandatoryDoneCount = mandatorySteps.filter((s) => stepStates[s.id] === "done").length;
  const optionalDoneCount = optionalSteps.filter((s) => stepStates[s.id] === "done").length;
  const allMandatoryDone = mandatoryDoneCount === mandatorySteps.length;

  const goToStep = useCallback((step: StepId) => {
    setError(null);
    setFinished(false);
    setExitedManual(false);
    setOtpDraft("");
    setActiveStep(step);
  }, []);

  const setSharedMode = useCallback((mode: SharedMode) => {
    setError(null);
    setSharedModeState(mode);
    if (mode !== "import-preview") {
      setImportedDraft(null);
      setImportedFileName(null);
    }
  }, []);

  const setConfigField = useCallback(
    <K extends keyof SetupConfigValues>(key: K, value: SetupConfigValues[K]) => {
      setConfig((prev) => ({ ...prev, [key]: value }));
      setError(null);
      if (key === "kibanaCollaudo") {
        setKibanaTested((prev) => ({ ...prev, collaudo: false }));
      }
      if (key === "kibanaProduzione") {
        setKibanaTested((prev) => ({ ...prev, produzione: false }));
      }
    },
    [],
  );

  const loadSampleSharedImport = useCallback(() => {
    setError(null);
    setImportedDraft(SAMPLE_SHARED_JSON);
    setImportedFileName("tim-desk-condivisa-collega.json");
    setSharedModeState("import-preview");
  }, []);

  const importSharedFile = useCallback((file: File) => {
    setError(null);
    file
      .text()
      .then((text) => {
        const parsed = JSON.parse(text) as { shared?: Record<string, unknown> };
        if (!parsed || typeof parsed.shared !== "object" || Array.isArray(parsed.shared)) {
          setError("Non è una configurazione condivisa esportata da TIM Desk.");
          return;
        }
        const sh = parsed.shared;
        const l1 = (sh.level1 ?? {}) as Record<string, unknown>;
        const l2 = (sh.level2 ?? {}) as Record<string, unknown>;
        const envs = (sh.environments ?? {}) as Record<string, Record<string, unknown>>;
        const cli = (sh.clients ?? {}) as Record<string, unknown>;
        setImportedDraft({
          level1Gateway: String(l1.gateway ?? ""),
          level1Group: String(l1.group ?? ""),
          level1UserDomain: String(l1.user_domain ?? ""),
          level2Server: String(l2.server ?? ""),
          pacUrl: String(sh.pac_url ?? ""),
          kibanaCollaudo: String(envs.collaudo?.kibana ?? ""),
          kibanaProduzione: String(envs.produzione?.kibana ?? ""),
          gitlabHost: String(cli.gitlab ?? ""),
          kubeClusters: Array.isArray(cli.kube_clusters)
            ? (cli.kube_clusters as string[]).join("\n")
            : "",
        });
        setImportedFileName(file.name);
        setSharedModeState("import-preview");
      })
      .catch(() => {
        setError("Il file selezionato non è un JSON valido.");
      });
  }, []);

  const runSimulated = useCallback((label: string, fn: () => void, ms = 480) => {
    setBusy(true);
    setBusyMessage(label);
    setError(null);
    window.setTimeout(() => {
      fn();
      setBusy(false);
      setBusyMessage(null);
    }, ms);
  }, []);

  const goBack = useCallback(() => {
    setError(null);
    if (activeStep === "condivisa" && sharedMode === "manual-2") {
      setSharedModeState("manual-1");
      return;
    }
    const prev = prevStepId(activeStep);
    if (prev) setActiveStep(prev);
  }, [activeStep, sharedMode]);

  const confirmServerPin = useCallback(() => {
    if (!runtime.level2ServerPin) return;
    const pin = runtime.level2ServerPin;
    setConfig((prev) => ({ ...prev, level2Pins: [pin] }));
    setError(null);
    showToast("Certificato del server salvato in Configurazione.");
  }, [runtime.level2ServerPin, showToast]);

  const submitLevelLogin = useCallback(
    (level: "level1" | "level2") => {
      const otp = otpDraft.trim();
      if (!otp) {
        setError("Inserisci il codice OTP di PingID.");
        return;
      }
      if (level === "level2" && (!secrets.password2.set || password2Editing) && !password2Draft.trim()) {
        setError("Inserisci la password del 2° livello.");
        return;
      }
      const label =
        level === "level1"
          ? "Collegamento al 1° livello in corso…"
          : "Collegamento al 2° livello in corso…";

      runSimulated(label, () => {
        if (otp === "000000") {
          setError("Codice OTP rifiutato dal gateway. Attendi il prossimo codice PingID e riprova.");
          setOtpDraft("");
          return;
        }
        if (level === "level1") {
          setRuntime((prev) => ({
            ...prev,
            level1Up: true,
            level1Checked: true,
            level1Address: "10.24.18.42",
            pacAt: config.pacUrl.trim() ? nowTime() : null,
            pacError: null,
          }));
          setOtpDraft("");
          showToast("1° livello collegato e verificato.");
          return;
        }
        if (password2Draft.trim()) {
          setSecrets((prev) => ({
            ...prev,
            password2: { set: true, setAt: `oggi, ${nowTime().slice(0, 5)}` },
          }));
        }
        setRuntime((prev) => ({
          ...prev,
          level2Up: true,
          level2Checked: true,
          level2Address: "172.19.8.104",
        }));
        setOtpDraft("");
        setPassword2Draft("");
        setPassword2Editing(false);
        showToast("2° livello collegato e verificato.");
      }, 650);
    },
    [otpDraft, password2Draft, password2Editing, secrets.password2.set, config.pacUrl, runSimulated, showToast],
  );

  const startGcloudLogin = useCallback(() => {
    runSimulated("Preparo il link di accesso Google…", () => {
      setRuntime((prev) => ({
        ...prev,
        gcloudAuthUrl:
          "https://accounts.google.com/o/oauth2/auth?client_id=tim-desk-demo&redirect_uri=urn:ietf:wg:oauth:2.0:oob",
      }));
    }, 350);
  }, [runSimulated]);

  const submitGcloudCode = useCallback(() => {
    if (!gcloudCodeDraft.trim()) {
      setError("Incolla il codice mostrato da Google.");
      return;
    }
    runSimulated("Verifica del codice gcloud…", () => {
      setRuntime((prev) => ({
        ...prev,
        gcloudUp: true,
        gcloudAccount: "m.rossi@azienda.example.it",
        gcloudAuthUrl: null,
      }));
      setGcloudCodeDraft("");
      setSkipped((prev) => {
        const next = new Set(prev);
        next.delete("gcloud");
        return next;
      });
      showToast("Login gcloud completato.");
    }, 500);
  }, [gcloudCodeDraft, runSimulated, showToast]);

  const continueCurrentStep = useCallback(() => {
    setError(null);
    const next = nextStepId(activeStep);

    if (activeStep === "benvenuto") {
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "condivisa") {
      if (sharedMode === "import-preview" && importedDraft) {
        setConfig((prev) => ({
          ...prev,
          ...importedDraft,
          level2Server: (importedDraft.level2Server ?? prev.level2Server)
            .trim()
            .replace(/^https?:\/\//i, "")
            .replace(/\/.*$/, ""),
        }));
        setImportedDraft(null);
        setImportedFileName(null);
        setSharedModeState("idle");
        showToast("Configurazione condivisa importata.");
        if (next) setActiveStep(next);
        return;
      }
      if (sharedMode === "manual-1") {
        const missing: string[] = [];
        if (!config.level1Gateway.trim()) missing.push("Gateway");
        if (!config.level1Group.trim()) missing.push("Gruppo");
        if (missing.length) {
          setError(`Scrivi: ${missing.join(", ")}`);
          return;
        }
        setSharedModeState("manual-2");
        return;
      }
      if (sharedMode === "manual-2") {
        const cleaned = config.level2Server
          .trim()
          .replace(/^https?:\/\//i, "")
          .replace(/\/.*$/, "");
        if (!cleaned) {
          setError("Scrivi: Server del 2° livello");
          return;
        }
        setConfig((prev) => ({ ...prev, level2Server: cleaned }));
        setSharedModeState("idle");
        if (next) setActiveStep(next);
        return;
      }
      if (!sharedDone) {
        setError("Importa il file di configurazione di un collega, oppure compila i campi a mano.");
        return;
      }
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "matricola") {
      if (!config.matricola.trim()) {
        setError("Scrivi la tua matricola TIM.");
        return;
      }
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "psk") {
      if (pskDraft.trim()) {
        setSecrets((prev) => ({
          ...prev,
          psk: { set: true, setAt: `oggi, ${nowTime().slice(0, 5)}` },
        }));
        setMissingReason((prev) => prev.filter((m) => !m.includes("PSK")));
        setPskDraft("");
        setPskEditing(false);
        showToast("PSK salvata nei segreti del Desk.");
        if (next) setActiveStep(next);
        return;
      }
      if (!secrets.psk.set) {
        setError("Scrivi la PSK del 1° livello.");
        return;
      }
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "level1") {
      if (stepStates.level1 === "done") {
        if (next) setActiveStep(next);
        return;
      }
      if (!config.level1Gateway.trim()) {
        setError("Manca il gateway del 1° livello (passo Configurazione condivisa).");
        return;
      }
      runSimulated(`Verifica DNS su ${config.level1Gateway}…`, () => {
        setRuntime((prev) => ({
          ...prev,
          level1Up: false,
          level1Checked: false,
          level1FreeCheck: true,
        }));
      }, 450);
      return;
    }

    if (activeStep === "level2") {
      if (stepStates.level2 === "done") {
        if (next) setActiveStep(next);
        return;
      }
      if (!runtime.level1Checked) {
        setError("Prima collega e verifica il 1° livello.");
        return;
      }
      runSimulated(`Verifica porta 443 e certificato su ${config.level2Server}…`, () => {
        setRuntime((prev) => ({
          ...prev,
          level2Up: false,
          level2Checked: false,
          level2FreeCheck: true,
          level2ServerPin: prev.level2ServerPin ?? SERVER_PIN_STANDARD,
        }));
      }, 500);
      return;
    }

    if (activeStep === "gcloud") {
      if (runtime.gcloudUp) {
        if (next) setActiveStep(next);
        return;
      }
      setError("Completa il login gcloud con link e codice, oppure premi Salta.");
      return;
    }

    if (activeStep === "kibana_collaudo" || activeStep === "kibana_produzione") {
      const env = activeStep === "kibana_collaudo" ? "collaudo" : "produzione";
      const host = env === "collaudo" ? config.kibanaCollaudo.trim() : config.kibanaProduzione.trim();
      const draft = env === "collaudo" ? kibanaCollaudoSecretDraft.trim() : kibanaProduzioneSecretDraft.trim();
      const meta = env === "collaudo" ? secrets.kibanaCollaudo : secrets.kibanaProduzione;
      const alreadyDone = stepStates[activeStep] === "done";

      if (!host) {
        setError("Scrivi l'host di Kibana, oppure premi Salta.");
        return;
      }
      if (!draft && !meta.set) {
        setError(
          env === "collaudo"
            ? "Scrivi l'API key di Kibana collaudo (KIBANA_API_KEY)."
            : "Scrivi la password TIM per Kibana produzione (PASSWORD_TIM).",
        );
        return;
      }
      if (alreadyDone && !draft) {
        if (next) setActiveStep(next);
        return;
      }
      runSimulated(`Chiamata di prova su Kibana ${env}…`, () => {
        if (draft === "401" || draft.toLowerCase() === "err") {
          setSecrets((prev) => ({
            ...prev,
            [env === "collaudo" ? "kibanaCollaudo" : "kibanaProduzione"]: {
              set: true,
              setAt: `oggi, ${nowTime().slice(0, 5)}`,
              rejected: true,
            },
          }));
          setKibanaTested((prev) => ({ ...prev, [env]: false }));
          setError(
            `Kibana ${env} ha risposto 401 Unauthorized: controlla ${
              env === "collaudo" ? "KIBANA_API_KEY" : "PASSWORD_TIM"
            } e riprova.`,
          );
          return;
        }
        if (draft) {
          setSecrets((prev) => ({
            ...prev,
            [env === "collaudo" ? "kibanaCollaudo" : "kibanaProduzione"]: {
              set: true,
              setAt: `oggi, ${nowTime().slice(0, 5)}`,
              rejected: false,
            },
          }));
        }
        setKibanaTested((prev) => ({ ...prev, [env]: true }));
        setSkipped((prev) => {
          const s = new Set(prev);
          s.delete(activeStep);
          return s;
        });
        if (env === "collaudo") {
          setKibanaCollaudoSecretDraft("");
          setKibanaCollaudoEditing(false);
        } else {
          setKibanaProduzioneSecretDraft("");
          setKibanaProduzioneEditing(false);
        }
        showToast(`Kibana ${env} verificato (200 OK).`);
        if (next) setActiveStep(next);
      }, 520);
      return;
    }

    if (activeStep === "client") {
      setSkipped((prev) => {
        const s = new Set(prev);
        s.delete("client");
        return s;
      });
      if (next) setActiveStep(next);
      return;
    }

    if (activeStep === "riepilogo") {
      if (!allMandatoryDone) {
        const missingNames = mandatorySteps
          .filter((s) => stepStates[s.id] !== "done")
          .map((s) => s.label);
        setError(`Prima completa i passi obbligatori: ${missingNames.join(", ")}.`);
        return;
      }
      setCompletedAt(`oggi, ${nowTime().slice(0, 5)}`);
      setFinished(true);
      showToast("Configurazione guidata completata. Apertura di Collegamento…");
    }
  }, [
    activeStep,
    sharedMode,
    importedDraft,
    config,
    sharedDone,
    pskDraft,
    secrets,
    stepStates,
    runtime,
    kibanaCollaudoSecretDraft,
    kibanaProduzioneSecretDraft,
    allMandatoryDone,
    mandatorySteps,
    runSimulated,
    showToast,
  ]);

  const skipCurrentStep = useCallback(() => {
    setError(null);
    setSkipped((prev) => new Set(prev).add(activeStep));
    const next = nextStepId(activeStep);
    if (next) setActiveStep(next);
  }, [activeStep]);

  const skipAllOptional = useCallback(() => {
    setError(null);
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
    showToast("Passi facoltativi saltati: potrai configurarli dopo.");
  }, [optionalSteps, stepStates, showToast]);

  const toggleClientSelection = useCallback((name: string) => {
    setHostError(null);
    setSelectedClients((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const runHostClients = useCallback(
    (action: "add" | "remove") => {
      const chosen = hostClients.filter(
        (c) => selectedClients[c.name] && (action === "add" ? c.canAdd : c.installed),
      );
      if (!chosen.length) {
        setHostError(
          action === "add"
            ? "Spunta almeno un client da configurare."
            : "Spunta almeno un client già configurato da rimuovere.",
        );
        return;
      }
      setHostBusy(true);
      setHostError(null);
      window.setTimeout(() => {
        const names = new Set(chosen.map((c) => c.name));
        setHostClients((prev) =>
          prev.map((c) => (names.has(c.name) ? { ...c, installed: action === "add" } : c)),
        );
        setSelectedClients({});
        const verb = action === "add" ? "Configurato" : "Rimosso";
        setHostOutput(
          chosen.map((c) => `[OK] ${verb}: ${c.label}`).join("\n") +
            `\nCompletato alle ${nowTime()} (scripts\\desk-clients.ps1).`,
        );
        setHostBusy(false);
        showToast(
          action === "add"
            ? `${chosen.length} client configurati sul PC.`
            : `${chosen.length} client rimossi dal PC.`,
        );
      }, 550);
    },
    [hostClients, selectedClients, showToast],
  );

  const refreshHostClients = useCallback(() => {
    setHostBusy(true);
    setHostError(null);
    window.setTimeout(() => {
      setHostBusy(false);
      showToast("Stato dei client sull'host aggiornato.");
    }, 320);
  }, [showToast]);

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
          return "Prerequisiti verificati";
        case "condivisa":
          return sharedDone
            ? `${config.level1Gateway} · ${config.level2Server}`
            : "Da importare o compilare";
        case "matricola":
          return config.matricola.trim() ? config.matricola.trim() : "Non impostata";
        case "psk":
          return secrets.psk.set
            ? `Salvata nel Desk (${secrets.psk.setAt ?? "oggi"})`
            : "Da inserire";
        case "level1":
          if (stepStates.level1 === "done") return `Collegato · ${runtime.level1Address ?? "attivo"}`;
          if (stepStates.level1 === "redo") return "Dati cambiati: da riverificare";
          return runtime.level1FreeCheck ? "Gateway verificato · attesa OTP" : "Da verificare";
        case "level2":
          if (stepStates.level2 === "done") return `Collegato · ${runtime.level2Address ?? "attivo"}`;
          if (stepStates.level2 === "redo") return "Dati cambiati: da riverificare";
          if (runtime.level2FreeCheck && runtime.level2ServerPin && !config.level2Pins.includes(runtime.level2ServerPin)) {
            return "Certificato del server da confermare";
          }
          return runtime.level2FreeCheck ? "Server 443 ok · attesa OTP" : "Da verificare";
        case "gcloud":
          if (runtime.gcloudUp) return runtime.gcloudAccount ?? "Collegato";
          return skipped.has("gcloud") ? "Saltato (da Collegamento)" : "Non collegato · si può saltare";
        case "kibana_collaudo":
          if (stepStates.kibana_collaudo === "done") return config.kibanaCollaudo.replace(/^https?:\/\//, "");
          if (skipped.has("kibana_collaudo")) return "Saltato (da Configurazione)";
          return config.kibanaCollaudo.trim()
            ? `${config.kibanaCollaudo.replace(/^https?:\/\//, "")} · da verificare`
            : "Non configurato · si può saltare";
        case "kibana_produzione":
          if (stepStates.kibana_produzione === "done") return config.kibanaProduzione.replace(/^https?:\/\//, "");
          if (skipped.has("kibana_produzione")) return "Saltato (da Configurazione)";
          return config.kibanaProduzione.trim()
            ? `${config.kibanaProduzione.replace(/^https?:\/\//, "")} · da verificare`
            : "Non configurato · si può saltare";
        case "client": {
          const count = hostClients.filter((c) => c.installed).length;
          if (stepStates.client === "done") return `${count} client sul PC`;
          return skipped.has("client") ? "Saltato (da Configurazione)" : "Non configurato · si può saltare";
        }
        case "riepilogo":
          return allMandatoryDone ? "Pronto per Collegamento" : "In attesa dei passi obbligatori";
      }
    },
    [sharedDone, config, secrets, stepStates, runtime, skipped, hostClients, allMandatoryDone],
  );

  return {
    scenarioId,
    activeStep,
    completedAt,
    missingReason,
    finished,
    exitedManual,
    busy,
    busyMessage,
    error,
    toast,
    config,
    secrets,
    runtime,
    stepStates,
    mandatoryDoneCount,
    mandatoryTotal: mandatorySteps.length,
    optionalDoneCount,
    optionalTotal: optionalSteps.length,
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
    hostClients,
    selectedClients,
    hostBusy,
    hostOutput,
    hostError,
    goToStep,
    goBack,
    setConfigField,
    setSharedMode,
    loadSampleSharedImport,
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
    exitToConfiguration: () => setExitedManual(true),
    resumeAfterExit: () => setExitedManual(false),
    resetScenario: () => resetToScenario(scenarioId),
    getStepSummary,
  };
}
