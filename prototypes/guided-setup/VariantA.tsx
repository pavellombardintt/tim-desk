import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  MinusCircle,
  Settings2,
  SkipForward,
  XCircle,
} from "lucide-react";

import { PHASES, STEPS, stepIndex } from "./data";
import { StepBody, getPrimaryActionLabel } from "./StepContent";
import type { GuidedSetupController } from "./useGuidedSetupState";
import styles from "./VariantA.module.css";

export function VariantA({ ctrl }: { ctrl: GuidedSetupController }) {
  const currentMeta = STEPS.find((s) => s.id === ctrl.activeStep) ?? STEPS[0];
  const currentPhase = PHASES.find((p) => p.id === currentMeta.phase) ?? PHASES[0];
  const idx = stepIndex(ctrl.activeStep);
  const primaryLabel = getPrimaryActionLabel(ctrl.activeStep, ctrl);
  const progressPct = Math.round((ctrl.mandatoryDoneCount / ctrl.mandatoryTotal) * 100);

  return (
    <div className={styles.layout}>
      <aside className={styles.rail} aria-label="Avanzamento configurazione guidata">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            TIM
          </span>
          <div>
            <div className={styles.brandName}>TIM Desk</div>
            <div className={styles.brandSub}>Configurazione guidata</div>
          </div>
        </div>

        <div className={styles.progressBox}>
          <div className={styles.progressHead}>
            <span>Passi obbligatori</span>
            <strong>
              {ctrl.mandatoryDoneCount} / {ctrl.mandatoryTotal}
            </strong>
          </div>
          <div className={styles.progressTrack} aria-hidden="true">
            <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <nav className={styles.phaseList}>
          {PHASES.map((phase) => {
            const groupSteps = STEPS.filter((s) => s.phase === phase.id);
            return (
              <div key={phase.id} className={styles.phaseGroup}>
                <div className={styles.phaseLabel}>{phase.label}</div>
                {groupSteps.map((s) => {
                  const st = ctrl.stepStates[s.id];
                  const active = s.id === ctrl.activeStep;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`${styles.stepBtn} ${active ? styles.stepBtnActive : ""} ${
                        st === "skipped" && !active ? styles.stepBtnSkipped : ""
                      }`}
                      aria-current={active ? "step" : undefined}
                      onClick={() => ctrl.goToStep(s.id)}
                    >
                      <span className={styles.stepIcon} aria-hidden="true">
                        {st === "done" ? (
                          <CheckCircle2 size={15} style={{ color: "#5ccf8f" }} />
                        ) : st === "redo" ? (
                          <AlertTriangle size={15} style={{ color: "#ffc970" }} />
                        ) : st === "skipped" ? (
                          <MinusCircle size={15} />
                        ) : (
                          <Circle size={14} style={{ opacity: active ? 1 : 0.6 }} />
                        )}
                      </span>
                      <span className={styles.stepName}>{s.shortLabel}</span>
                      {st === "skipped" ? (
                        <span className={styles.stepMiniTag}>saltato</span>
                      ) : st === "redo" ? (
                        <span className={styles.stepMiniTag}>rifai</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <section className={styles.statusCard} aria-label="Stato della rete">
          <div className={styles.statusTitle}>Stato</div>
          <div className={styles.statusRow}>
            <span className={styles.statusLeft}>
              {ctrl.stepStates.level1 === "done" ? (
                <CheckCircle2 size={14} className={styles.statusOk} aria-hidden="true" />
              ) : ctrl.stepStates.level1 === "redo" ? (
                <AlertTriangle size={14} className={styles.statusWarn} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              1° livello
            </span>
            <span className={styles.statusState}>
              {ctrl.stepStates.level1 === "done"
                ? ctrl.runtime.level1Address ?? "attivo"
                : ctrl.stepStates.level1 === "redo"
                  ? "da riverificare"
                  : "spento"}
            </span>
          </div>
          <div className={styles.statusRow}>
            <span className={styles.statusLeft}>
              {ctrl.stepStates.level2 === "done" ? (
                <CheckCircle2 size={14} className={styles.statusOk} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              2° livello
            </span>
            <span className={styles.statusState}>
              {ctrl.stepStates.level2 === "done"
                ? ctrl.runtime.level2Address ?? "attivo"
                : "spento"}
            </span>
          </div>
          <div className={styles.statusRow}>
            <span className={styles.statusLeft}>
              {ctrl.runtime.gcloudUp ? (
                <CheckCircle2 size={14} className={styles.statusOk} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              gcloud
            </span>
            <span className={styles.statusState}>
              {ctrl.runtime.gcloudUp ? "attivo" : "facoltativo"}
            </span>
          </div>
        </section>
      </aside>

      <div className={styles.mainCol}>
        <header className={styles.topBar}>
          <div className={styles.topLeft}>
            <span className={styles.topTitle}>Configurazione guidata</span>
            <span className={styles.phaseChip}>{currentPhase.label}</span>
          </div>
          <button type="button" className="btn quiet" onClick={ctrl.exitToConfiguration}>
            <Settings2 size={15} aria-hidden="true" />
            <span>Configura a mano</span>
          </button>
        </header>

        <main className={styles.workspace}>
          {ctrl.missingReason.length > 0 && !ctrl.finished && !ctrl.exitedManual ? (
            <div className={styles.missingBanner} role="status">
              <AlertTriangle size={18} style={{ color: "var(--warn)", flex: "none", marginTop: 2 }} aria-hidden="true" />
              <div>
                <strong>Configurazione guidata riaperta automaticamente:</strong> manca un dato
                obbligatorio ({ctrl.missingReason.join(", ")}).
              </div>
            </div>
          ) : null}

          {ctrl.finished ? (
            <div className={styles.endCard}>
              <CheckCircle2 size={40} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <h1 className={styles.stepH1}>Configurazione guidata completata</h1>
              <p style={{ color: "var(--muted)", maxWidth: 460 }}>
                Nell'app reale ora si apre <strong>Collegamento</strong> con 1° e 2° livello già
                attivi.
              </p>
              <button type="button" className="btn primary" onClick={() => ctrl.goToStep("riepilogo")}>
                Torna al Riepilogo (demo)
              </button>
            </div>
          ) : ctrl.exitedManual ? (
            <div className={styles.endCard}>
              <Settings2 size={36} style={{ color: "var(--accent-text)" }} aria-hidden="true" />
              <h1 className={styles.stepH1}>Passaggio a Configurazione</h1>
              <p style={{ color: "var(--muted)", maxWidth: 460 }}>
                Nell'app reale <strong>Configura a mano</strong> apre la sezione{" "}
                <strong>Configurazione</strong> (da cui potrai riprendere la configurazione guidata
                in ogni momento).
              </p>
              <button type="button" className="btn primary" onClick={ctrl.resumeAfterExit}>
                Torna alla configurazione guidata (demo)
              </button>
            </div>
          ) : (
            <section className={styles.card} aria-labelledby="gs-a-title">
              <div className={styles.stepHeader}>
                <div>
                  <div className={styles.stepKicker}>
                    Passo {idx + 1} di {STEPS.length} · {currentPhase.label}
                  </div>
                  <h1 id="gs-a-title" className={styles.stepH1}>
                    {ctrl.activeStep === "benvenuto"
                      ? "Benvenuto in TIM Desk"
                      : currentMeta.label}
                  </h1>
                </div>
                {currentMeta.mandatory ? (
                  <span className={styles.badgeMandatory}>Obbligatorio</span>
                ) : currentMeta.skippable ? (
                  <span className={styles.badgeOptional}>Facoltativo · si può saltare</span>
                ) : null}
              </div>

              <StepBody
                step={ctrl.activeStep}
                ctrl={ctrl}
                options={{
                  helpDisplay: "collapsible",
                  sharedChoiceStyle: "buttons",
                  levelStyle: "stepper",
                }}
              />

              {ctrl.error ? (
                <div className={styles.errorBanner} role="alert">
                  <XCircle size={17} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
                  <span>{ctrl.error}</span>
                </div>
              ) : null}

              <footer className={styles.footer}>
                <div className={styles.footerGroup}>
                  {idx > 0 ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={ctrl.goBack}
                      disabled={ctrl.busy}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>Indietro</span>
                    </button>
                  ) : null}
                </div>

                <div className={styles.footerGroup}>
                  {currentMeta.skippable && ctrl.stepStates[ctrl.activeStep] !== "done" ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={ctrl.skipCurrentStep}
                      disabled={ctrl.busy}
                    >
                      <SkipForward size={15} aria-hidden="true" />
                      <span>Salta</span>
                    </button>
                  ) : null}
                  {primaryLabel ? (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={ctrl.continueCurrentStep}
                      disabled={ctrl.busy}
                    >
                      <span>{primaryLabel}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </footer>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
