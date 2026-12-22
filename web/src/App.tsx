import { ConfirmDialogProvider } from "./components/ConfirmDialog";
import { Shell } from "./components/Shell";
import { DeskProvider, type DeskProviderProps } from "./state/DeskContext";
import type { ConfirmationItem, ConnectionSnapshot, Theme } from "./state/types";

const NOW = Date.now() / 1000;

const PROTO_CONNECTION: ConnectionSnapshot = {
  levels: {
    level1: { state: "up", since: NOW - 4050, address: "10.184.22.91" },
    level2: { state: "up", since: NOW - 4000 },
    gcloud: { state: "up", since: NOW - 3910, account: "m.rossi@example.internal" },
  },
  step: null,
  error: null,
  pac: { state: "ok" },
};

const PROTO_DECIDED: ConfirmationItem[] = [
  {
    id: 41,
    asked_at: NOW - 1105,
    expires_at: NOW - 985,
    sentence: "L'agente vuole cercare nei log di produzione, su Kibana green",
    technical: "POST https://kibana-green.example.internal/internal/search/es",
    closed: "confirmed",
    closed_at: NOW - 1102,
    result: { verdict: "confirmed", status: 200, reason: null },
  },
  {
    id: 42,
    asked_at: NOW - 598,
    expires_at: NOW - 478,
    sentence: "L'agente vuole scrivere su produzione: api-green.example.internal",
    technical: "DELETE https://api-green.example.internal/cbe/wf/v2/cache/orders/9841203",
    closed: "refused",
    closed_at: NOW - 584,
    result: { verdict: "refused", status: 403, reason: "l'utente ha risposto No" },
  },
];

function initialProtoTheme(): Theme | undefined {
  if (typeof window === "undefined") return undefined;
  const raw = new URLSearchParams(window.location.search).get("theme");
  return raw === "dark" || raw === "light" ? raw : undefined;
}

export function App(props: Omit<DeskProviderProps, "children"> = {}) {
  const isProto = import.meta.env.DEV && Object.keys(props).length === 0;
  const providerProps: Omit<DeskProviderProps, "children"> = isProto
    ? {
        disableLive: true,
        initialLocale: "it",
        initialTheme: initialProtoTheme(),
        initialValue: {
          containerState: "up",
          connection: PROTO_CONNECTION,
          decidedConfirmations: PROTO_DECIDED,
          transaction: {
            id: "20261222-094919-d92e04",
            environment: "collaudo",
            at: NOW - 160,
            call: 103,
          },
        },
      }
    : props;

  return (
    <DeskProvider {...providerProps}>
      <ConfirmDialogProvider>
        <Shell />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
