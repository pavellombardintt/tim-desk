/**
 * Three variants of the Transaction section, switchable via ?variant=a|b|c,
 * mounted inside the /next shell on #/transaction (#34).
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { FIND_CANDIDATES, getScenarioPath, SCENARIO_META } from "./fakeData";
import { buildTransactionSummary } from "./jsonHighlight";
import { PrototypeBar } from "./PrototypeBar";
import type {
  EmptySubState,
  EnvironmentName,
  FindCandidate,
  ScenarioId,
  TimeWindowName,
  TransactionActions,
  TransactionPrototypeState,
  VariantId,
} from "./types";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";

export interface TransactionSidebarSync {
  id: string;
  environment: EnvironmentName;
  at: number | null;
  call: string | null;
}

interface TransactionPrototypeProps {
  pendingConfirmations: number;
  onOpenConfirmations: () => void;
  onOpenChat: () => void;
  onNotify: (msg: string) => void;
  onTransactionSync?: (tx: TransactionSidebarSync | null) => void;
}

function readInitialParams(): {
  variant: VariantId;
  scenario: ScenarioId;
  theme: "light" | "dark";
} {
  if (typeof window === "undefined") {
    return { variant: "d", scenario: "wonderful-login", theme: "light" };
  }
  const sp = new URLSearchParams(window.location.search);
  const vRaw = (sp.get("variant") ?? "d").toLowerCase();
  const variant: VariantId =
    vRaw === "a" || vRaw === "b" || vRaw === "c" || vRaw === "d" ? vRaw : "d";

  const sRaw = sp.get("scenario") ?? "wonderful-login";
  const validScenario = SCENARIO_META.some((s) => s.id === sRaw);
  const scenario: ScenarioId = validScenario ? (sRaw as ScenarioId) : "wonderful-login";

  const tRaw = sp.get("theme");
  const systemDark = typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme: "light" | "dark" = tRaw === "dark" ? "dark" : tRaw === "light" ? "light" : systemDark ? "dark" : "light";

  return { variant, scenario, theme };
}

function syncUrlParams(variant: VariantId, scenario: ScenarioId, theme: "light" | "dark") {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("scenario", scenario);
  url.searchParams.set("theme", theme);
  window.history.replaceState(null, "", url.toString());
}

export function TransactionPrototype({
  pendingConfirmations,
  onOpenConfirmations,
  onOpenChat,
  onNotify,
  onTransactionSync,
}: TransactionPrototypeProps) {
  const initial = useMemo(() => readInitialParams(), []);
  const [variant, setVariant] = useState<VariantId>(initial.variant);
  const [scenario, setScenario] = useState<ScenarioId>(initial.scenario);
  const [theme, setTheme] = useState<"light" | "dark">(initial.theme);

  const [envOverride, setEnvOverride] = useState<EnvironmentName | null>(null);
  const [winOverride, setWinOverride] = useState<TimeWindowName | null>(null);
  const [incomingCompleted, setIncomingCompleted] = useState(false);
  const [incomingSecondsLeft, setIncomingSecondsLeft] = useState(47);
  const [emptySubState, setEmptySubState] = useState<EmptySubState>("no-records");
  const [busy, setBusy] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [customTypedId, setCustomTypedId] = useState<string | null>(null);

  // Sync theme to document root & URL query params.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    syncUrlParams(variant, scenario, theme);
  }, [variant, scenario, theme]);

  const fixture = useMemo(
    () =>
      getScenarioPath(scenario, {
        incomingCompleted,
        emptySubState,
        window: winOverride ?? undefined,
        env: envOverride ?? undefined,
      }),
    [scenario, incomingCompleted, emptySubState, winOverride, envOverride],
  );

  // Countdown tick for the "in-arrivo" scenario.
  useEffect(() => {
    if (!fixture.incoming) return;
    const timer = window.setInterval(() => {
      setIncomingSecondsLeft((s) => (s > 1 ? s - 1 : 60));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fixture.incoming]);

  // Keep Shell sidebar's "transaction in esame" synchronized.
  useEffect(() => {
    if (!onTransactionSync) return;
    if (!fixture.id) {
      onTransactionSync(null);
      return;
    }
    onTransactionSync({
      id: fixture.id,
      environment: fixture.environment,
      at: fixture.at,
      call: fixture.linkedCalls[0]?.id ?? null,
    });
  }, [fixture.id, fixture.environment, fixture.at, fixture.linkedCalls, onTransactionSync]);

  const handleScenarioChange = useCallback((next: ScenarioId) => {
    setScenario(next);
    setEnvOverride(null);
    setWinOverride(null);
    setIncomingCompleted(false);
    setIncomingSecondsLeft(47);
    setCustomTypedId(null);
  }, []);

  const handleReset = useCallback(() => {
    setEnvOverride(null);
    setWinOverride(null);
    setIncomingCompleted(false);
    setIncomingSecondsLeft(47);
    setEmptySubState("no-records");
    setCustomTypedId(null);
    onNotify("Scenario ripristinato");
  }, [onNotify]);

  const triggerBriefLoad = useCallback((after?: () => void) => {
    setBusy(true);
    window.setTimeout(() => {
      after?.();
      setBusy(false);
    }, 220);
  }, []);

  const state: TransactionPrototypeState = {
    environment: fixture.environment,
    window: winOverride ?? fixture.defaultWindow,
    typedId: customTypedId ?? fixture.id ?? "",
    activeId: fixture.id,
    activeAt: fixture.at,
    data: fixture.data,
    error: fixture.error,
    busy,
    incoming: fixture.incoming,
    incomingSecondsLeft,
    linkedCalls: fixture.linkedCalls,
    copiedSummary,
    copiedId,
    scenario,
    emptySubState,
  };

  const actions: TransactionActions = {
    onTypedIdChange: (value) => setCustomTypedId(value),
    onExamine: (id, env) => {
      const trimmed = id.trim();
      if (!trimmed) {
        onNotify("Scrivi un transaction id");
        return;
      }
      const match = FIND_CANDIDATES.find((c) => c.id.toLowerCase() === trimmed.toLowerCase());
      triggerBriefLoad(() => {
        if (match) {
          setScenario(match.scenarioId);
          setEnvOverride(env ?? match.environment);
          setWinOverride("around");
          setCustomTypedId(null);
          onNotify(`Transaction ${match.id} caricata`);
        } else {
          setScenario("vuota-e-errori");
          setEmptySubState("no-records");
          if (env) setEnvOverride(env);
          setCustomTypedId(trimmed);
          onNotify(`Ricerca su Kibana completata per ${trimmed}`);
        }
      });
    },
    onEnvironmentChange: (env) => {
      triggerBriefLoad(() => {
        setEnvOverride(env);
      });
    },
    onWindowChange: (win) => {
      triggerBriefLoad(() => {
        setWinOverride(win);
        if (scenario === "vuota-e-errori" && emptySubState === "no-records" && win === "24h") {
          onNotify("Finestra allargata a ultime 24 ore");
        }
      });
    },
    onRefresh: () => {
      triggerBriefLoad(() => {
        onNotify("Percorso aggiornato da Kibana");
      });
    },
    onCopySummary: () => {
      if (!state.data) return;
      const text = buildTransactionSummary(state.data);
      void navigator.clipboard?.writeText(text);
      setCopiedSummary(true);
      onNotify("Riepilogo del percorso copiato negli appunti");
      window.setTimeout(() => setCopiedSummary(false), 2000);
    },
    onCopyId: () => {
      if (!state.activeId) return;
      void navigator.clipboard?.writeText(state.activeId);
      setCopiedId(true);
      onNotify("Transaction ID copiato");
      window.setTimeout(() => setCopiedId(false), 1800);
    },
    onPickCandidate: (candidate: FindCandidate) => {
      triggerBriefLoad(() => {
        setScenario(candidate.scenarioId);
        setEnvOverride(candidate.environment);
        setWinOverride("around");
        setIncomingCompleted(false);
        setCustomTypedId(null);
        onNotify(`Transaction ${candidate.id} impostata come transaction in esame`);
      });
    },
    onSimulateLogsArrived: () => {
      triggerBriefLoad(() => {
        setIncomingCompleted(true);
        onNotify("Arrivati tutti gli 11 record da Kibana");
      });
    },
    onEmptySubStateChange: (sub) => {
      setEmptySubState(sub);
      setWinOverride(null);
      setCustomTypedId(null);
    },
    onOpenChat,
    onOpenConfirmations,
    onNotify,
  };

  return (
    <>
      {variant === "a" ? (
        <VariantA state={state} actions={actions} pendingConfirmations={pendingConfirmations} />
      ) : variant === "b" ? (
        <VariantB state={state} actions={actions} pendingConfirmations={pendingConfirmations} />
      ) : variant === "c" ? (
        <VariantC state={state} actions={actions} pendingConfirmations={pendingConfirmations} />
      ) : (
        <VariantD state={state} actions={actions} pendingConfirmations={pendingConfirmations} />
      )}

      <PrototypeBar
        variant={variant}
        scenario={scenario}
        theme={theme}
        onVariantChange={setVariant}
        onScenarioChange={handleScenarioChange}
        onThemeToggle={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onReset={handleReset}
      />
    </>
  );
}
