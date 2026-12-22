import { AlertTriangle, CheckCircle2, PowerOff, RefreshCw, Server, Waypoints } from "lucide-react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import { StatusIcon } from "../../web/src/components/StatusIcon";
import type { LightState } from "../../web/src/state/types";
import { buildDisconnectAllDialog, buildDisconnectStepDialog } from "./actions";
import { ProgramLog } from "./ProgramLog";
import {
  formatClock,
  formatDuration,
  gcloudWaitingFor,
  hasAnythingToDisconnect,
  LEVEL_LABELS,
  nextLevelToConnect,
  stepLevelOf,
} from "./scenarios";
import { StepForm } from "./StepForm";
import type { ConnectionProtoController, LevelKey } from "./types";
import styles from "./VariantA.module.css";

interface VariantProps {
  controller: ConnectionProtoController;
}

const LEVELS: LevelKey[] = ["level1", "level2", "gcloud"];

function levelVisualState(
  controller: ConnectionProtoController,
  key: LevelKey,
): { light: LightState; word: string } {
  const { state } = controller;
  const info = state.levels[key];
  if (state.container !== "up") return { light: "down", word: "Spento" };
  if (info.state === "up") return { light: "up", word: "Su" };
  if (info.state === "connecting") {
    return { light: "connecting", word: key === "gcloud" ? "Login in corso…" : "In collegamento…" };
  }
  if (info.state === "expired") return { light: "expired", word: "Scaduto" };
  if (stepLevelOf(state.step?.name) === key) {
    if (state.step?.name === "psk") return { light: "psk", word: "Attesa PSK" };
    if (state.step?.name === "gcloud") return { light: "code", word: "Attesa codice" };
    return { light: "otp", word: "Attesa OTP" };
  }
  if (info.dropped) return { light: "expired", word: "Caduta" };
  return { light: "down", word: key === "gcloud" ? "Non collegato" : "Spento" };
}

export function VariantA({ controller }: VariantProps) {
  const ask = useConfirmDialog();
  const { state, now, startConnect, disconnectStep, disconnectAll, setLogOpen } = controller;
  const activeStepLevel = stepLevelOf(state.step?.name);
  const nextUp = nextLevelToConnect(state);
  const canDisconnectAll = hasAnythingToDisconnect(state);
  const upCount = LEVELS.filter((k) => state.levels[k].state === "up").length;
  const gcloudWaits = gcloudWaitingFor(state);

  const handleDisconnectStep = async (k: LevelKey) => {
    if (await ask(buildDisconnectStepDialog(state, k))) {
      disconnectStep(k);
    }
  };

  const handleDisconnectAll = async () => {
    if (await ask(buildDisconnectAllDialog(state))) {
      disconnectAll();
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <div className={styles.titleLine}>
            <h1>Collegamento</h1>
            <span
              className={styles.summaryPill}
              data-tone={
                state.container !== "up"
                  ? "bad"
                  : upCount === 3
                    ? "ok"
                    : activeStepLevel || state.errorText
                      ? "warn"
                      : "neutral"
              }
            >
              {state.container !== "up" ? (
                <>
                  <StatusIcon state="down" size={14} /> Desk spento
                </>
              ) : upCount === 3 ? (
                <>
                  <CheckCircle2 size={14} aria-hidden="true" /> 3 di 3 collegati
                </>
              ) : (
                <>
                  <StatusIcon state={activeStepLevel ? "otp" : "down"} size={14} />
                  {upCount} di 3 collegati
                </>
              )}
            </span>
          </div>
          <p className={styles.subtitle}>
            Un passo alla volta: 1° livello, 2° livello e gcloud. Il Desk non ricollega mai da solo.
          </p>
        </div>

        <div className={styles.headActions}>
          {canDisconnectAll ? (
            <button
              type="button"
              className="btn danger"
              onClick={() => void handleDisconnectAll()}
              disabled={state.busy}
            >
              <PowerOff size={15} aria-hidden="true" />
              Scollega tutto
            </button>
          ) : state.container === "up" && !state.step && nextUp ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => startConnect(nextUp)}
              disabled={state.busy}
            >
              Connetti
            </button>
          ) : null}
        </div>
      </div>

      {state.container !== "up" ? (
        <div className={styles.offlineBanner} role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>
            <strong>Container spento.</strong> Avvia TIM Desk da Start &rsaquo; TIM Desk o dalla tool-dashboard per collegarti.
          </div>
        </div>
      ) : null}

      {state.errorText ? (
        <div className={styles.errorBanner} role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div className={styles.errorBody}>
            <span>{state.errorText}</span>
            {!state.logOpen ? (
              <button
                type="button"
                className={styles.inlineLink}
                onClick={() => setLogOpen(true)}
              >
                Apri Log dei programmi
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <ol className={styles.pipeline} aria-label="Passi del collegamento">
        {LEVELS.map((key, idx) => {
          const info = state.levels[key];
          const vis = levelVisualState(controller, key);
          const isActive = activeStepLevel === key;
          const isNext = !state.step && nextUp === key && state.container === "up";
          const isUp = info.state === "up";
          const needsReconnect = info.state === "expired" || Boolean(info.dropped);
          const meta = LEVEL_LABELS[key];
          const prevUp = idx > 0 && state.levels[LEVELS[idx - 1]].state === "up";

          return (
            <li
              key={key}
              className={`${styles.stepItem} ${isActive ? styles.stepActive : ""}`}
              data-state={vis.light}
            >
              <div className={styles.rail} aria-hidden="true">
                {idx > 0 ? <span className={`${styles.connectorTop} ${prevUp ? styles.connectorOn : ""}`} /> : null}
                <span className={styles.node} data-s={vis.light}>
                  <StatusIcon state={vis.light} size={17} />
                </span>
                {idx < LEVELS.length - 1 ? (
                  <span className={`${styles.connectorBottom} ${isUp ? styles.connectorOn : ""}`} />
                ) : null}
              </div>

              <div className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.cardInfo}>
                    <div className={styles.levelTitleRow}>
                      <span className={styles.stepIndex}>Passo {idx + 1}</span>
                      <h2 className={styles.levelName}>{meta.name}</h2>
                      <span className={styles.stateChip} data-s={vis.light}>
                        <StatusIcon state={vis.light} size={13} />
                        {vis.word}
                      </span>
                    </div>
                    <div className={styles.detailLine}>
                      {isUp && info.since !== null ? (
                        <>
                          <span>su da {formatDuration(now - info.since)}</span>
                          {info.address ? <code className="mono">{info.address}</code> : null}
                          {info.account ? <span>{info.account}</span> : null}
                          {key === "gcloud" && gcloudWaits ? (
                            <span className={styles.warnNote}>· in attesa del {gcloudWaits}</span>
                          ) : null}
                        </>
                      ) : info.state === "expired" && info.errorText ? (
                        <span className={styles.warnNote}>{info.errorText}</span>
                      ) : info.dropped ? (
                        <span className={styles.warnNote}>Caduta della connessione · serve una nuova OTP</span>
                      ) : (
                        <span>{meta.shortRole}</span>
                      )}
                    </div>
                  </div>

                  <div className={styles.cardAction}>
                    {isUp ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => void handleDisconnectStep(key)}
                        disabled={state.busy}
                      >
                        Scollega
                      </button>
                    ) : isNext ? (
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => startConnect(key)}
                        disabled={state.busy}
                      >
                        {needsReconnect ? <RefreshCw size={14} aria-hidden="true" /> : null}
                        {needsReconnect ? "Ricollega" : "Connetti"}
                      </button>
                    ) : state.container === "up" && !isActive && info.state === "expired" && !state.step ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => startConnect(key)}
                        disabled={state.busy || state.levels.level1.state !== "up"}
                      >
                        Ricollega
                      </button>
                    ) : null}
                  </div>
                </div>

                {isActive && state.step ? (
                  <div className={styles.formPane}>
                    <StepForm step={state.step} controller={controller} density="default" />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <div className={styles.infraStrip} aria-label="Container e Proxy">
        <div className={styles.infraItem}>
          <Server size={15} aria-hidden="true" />
          <strong>Container</strong>
          <span>
            {state.container === "up" && state.deskStartedAt !== null
              ? `su da ${formatDuration(now - state.deskStartedAt)}`
              : "spento"}
          </span>
        </div>
        <span className={styles.dot} aria-hidden="true">·</span>
        <div className={styles.infraItem}>
          <Waypoints size={15} aria-hidden="true" />
          <strong>Proxy</strong>
          <span>
            {state.container === "up" ? (
              <>
                corsia agente <code className="mono">:8480</code> · corsia utente <code className="mono">:8481</code>
              </>
            ) : (
              "spento"
            )}
          </span>
        </div>
        <span className={styles.dot} aria-hidden="true">·</span>
        <div className={styles.infraItem}>
          <strong>PAC</strong>
          <span>
            {state.pac.state === "ok" && state.pac.at
              ? `scaricato alle ${formatClock(state.pac.at)}`
              : state.pac.state === "error"
                ? state.pac.errorText ?? "errore download"
                : "si scarica a Connetti"}
          </span>
        </div>
      </div>

      <ProgramLog
        lines={state.logs}
        open={state.logOpen}
        onOpenChange={setLogOpen}
        mode="accordion"
      />
    </div>
  );
}
