import { AlertTriangle, Check, CheckCircle2, Copy, PowerOff, RefreshCw } from "lucide-react";
import { useState } from "react";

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
import styles from "./VariantD.module.css";

interface VariantProps {
  controller: ConnectionProtoController;
}

const LEVELS: LevelKey[] = ["level1", "level2", "gcloud"];

function levelVisual(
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

export function VariantD({ controller }: VariantProps) {
  const ask = useConfirmDialog();
  const { state, now, startConnect, disconnectStep, disconnectAll, setLogOpen } = controller;
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const activeStepLevel = stepLevelOf(state.step?.name);
  const nextUp = nextLevelToConnect(state);
  const canDisconnectAll = hasAnythingToDisconnect(state);
  const upCount = LEVELS.filter((k) => state.levels[k].state === "up").length;
  const hasIssue =
    state.levels.level1.dropped ||
    state.levels.level2.dropped ||
    state.levels.gcloud.state === "expired";
  const gcloudWaits = gcloudWaitingFor(state);

  const copyAddr = (addr: string) => {
    void navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    window.setTimeout(() => setCopiedAddr((cur) => (cur === addr ? null : cur)), 1600);
  };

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
      {/* Clean header: title + status pill only, zero duplicate action buttons */}
      <div className={styles.head}>
        <div className={styles.titleLine}>
          <h1>Collegamento</h1>
          <span
            className={styles.summaryPill}
            data-tone={
              state.container !== "up"
                ? "bad"
                : upCount === 3
                  ? "ok"
                  : activeStepLevel || state.errorText || hasIssue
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
                <CheckCircle2 size={14} aria-hidden="true" /> Tutto collegato
              </>
            ) : hasIssue && !activeStepLevel ? (
              <>
                <StatusIcon state="expired" size={14} /> Richiede riconnessione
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
              <button type="button" className={styles.inlineLink} onClick={() => setLogOpen(true)}>
                Apri Log dei programmi
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Vertical dependency pipeline (from A) with generous spotlight ergonomics (from B) */}
      <ol className={styles.pipeline} aria-label="Passi del collegamento">
        {LEVELS.map((key, idx) => {
          const info = state.levels[key];
          const vis = levelVisual(controller, key);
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
                {idx > 0 ? (
                  <span className={`${styles.connectorTop} ${prevUp ? styles.connectorOn : ""}`} />
                ) : null}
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
                        <span className={styles.warnNote}>Caduta del tunnel · serve una nuova OTP</span>
                      ) : (
                        <span>{meta.shortRole}</span>
                      )}
                    </div>
                  </div>

                  {/* Single contextual action per step — never duplicated in the header */}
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
                        className={`btn primary ${styles.stepCta}`}
                        onClick={() => startConnect(key)}
                        disabled={state.busy}
                      >
                        {needsReconnect ? <RefreshCw size={14} aria-hidden="true" /> : null}
                        {needsReconnect ? "Ricollega" : "Connetti"}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isActive && state.step ? (
                  <div className={styles.formPane}>
                    <StepForm step={state.step} controller={controller} density="spotlight" />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Single calm Disconnect all bar directly beneath the steps */}
      {canDisconnectAll ? (
        <div className={styles.teardownBar}>
          <span className={styles.teardownHint}>
            Logout di gcloud, poi chiude 2° e 1° livello · il Desk resta acceso.
          </span>
          <button
            type="button"
            className="btn danger"
            onClick={() => void handleDisconnectAll()}
            disabled={state.busy}
          >
            <PowerOff size={15} aria-hidden="true" />
            Scollega tutto
          </button>
        </div>
      ) : null}

      {/* Copyable telemetry strip (from C) */}
      <div className={styles.telemetryGrid} aria-label="Sistema e corsie">
        <div className={styles.kvCard}>
          <span className={styles.kvLabel}>Container</span>
          <span className={styles.kvVal}>
            <StatusIcon state={state.container === "up" ? "up" : "down"} size={14} />
            {state.container === "up" && state.deskStartedAt !== null
              ? `su da ${formatDuration(now - state.deskStartedAt)}`
              : "spento"}
          </span>
        </div>

        <div className={styles.kvCard}>
          <span className={styles.kvLabel}>PAC aziendale</span>
          <span className={styles.kvVal}>
            {state.pac.state === "ok" && state.pac.at
              ? `scaricato alle ${formatClock(state.pac.at)}`
              : state.pac.state === "error"
                ? state.pac.errorText ?? "errore"
                : "si scarica a Connetti"}
          </span>
        </div>

        <div className={styles.kvCard}>
          <span className={styles.kvLabel}>Corsia agente</span>
          <div className={styles.kvCopyRow}>
            <code className="mono">127.0.0.1:8480</code>
            <button
              type="button"
              className={styles.copyIconBtn}
              onClick={() => copyAddr("127.0.0.1:8480")}
              aria-label="Copia indirizzo corsia agente"
            >
              {copiedAddr === "127.0.0.1:8480" ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>

        <div className={styles.kvCard}>
          <span className={styles.kvLabel}>Corsia utente</span>
          <div className={styles.kvCopyRow}>
            <code className="mono">127.0.0.1:8481</code>
            <button
              type="button"
              className={styles.copyIconBtn}
              onClick={() => copyAddr("127.0.0.1:8481")}
              aria-label="Copia indirizzo corsia utente"
            >
              {copiedAddr === "127.0.0.1:8481" ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>
      </div>

      {/* Accordion Program output at the bottom (from A — never jumps layout sideways) */}
      <ProgramLog
        lines={state.logs}
        open={state.logOpen}
        onOpenChange={setLogOpen}
        mode="accordion"
      />
    </div>
  );
}
