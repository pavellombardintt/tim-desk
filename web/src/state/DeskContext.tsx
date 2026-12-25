import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { formatMessage, resolveLanguage, t, type Locale } from "../i18n";
import { tUi } from "../i18n/ui";
import type {
  ActivityRow,
  ConfigSnapshot,
  ConfirmationItem,
  ConfirmationsSnapshot,
  ConnectionSnapshot,
  DeskContextValue,
  LightKey,
  LightState,
  SetupStatusSnapshot,
  StatusLightView,
  Theme,
  ThemePreference,
  TransactionUnderReview,
} from "./types";

const DeskContext = createContext<DeskContextValue | null>(null);

function normalizeThemePreference(raw: unknown): ThemePreference {
  return raw === "light" || raw === "dark" ? raw : "";
}

function detectSystemTheme(): Theme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function formatUptime(locale: Locale, seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return locale === "it" ? `${s} s` : `${s} s`;
}

function stateWord(locale: Locale, state: LightState): string {
  switch (state) {
    case "up":
      return tUi(locale, "stateUp");
    case "connecting":
      return tUi(locale, "stateConnecting");
    case "otp":
      return tUi(locale, "stateOtp");
    case "code":
      return tUi(locale, "stateCode");
    case "psk":
      return tUi(locale, "statePsk");
    case "expired":
      return tUi(locale, "stateExpired");
    case "down":
      return tUi(locale, "stateDown");
  }
}

function upsertByRev(list: ConfirmationItem[], item: ConfirmationItem): ConfirmationItem[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [item, ...list];
  const existing = list[idx];
  if (existing.rev !== undefined && item.rev !== undefined && item.rev < existing.rev) {
    return list;
  }
  const copy = [...list];
  copy[idx] = item;
  return copy;
}

export function buildStatusLights(
  locale: Locale,
  containerState: "connecting" | "up" | "down",
  connection: ConnectionSnapshot | null,
  deskStartedAt: number | null,
  nowSeconds: number,
): StatusLightView[] {
  const isUp = containerState === "up";

  const containerDetail =
    containerState === "up"
      ? deskStartedAt !== null
        ? tUi(locale, "detailUpFor", { duration: formatUptime(locale, nowSeconds - deskStartedAt) })
        : ""
      : containerState === "connecting"
        ? tUi(locale, "detailContainerConnecting")
        : tUi(locale, "detailContainerDown");

  const levelLight = (key: "level1" | "level2" | "gcloud"): StatusLightView => {
    const label = t(locale, `level.${key}`);
    const info = isUp && connection ? connection.levels[key] : null;
    const step = isUp && connection ? connection.step : null;

    let state: LightState = "down";
    if (info && info.state !== "down") {
      state = info.state;
    } else if (key === "level1" && step?.name === "psk") {
      state = "psk";
    } else if (key === "level1" && step?.name === "otp1") {
      state = "otp";
    } else if (key === "level2" && step?.name === "level2") {
      state = "otp";
    } else if (key === "gcloud" && step?.name === "gcloud") {
      state = "code";
    }

    let detail = "";
    if (state === "up" && info) {
      const parts: string[] = [];
      if (info.since !== null) {
        parts.push(tUi(locale, "detailUpFor", { duration: formatUptime(locale, nowSeconds - info.since) }));
      }
      if (info.address) parts.push(info.address);
      if (info.account) parts.push(info.account);
      detail = parts.join(" · ");
    } else if (state === "otp") {
      detail = tUi(locale, "detailOtp");
    } else if (state === "code") {
      detail = tUi(locale, "detailCode");
    } else if (state === "psk") {
      detail = tUi(locale, "detailPsk");
    } else if (state === "expired" && info?.error) {
      detail = formatMessage(locale, info.error);
    }

    return { key, label, state, stateWord: stateWord(locale, state), detail };
  };

  const proxyState: LightState = isUp ? "up" : "down";

  const order: LightKey[] = ["container", "level1", "level2", "gcloud", "proxy"];
  return order.map((key) => {
    if (key === "container") {
      return {
        key,
        label: tUi(locale, "lightContainer"),
        state: containerState,
        stateWord: stateWord(locale, containerState),
        detail: containerDetail,
      };
    }
    if (key === "proxy") {
      return {
        key,
        label: tUi(locale, "lightProxy"),
        state: proxyState,
        stateWord: stateWord(locale, proxyState),
        detail: isUp ? tUi(locale, "detailProxyUp") : "",
      };
    }
    return levelLight(key);
  });
}

export interface DeskProviderProps {
  children: ReactNode;
  initialLocale?: Locale;
  initialTheme?: Theme;
  /** Disables network fetching/SSE when unit-testing subtrees with custom initial state. */
  disableLive?: boolean;
  initialValue?: Partial<DeskContextValue>;
}

export function DeskProvider({
  children,
  initialLocale,
  initialTheme,
  disableLive = false,
  initialValue,
}: DeskProviderProps) {
  const [locale, setLocale] = useState<Locale>(() => initialLocale ?? resolveLanguage(""));
  const [systemTheme, setSystemTheme] = useState<Theme>(() => initialTheme ?? detectSystemTheme());
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(
    () => initialValue?.themePreference ?? "",
  );
  const theme: Theme = themePreference === "light" || themePreference === "dark" ? themePreference : systemTheme;
  const [containerState, setContainerState] = useState<"connecting" | "up" | "down">(
    initialValue?.containerState ?? (disableLive ? "up" : "connecting"),
  );
  const [connection, setConnection] = useState<ConnectionSnapshot | null>(initialValue?.connection ?? null);
  const [setup, setSetup] = useState<SetupStatusSnapshot | null>(initialValue?.setup ?? null);
  const [deskStartedAt, setDeskStartedAt] = useState<number | null>(null);
  const [pendingConfirmations, setPendingConfirmations] = useState<ConfirmationItem[]>(
    initialValue?.pendingConfirmations ?? [],
  );
  const [decidedConfirmations, setDecidedConfirmations] = useState<ConfirmationItem[]>(
    initialValue?.decidedConfirmations ?? [],
  );
  const [clockSkew, setClockSkew] = useState(0);
  const [answeringId, setAnsweringId] = useState<number | null>(null);
  const [transaction, setTransaction] = useState<TransactionUnderReview | null>(initialValue?.transaction ?? null);
  const [locked, setLocked] = useState(initialValue?.locked ?? false);
  const [toastMessage, setToastMessage] = useState("");
  const [tick, setTick] = useState(() => Date.now() / 1000);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string) => {
    setToastMessage(text);
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToastMessage("");
      toastTimer.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) {
        window.clearTimeout(toastTimer.current);
      }
    };
  }, []);

  // Follow system light/dark preference automatically unless overridden by props or personal.theme.
  useEffect(() => {
    if (initialTheme !== undefined || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? "dark" : "light");
    setSystemTheme(mql.matches ? "dark" : "light");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [initialTheme]);

  // Reflect active theme and language on <html>.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }, [theme, locale]);

  // 1-second tick for live confirmation countdowns and uptime details.
  useEffect(() => {
    if (disableLive) return;
    const id = window.setInterval(() => setTick(Date.now() / 1000), 1000);
    return () => window.clearInterval(id);
  }, [disableLive]);

  const loadSnapshot = useCallback(async () => {
    try {
      const [cfgRes, connRes, cfRes, txRes, actRes, setupRes] = await Promise.all([
        fetch("/api/config"),
        fetch("/api/connection"),
        fetch("/api/confirmations"),
        fetch("/api/transaction"),
        fetch("/api/activity"),
        fetch("/api/setup"),
      ]);
      if ([cfgRes, connRes, cfRes, txRes, actRes, setupRes].some((r) => r.status === 401 || r.status === 403)) {
        setLocked(true);
        setContainerState("down");
        return;
      }
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as ConfigSnapshot;
        setLocale(resolveLanguage(cfg.personal?.language));
        setThemePreferenceState(normalizeThemePreference(cfg.personal?.theme));
      }
      if (connRes.ok) {
        setConnection((await connRes.json()) as ConnectionSnapshot);
      }
      if (cfRes.ok) {
        const cf = (await cfRes.json()) as ConfirmationsSnapshot;
        setClockSkew(cf.now - Date.now() / 1000);
        setPendingConfirmations(cf.pending);
        setDecidedConfirmations(cf.decided);
      }
      if (txRes.ok) {
        const tx = (await txRes.json()) as { transaction: TransactionUnderReview | null };
        setTransaction(tx.transaction);
      }
      if (actRes.ok) {
        const act = (await actRes.json()) as { rows: ActivityRow[] };
        const started = act.rows.find((r) => r.kind === "desk" && r.message?.code === "desk_started");
        if (started) setDeskStartedAt(started.at);
      }
      if (setupRes.ok) {
        setSetup((await setupRes.json()) as SetupStatusSnapshot);
      }
      setLocked(false);
    } catch {
      // EventSource error handler tracks connectivity when the Desk is unreachable.
    }
  }, []);

  useEffect(() => {
    if (disableLive) return;
    void loadSnapshot();
    if (typeof EventSource === "undefined") return;

    const es = new EventSource("/api/stream");

    es.addEventListener("rows", (ev) => {
      setContainerState("up");
      setLocked(false);
      try {
        const rows = JSON.parse((ev as MessageEvent).data) as ActivityRow[];
        const started = rows.find((r) => r.kind === "desk" && r.message?.code === "desk_started");
        if (started) setDeskStartedAt(started.at);
      } catch {
        // Ignore malformed SSE payloads.
      }
      void loadSnapshot();
    });

    es.addEventListener("activity", (ev) => {
      try {
        const row = JSON.parse((ev as MessageEvent).data) as ActivityRow;
        if (row.kind === "desk" && row.message?.code === "desk_started") {
          setDeskStartedAt(row.at);
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.addEventListener("connection", (ev) => {
      try {
        setConnection(JSON.parse((ev as MessageEvent).data) as ConnectionSnapshot);
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.addEventListener("pending", (ev) => {
      try {
        const item = JSON.parse((ev as MessageEvent).data) as ConfirmationItem;
        setPendingConfirmations((prev) => upsertByRev(prev, item));
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.addEventListener("resolved", (ev) => {
      try {
        const item = JSON.parse((ev as MessageEvent).data) as ConfirmationItem;
        setPendingConfirmations((prev) => prev.filter((x) => x.id !== item.id));
        setDecidedConfirmations((prev) => upsertByRev(prev, item));
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.addEventListener("settled", (ev) => {
      try {
        const item = JSON.parse((ev as MessageEvent).data) as ConfirmationItem;
        setDecidedConfirmations((prev) => upsertByRev(prev, item));
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.addEventListener("transaction", (ev) => {
      try {
        setTransaction(JSON.parse((ev as MessageEvent).data) as TransactionUnderReview | null);
      } catch {
        // Ignore malformed SSE payloads.
      }
    });

    es.onerror = () => {
      setContainerState("down");
    };

    return () => {
      es.close();
    };
  }, [disableLive, loadSnapshot]);

  const setLanguage = useCallback(
    async (nextLocale: Locale) => {
      setLocale(nextLocale);
      if (disableLive) return;
      try {
        const res = await fetch("/api/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personal: { language: nextLocale } }),
        });
        if (res.status === 401 || res.status === 403) {
          setLocked(true);
        }
      } catch {
        // Keep the chosen locale in memory even if the Desk is temporarily unreachable.
      }
    },
    [disableLive],
  );

  const answerConfirmation = useCallback(
    async (id: number, yes: boolean) => {
      setAnsweringId(id);
      try {
        const res = await fetch(`/api/confirmations/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: yes ? "yes" : "no" }),
        });
        if (res.ok) {
          const data = (await res.json()) as { now: number; confirmation: ConfirmationItem };
          setClockSkew(data.now - Date.now() / 1000);
          setPendingConfirmations((prev) => prev.filter((x) => x.id !== id));
          setDecidedConfirmations((prev) => upsertByRev(prev, data.confirmation));
          showToast(tUi(locale, "confirmationsAnswered", { answer: yes ? tUi(locale, "yes") : tUi(locale, "no") }));
        } else if (res.status === 401 || res.status === 403) {
          setLocked(true);
        }
      } finally {
        setAnsweringId(null);
      }
    },
    [locale, showToast],
  );

  const serverNow = initialValue?.serverNow ?? tick + clockSkew;

  const statusLights = useMemo(
    () =>
      initialValue?.statusLights ??
      buildStatusLights(locale, containerState, connection, deskStartedAt, serverNow),
    [initialValue?.statusLights, locale, containerState, connection, deskStartedAt, serverNow],
  );

  const applyLocale = useCallback((nextLocale: Locale) => {
    setLocale(nextLocale);
  }, []);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(normalizeThemePreference(pref));
  }, []);

  const saveThemePreference = useCallback(
    async (pref: ThemePreference) => {
      const normalized = normalizeThemePreference(pref);
      setThemePreferenceState(normalized);
      if (disableLive) return;
      try {
        const res = await fetch("/api/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personal: { theme: normalized } }),
        });
        if (res.status === 401 || res.status === 403) {
          setLocked(true);
        }
      } catch {
        // Keep the chosen theme in memory even if the Desk is temporarily unreachable.
      }
    },
    [disableLive],
  );

  const value: DeskContextValue = {
    locale,
    setLanguage: initialValue?.setLanguage ?? setLanguage,
    applyLocale: initialValue?.applyLocale ?? applyLocale,
    theme,
    themePreference,
    setThemePreference: initialValue?.setThemePreference ?? setThemePreference,
    saveThemePreference: initialValue?.saveThemePreference ?? saveThemePreference,
    containerState,
    connection,
    setConnectionSnapshot: initialValue?.setConnectionSnapshot ?? setConnection,
    setup,
    setSetupSnapshot: initialValue?.setSetupSnapshot ?? setSetup,
    statusLights,
    pendingConfirmations,
    decidedConfirmations,
    answerConfirmation: initialValue?.answerConfirmation ?? answerConfirmation,
    answeringId,
    serverNow,
    transaction,
    locked,
    toastMessage,
    showToast,
  };

  return <DeskContext.Provider value={value}>{children}</DeskContext.Provider>;
}

export function useDesk(): DeskContextValue {
  const ctx = useContext(DeskContext);
  if (!ctx) {
    throw new Error("useDesk must be used inside DeskProvider");
  }
  return ctx;
}
