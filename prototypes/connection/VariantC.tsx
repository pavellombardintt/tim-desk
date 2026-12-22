import { AlertTriangle, Check, Copy, PowerOff, RefreshCw } from "lucide-react";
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
import styles from "./VariantC.module.css";

interface VariantProps {
  controller: ConnectionProtoController;
}

const LEVELS: LevelKey[] = ["level1", "level2", "gcloud"];

function rowVisual(
  controller: ConnectionProtoController,
  key: LevelKey,
): { light: LightState; word: string } {
  const { state } = controller;
  const info = state.levels[key];
  if (state.container !== "up") return { light: "down", word: "Spento" };
  if (info.state === "up") return { light: "up", word: "Su" };
  if (info.state === "connecting") return { light: "connecting", word: "In corso…" };
  if (info.state === "expired") return { light: "expired", word: "Scaduto" };
  if (stepLevelOf(state.step?.name) === key) {
    if (state.step?.name === "psk") return { light: "psk", word: "PSK" };
    if (state.step?.name === "gcloud") return { light: "code", word: "Codice" };
    return { light: "otp", word: "OTP" };
  }
  if (info.dropped) return { light: "expired", word: "Caduta" };
  return { light: "down", word: key === "gcloud" ? "Non collegato" : "Spento" };
}

export function VariantC({ controller }: VariantProps) {
  const ask = useConfirmDialog();
  const { state, now, startConnect, disconnectStep, disconnectAll, setLogOpen } = controller;
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const activeStepLevel = stepLevelOf(state.step?.name);
  const nextUp = nextLevelToConnect(state);
  const canDisconnectAll = hasAnythingToDisconnect(state);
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

  const nextNeedsReconnect =
    nextUp !== null &&
    (state.levels[nextUp].state === "expired" || Boolean(state.levels[nextUp].dropped));

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <h1>Collegamento</h1>
          <div className={styles.summaryLine}>
            {LEVELS.map((k) => {
              const v = rowVisual(controller, k);
              return (
                <span key={k} className={styles.summaryItem} data-s={v.light}>
                  <StatusIcon state={v.light} size={13} />
                  <span>{LEVEL_LABELS[k].name}:</span>
                  <strong>{v.word}</strong>
                </span>
              );
            })}
          </div>
        </div>

        <div className={styles.headBtns}>
          {state.container === "up" && !state.step && nextUp ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => startConnect(nextUp)}
              disabled={state.busy}
            >
              {nextNeedsReconnect ? <RefreshCw size={14} aria-hidden="true" /> : null}
              {nextNeedsReconnect ? "Ricollega" : "Connetti"}
            </button>
          ) : null}
          {canDisconnectAll ? (
            <button
              type="button"
              className="btn danger"
              onClick={() => void handleDisconnectAll()}
              disabled={state.busy}
            >
              <PowerOff size={14} aria-hidden="true" />
              Scollega tutto
            </button>
          ) : null}
        </div>
      </div>

      <div className={`${styles.split} ${state.logOpen ? styles.splitOpen : ""}`}>
        <div className={styles.leftCol}>
          {state.container !== "up" ? (
            <div className={styles.alertWarn} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                <strong>Container spento.</strong> Avvia TIM Desk dal menu Start o dalla tool-dashboard.
              </span>
            </div>
          ) : null}

          {state.errorText ? (
            <div className={styles.alertBad} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{state.errorText}</span>
            </div>
          ) : null}

          {/* Unified dense control table */}
          <div className={styles.tableCard} role="region" aria-label="Livelli di rete">
            <div className={styles.tableHead}>
              <span>Livello</span>
              <span>Stato</span>
              <span>Dettagli</span>
              <span className={styles.alignEnd}>Azione</span>
            </div>

            {LEVELS.map((key) => {
              const info = state.levels[key];
              const vis = rowVisual(controller, key);
              const meta = LEVEL_LABELS[key];
              const isActive = activeStepLevel === key;
              const isUp = info.state === "up";
              const isNext = state.container === "up" && !state.step && nextUp === key;
              const needsReconnect = info.state === "expired" || Boolean(info.dropped);

              return (
                <div
                  key={key}
                  className={`${styles.rowBlock} ${isActive ? styles.rowActive : ""}`}
                >
                  <div className={styles.rowGrid}>
                    <div className={styles.colLevel}>
                      <strong>{meta.name}</strong>
                      <span className={styles.prog}>{meta.program}</span>
                    </div>

                    <div className={styles.colStatus}>
                      <span className={styles.pill} data-s={vis.light}>
                        <StatusIcon state={vis.light} size={13} />
                        {vis.word}
                      </span>
                    </div>

                    <div className={styles.colDetail}>
                      {isUp && info.since !== null ? (
                        <>
                          <span className={styles.uptime}>su da {formatDuration(now - info.since)}</span>
                          {info.address ? <code className="mono">{info.address}</code> : null}
                          {info.account ? <span>{info.account}</span> : null}
                          {key === "gcloud" && gcloudWaits ? (
                            <span className={styles.warnInline}>in attesa del {gcloudWaits}</span>
                          ) : null}
                        </>
                      ) : info.state === "expired" && info.errorText ? (
                        <span className={styles.warnInline}>{info.errorText}</span>
                      ) : info.dropped ? (
                        <span className={styles.warnInline}>Caduta · nuova OTP richiesta</span>
                      ) : (
                        <span className={styles.mutedText}>{meta.shortRole}</span>
                      )}
                    </div>

                    <div className={styles.colAction}>
                      {isUp ? (
                        <button
                          type="button"
                          className={`btn ${styles.smBtn}`}
                          onClick={() => void handleDisconnectStep(key)}
                          disabled={state.busy}
                        >
                          Scollega
                        </button>
                      ) : isNext ? (
                        <button
                          type="button"
                          className={`btn primary ${styles.smBtn}`}
                          onClick={() => startConnect(key)}
                          disabled={state.busy}
                        >
                          {needsReconnect ? "Ricollega" : "Connetti"}
                        </button>
                      ) : (
                        <span className={styles.dash} aria-hidden="true">—</span>
                      )}
                    </div>
                  </div>

                  {isActive && state.step ? (
                    <div className={styles.rowForm}>
                      <StepForm step={state.step} controller={controller} density="compact" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Compact telemetry grid: Container, PAC, Agent lane, User lane */}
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

          {!state.logOpen ? (
            <ProgramLog
              lines={state.logs}
              open={false}
              onOpenChange={setLogOpen}
              mode="sidepanel"
            />
          ) : null}
        </div>

        {state.logOpen ? (
          <div className={styles.rightCol}>
            <ProgramLog
              lines={state.logs}
              open={true}
              onOpenChange={setLogOpen}
              mode="sidepanel"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
