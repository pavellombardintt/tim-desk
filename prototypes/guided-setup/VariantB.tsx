import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  MinusCircle,
  Settings2,
  SkipForward,
  XCircle,
} from "lucide-react";

import { PHASES, STEPS, stepIndex } from "./data";
import { StepBody, getPrimaryActionLabel } from "./StepContent";
import type { GuidedSetupController } from "./useGuidedSetupState";
import styles from "./VariantB.module.css";

export function VariantB({ ctrl }: { ctrl: GuidedSetupController }) {
  const currentMeta = STEPS.find((s) => s.id === ctrl.activeStep) ?? STEPS[0];
  const currentPhase = PHASES.find((p) => p.id === currentMeta.phase) ?? PHASES[0];
  const idx = stepIndex(ctrl.activeStep);
  const primaryLabel = getPrimaryActionLabel(ctrl.activeStep, ctrl);
  const isWide = ctrl.activeStep === "client" || ctrl.activeStep === "riepilogo";

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            TIM
          </span>
          <span className={styles.brandTitle}>
            TIM Desk <span className={styles.brandSep}>· Configurazione guidata</span>
          </span>
        </div>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className={styles.stepJumper}
              aria-label={`Passo ${idx + 1} di ${STEPS.length}: ${currentMeta.label}. Apri elenco passi`}
            >
              <span>
                Passo {idx + 1} di {STEPS.length} · {currentMeta.shortLabel}
              </span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.jumpMenu} sideOffset={8} align="center">
              {PHASES.map((phase) => {
                const group = STEPS.filter((s) => s.phase === phase.id);
                return (
                  <DropdownMenu.Group key={phase.id}>
                    <DropdownMenu.Label className={styles.jumpGroupLabel}>
                      {phase.label}
                    </DropdownMenu.Label>
                    {group.map((s) => {
                      const st = ctrl.stepStates[s.id];
                      const active = s.id === ctrl.activeStep;
                      return (
                        <DropdownMenu.Item
                          key={s.id}
                          className={`${styles.jumpItem} ${active ? styles.jumpItemCurrent : ""}`}
                          onSelect={() => ctrl.goToStep(s.id)}
                        >
                          {st === "done" ? (
                            <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
                          ) : st === "redo" ? (
                            <AlertTriangle size={14} style={{ color: "var(--warn)" }} aria-hidden="true" />
                          ) : st === "skipped" ? (
                            <MinusCircle size={14} style={{ color: "var(--muted)" }} aria-hidden="true" />
                          ) : (
                            <Circle size={13} style={{ color: "var(--muted)" }} aria-hidden="true" />
                          )}
                          <span>{s.label}</span>
                          <span className={styles.jumpMeta}>
                            {st === "done"
                              ? "fatto"
                              : st === "skipped"
                                ? "saltato"
                                : s.mandatory
                                  ? "obbl."
                                  : ""}
                          </span>
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Group>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <div className={styles.topRight}>
          <button type="button" className="btn quiet" onClick={ctrl.exitToConfiguration}>
            <Settings2 size={15} aria-hidden="true" />
            <span>Configura a mano</span>
          </button>
        </div>
      </header>

      <main className={`${styles.canvas} ${isWide ? styles.canvasWide : ""}`}>
        <nav className={styles.phaseBar} aria-label="Fasi della configurazione guidata">
          {PHASES.map((phase) => {
            const phaseSteps = STEPS.filter((s) => s.phase === phase.id);
            const doneCount = phaseSteps.filter((s) => ctrl.stepStates[s.id] === "done").length;
            const pct = Math.round((doneCount / phaseSteps.length) * 100);
            const isActive = phase.id === currentPhase.id;
            const firstStep = phaseSteps[0];
            return (
              <button
                key={phase.id}
                type="button"
                className={`${styles.phaseSeg} ${isActive ? styles.phaseSegActive : ""}`}
                aria-current={isActive ? "step" : undefined}
                onClick={() => ctrl.goToStep(firstStep.id)}
              >
                <div className={styles.phaseSegHead}>
                  <span>{phase.label}</span>
                  <span>
                    {doneCount}/{phaseSteps.length}
                  </span>
                </div>
                <div className={styles.phaseSegTrack} aria-hidden="true">
                  <div
                    className={`${styles.phaseSegFill} ${
                      doneCount === phaseSteps.length ? styles.phaseSegFillDone : ""
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </nav>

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
            <CheckCircle2 size={42} style={{ color: "var(--ok)" }} aria-hidden="true" />
            <h1 className={styles.cardTitle}>Pronto a lavorare con TIM Desk</h1>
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
            <h1 className={styles.cardTitle}>Passaggio a Configurazione</h1>
            <p style={{ color: "var(--muted)", maxWidth: 460 }}>
              Nell'app reale <strong>Configura a mano</strong> apre la sezione{" "}
              <strong>Configurazione</strong>.
            </p>
            <button type="button" className="btn primary" onClick={ctrl.resumeAfterExit}>
              Torna alla configurazione guidata (demo)
            </button>
          </div>
        ) : (
          <section className={styles.card} aria-labelledby="gs-b-title">
            <div className={styles.cardHead}>
              <div>
                <div className={styles.cardKicker}>{currentPhase.label}</div>
                <h1 id="gs-b-title" className={styles.cardTitle}>
                  {ctrl.activeStep === "benvenuto"
                    ? "Benvenuto in TIM Desk"
                    : currentMeta.label}
                </h1>
              </div>
              {currentMeta.mandatory ? (
                <span className={styles.pillMandatory}>Obbligatorio</span>
              ) : currentMeta.skippable ? (
                <span className={styles.pillOptional}>Si può saltare</span>
              ) : null}
            </div>

            <StepBody
              step={ctrl.activeStep}
              ctrl={ctrl}
              options={{
                helpDisplay: "inline",
                sharedChoiceStyle: "tiles",
                levelStyle: "spotlight",
                showOptionalFastTrack: true,
              }}
            />

            {ctrl.error ? (
              <div className={styles.errorBanner} role="alert">
                <XCircle size={17} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
                <span>{ctrl.error}</span>
              </div>
            ) : null}

            <footer className={styles.footer}>
              <div>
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

              <div className={styles.footerRight}>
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

        <div className={styles.liveStrip} aria-label="Stato rapido dei livelli">
          <span className={styles.liveChip}>
            {ctrl.stepStates.level1 === "done" ? (
              <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
            ) : (
              <Circle size={13} aria-hidden="true" />
            )}
            1° livello: {ctrl.stepStates.level1 === "done" ? ctrl.runtime.level1Address : "spento"}
          </span>
          <span className={styles.liveChip}>
            {ctrl.stepStates.level2 === "done" ? (
              <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
            ) : (
              <Circle size={13} aria-hidden="true" />
            )}
            2° livello: {ctrl.stepStates.level2 === "done" ? ctrl.runtime.level2Address : "spento"}
          </span>
          <span className={styles.liveChip}>
            {ctrl.runtime.gcloudUp ? (
              <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
            ) : (
              <Circle size={13} aria-hidden="true" />
            )}
            gcloud: {ctrl.runtime.gcloudUp ? "attivo" : "non collegato"}
          </span>
        </div>
      </main>
    </div>
  );
}
