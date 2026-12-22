// Chosen Variant E of the Calls section (with Login sessions & sequences), mounted on the TIM Desk /next shell for final polish.
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialogProvider } from "../../web/src/components/ConfirmDialog";
import { Shell } from "../../web/src/components/Shell";
import { DeskProvider, useDesk } from "../../web/src/state/DeskContext";
import type { StatusLightView, Theme, TransactionUnderReview } from "../../web/src/state/types";
import { PrototypeSwitcher } from "./PrototypeSwitcher";
import type { PrototypeScenario } from "./types";
import { useCallsPrototype } from "./useCallsPrototype";
import { VariantE } from "./VariantE";

function readSearchParams(): { theme: Theme; scenario: PrototypeScenario } {
  const sp = new URLSearchParams(window.location.search);
  const rawT = (sp.get("theme") ?? "").toLowerCase();
  const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const theme: Theme = rawT === "light" || rawT === "dark" ? rawT : systemDark ? "dark" : "light";
  const rawS = (sp.get("scenario") ?? "normal").toLowerCase();
  const scenario: PrototypeScenario =
    rawS === "produzione" || rawS === "expired" || rawS === "empty" ? rawS : "normal";
  return { theme, scenario };
}

function writeSearchParams(theme: Theme, scenario: PrototypeScenario) {
  const url = new URL(window.location.href);
  url.searchParams.set("variant", "e");
  url.searchParams.set("theme", theme);
  url.searchParams.set("scenario", scenario);
  window.history.replaceState(null, "", url.toString());
}

const FAKE_STATUS_LIGHTS: StatusLightView[] = [
  { key: "container", label: "Container", state: "up", stateWord: "attivo", detail: "su da 2 h 14 min" },
  { key: "level1", label: "1° livello", state: "up", stateWord: "attivo", detail: "su da 2 h 10 min · 10.148.12.44" },
  { key: "level2", label: "2° livello", state: "up", stateWord: "attivo", detail: "su da 1 h 52 min · 10.220.4.19" },
  { key: "gcloud", label: "gcloud", state: "up", stateWord: "attivo", detail: "mario.rossi@tim.it" },
  { key: "proxy", label: "Proxy", state: "up", stateWord: "attivo", detail: "corsia agente e utente pronte" },
];

export function CallsPrototypeSection({
  scenario,
  onTransactionChange,
}: {
  scenario: PrototypeScenario;
  onTransactionChange: (txId: string, env: "collaudo" | "produzione") => void;
}) {
  const { showToast } = useDesk();
  const ctrl = useCallsPrototype(scenario, onTransactionChange, showToast);

  const openTransaction = useCallback(
    (txId: string) => {
      onTransactionChange(txId, ctrl.destination?.destination ?? "collaudo");
      showToast(`Transaction in esame: ${txId}`);
    },
    [ctrl.destination, onTransactionChange, showToast],
  );

  return (
    <div style={{ paddingBottom: 56 }}>
      <VariantE ctrl={ctrl} onOpenTransaction={openTransaction} />
    </div>
  );
}

export function CallsPrototypeApp() {
  const [state, setState] = useState(readSearchParams);
  const [tx, setTx] = useState<TransactionUnderReview>({
    id: "tx-20261222-9f4a21c8",
    environment: "collaudo",
    at: Math.floor(Date.now() / 1000) - 95,
    call: 104,
  });

  // Ensure initial route lands on #/calls inside the shell.
  useEffect(() => {
    if (!window.location.hash || window.location.hash === "#/") {
      window.location.hash = "#/calls";
    }
  }, []);

  useEffect(() => {
    writeSearchParams(state.theme, state.scenario);
    document.documentElement.dataset.theme = state.theme;
  }, [state]);

  const handleTxChange = useCallback((id: string, environment: "collaudo" | "produzione") => {
    setTx({ id, environment, at: Math.floor(Date.now() / 1000), call: null });
  }, []);

  return (
    <DeskProvider
      initialLocale="it"
      initialTheme={state.theme}
      disableLive
      initialValue={{
        containerState: "up",
        statusLights: FAKE_STATUS_LIGHTS,
        transaction: tx,
        pendingConfirmations: [],
        decidedConfirmations: [],
      }}
    >
      <ConfirmDialogProvider>
        <Shell
          callsContent={
            <CallsPrototypeSection
              scenario={state.scenario}
              onTransactionChange={handleTxChange}
            />
          }
        />
        <PrototypeSwitcher
          theme={state.theme}
          scenario={state.scenario}
          onThemeChange={(theme) => setState((prev) => ({ ...prev, theme }))}
          onScenarioChange={(scenario) => setState((prev) => ({ ...prev, scenario }))}
        />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
