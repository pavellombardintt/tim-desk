import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Globe,
  MinusCircle,
  Settings2,
  SkipForward,
  X,
  XCircle,
} from "lucide-react";

import type { Locale } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import { ThemeMenu } from "../ThemeMenu";
import { PHASES, STEPS, phaseLabel, stepIndex, stepLabel } from "./data";
import { StepBody, getPrimaryActionLabel } from "./StepContent";
import type { GuidedSetupController } from "./useGuidedSetupState";
import styles from "./VariantD.module.css";

export function VariantD({ ctrl }: { ctrl: GuidedSetupController }) {
  const { locale, setLanguage } = useDesk();

  const currentMeta = STEPS.find((s) => s.id === ctrl.activeStep) ?? STEPS[0]!;
  const currentPhase = PHASES.find((p) => p.id === currentMeta.phase) ?? PHASES[0]!;
  const idx = stepIndex(ctrl.activeStep);
  const primaryLabel = getPrimaryActionLabel(ctrl.activeStep, ctrl, locale);
  const isWide = ctrl.activeStep === "client" || ctrl.activeStep === "riepilogo";

  const showLiveStatus =
    idx >= stepIndex("level1") ||
    ctrl.runtime.level1Up ||
    ctrl.runtime.level2Up ||
    ctrl.runtime.gcloudUp ||
    ctrl.stepStates.level1 === "redo" ||
    ctrl.stepStates.level2 === "redo";

  const phaseStepsOfCurrent = STEPS.filter((s) => s.phase === currentPhase.id);
  const posInPhase = phaseStepsOfCurrent.findIndex((s) => s.id === ctrl.activeStep) + 1;
  const currentLangName =
    locale === "it" ? tUi(locale, "languageItalian") : tUi(locale, "languageEnglish");

  return (
    <div className={styles.page} data-testid="guided-setup">
      <header className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            TIM
          </span>
          <span className={styles.brandTitle}>
            TIM Desk <span className={styles.brandSep}>{tUi(locale, "gsBrandSub")}</span>
          </span>
        </div>

        <div className={styles.topRight}>
          {ctrl.canExit ? (
            <button type="button" className="btn quiet" onClick={ctrl.exitGuidedSetup}>
              <X size={15} aria-hidden="true" />
              <span>{tUi(locale, "gsExit")}</span>
            </button>
          ) : (
            <button type="button" className="btn quiet" onClick={ctrl.exitToConfiguration}>
              <Settings2 size={15} aria-hidden="true" />
              <span>{tUi(locale, "gsConfigureManually")}</span>
            </button>
          )}

          <ThemeMenu />

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="btn quiet"
                aria-label={`${tUi(locale, "language")}: ${currentLangName}`}
                data-testid="language-trigger"
              >
                <Globe size={15} aria-hidden="true" />
                <span>{locale.toUpperCase()}</span>
                <ChevronDown size={14} className={styles.langChevron} aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>

            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={8}>
                <DropdownMenu.RadioGroup
                  value={locale}
                  onValueChange={(value) => {
                    if (value === "it" || value === "en") {
                      void setLanguage(value as Locale);
                    }
                  }}
                >
                  <DropdownMenu.RadioItem className={styles.langItem} value="it" lang="it">
                    <span className={styles.checkSlot}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={14} aria-hidden="true" />
                      </DropdownMenu.ItemIndicator>
                    </span>
                    {tUi(locale, "languageItalian")}
                  </DropdownMenu.RadioItem>
                  <DropdownMenu.RadioItem className={styles.langItem} value="en" lang="en">
                    <span className={styles.checkSlot}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={14} aria-hidden="true" />
                      </DropdownMenu.ItemIndicator>
                    </span>
                    {tUi(locale, "languageEnglish")}
                  </DropdownMenu.RadioItem>
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      <main className={`${styles.canvas} ${isWide ? styles.canvasWide : ""}`}>
        <nav className={styles.phaseBar} aria-label={tUi(locale, "gsPhaseBarAria")}>
          {PHASES.map((phase, pIdx) => {
            const group = STEPS.filter((s) => s.phase === phase.id);
            const doneCount = group.filter((s) => ctrl.stepStates[s.id] === "done").length;
            const allDone = doneCount === group.length;
            const isActive = phase.id === currentPhase.id;
            const pct = Math.round((doneCount / group.length) * 100);

            if (group.length === 1) {
              return (
                <button
                  key={phase.id}
                  type="button"
                  className={`${styles.phaseBtn} ${isActive ? styles.phaseBtnActive : ""} ${
                    allDone && !isActive ? styles.phaseBtnDone : ""
                  }`}
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => ctrl.goToStep(group[0]!.id)}
                >
                  <div className={styles.phaseHead}>
                    <span className={styles.phaseTitle}>
                      <span
                        className={`${styles.phaseNum} ${
                          allDone ? styles.phaseNumDone : isActive ? styles.phaseNumActive : ""
                        }`}
                        aria-hidden="true"
                      >
                        {allDone ? <Check size={11} /> : pIdx + 1}
                      </span>
                      <span>{phaseLabel(locale, phase)}</span>
                    </span>
                  </div>
                  <div className={styles.phaseTrack} aria-hidden="true">
                    <div
                      className={`${styles.phaseFill} ${allDone ? styles.phaseFillDone : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            }

            return (
              <DropdownMenu.Root key={phase.id}>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className={`${styles.phaseBtn} ${isActive ? styles.phaseBtnActive : ""} ${
                      allDone && !isActive ? styles.phaseBtnDone : ""
                    }`}
                    aria-current={isActive ? "step" : undefined}
                  >
                    <div className={styles.phaseHead}>
                      <span className={styles.phaseTitle}>
                        <span
                          className={`${styles.phaseNum} ${
                            allDone ? styles.phaseNumDone : isActive ? styles.phaseNumActive : ""
                          }`}
                          aria-hidden="true"
                        >
                          {allDone ? <Check size={11} /> : pIdx + 1}
                        </span>
                        <span>{phaseLabel(locale, phase)}</span>
                      </span>
                      <ChevronDown
                        size={13}
                        style={{ color: "var(--muted)", flex: "none" }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className={styles.phaseTrack} aria-hidden="true">
                      <div
                        className={`${styles.phaseFill} ${allDone ? styles.phaseFillDone : ""}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal>
                  <DropdownMenu.Content className={styles.phaseMenu} sideOffset={6} align="start">
                    {group.map((s) => {
                      const st = ctrl.stepStates[s.id];
                      const active = s.id === ctrl.activeStep;
                      return (
                        <DropdownMenu.Item
                          key={s.id}
                          className={`${styles.phaseMenuItem} ${
                            active ? styles.phaseMenuCurrent : ""
                          }`}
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
                          <span>{stepLabel(locale, s)}</span>
                          <span className={styles.phaseMenuMeta}>
                            {st === "done"
                              ? tUi(locale, "gsMetaDone")
                              : st === "redo"
                                ? tUi(locale, "gsMetaRedo")
                                : st === "skipped"
                                  ? tUi(locale, "gsMetaSkipped")
                                  : ""}
                          </span>
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            );
          })}
        </nav>

        {ctrl.missingReason.length > 0 ? (
          <div className={styles.missingBanner} role="status">
            <AlertTriangle
              size={18}
              style={{ color: "var(--warn)", flex: "none", marginTop: 2 }}
              aria-hidden="true"
            />
            <div>
              <strong>{tUi(locale, "gsMissingBannerLead")}</strong>{" "}
              {tUi(locale, "gsMissingBannerBody", { items: ctrl.missingReason.join(", ") })}
            </div>
          </div>
        ) : null}

        <section className={styles.card} aria-labelledby="gs-d-title">
          <div className={styles.cardHead}>
            <div>
              <div className={styles.cardKicker}>
                {phaseStepsOfCurrent.length > 1
                  ? tUi(locale, "gsCardKickerPos", {
                      phase: phaseLabel(locale, currentPhase),
                      pos: posInPhase,
                      total: phaseStepsOfCurrent.length,
                    })
                  : phaseLabel(locale, currentPhase)}
              </div>
              <h1 id="gs-d-title" className={styles.cardTitle}>
                {ctrl.activeStep === "benvenuto"
                  ? tUi(locale, "gsWelcomeTitle")
                  : stepLabel(locale, currentMeta)}
              </h1>
            </div>
            {currentMeta.mandatory ? (
              <span className={styles.pillMandatory}>{tUi(locale, "gsPillMandatory")}</span>
            ) : currentMeta.skippable ? (
              <span className={styles.pillOptional}>{tUi(locale, "gsPillOptional")}</span>
            ) : null}
          </div>

          <StepBody
            step={ctrl.activeStep}
            ctrl={ctrl}
            options={{
              helpDisplay: "collapsible",
              sharedChoiceStyle: "tiles",
              levelStyle: "spotlight-stepper",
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
                <button type="button" className="btn" onClick={ctrl.goBack} disabled={ctrl.busy}>
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>{tUi(locale, "gsBack")}</span>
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
                  <span>{tUi(locale, "gsSkip")}</span>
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

        {showLiveStatus ? (
          <div className={styles.liveStrip} aria-label={tUi(locale, "gsLiveStripAria")}>
            <span
              className={`${styles.liveChip} ${
                ctrl.stepStates.level1 === "done" ? styles.liveChipOk : ""
              }`}
            >
              {ctrl.stepStates.level1 === "done" ? (
                <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
              ) : ctrl.stepStates.level1 === "redo" ? (
                <AlertTriangle size={14} style={{ color: "var(--warn)" }} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              {tUi(locale, "gsLiveLevel1")}:{" "}
              {ctrl.stepStates.level1 === "done"
                ? (ctrl.runtime.level1Address ?? tUi(locale, "gsLiveActive"))
                : ctrl.stepStates.level1 === "redo"
                  ? tUi(locale, "gsLiveRedo")
                  : tUi(locale, "gsLiveOff")}
            </span>
            <span
              className={`${styles.liveChip} ${
                ctrl.stepStates.level2 === "done" ? styles.liveChipOk : ""
              }`}
            >
              {ctrl.stepStates.level2 === "done" ? (
                <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
              ) : ctrl.stepStates.level2 === "redo" ? (
                <AlertTriangle size={14} style={{ color: "var(--warn)" }} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              {tUi(locale, "gsLiveLevel2")}:{" "}
              {ctrl.stepStates.level2 === "done"
                ? (ctrl.runtime.level2Address ?? tUi(locale, "gsLiveActive"))
                : ctrl.stepStates.level2 === "redo"
                  ? tUi(locale, "gsLiveRedo")
                  : tUi(locale, "gsLiveOff")}
            </span>
            <span
              className={`${styles.liveChip} ${ctrl.runtime.gcloudUp ? styles.liveChipOk : ""}`}
            >
              {ctrl.runtime.gcloudUp ? (
                <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
              ) : (
                <Circle size={13} aria-hidden="true" />
              )}
              {tUi(locale, "gsLiveGcloud")}:{" "}
              {ctrl.runtime.gcloudUp ? tUi(locale, "gsLiveActive") : tUi(locale, "gsLiveOptional")}
            </span>
          </div>
        ) : null}
      </main>
    </div>
  );
}
