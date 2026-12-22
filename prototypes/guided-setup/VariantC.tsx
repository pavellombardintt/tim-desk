import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  MinusCircle,
  Radio,
  Settings2,
  SkipForward,
  XCircle,
} from "lucide-react";

import { STEPS, stepIndex, type StepMeta } from "./data";
import { StepBody, getPrimaryActionLabel } from "./StepContent";
import type { GuidedSetupController } from "./useGuidedSetupState";
import styles from "./VariantC.module.css";

function AccordionStep({
  meta,
  number,
  ctrl,
}: {
  meta: StepMeta;
  number: number;
  ctrl: GuidedSetupController;
}) {
  const active = ctrl.activeStep === meta.id;
  const st = ctrl.stepStates[meta.id];
  const primaryLabel = active ? getPrimaryActionLabel(meta.id, ctrl) : null;

  return (
    <article
      className={`${styles.accordionCard} ${active ? styles.accordionCardActive : ""}`}
      aria-labelledby={`gs-c-head-${meta.id}`}
    >
      <button
        id={`gs-c-head-${meta.id}`}
        type="button"
        className={styles.accordionTrigger}
        aria-expanded={active}
        onClick={() => ctrl.goToStep(meta.id)}
      >
        <span
          className={`${styles.stepNum} ${
            st === "done" ? styles.stepNumDone : st === "redo" ? styles.stepNumWarn : ""
          }`}
          aria-hidden="true"
        >
          {st === "done" ? (
            <Check size={13} />
          ) : st === "redo" ? (
            <AlertTriangle size={13} />
          ) : (
            number
          )}
        </span>

        <span className={styles.triggerMain}>
          <span className={styles.triggerTitleRow}>
            <span className={styles.triggerTitle}>{meta.label}</span>
          </span>
          {!active ? (
            <div className={styles.triggerSummary}>{ctrl.getStepSummary(meta.id)}</div>
          ) : null}
        </span>

        <span className={styles.triggerRight}>
          {st === "done" ? (
            <span style={{ color: "var(--ok)" }}>Fatto</span>
          ) : st === "redo" ? (
            <span style={{ color: "var(--warn)" }}>Da rifare</span>
          ) : st === "skipped" ? (
            <span>Saltato</span>
          ) : meta.id === "riepilogo" ? (
            <span>{ctrl.allMandatoryDone ? "Pronto" : "Finale"}</span>
          ) : meta.id === "benvenuto" ? (
            <span>Inizio</span>
          ) : meta.mandatory ? (
            <span>Da fare</span>
          ) : (
            <span>Facoltativo</span>
          )}
          {active ? (
            <ChevronDown size={16} aria-hidden="true" />
          ) : (
            <ChevronRight size={16} aria-hidden="true" />
          )}
        </span>
      </button>

      {active ? (
        <div className={styles.accordionBody}>
          <StepBody
            step={meta.id}
            ctrl={ctrl}
            options={{
              helpDisplay: "external",
              sharedChoiceStyle: "buttons",
              levelStyle: "compact",
            }}
          />

          {ctrl.error ? (
            <div className={styles.errorBanner} role="alert">
              <XCircle size={17} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
              <span>{ctrl.error}</span>
            </div>
          ) : null}

          <div className={styles.accordionFooter}>
            <div className={styles.footerGroup}>
              {stepIndex(meta.id) > 0 ? (
                <button
                  type="button"
                  className="btn quiet"
                  onClick={ctrl.goBack}
                  disabled={ctrl.busy}
                >
                  Passo precedente
                </button>
              ) : null}
            </div>
            <div className={styles.footerGroup}>
              {meta.skippable && st !== "done" ? (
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
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function VariantC({ ctrl }: { ctrl: GuidedSetupController }) {
  const activeMeta = STEPS.find((s) => s.id === ctrl.activeStep) ?? STEPS[0];
  const welcomeStep = STEPS[0];
  const mandatorySteps = STEPS.filter((s) => s.mandatory);
  const optionalSteps = STEPS.filter((s) => s.skippable);
  const summaryStep = STEPS[STEPS.length - 1];

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topLeft}>
          <span className={styles.brandMark} aria-hidden="true">
            TIM
          </span>
          <span className={styles.topTitle}>Configurazione guidata</span>
          <span
            className={`${styles.progressPill} ${
              ctrl.allMandatoryDone ? styles.progressPillOk : ""
            }`}
          >
            {ctrl.allMandatoryDone ? (
              <CheckCircle2 size={14} aria-hidden="true" />
            ) : (
              <Circle size={13} aria-hidden="true" />
            )}
            Obbligatori {ctrl.mandatoryDoneCount}/{ctrl.mandatoryTotal} · Facoltativi{" "}
            {ctrl.optionalDoneCount}/{ctrl.optionalTotal}
          </span>
        </div>

        <button type="button" className="btn quiet" onClick={ctrl.exitToConfiguration}>
          <Settings2 size={15} aria-hidden="true" />
          <span>Configura a mano</span>
        </button>
      </header>

      <div className={styles.split}>
        <main className={styles.mainCol}>
          {ctrl.missingReason.length > 0 && !ctrl.finished && !ctrl.exitedManual ? (
            <div className={styles.missingBanner} role="status">
              <AlertTriangle size={18} style={{ color: "var(--warn)", flex: "none", marginTop: 2 }} aria-hidden="true" />
              <div>
                <strong>Riaperta automaticamente:</strong> manca un dato obbligatorio (
                {ctrl.missingReason.join(", ")}). Completa il passo evidenziato qui sotto.
              </div>
            </div>
          ) : null}

          {ctrl.finished ? (
            <div className={styles.endCard}>
              <CheckCircle2 size={42} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <h1 style={{ fontSize: 22 }}>Configurazione guidata completata</h1>
              <p style={{ color: "var(--muted)", maxWidth: 460 }}>
                Nell'app reale ora si apre <strong>Collegamento</strong> con 1° e 2° livello già
                su.
              </p>
              <button type="button" className="btn primary" onClick={() => ctrl.goToStep("riepilogo")}>
                Torna alla checklist (demo)
              </button>
            </div>
          ) : ctrl.exitedManual ? (
            <div className={styles.endCard}>
              <Settings2 size={36} style={{ color: "var(--accent-text)" }} aria-hidden="true" />
              <h1 style={{ fontSize: 22 }}>Passaggio a Configurazione</h1>
              <p style={{ color: "var(--muted)", maxWidth: 460 }}>
                Nell'app reale apre la sezione <strong>Configurazione</strong>.
              </p>
              <button type="button" className="btn primary" onClick={ctrl.resumeAfterExit}>
                Torna alla configurazione guidata (demo)
              </button>
            </div>
          ) : (
            <>
              <section className={styles.group} aria-label="Introduzione">
                <AccordionStep meta={welcomeStep} number={1} ctrl={ctrl} />
              </section>

              <section className={styles.group} aria-label="Passi obbligatori">
                <div className={styles.groupHead}>
                  <h2 className={styles.groupTitle}>
                    Obbligatori per collegarsi ({ctrl.mandatoryDoneCount}/{ctrl.mandatoryTotal})
                  </h2>
                </div>
                {mandatorySteps.map((s, i) => (
                  <AccordionStep key={s.id} meta={s} number={i + 2} ctrl={ctrl} />
                ))}
              </section>

              <section className={styles.group} aria-label="Strumenti facoltativi">
                <div className={styles.groupHead}>
                  <h2 className={styles.groupTitle}>
                    Strumenti facoltativi ({ctrl.optionalDoneCount}/{ctrl.optionalTotal})
                  </h2>
                  {ctrl.allMandatoryDone ? (
                    <button
                      type="button"
                      className="btn quiet"
                      style={{ height: 30, fontSize: 12.5 }}
                      onClick={ctrl.skipAllOptional}
                    >
                      <SkipForward size={13} aria-hidden="true" />
                      <span>Salta tutti e vai al Riepilogo</span>
                    </button>
                  ) : null}
                </div>
                {optionalSteps.map((s, i) => (
                  <AccordionStep key={s.id} meta={s} number={i + 7} ctrl={ctrl} />
                ))}
              </section>

              <section className={styles.group} aria-label="Chiusura">
                <AccordionStep meta={summaryStep} number={11} ctrl={ctrl} />

                <div
                  className={`${styles.completeBox} ${
                    ctrl.allMandatoryDone ? styles.completeBoxReady : ""
                  }`}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      {ctrl.allMandatoryDone
                        ? "Tutto pronto per aprire Collegamento"
                        : "Completa i passi obbligatori per concludere"}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>
                      {ctrl.allMandatoryDone
                        ? "1° e 2° livello restano attivi; i facoltativi saltati restano disponibili in Configurazione."
                        : `Mancano ${ctrl.mandatoryTotal - ctrl.mandatoryDoneCount} passi obbligatori.`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={!ctrl.allMandatoryDone || ctrl.busy}
                    onClick={() => {
                      ctrl.goToStep("riepilogo");
                      window.setTimeout(() => ctrl.continueCurrentStep(), 0);
                    }}
                  >
                    <span>Vai al Collegamento</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </section>
            </>
          )}
        </main>

        <aside className={styles.sideCol} aria-label="Guida al passo e stato live">
          <section className={styles.guideCard}>
            <div className={styles.sideCardHead}>
              <BookOpen size={15} aria-hidden="true" />
              <span>Guida al passo</span>
            </div>
            <div className={styles.guideStepTitle}>{activeMeta.guideTitle}</div>
            <ul className={styles.guideList}>
              {activeMeta.guideBullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            {activeMeta.checkNote ? <div className={styles.guideNote}>{activeMeta.checkNote}</div> : null}
          </section>

          <section className={styles.statusCard} aria-label="Stato live dei livelli">
            <div className={styles.sideCardHead}>
              <Radio size={15} aria-hidden="true" />
              <span>Stato</span>
            </div>

            <div className={styles.statusRow}>
              <span className={styles.statusLeft}>
                {ctrl.stepStates.level1 === "done" ? (
                  <CheckCircle2 size={15} style={{ color: "var(--ok)" }} aria-hidden="true" />
                ) : ctrl.stepStates.level1 === "redo" ? (
                  <AlertTriangle size={15} style={{ color: "var(--warn)" }} aria-hidden="true" />
                ) : (
                  <Circle size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
                )}
                1° livello
              </span>
              <span className={styles.statusMeta}>
                {ctrl.stepStates.level1 === "done"
                  ? ctrl.runtime.level1Address
                  : ctrl.stepStates.level1 === "redo"
                    ? "da rifare"
                    : "spento"}
              </span>
            </div>

            <div className={styles.statusRow}>
              <span className={styles.statusLeft}>
                {ctrl.stepStates.level2 === "done" ? (
                  <CheckCircle2 size={15} style={{ color: "var(--ok)" }} aria-hidden="true" />
                ) : (
                  <Circle size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
                )}
                2° livello
              </span>
              <span className={styles.statusMeta}>
                {ctrl.stepStates.level2 === "done" ? ctrl.runtime.level2Address : "spento"}
              </span>
            </div>

            <div className={styles.statusRow}>
              <span className={styles.statusLeft}>
                {ctrl.runtime.gcloudUp ? (
                  <CheckCircle2 size={15} style={{ color: "var(--ok)" }} aria-hidden="true" />
                ) : ctrl.stepStates.gcloud === "skipped" ? (
                  <MinusCircle size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
                ) : (
                  <Circle size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
                )}
                gcloud
              </span>
              <span className={styles.statusMeta}>
                {ctrl.runtime.gcloudUp ? "attivo" : ctrl.stepStates.gcloud === "skipped" ? "saltato" : "spento"}
              </span>
            </div>

            <div className={styles.statusRow}>
              <span className={styles.statusLeft}>PAC aziendale</span>
              <span className={styles.statusMeta}>
                {ctrl.runtime.pacAt ? `ok ${ctrl.runtime.pacAt}` : "—"}
              </span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
