import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ConnectionSnapshot, Theme } from "../../web/src/state/types";
import { buildScenario, GCLOUD_FAKE_URL } from "./scenarios";
import type {
  ConnectionProtoController,
  ConnectionProtoState,
  LevelKey,
  LogLine,
  ProtoScenarioId,
  ProtoVariantId,
} from "./types";

const VALID_VARIANTS = new Set<ProtoVariantId>(["a", "b", "c", "d", "e"]);
const VALID_SCENARIOS = new Set<ProtoScenarioId>([
  "otp2",
  "morning",
  "all-up",
  "drop-expired",
  "error-pw",
  "gcloud-code",
  "desk-down",
]);

function readInitialParam<T extends string>(key: string, valid: Set<T>, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const val = new URLSearchParams(window.location.search).get(key)?.toLowerCase() as T | undefined;
  return val && valid.has(val) ? val : fallback;
}

function readInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const param = new URLSearchParams(window.location.search).get("theme");
  if (param === "light" || param === "dark") return param;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function syncUrl(variant: ProtoVariantId, theme: Theme, scenario: ProtoScenarioId) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("theme", theme);
  url.searchParams.set("scenario", scenario);
  window.history.replaceState(null, "", url.toString());
}

export function useConnectionProto(): ConnectionProtoController {
  const [variant, setVariantState] = useState<ProtoVariantId>(() =>
    readInitialParam("variant", VALID_VARIANTS, "a"),
  );
  const [scenario, setScenarioState] = useState<ProtoScenarioId>(() =>
    readInitialParam("scenario", VALID_SCENARIOS, "otp2"),
  );
  const [theme, setThemeState] = useState<Theme>(() => readInitialTheme());
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [state, setState] = useState<ConnectionProtoState>(() =>
    buildScenario(readInitialParam("scenario", VALID_SCENARIOS, "otp2"), Date.now() / 1000),
  );

  const nextLogId = useRef(200);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    syncUrl(variant, theme, scenario);
  }, [variant, theme, scenario]);

  // 1-second tick so live uptimes feel real.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const appendLogs = useCallback((entries: Omit<LogLine, "id" | "at">[]): LogLine[] => {
    const ts = Math.round(Date.now() / 1000);
    return entries.map((e) => ({ ...e, id: nextLogId.current++, at: ts }));
  }, []);

  const setVariant = useCallback((v: ProtoVariantId) => setVariantState(v), []);
  const setTheme = useCallback((t: Theme) => setThemeState(t), []);

  const setScenario = useCallback((s: ProtoScenarioId) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setScenarioState(s);
    setState(buildScenario(s, Date.now() / 1000));
  }, []);

  const setLogOpen = useCallback((open: boolean) => {
    setState((prev) => ({ ...prev, logOpen: open }));
  }, []);

  const startConnect = useCallback(
    (target?: LevelKey) => {
      setState((prev) => {
        if (prev.container !== "up" || prev.busy) return prev;
        const pick: LevelKey | null =
          target ??
          (prev.levels.level1.state !== "up"
            ? "level1"
            : prev.levels.level2.state !== "up"
              ? "level2"
              : prev.levels.gcloud.state !== "up"
                ? "gcloud"
                : null);
        if (!pick) return prev;

        if (pick === "level1") {
          return {
            ...prev,
            errorText: null,
            step: { name: prev.savedPsk ? "otp1" : "psk" },
          };
        }
        if (pick === "level2") {
          return {
            ...prev,
            errorText: null,
            step: { name: "level2", passwordNeeded: !prev.savedPassword2 },
          };
        }
        const added = appendLogs([
          {
            level: "info",
            source: "gcloud",
            text: "Starting gcloud auth login --no-launch-browser via corporate PAC proxy",
          },
        ]);
        return {
          ...prev,
          errorText: null,
          step: { name: "gcloud", url: GCLOUD_FAKE_URL },
          logs: [...prev.logs, ...added],
        };
      });
    },
    [appendLogs],
  );

  const submitPsk = useCallback((psk: string) => {
    if (!psk.trim()) return;
    setState((prev) => ({
      ...prev,
      savedPsk: true,
      errorText: null,
      step: { name: "otp1" },
    }));
  }, []);

  const submitOtp1 = useCallback(
    (otp: string) => {
      const code = otp.trim();
      if (!code) return;
      const startLogs = appendLogs([
        { level: "info", source: "strongSwan", text: "[IKE] initiating Main Mode IKE_SA level1 to 194.243.136.12" },
      ]);
      setState((prev) => ({
        ...prev,
        busy: true,
        errorText: null,
        levels: { ...prev.levels, level1: { ...prev.levels.level1, state: "connecting", dropped: false } },
        logs: [...prev.logs, ...startLogs],
      }));

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const ts = Date.now() / 1000;
        if (code === "000000") {
          const errLogs = appendLogs([
            { level: "error", source: "strongSwan", text: "[IKE] XAuth authentication failed (wrong OTP or active session elsewhere)" },
          ]);
          setState((prev) => ({
            ...prev,
            busy: false,
            step: null,
            errorText:
              "Il 1° livello ha rifiutato il login: OTP sbagliata, oppure il tuo utente è già collegato da un'altra parte (per esempio con FortiClient).",
            levels: { ...prev.levels, level1: { state: "down", since: null } },
            logs: [...prev.logs, ...errLogs],
          }));
          return;
        }
        const okLogs = appendLogs([
          { level: "info", source: "strongSwan", text: "[IKE] XAuth authentication successful; virtual IP 10.214.18.42" },
          { level: "info", source: "strongSwan", text: "[IKE] CHILD_SA level1 established; corporate PAC downloaded" },
        ]);
        setState((prev) => {
          const nextStep =
            prev.levels.level2.state !== "up"
              ? { name: "level2" as const, passwordNeeded: !prev.savedPassword2 }
              : prev.levels.gcloud.state !== "up"
                ? { name: "gcloud" as const, url: GCLOUD_FAKE_URL }
                : null;
          return {
            ...prev,
            busy: false,
            step: nextStep,
            pac: { state: "ok", at: Math.round(ts), errorText: null },
            levels: { ...prev.levels, level1: { state: "up", since: ts, address: "10.214.18.42" } },
            logs: [...prev.logs, ...okLogs],
          };
        });
      }, 550);
    },
    [appendLogs],
  );

  const submitLevel2 = useCallback(
    (otp: string, password?: string) => {
      const code = otp.trim();
      if (!code) return;
      const startLogs = appendLogs([
        { level: "info", source: "openconnect", text: "POST https://vpn2.telecomitalia.it/dana-na/auth/url_default/login.cgi" },
      ]);
      setState((prev) => ({
        ...prev,
        busy: true,
        errorText: null,
        levels: { ...prev.levels, level2: { ...prev.levels.level2, state: "connecting", dropped: false } },
        logs: [...prev.logs, ...startLogs],
      }));

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const ts = Date.now() / 1000;
        if (code === "000000") {
          const errLogs = appendLogs([
            { level: "warn", source: "openconnect", text: "Second-factor PingID OTP rejected by Ivanti gateway" },
            { level: "error", source: "openconnect", text: "2nd level login aborted" },
          ]);
          setState((prev) => ({
            ...prev,
            busy: false,
            errorText: "Il 2° livello ha rifiutato l'OTP: scrivine una nuova.",
            step: { name: "level2", passwordNeeded: !prev.savedPassword2 },
            levels: { ...prev.levels, level2: { state: "down", since: null } },
            logs: [...prev.logs, ...errLogs],
          }));
          return;
        }
        const okLogs = appendLogs([
          { level: "info", source: "openconnect", text: "Connected to 10.180.4.20:443 (Pulse Secure, pin sha256 verified)" },
          { level: "info", source: "openconnect", text: "ESP session established; tun0 up (10.244.71.9)" },
        ]);
        setState((prev) => {
          const nextStep =
            prev.levels.gcloud.state !== "up" ? { name: "gcloud" as const, url: GCLOUD_FAKE_URL } : null;
          return {
            ...prev,
            busy: false,
            savedPassword2: password ? true : prev.savedPassword2,
            step: nextStep,
            levels: { ...prev.levels, level2: { state: "up", since: ts } },
            logs: [...prev.logs, ...okLogs],
          };
        });
      }, 550);
    },
    [appendLogs],
  );

  const submitGcloud = useCallback(
    (code: string) => {
      if (!code.trim()) return;
      const startLogs = appendLogs([
        { level: "info", source: "gcloud", text: "Exchanging Google authorization code for refresh token…" },
      ]);
      setState((prev) => ({
        ...prev,
        busy: true,
        errorText: null,
        levels: { ...prev.levels, gcloud: { ...prev.levels.gcloud, state: "connecting" } },
        logs: [...prev.logs, ...startLogs],
      }));

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const ts = Date.now() / 1000;
        const okLogs = appendLogs([
          { level: "info", source: "gcloud", text: "You are now logged in as [mario.rossi@tim.it]." },
        ]);
        setState((prev) => ({
          ...prev,
          busy: false,
          step: null,
          levels: { ...prev.levels, gcloud: { state: "up", since: ts, account: "mario.rossi@tim.it" } },
          logs: [...prev.logs, ...okLogs],
        }));
      }, 500);
    },
    [appendLogs],
  );

  const skipGcloud = useCallback(() => {
    setState((prev) => ({
      ...prev,
      step: null,
      errorText: null,
    }));
  }, []);

  const cancelStep = useCallback(() => {
    setState((prev) => {
      if (prev.busy) return prev;
      return {
        ...prev,
        step: null,
        errorText: null,
      };
    });
  }, []);

  const clearLogs = useCallback(() => {
    setState((prev) => ({
      ...prev,
      logs: [],
    }));
  }, []);

  const disconnectStep = useCallback(
    (level: LevelKey) => {
      setState((prev) => {
        if (prev.busy) return prev;
        if (level === "level1") {
          const logs = appendLogs([
            { level: "info", source: "openconnect", text: "Closing 2nd level (depends on 1st level)" },
            { level: "info", source: "strongSwan", text: "[IKE] deleting IKE_SA level1; tunnel down" },
          ]);
          return {
            ...prev,
            step: null,
            errorText: null,
            levels: {
              ...prev.levels,
              level1: { state: "down", since: null },
              level2: { state: "down", since: null },
            },
            logs: [...prev.logs, ...logs],
          };
        }
        if (level === "level2") {
          const logs = appendLogs([
            { level: "info", source: "openconnect", text: "User requested Disconnect: Pulse session closed" },
          ]);
          return {
            ...prev,
            step: null,
            errorText: null,
            levels: { ...prev.levels, level2: { state: "down", since: null } },
            logs: [...prev.logs, ...logs],
          };
        }
        const logs = appendLogs([
          { level: "info", source: "gcloud", text: "Revoked credentials for mario.rossi@tim.it" },
        ]);
        return {
          ...prev,
          step: null,
          errorText: null,
          levels: { ...prev.levels, gcloud: { state: "down", since: null } },
          logs: [...prev.logs, ...logs],
        };
      });
    },
    [appendLogs],
  );

  const disconnectAll = useCallback(() => {
    setState((prev) => {
      if (prev.busy) return prev;
      const logs = appendLogs([
        { level: "info", source: "gcloud", text: "Logout gcloud (Scollega tutto)" },
        { level: "info", source: "openconnect", text: "2nd level down (Scollega tutto)" },
        { level: "info", source: "strongSwan", text: "1st level down (Scollega tutto)" },
      ]);
      return {
        ...prev,
        step: null,
        errorText: null,
        levels: {
          level1: { state: "down", since: null },
          level2: { state: "down", since: null },
          gcloud: { state: "down", since: null },
        },
        logs: [...prev.logs, ...logs],
      };
    });
  }, [appendLogs]);

  const connectionSnapshot = useMemo<ConnectionSnapshot | null>(() => {
    if (state.container !== "up") return null;
    return {
      levels: {
        level1: {
          state: state.levels.level1.state,
          since: state.levels.level1.since,
          address: state.levels.level1.address ?? null,
        },
        level2: {
          state: state.levels.level2.state,
          since: state.levels.level2.since,
        },
        gcloud: {
          state: state.levels.gcloud.state,
          since: state.levels.gcloud.since,
          account: state.levels.gcloud.account ?? null,
          error: state.levels.gcloud.errorText
            ? { code: "raw", params: { text: state.levels.gcloud.errorText } }
            : null,
        },
      },
      step: state.step
        ? {
            name: state.step.name,
            url: state.step.url,
            password_needed: state.step.passwordNeeded,
          }
        : null,
      error: state.errorText ? { code: "raw", params: { text: state.errorText } } : null,
      pac: {
        state: state.pac.state,
        error: state.pac.errorText ? { code: "raw", params: { text: state.pac.errorText } } : null,
      },
    };
  }, [state]);

  return {
    variant,
    setVariant,
    scenario,
    setScenario,
    theme,
    setTheme,
    state,
    now,
    connectionSnapshot,
    setLogOpen,
    startConnect,
    submitPsk,
    submitOtp1,
    submitLevel2,
    submitGcloud,
    skipGcloud,
    cancelStep,
    clearLogs,
    disconnectStep,
    disconnectAll,
  };
}
