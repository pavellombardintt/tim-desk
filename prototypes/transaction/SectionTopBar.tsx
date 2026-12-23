import {
  AlertTriangle,
  Check,
  Copy,
  FlaskConical,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";

import shared from "./shared.module.css";
import type { TransactionActions, TransactionPrototypeState } from "./types";

interface SectionTopBarProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  extraActions?: ReactNode;
  pendingConfirmations: number;
  /** When false, Refresh & Copy summary live in the section toolbar instead of the 56 px top bar. */
  showTransactionActions?: boolean;
}

export function SectionTopBar({
  state,
  actions,
  extraActions,
  pendingConfirmations,
  showTransactionActions = true,
}: SectionTopBarProps) {
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0);
  const isProd = state.environment === "produzione";

  return (
    <header className={shared.topBar}>
      <h1 className={shared.topTitle}>Transaction</h1>

      {state.activeId ? (
        <span
          className={`${shared.envChip} ${isProd ? shared.envProduzione : shared.envCollaudo}`}
          title={`Ambiente attivo: ${state.environment}`}
        >
          {isProd ? <AlertTriangle size={13} aria-hidden="true" /> : <FlaskConical size={13} aria-hidden="true" />}
          {isProd ? "Produzione" : "Collaudo"}
        </span>
      ) : null}

      {state.incoming ? (
        <span className={shared.incomingChip} role="status" aria-live="polite">
          <Loader2 size={13} className="spin" aria-hidden="true" />
          in arrivo… ({state.incomingSecondsLeft}s)
        </span>
      ) : null}

      {extraActions}

      <span className={shared.topGrow} />

      {state.incoming ? (
        <button type="button" className={`${shared.btnSm} ${shared.btnSmPrimary}`} onClick={actions.onSimulateLogsArrived}>
          Simula arrivo log
        </button>
      ) : null}

      {showTransactionActions ? (
        <>
          <button
            type="button"
            className={shared.btnSm}
            disabled={!state.activeId || state.busy}
            onClick={actions.onRefresh}
            title="Ricarica percorso da Kibana"
          >
            <RefreshCw size={13} className={state.busy ? "spin" : ""} aria-hidden="true" />
            Aggiorna
          </button>

          <button
            type="button"
            className={shared.btnSm}
            disabled={!hasPath}
            onClick={actions.onCopySummary}
            title="Copia riepilogo testuale senza corpi (pronto per un ticket)"
          >
            {state.copiedSummary ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            {state.copiedSummary ? "Copiato" : "Copia riepilogo"}
          </button>

          <span className={shared.topDivider} aria-hidden="true" />
        </>
      ) : null}

      <button type="button" className="btn quiet" onClick={actions.onOpenConfirmations}>
        <ShieldCheck size={16} aria-hidden="true" />
        <span>Conferme</span>
        {pendingConfirmations > 0 ? <span className="badge">{pendingConfirmations}</span> : null}
      </button>

      <button
        type="button"
        className={shared.langChipStatic}
        onClick={() => actions.onNotify("Cambio lingua IT/EN attivo nell'implementazione finale")}
        aria-label="Lingua: Italiano"
      >
        <Globe size={15} aria-hidden="true" />
        <span>IT</span>
      </button>
    </header>
  );
}
