import { AlertCircle, Expand, Route, Search, Send, Unplug } from "lucide-react";

import { windowLabel } from "./fakeData";
import shared from "./shared.module.css";
import type { EmptySubState, TransactionActions, TransactionPrototypeState } from "./types";

interface EmptyAndErrorStateProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  onOpenTrova: () => void;
}

const SUB_OPTIONS: { id: EmptySubState; label: string }[] = [
  { id: "no-tx", label: "Nessuna transaction" },
  { id: "no-records", label: "0 record (allarga finestra)" },
  { id: "level-down", label: "1° livello giù" },
  { id: "kibana-401", label: "Kibana 401 (segreto)" },
];

export function EmptyAndErrorState({ state, actions, onOpenTrova }: EmptyAndErrorStateProps) {
  const demoBar =
    state.scenario === "vuota-e-errori" ? (
      <div className={shared.demoSwitchRow}>
        <span>Stato demo:</span>
        {SUB_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`${shared.btnSm} ${state.emptySubState === opt.id ? shared.btnSmPrimary : ""}`}
            onClick={() => actions.onEmptySubStateChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    ) : null;

  if (state.error) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {demoBar}
        <div className={`${shared.stateCard} ${shared.stateCardError}`} role="alert">
          <div className={shared.stateIconRow}>
            {state.error.kind === "level_down" ? (
              <Unplug size={20} color="var(--bad)" aria-hidden="true" />
            ) : (
              <AlertCircle size={20} color="var(--bad)" aria-hidden="true" />
            )}
            <h2 className={shared.stateTitle}>Ricerca su Kibana interrotta</h2>
          </div>
          <p className={shared.stateDesc}>{state.error.text}</p>
          <div className={shared.stateActions}>
            {state.error.actionLabel && state.error.actionHref ? (
              <a href={state.error.actionHref} className={`${shared.btnSm} ${shared.btnSmPrimary}`}>
                {state.error.actionLabel}
              </a>
            ) : null}
            <button type="button" className={shared.btnSm} onClick={actions.onRefresh}>
              Riprova
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!state.activeId) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {demoBar}
        <div className={shared.stateCard}>
          <div className={shared.stateIconRow}>
            <Route size={20} color="var(--accent-text)" aria-hidden="true" />
            <h2 className={shared.stateTitle}>Nessuna transaction in esame</h2>
          </div>
          <p className={shared.stateDesc}>
            Incolla un transaction id qui sopra, cerca nei record del gateway con <b>Trova la transaction</b> oppure
            invia una chiamata da Chiamate.
          </p>
          <div className={shared.stateActions}>
            <button type="button" className={`${shared.btnSm} ${shared.btnSmPrimary}`} onClick={onOpenTrova}>
              <Search size={14} aria-hidden="true" />
              Trova la transaction
            </button>
            <a href="#/calls" className={shared.btnSm}>
              <Send size={14} aria-hidden="true" />
              Vai a Chiamate
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (state.data && state.data.exchanges.length === 0) {
    const d = state.data;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {demoBar}
        <div className={shared.stateCard}>
          <div className={shared.stateIconRow}>
            <Search size={20} color="var(--muted)" aria-hidden="true" />
            <h2 className={shared.stateTitle}>
              Nessun record su Kibana {d.environment} in {windowLabel(d.window.name)}
            </h2>
          </div>
          <p className={shared.stateDesc}>
            La transaction <code className="mono">{d.id}</code> non compare nella finestra scelta. Prova ad allargare
            l&rsquo;intervallo o verifica l&rsquo;ambiente.
          </p>
          <div className={shared.stateActions}>
            {d.wider ? (
              <button
                type="button"
                className={`${shared.btnSm} ${shared.btnSmPrimary}`}
                onClick={() => actions.onWindowChange(d.wider!)}
              >
                <Expand size={14} aria-hidden="true" />
                Allarga a {windowLabel(d.wider)}
              </button>
            ) : null}
            <button
              type="button"
              className={shared.btnSm}
              onClick={() => actions.onEnvironmentChange(d.environment === "collaudo" ? "produzione" : "collaudo")}
            >
              Cerca su {d.environment === "collaudo" ? "Produzione" : "Collaudo"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return demoBar;
}
