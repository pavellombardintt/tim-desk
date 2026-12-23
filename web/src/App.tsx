import { useCallback, useState } from "react";

import type { TransactionSidebarSync } from "../../prototypes/transaction/TransactionPrototype";
import { ConfirmDialogProvider } from "./components/ConfirmDialog";
import { Shell } from "./components/Shell";
import { DeskProvider, type DeskProviderProps } from "./state/DeskContext";
import type { ConnectionSnapshot, TransactionUnderReview } from "./state/types";

const PROTO_NOW = Date.now() / 1000;

const PROTO_CONNECTION: ConnectionSnapshot = {
  levels: {
    level1: { state: "up", since: PROTO_NOW - 4820, address: "10.214.18.42" },
    level2: { state: "up", since: PROTO_NOW - 4790, address: "10.218.5.19" },
    gcloud: { state: "up", since: PROTO_NOW - 4700, account: "x012345@telecomitalia.it" },
  },
  step: null,
  error: null,
  pac: { state: "ready" },
};

function readInitialTheme(): "light" | "dark" | undefined {
  if (typeof window === "undefined") return undefined;
  const t = new URLSearchParams(window.location.search).get("theme");
  return t === "light" || t === "dark" ? t : undefined;
}

export function App(props: Omit<DeskProviderProps, "children"> = {}) {
  const [protoTx, setProtoTx] = useState<TransactionUnderReview | null>({
    id: "A15028900548E30FA87722AF",
    environment: "collaudo",
    at: PROTO_NOW - 180,
    call: 412,
  });

  const handleTransactionSync = useCallback((next: TransactionSidebarSync | null) => {
    if (!next) {
      setProtoTx(null);
      return;
    }
    setProtoTx({
      id: next.id,
      environment: next.environment,
      at: next.at,
      call: next.call ? 412 : null,
    });
  }, []);

  return (
    <DeskProvider
      disableLive
      initialLocale="it"
      initialTheme={readInitialTheme()}
      initialValue={{
        containerState: "up",
        connection: PROTO_CONNECTION,
        transaction: protoTx,
      }}
      {...props}
    >
      <ConfirmDialogProvider>
        <Shell onPrototypeTransactionSync={handleTransactionSync} />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
