import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PowerOff,
  RefreshCw,
  Server,
  Terminal,
  Waypoints,
} from "lucide-react";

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
import styles from "./VariantB.module.css";

interface VariantProps {
  controller: ConnectionProtoController;
}

const LEVELS: LevelKey[] = ["level1", "level2", "gcloud"];

function tileState(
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
    if (state.step?.name === "psk") return { light: "psk", word: "Attesa PSK" };
    if (state.step?.name === "gcloud") return { light: "code", word: "Attesa codice" };
    return { light: "otp", word: "Attesa OTP" };
  }
  if (info.dropped) return { light: "expired", word: "Caduta" };
  return { light: "down", word: key === "gcloud" ? "Non collegato" : "Spento" };
}

function spotlightTitle(stepName: string): string {
  if (stepName === "psk") return "Inserisci la PSK del 1° livello";
  if (stepName === "otp1") return "Inserisci l'OTP PingID per il 1° livello";
  if (stepName === "level2") return "Collega il 2° livello";
  return "Completa il login gcloud";
}

export function VariantB({ controller }: VariantProps) {
  const ask = useConfirmDialog();
  const { state, now, startConnect, disconnectStep, disconnectAll, setLogOpen } = controller;
  const activeStepLevel = stepLevelOf(state.step?.name);
  const nextUp = nextLevelToConnect(state);
  const canDisconnectAll = hasAnythingToDisconnect(state);
  const allUp = state.container === "up" && LEVELS.every((k) => state.levels[k].state === "up");
  const gcloudWaits = gcloudWaitingFor(state);
  const issueCount = state.logs.filter((l) => l.level !== "info").length;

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
    nextUp !== null && (state.levels[nextUp].state === "expired" || Boolean(state.levels[nextUp].dropped));

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h1>Collegamento</h1>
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
        ) : null}
      </div>

      {/* Horizontal 3-stage status chain */}
      <div className={styles.chain} role="list" aria-label="Catena dei livelli">
        {LEVELS.map((key, idx) => {
          const info = state.levels[key];
          const vis = tileState(controller, key);
          const meta = LEVEL_LABELS[key];
          const isCurrent = activeStepLevel === key || (!state.step && nextUp === key);
          const isUp = info.state === "up";
          const linkOn = isUp;

          return (
            <div key={key} className={styles.chainSlot} role="listitem">
              <div
                className={`${styles.tile} ${isCurrent ? styles.tileFocus : ""}`}
                data-s={vis.light}
              >
                <div className={styles.tileHeader}>
                  <span className={styles.tileStep}>{idx + 1}</span>
                  <strong className={styles.tileName}>{meta.name}</strong>
                  <span className={styles.tileState} data-s={vis.light}>
                    <StatusIcon state={vis.light} size={14} />
                    {vis.word}
                  </span>
                </div>

                <div className={styles.tileMeta}>
                  {isUp && info.since !== null ? (
                    <>
                      <span>su da {formatDuration(now - info.since)}</span>
                      {info.address ? <code className="mono">{info.address}</code> : null}
                      {info.account ? <span>{info.account}</span> : null}
                      {key === "gcloud" && gcloudWaits ? (
                        <span className={styles.warnText}>in attesa del {gcloudWaits}</span>
                      ) : null}
                    </>
                  ) : info.state === "expired" ? (
                    <span className={styles.warnText}>Token scaduto</span>
                  ) : info.dropped ? (
                    <span className={styles.warnText}>Caduta del tunnel</span>
                  ) : (
                    <span>{meta.shortRole}</span>
                  )}
                </div>

                {isUp ? (
                  <div className={styles.tileFooter}>
                    <button
                      type="button"
                      className={styles.tileDisconnect}
                      onClick={() => void handleDisconnectStep(key)}
                      disabled={state.busy}
                    >
                      Scollega
                    </button>
                  </div>
                ) : null}
              </div>

              {idx < LEVELS.length - 1 ? (
                <span className={`${styles.arrow} ${linkOn ? styles.arrowOn : ""}`} aria-hidden="true">
                  <ArrowRight size={18} />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Central Spotlight card: one unambiguous focus */}
      {state.container !== "up" ? (
        <section className={`${styles.spotlight} ${styles.spotOffline}`} aria-label="Stato del Desk">
          <div className={styles.spotBadge} data-tone="warn">
            <AlertTriangle size={15} aria-hidden="true" />
            Container spento
          </div>
          <h2>Avvia TIM Desk per collegarti</h2>
          <p className={styles.spotText}>
            Il container non è in esecuzione. Avvialo da Start &rsaquo; TIM Desk &rsaquo; Avvia TIM Desk oppure dalla tool-dashboard.
          </p>
        </section>
      ) : state.step ? (
        <section className={`${styles.spotlight} ${styles.spotActive}`} aria-label="Passo attivo">
          <div className={styles.spotTop}>
            <span className={styles.spotBadge} data-tone="accent">
              <StatusIcon state={activeStepLevel === "gcloud" ? "code" : "otp"} size={14} />
              Passo {activeStepLevel === "level1" ? "1" : activeStepLevel === "level2" ? "2" : "3"} di 3 ·{" "}
              {activeStepLevel ? LEVEL_LABELS[activeStepLevel].name : ""}
            </span>
          </div>

          <h2>{spotlightTitle(state.step.name)}</h2>

          {state.errorText ? (
            <div className={styles.spotError} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{state.errorText}</span>
            </div>
          ) : null}

          <StepForm step={state.step} controller={controller} density="spotlight" />
        </section>
      ) : allUp ? (
        <section className={`${styles.spotlight} ${styles.spotReady}`} aria-label="Collegamento attivo">
          <div className={styles.readyLeft}>
            <span className={styles.readyIcon} aria-hidden="true">
              <CheckCircle2 size={24} />
            </span>
            <div>
              <h2>Rete TIM collegata</h2>
              <p className={styles.spotText}>
                1° livello ({state.levels.level1.address}), 2° livello e gcloud ({state.levels.gcloud.account}) attivi.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => void handleDisconnectAll()}
            disabled={state.busy}
          >
            Scollega tutto
          </button>
        </section>
      ) : (
        <section className={`${styles.spotlight} ${styles.spotIdle}`} aria-label="Prossimo passo">
          <div className={styles.idleLeft}>
            {state.errorText ? (
              <div className={styles.spotError} role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{state.errorText}</span>
              </div>
            ) : null}
            <span className={styles.spotBadge} data-tone={nextNeedsReconnect ? "warn" : "neutral"}>
              <StatusIcon state={nextNeedsReconnect ? "expired" : "down"} size={14} />
              {nextNeedsReconnect ? "Richiede riconnessione" : "Pronto"}
            </span>
            <h2>
              {nextUp === "level1"
                ? "Collega la rete TIM"
                : nextNeedsReconnect && nextUp
                  ? `Ricollega ${nextUp === "gcloud" ? "gcloud" : `il ${LEVEL_LABELS[nextUp].name}`}`
                  : nextUp
                    ? `Continua con ${nextUp === "gcloud" ? "gcloud" : `il ${LEVEL_LABELS[nextUp].name}`}`
                    : "Collegamento"}
            </h2>
            <p className={styles.spotText}>
              {nextUp === "level1"
                ? "Ti chiederà una OTP PingID per il 1° livello, una nuova per il 2° livello e infine il login gcloud (saltabile)."
                : state.levels.level2.dropped && state.levels.gcloud.state === "expired"
                  ? "Il 2° livello ha subito una caduta e gcloud è scaduto: ripartiamo dal 2° livello."
                  : nextUp === "gcloud"
                    ? "1° e 2° livello sono su. Completa gcloud per usare kubectl, Lens e Apigee."
                    : "Il 1° livello è già su: serve solo la nuova OTP del 2° livello."}
            </p>
          </div>
          {nextUp ? (
            <button
              type="button"
              className={`btn primary ${styles.bigCta}`}
              onClick={() => startConnect(nextUp)}
              disabled={state.busy}
            >
              {nextNeedsReconnect ? <RefreshCw size={16} aria-hidden="true" /> : null}
              {nextNeedsReconnect ? "Ricollega" : "Connetti"}
            </button>
          ) : null}
        </section>
      )}

      {/* Bottom utility strip: Infrastructure + Program output toggle */}
      <div className={styles.utilityBar}>
        <div className={styles.utilityMeta}>
          <span className={styles.uPill}>
            <Server size={14} aria-hidden="true" />
            <strong>Container</strong>{" "}
            {state.container === "up" && state.deskStartedAt !== null
              ? `su da ${formatDuration(now - state.deskStartedAt)}`
              : "spento"}
          </span>
          <span className={styles.uPill}>
            <Waypoints size={14} aria-hidden="true" />
            <strong>Proxy</strong>{" "}
            {state.container === "up" ? (
              <>
                corsia agente <code className="mono">:8480</code> · corsia utente <code className="mono">:8481</code>
              </>
            ) : (
              "spento"
            )}
          </span>
          <span className={styles.uPill}>
            <strong>PAC</strong>{" "}
            {state.pac.state === "ok" && state.pac.at
              ? `scaricato ${formatClock(state.pac.at)}`
              : "a Connetti"}
          </span>
        </div>

        <button
          type="button"
          className={`btn ${state.logOpen ? "primary" : ""}`}
          onClick={() => setLogOpen(!state.logOpen)}
          aria-expanded={state.logOpen}
        >
          <Terminal size={15} aria-hidden="true" />
          Log dei programmi ({state.logs.length})
          {issueCount > 0 ? <span className={styles.warnDot}>{issueCount}</span> : null}
        </button>
      </div>

      {state.logOpen ? (
        <ProgramLog
          lines={state.logs}
          open={state.logOpen}
          onOpenChange={setLogOpen}
          mode="drawer"
        />
      ) : null}
    </div>
  );
}
