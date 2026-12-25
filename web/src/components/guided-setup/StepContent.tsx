import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileJson,
  HelpCircle,
  Info,
  KeyRound,
  Laptop,
  Loader2,
  PencilLine,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useRef, useState } from "react";

import { t, type Locale } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import { useConfirmDialog } from "../ConfirmDialog";
import { STEPS, fieldHelpText, stepLabel, type SetupConfigValues, type StepId } from "./data";
import type { GuidedSetupController } from "./useGuidedSetupState";
import styles from "./StepContent.module.css";

export interface StepRenderOptions {
  helpDisplay: "collapsible" | "inline" | "external";
  sharedChoiceStyle: "tiles" | "buttons";
  levelStyle: "stepper" | "spotlight" | "spotlight-stepper" | "compact";
  showOptionalFastTrack?: boolean;
}

interface FieldProps {
  id: string;
  label: string;
  helpKey?: string;
  required?: boolean;
  optional?: boolean;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  type?: "text" | "password";
  helpDisplay: StepRenderOptions["helpDisplay"];
  onChange: (value: string) => void;
  onEnter?: () => void;
}

function FormField({
  id,
  label,
  helpKey,
  required,
  optional,
  value,
  placeholder,
  multiline,
  type = "text",
  helpDisplay,
  onChange,
  onEnter,
}: FieldProps) {
  const { locale } = useDesk();
  const [openHelp, setOpenHelp] = useState(false);
  const helpText = fieldHelpText(locale, helpKey);

  return (
    <div className={styles.field}>
      <div className={styles.fieldHeader}>
        <label className={styles.fieldLabel} htmlFor={id}>
          <span>{label}</span>
          {required ? <span className={styles.reqTag}>{tUi(locale, "gsReqTag")}</span> : null}
          {optional ? <span className={styles.optTag}>{tUi(locale, "gsOptTag")}</span> : null}
        </label>
        {helpText && helpDisplay === "collapsible" ? (
          <button
            type="button"
            className={styles.helpToggle}
            aria-expanded={openHelp}
            onClick={() => setOpenHelp((v) => !v)}
          >
            <HelpCircle size={13} aria-hidden="true" />
            <span>{openHelp ? tUi(locale, "gsHelpHide") : tUi(locale, "gsHelpShow")}</span>
          </button>
        ) : null}
      </div>

      {multiline ? (
        <textarea
          id={id}
          className={styles.textarea}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          type={type}
          className={styles.input}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && onEnter) {
              e.preventDefault();
              onEnter();
            }
          }}
        />
      )}

      {helpText && helpDisplay === "inline" ? <span className={styles.helpInline}>{helpText}</span> : null}
      {helpText && helpDisplay === "collapsible" && openHelp ? (
        <div className={styles.helpBox}>{helpText}</div>
      ) : null}
    </div>
  );
}

function SharedPreviewTable({
  title,
  values,
  badge,
}: {
  title: string;
  values: Partial<SetupConfigValues>;
  badge?: string;
}) {
  const { locale } = useDesk();
  const allRows: [string, string][] = [
    [tUi(locale, "gsSharedKvGateway"), values.level1Gateway ?? ""],
    [tUi(locale, "gsSharedKvGroup"), values.level1Group ?? ""],
    [tUi(locale, "gsSharedKvUserDomain"), values.level1UserDomain ?? ""],
    [tUi(locale, "gsSharedKvServer"), values.level2Server ?? ""],
    [tUi(locale, "gsSharedKvPac"), values.pacUrl ?? ""],
    [tUi(locale, "gsSharedKvKibanaCollaudo"), values.kibanaCollaudo ?? ""],
    [tUi(locale, "gsSharedKvKibanaProduzione"), values.kibanaProduzione ?? ""],
    [tUi(locale, "gsSharedKvGitlab"), values.gitlabHost ?? ""],
  ];
  const rows = allRows.filter(([, v]) => Boolean(v && v.trim()));

  return (
    <div className={styles.kvBox}>
      <div className={styles.kvHead}>
        <span>{title}</span>
        {badge ? <span className={styles.subPartPill}>{badge}</span> : null}
      </div>
      <div className={styles.kvGrid}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <div className={styles.kvKey}>{k}</div>
            <div className={styles.kvVal}>{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StepBody({
  step,
  ctrl,
  options,
}: {
  step: StepId;
  ctrl: GuidedSetupController;
  options: StepRenderOptions;
}) {
  const { locale } = useDesk();
  const confirm = useConfirmDialog();
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (step === "benvenuto") {
    return (
      <div className={styles.stack}>
        <p className={styles.lead}>{tUi(locale, "gsWelcomeLead")}</p>

        <ul className={styles.checklist}>
          <li className={styles.checkItem}>
            <UserCheck size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>{tUi(locale, "gsWelcomeItem1Title")}</span>
              <span className={styles.checkSub}>{tUi(locale, "gsWelcomeItem1Sub")}</span>
            </span>
          </li>
          <li className={styles.checkItem}>
            <Smartphone size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>{tUi(locale, "gsWelcomeItem2Title")}</span>
              <span className={styles.checkSub}>{tUi(locale, "gsWelcomeItem2Sub")}</span>
            </span>
          </li>
          <li className={styles.checkItem}>
            <FileJson size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>{tUi(locale, "gsWelcomeItem3Title")}</span>
              <span className={styles.checkSub}>{tUi(locale, "gsWelcomeItem3Sub")}</span>
            </span>
          </li>
        </ul>

        <div className={`${styles.callout} ${styles.calloutWarn}`}>
          <AlertTriangle size={17} className={styles.calloutWarnIcon} aria-hidden="true" />
          <div>
            <strong>{tUi(locale, "gsWelcomeFortiLead")}</strong> {tUi(locale, "gsWelcomeFortiBody")}
          </div>
        </div>
      </div>
    );
  }

  if (step === "condivisa") {
    const sharedDone = ctrl.stepStates.condivisa === "done";
    const isManual = ctrl.sharedMode === "manual-1" || ctrl.sharedMode === "manual-2";

    return (
      <div className={styles.stack}>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          data-testid="shared-import-input"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) ctrl.importSharedFile(f);
          }}
        />

        <p className={styles.lead}>{tUi(locale, "gsSharedLead")}</p>

        {options.sharedChoiceStyle === "tiles" ? (
          <div className={styles.choiceTiles}>
            <button
              type="button"
              className={`${styles.choiceTile} ${
                ctrl.sharedMode === "import-preview" ? styles.choiceTileActive : ""
              }`}
              onClick={() => fileRef.current?.click()}
            >
              <div className={styles.choiceTileHead}>
                <span className={styles.choiceTileIcon}>
                  <Upload size={18} aria-hidden="true" />
                </span>
                <span className={styles.recommendedTag}>{tUi(locale, "gsSharedRecommended")}</span>
              </div>
              <span className={styles.choiceTileTitle}>{tUi(locale, "gsSharedImportTileTitle")}</span>
              <span className={styles.choiceTileDesc}>{tUi(locale, "gsSharedImportTileDesc")}</span>
            </button>

            <button
              type="button"
              className={`${styles.choiceTile} ${isManual ? styles.choiceTileActive : ""}`}
              onClick={() => ctrl.setSharedMode("manual-1")}
            >
              <div className={styles.choiceTileHead}>
                <span className={styles.choiceTileIcon}>
                  <PencilLine size={18} aria-hidden="true" />
                </span>
              </div>
              <span className={styles.choiceTileTitle}>{tUi(locale, "gsSharedManualTileTitle")}</span>
              <span className={styles.choiceTileDesc}>{tUi(locale, "gsSharedManualTileDesc")}</span>
            </button>
          </div>
        ) : (
          <div className={styles.actionRow}>
            <button
              type="button"
              className={`btn ${isManual ? "" : "primary"}`}
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              <span>{tUi(locale, "gsSharedImportTileTitle")}</span>
            </button>
            <button
              type="button"
              className={`btn ${isManual ? "primary" : ""}`}
              onClick={() => ctrl.setSharedMode("manual-1")}
            >
              <PencilLine size={15} aria-hidden="true" />
              <span>{tUi(locale, "gsSharedManualTileTitle")}</span>
            </button>
          </div>
        )}

        {ctrl.sharedMode === "import-preview" && ctrl.importedDraft ? (
          <SharedPreviewTable
            title={tUi(locale, "gsSharedPreviewTitle", {
              name: ctrl.importedFileName ?? "tim-desk-configurazione-condivisa.json",
            })}
            values={ctrl.importedDraft}
            badge={tUi(locale, "gsSharedPreviewBadge")}
          />
        ) : null}

        {ctrl.sharedMode === "manual-1" ? (
          <div className={styles.stack}>
            <div className={styles.subPartHead}>
              <div>
                <div className={styles.subPartTitle}>{tUi(locale, "gsSharedPart1Title")}</div>
                <div className={styles.subPartSub}>{tUi(locale, "gsSharedPart1Sub")}</div>
              </div>
              <span className={styles.subPartPill}>{tUi(locale, "gsSharedPart1Pill")}</span>
            </div>
            <div className={styles.fields}>
              <FormField
                id="gs-l1-gateway"
                label={tUi(locale, "gsSharedFieldGateway")}
                helpKey="shared.level1.gateway"
                required
                value={ctrl.config.level1Gateway}
                placeholder="vpn.tim.example.it"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("level1Gateway", v)}
                onEnter={ctrl.continueCurrentStep}
              />
              <FormField
                id="gs-l1-group"
                label={tUi(locale, "gsSharedFieldGroup")}
                helpKey="shared.level1.group"
                required
                value={ctrl.config.level1Group}
                placeholder="TIM_REMOTE_L1"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("level1Group", v)}
                onEnter={ctrl.continueCurrentStep}
              />
              <FormField
                id="gs-l1-domain"
                label={tUi(locale, "gsSharedFieldUserDomain")}
                helpKey="shared.level1.user_domain"
                optional
                value={ctrl.config.level1UserDomain}
                placeholder="TELECOMITALIA"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("level1UserDomain", v)}
                onEnter={ctrl.continueCurrentStep}
              />
            </div>
          </div>
        ) : null}

        {ctrl.sharedMode === "manual-2" ? (
          <div className={styles.stack}>
            <div className={styles.subPartHead}>
              <div>
                <div className={styles.subPartTitle}>{tUi(locale, "gsSharedPart2Title")}</div>
                <div className={styles.subPartSub}>{tUi(locale, "gsSharedPart2Sub")}</div>
              </div>
              <span className={styles.subPartPill}>{tUi(locale, "gsSharedPart2Pill")}</span>
            </div>
            <div className={styles.fields}>
              <FormField
                id="gs-l2-server"
                label={tUi(locale, "gsSharedFieldServer")}
                helpKey="shared.level2.server"
                required
                value={ctrl.config.level2Server}
                placeholder="10.120.4.12"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("level2Server", v)}
                onEnter={ctrl.continueCurrentStep}
              />
              <FormField
                id="gs-pac-url"
                label={tUi(locale, "gsSharedFieldPac")}
                helpKey="shared.pac_url"
                optional
                value={ctrl.config.pacUrl}
                placeholder="http://pac.corp.example.it/proxy.pac"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("pacUrl", v)}
                onEnter={ctrl.continueCurrentStep}
              />
            </div>
            <p className={styles.helpInline}>{tUi(locale, "gsSharedPart2Note")}</p>
          </div>
        ) : null}

        {ctrl.sharedMode === "idle" && sharedDone ? (
          <SharedPreviewTable
            title={tUi(locale, "gsSharedSavedTitle")}
            values={ctrl.config}
            badge={tUi(locale, "gsSharedSavedBadge")}
          />
        ) : null}
      </div>
    );
  }

  if (step === "matricola") {
    return (
      <div className={styles.stack}>
        <p className={styles.lead}>{tUi(locale, "gsMatricolaLead")}</p>
        <div className={styles.fields}>
          <FormField
            id="gs-matricola"
            label={tUi(locale, "gsMatricolaLabel")}
            required
            value={ctrl.config.matricola}
            placeholder="X012345"
            helpDisplay={options.helpDisplay}
            onChange={(v) => ctrl.setConfigField("matricola", v)}
            onEnter={ctrl.continueCurrentStep}
          />
        </div>
      </div>
    );
  }

  if (step === "psk") {
    const saved = ctrl.secrets.psk.set && !ctrl.pskEditing;
    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          {tUi(locale, "gsPskLeadBefore")}
          <code className={styles.inlineCode}>PSK_1_LIVELLO</code>
          {tUi(locale, "gsPskLeadAfter")}
        </p>
        {saved ? (
          <div className={styles.savedSecret}>
            <div className={styles.savedSecretLeft}>
              <CheckCircle2 size={18} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <div>
                <strong>{tUi(locale, "gsPskSavedTitle")}</strong>
                <div className={styles.savedSecretMeta}>
                  {tUi(locale, "gsPskSavedMeta", {
                    at: ctrl.secrets.psk.setAt ?? tUi(locale, "gsPskSavedFallback"),
                  })}
                </div>
              </div>
            </div>
            <button type="button" className="btn quiet" onClick={() => ctrl.setPskEditing(true)}>
              {tUi(locale, "gsPskChange")}
            </button>
          </div>
        ) : (
          <div className={styles.fields}>
            <FormField
              id="gs-psk"
              label={tUi(locale, "gsPskLabel")}
              type="password"
              required
              value={ctrl.pskDraft}
              placeholder={tUi(locale, "gsPskPlaceholder")}
              helpDisplay={options.helpDisplay}
              onChange={ctrl.setPskDraft}
              onEnter={ctrl.continueCurrentStep}
            />
          </div>
        )}
      </div>
    );
  }

  if (step === "level1") {
    const st = ctrl.stepStates.level1;
    const freeOk = st !== "redo" && ctrl.runtime.level1FreeCheck;
    const showStepper = options.levelStyle === "stepper" || options.levelStyle === "spotlight-stepper";
    const isSpotlight = options.levelStyle === "spotlight" || options.levelStyle === "spotlight-stepper";

    const inner = ctrl.busy ? (
      <div className={styles.busyBanner} role="status" aria-live="polite">
        <Loader2 size={18} className="spin" aria-hidden="true" />
        <span>{ctrl.busyMessage ?? tUi(locale, "gsL1BusyDefault")}</span>
      </div>
    ) : st === "done" ? (
      <div className={`${styles.callout} ${styles.calloutOk}`}>
        <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
        <div>
          <strong>{tUi(locale, "gsL1DoneTitle")}</strong>
          {ctrl.runtime.level1Address ? (
            <>
              {" "}
              (<code className={styles.inlineCode}>{ctrl.runtime.level1Address}</code>)
            </>
          ) : null}
          {ctrl.runtime.pacError ? (
            <div className={styles.savedSecretMeta}>{ctrl.runtime.pacError}</div>
          ) : ctrl.runtime.pacAt ? (
            <div className={styles.savedSecretMeta}>
              {tUi(locale, "gsL1PacAt", { time: ctrl.runtime.pacAt })}
            </div>
          ) : null}
        </div>
      </div>
    ) : st === "redo" ? (
      <div className={`${styles.callout} ${styles.calloutWarn}`}>
        <AlertTriangle size={18} className={styles.calloutWarnIcon} aria-hidden="true" />
        <div>
          <strong>{tUi(locale, "gsL1RedoLead")}</strong> {tUi(locale, "gsL1RedoBodyBefore")}
          <strong>{tUi(locale, "gsL1RedoBodyStrong")}</strong>
          {tUi(locale, "gsL1RedoBodyAfter")}
        </div>
      </div>
    ) : !freeOk ? (
      <div className={styles.stack}>
        <p className={styles.lead}>
          {tUi(locale, "gsL1FreeLeadBefore")}
          <strong>{tUi(locale, "gsL1FreeLeadStrong")}</strong>
          {tUi(locale, "gsL1FreeLeadMid")}
          <code className={styles.inlineCode}>{ctrl.config.level1Gateway || "(gateway)"}</code>
          {tUi(locale, "gsL1FreeLeadAfter")}
        </p>
        <div className={`${styles.callout} ${styles.calloutWarn}`}>
          <AlertTriangle size={17} className={styles.calloutWarnIcon} aria-hidden="true" />
          <span>{tUi(locale, "gsL1FreeForti")}</span>
        </div>
      </div>
    ) : (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>
            {tUi(locale, "gsL1FreeOkBefore")}
            <code className={styles.inlineCode}>{ctrl.config.level1Gateway}</code>
            {tUi(locale, "gsL1FreeOkAfter")}
          </span>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="gs-otp-l1">
            {tUi(locale, "gsL1OtpLabel")}
          </label>
          <div className={styles.otpRow}>
            <input
              id="gs-otp-l1"
              className={styles.otpInput}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={ctrl.otpDraft}
              onChange={(e) => ctrl.setOtpDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  ctrl.submitLevelLogin("level1");
                }
              }}
            />
            <button
              type="button"
              className="btn primary"
              onClick={() => ctrl.submitLevelLogin("level1")}
              disabled={ctrl.busy}
            >
              <KeyRound size={15} aria-hidden="true" />
              <span>{ctrl.error ? tUi(locale, "gsRetryBtn") : tUi(locale, "gsConnectBtn")}</span>
            </button>
          </div>
        </div>
      </div>
    );

    return (
      <div className={styles.stack}>
        {showStepper ? (
          <div className={styles.miniSteps} aria-label={tUi(locale, "gsL1StepperAria")}>
            <span
              className={`${styles.miniStep} ${
                freeOk || st === "done" ? styles.miniStepDone : styles.miniStepActive
              }`}
            >
              {freeOk || st === "done" ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL1Step1")}
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span
              className={`${styles.miniStep} ${
                st === "done" ? styles.miniStepDone : freeOk ? styles.miniStepActive : ""
              }`}
            >
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL1Step2")}
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span className={`${styles.miniStep} ${st === "done" ? styles.miniStepDone : ""}`}>
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL1Step3")}
            </span>
          </div>
        ) : null}
        {isSpotlight ? <div className={styles.spotlight}>{inner}</div> : inner}
      </div>
    );
  }

  if (step === "level2") {
    const st = ctrl.stepStates.level2;
    const freeOk = st !== "redo" && ctrl.runtime.level2FreeCheck;
    const serverPin = ctrl.runtime.level2ServerPin;
    const pinTrusted = ctrl.runtime.level2PinTrusted;
    const savedPins = ctrl.runtime.level2SavedPins;
    const hasMismatch = Boolean(serverPin && !pinTrusted && savedPins.length > 0);
    const askPassword = !ctrl.secrets.password2.set || ctrl.password2Editing || ctrl.runtime.level2PasswordNeeded;
    const showStepper = options.levelStyle === "stepper" || options.levelStyle === "spotlight-stepper";
    const isSpotlight = options.levelStyle === "spotlight" || options.levelStyle === "spotlight-stepper";

    const inner = ctrl.busy ? (
      <div className={styles.busyBanner} role="status" aria-live="polite">
        <Loader2 size={18} className="spin" aria-hidden="true" />
        <span>{ctrl.busyMessage ?? tUi(locale, "gsL2BusyDefault")}</span>
      </div>
    ) : st === "done" ? (
      <div className={`${styles.callout} ${styles.calloutOk}`}>
        <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
        <div>
          <strong>{tUi(locale, "gsL2DoneTitle")}</strong>
          {ctrl.runtime.level2Address ? (
            <>
              {" "}
              (<code className={styles.inlineCode}>{ctrl.runtime.level2Address}</code>)
            </>
          ) : null}
          {serverPin ? <div className={styles.savedSecretMeta}>{tUi(locale, "gsL2DonePinSaved")}</div> : null}
        </div>
      </div>
    ) : st === "redo" ? (
      <div className={`${styles.callout} ${styles.calloutWarn}`}>
        <AlertTriangle size={18} className={styles.calloutWarnIcon} aria-hidden="true" />
        <div>
          <strong>{tUi(locale, "gsL2RedoLead")}</strong> {tUi(locale, "gsL2RedoBodyBefore")}
          <strong>{tUi(locale, "gsL2RedoBodyStrong")}</strong>
          {tUi(locale, "gsL2RedoBodyAfter")}
        </div>
      </div>
    ) : !freeOk ? (
      <p className={styles.lead}>
        {tUi(locale, "gsL2FreeLeadBefore")}
        <code className={styles.inlineCode}>{ctrl.config.level2Server || "(server)"}</code>
        {tUi(locale, "gsL2FreeLeadAfter")}
      </p>
    ) : !pinTrusted && serverPin ? (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>{tUi(locale, "gsL2Port443Ok")}</span>
        </div>

        <div className={styles.pinCard}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650 }}>
            <ShieldAlert size={18} style={{ color: "var(--warn)" }} aria-hidden="true" />
            <span>
              {hasMismatch ? tUi(locale, "gsL2PinMismatchTitle") : tUi(locale, "gsL2PinFirstTitle")}
            </span>
          </div>
          <p className={styles.lead} style={{ fontSize: 13.5 }}>
            {hasMismatch ? tUi(locale, "gsL2PinMismatchDesc") : tUi(locale, "gsL2PinFirstDesc")}
          </p>
          <div>
            <div className={styles.savedSecretMeta} style={{ marginBottom: 4 }}>
              {tUi(locale, "gsL2PinPresented")}
            </div>
            <div className={styles.pinValue}>{serverPin}</div>
          </div>
          {hasMismatch ? (
            <div>
              <div className={styles.savedSecretMeta} style={{ marginBottom: 4 }}>
                {tUi(locale, "gsL2PinPrevious")}
              </div>
              <div className={styles.pinValue}>{savedPins.join(", ")}</div>
            </div>
          ) : null}
          <div className={styles.actionRow}>
            <button type="button" className="btn primary" onClick={ctrl.confirmServerPin}>
              <ShieldCheck size={15} aria-hidden="true" />
              <span>{tUi(locale, "gsL2PinConfirmBtn")}</span>
            </button>
            {hasMismatch ? (
              <button type="button" className="btn" onClick={() => ctrl.goToStep("condivisa")}>
                {tUi(locale, "gsL2PinCheckSharedBtn")}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    ) : (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>{tUi(locale, "gsL2ReadyBanner")}</span>
        </div>

        {askPassword ? (
          <div className={styles.fields}>
            <FormField
              id="gs-l2-password"
              label={tUi(locale, "gsL2PasswordLabel")}
              type="password"
              required
              value={ctrl.password2Draft}
              placeholder={tUi(locale, "gsL2PasswordPlaceholder")}
              helpDisplay={options.helpDisplay}
              onChange={ctrl.setPassword2Draft}
            />
            <span className={styles.helpInline}>{tUi(locale, "gsL2PasswordNote")}</span>
          </div>
        ) : (
          <div className={styles.savedSecret}>
            <div className={styles.savedSecretLeft}>
              <CheckCircle2 size={17} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <span>
                <strong>{tUi(locale, "gsL2PasswordSaved")}</strong>{" "}
                {ctrl.secrets.password2.setAt ? (
                  <span className={styles.savedSecretMeta}>({ctrl.secrets.password2.setAt})</span>
                ) : null}
              </span>
            </div>
            <button type="button" className="btn quiet" onClick={() => ctrl.setPassword2Editing(true)}>
              {tUi(locale, "gsPskChange")}
            </button>
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="gs-otp-l2">
            {tUi(locale, "gsL2OtpLabel")}{" "}
            <span className={styles.optTag}>{tUi(locale, "gsL2OtpTag")}</span>
          </label>
          <div className={styles.otpRow}>
            <input
              id="gs-otp-l2"
              className={styles.otpInput}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="654321"
              value={ctrl.otpDraft}
              onChange={(e) => ctrl.setOtpDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  ctrl.submitLevelLogin("level2");
                }
              }}
            />
            <button
              type="button"
              className="btn primary"
              onClick={() => ctrl.submitLevelLogin("level2")}
              disabled={ctrl.busy}
            >
              <KeyRound size={15} aria-hidden="true" />
              <span>{ctrl.error ? tUi(locale, "gsRetryBtn") : tUi(locale, "gsConnectBtn")}</span>
            </button>
          </div>
        </div>
      </div>
    );

    return (
      <div className={styles.stack}>
        {showStepper ? (
          <div className={styles.miniSteps} aria-label={tUi(locale, "gsL2StepperAria")}>
            <span
              className={`${styles.miniStep} ${
                freeOk || st === "done" ? styles.miniStepDone : styles.miniStepActive
              }`}
            >
              {freeOk || st === "done" ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL2Step1")}
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span
              className={`${styles.miniStep} ${
                st === "done" || (freeOk && pinTrusted)
                  ? styles.miniStepDone
                  : freeOk
                    ? styles.miniStepActive
                    : ""
              }`}
            >
              {st === "done" || (freeOk && pinTrusted) ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL2Step2")}
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span
              className={`${styles.miniStep} ${
                st === "done" ? styles.miniStepDone : freeOk && pinTrusted ? styles.miniStepActive : ""
              }`}
            >
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              {tUi(locale, "gsL2Step3")}
            </span>
          </div>
        ) : null}
        {isSpotlight ? <div className={styles.spotlight}>{inner}</div> : inner}
      </div>
    );
  }

  if (step === "gcloud") {
    return (
      <div className={styles.stack}>
        {options.showOptionalFastTrack && ctrl.allMandatoryDone ? (
          <div className={`${styles.callout} ${styles.calloutOk}`}>
            <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <strong>{tUi(locale, "gsOptionalBannerLead")}</strong> {tUi(locale, "gsOptionalBannerBody")}
            </div>
            <button type="button" className="btn" onClick={ctrl.skipAllOptional}>
              {tUi(locale, "gsOptionalSkipAllBtn")}
            </button>
          </div>
        ) : null}

        <p className={styles.lead}>{tUi(locale, "gsGcloudLead")}</p>

        {ctrl.busy ? (
          <div className={styles.busyBanner} role="status" aria-live="polite">
            <Loader2 size={18} className="spin" aria-hidden="true" />
            <span>{ctrl.busyMessage ?? tUi(locale, "gsGcloudBusyDefault")}</span>
          </div>
        ) : ctrl.runtime.gcloudUp ? (
          <div className={`${styles.callout} ${styles.calloutOk}`}>
            <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
            <span>
              {tUi(locale, "gsGcloudDoneBefore")}
              <strong>{ctrl.runtime.gcloudAccount}</strong>.
            </span>
          </div>
        ) : ctrl.runtime.gcloudAuthUrl ? (
          <div className={styles.stack}>
            <div className={styles.linkBox}>
              <span className={styles.linkUrl}>{ctrl.runtime.gcloudAuthUrl}</span>
              <a
                className="btn"
                href={ctrl.runtime.gcloudAuthUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>{tUi(locale, "gsGcloudOpenLink")}</span>
              </a>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="gs-gcloud-code">
                {tUi(locale, "gsGcloudCodeLabel")}
              </label>
              <div className={styles.actionRow}>
                <input
                  id="gs-gcloud-code"
                  className={styles.input}
                  style={{ flex: 1 }}
                  value={ctrl.gcloudCodeDraft}
                  placeholder="4/0A..."
                  autoComplete="off"
                  onChange={(e) => ctrl.setGcloudCodeDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      ctrl.submitGcloudCode();
                    }
                  }}
                />
                <button type="button" className="btn primary" onClick={ctrl.submitGcloudCode}>
                  {tUi(locale, "gsGcloudCodeDoneBtn")}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.actionRow}>
            <button type="button" className="btn primary" onClick={ctrl.startGcloudLogin}>
              {tUi(locale, "gsGcloudStartBtn")}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (step === "kibana_collaudo" || step === "kibana_produzione") {
    const env = step === "kibana_collaudo" ? "collaudo" : "produzione";
    const secretName = env === "collaudo" ? "KIBANA_API_KEY" : "PASSWORD_TIM";
    const secretLabel =
      env === "collaudo"
        ? tUi(locale, "gsKibanaSecretLabelCollaudo")
        : tUi(locale, "gsKibanaSecretLabelProduzione");
    const hostVal = env === "collaudo" ? ctrl.config.kibanaCollaudo : ctrl.config.kibanaProduzione;
    const secretMeta = env === "collaudo" ? ctrl.secrets.kibanaCollaudo : ctrl.secrets.kibanaProduzione;
    const secretDraft = env === "collaudo" ? ctrl.kibanaCollaudoSecretDraft : ctrl.kibanaProduzioneSecretDraft;
    const editing = env === "collaudo" ? ctrl.kibanaCollaudoEditing : ctrl.kibanaProduzioneEditing;
    const done = ctrl.stepStates[step] === "done";

    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          {env === "collaudo"
            ? tUi(locale, "gsKibanaCollaudoLead")
            : tUi(locale, "gsKibanaProduzioneLead", {
                matricola: ctrl.config.matricola || tUi(locale, "gsKibanaMatricolaMissing"),
              })}
        </p>

        {ctrl.busy ? (
          <div className={styles.busyBanner} role="status" aria-live="polite">
            <Loader2 size={18} className="spin" aria-hidden="true" />
            <span>{ctrl.busyMessage ?? tUi(locale, "gsKibanaBusy", { env })}</span>
          </div>
        ) : null}

        {done ? (
          <div className={`${styles.callout} ${styles.calloutOk}`}>
            <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
            <span>{tUi(locale, "gsKibanaDone", { env })}</span>
          </div>
        ) : null}

        <div className={styles.fields}>
          <FormField
            id={`gs-kibana-host-${env}`}
            label={tUi(locale, "gsKibanaHostLabel")}
            value={hostVal}
            placeholder={
              env === "collaudo"
                ? "https://kibana-evo.tim.example.it:5601"
                : "https://kibana-prod.tim.example.it:5601"
            }
            helpDisplay={options.helpDisplay}
            onChange={(v) =>
              ctrl.setConfigField(env === "collaudo" ? "kibanaCollaudo" : "kibanaProduzione", v)
            }
            onEnter={ctrl.continueCurrentStep}
          />

          {secretMeta.set && !secretMeta.rejected && !editing ? (
            <div className={styles.savedSecret}>
              <div className={styles.savedSecretLeft}>
                <CheckCircle2 size={17} style={{ color: "var(--ok)" }} aria-hidden="true" />
                <span>
                  <strong>{tUi(locale, "gsKibanaSecretSaved", { name: secretName })}</strong>{" "}
                  {secretMeta.setAt ? (
                    <span className={styles.savedSecretMeta}>({secretMeta.setAt})</span>
                  ) : null}
                </span>
              </div>
              <button type="button" className="btn quiet" onClick={() => ctrl.setKibanaEditing(env, true)}>
                {tUi(locale, "gsPskChange")}
              </button>
            </div>
          ) : (
            <FormField
              id={`gs-kibana-secret-${env}`}
              label={secretLabel}
              type="password"
              value={secretDraft}
              placeholder={tUi(locale, "gsKibanaSecretPlaceholder", { name: secretName })}
              helpDisplay={options.helpDisplay}
              onChange={(v) => ctrl.setKibanaSecretDraft(env, v)}
              onEnter={ctrl.continueCurrentStep}
            />
          )}
        </div>
      </div>
    );
  }

  if (step === "client") {
    const selectedRemovable = ctrl.hostClients.filter(
      (c) => ctrl.selectedClients[c.name] && c.installed,
    );

    const handleRemoveClick = async () => {
      if (selectedRemovable.length === 0) {
        ctrl.runHostClients("remove");
        return;
      }
      const ok = await confirm({
        title: tUi(locale, "gsClientRemoveTitle"),
        body: (
          <span>
            {tUi(locale, "gsClientRemoveBodyBefore")}
            <strong>{selectedRemovable.map((c) => c.label).join(", ")}</strong>
            {tUi(locale, "gsClientRemoveBodyAfter")}
          </span>
        ),
        confirmLabel: tUi(locale, "gsClientRemoveConfirmBtn"),
        danger: true,
      });
      if (ok) {
        ctrl.runHostClients("remove");
      }
    };

    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          {tUi(locale, "gsClientLeadBefore")}
          <code className={styles.inlineCode}>127.0.0.1:8481</code>
          {tUi(locale, "gsClientLeadAfter")}
        </p>

        <div className={styles.fields}>
          <FormField
            id="gs-gitlab"
            label={tUi(locale, "gsClientGitlabLabel")}
            helpKey="shared.clients.gitlab"
            optional
            value={ctrl.config.gitlabHost}
            placeholder="gitlab.tim.example.it"
            helpDisplay={options.helpDisplay}
            onChange={(v) => ctrl.setConfigField("gitlabHost", v)}
          />
          <FormField
            id="gs-kube"
            label={tUi(locale, "gsClientKubeLabel")}
            helpKey="shared.clients.kube_clusters"
            optional
            multiline
            value={ctrl.config.kubeClusters}
            placeholder="collaudo=prj-example-evo/europe-west8/gke-evo-01"
            helpDisplay={options.helpDisplay}
            onChange={(v) => ctrl.setConfigField("kubeClusters", v)}
          />
        </div>

        <div className={styles.clientsCard}>
          <div className={styles.clientsHead}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Laptop size={16} aria-hidden="true" />
              <span className={styles.clientsTitle}>{tUi(locale, "gsClientCardTitle")}</span>
            </div>
            <button
              type="button"
              className="btn quiet"
              style={{ height: 30, padding: "0 10px", fontSize: 12.5 }}
              onClick={ctrl.refreshHostClients}
              disabled={ctrl.hostBusy}
            >
              <RefreshCw size={13} className={ctrl.hostBusy ? "spin" : ""} aria-hidden="true" />
              <span>{tUi(locale, "gsClientRefresh")}</span>
            </button>
          </div>

          {!ctrl.helperPresent ? (
            <div style={{ padding: "12px 14px" }}>
              <div className={`${styles.callout} ${styles.calloutWarn}`}>
                <AlertTriangle size={17} className={styles.calloutWarnIcon} aria-hidden="true" />
                <span>{ctrl.helperMessage || t(locale, "host_no_helper")}</span>
              </div>
            </div>
          ) : (
            <>
              {ctrl.hostClients.map((c) => (
                <label key={c.name} className={styles.clientRow}>
                  <input
                    type="checkbox"
                    checked={Boolean(ctrl.selectedClients[c.name])}
                    disabled={ctrl.hostBusy}
                    onChange={() => ctrl.toggleClientSelection(c.name)}
                    style={{ marginTop: 3 }}
                  />
                  <span className={styles.clientBody}>
                    <span className={styles.clientTop}>
                      <span className={styles.clientName}>{c.label}</span>
                      {c.installed ? (
                        <span className={styles.clientStateOk}>
                          <Check size={13} aria-hidden="true" /> {tUi(locale, "gsClientConfigured")}
                        </span>
                      ) : (
                        <span className={styles.clientStateTodo}>{tUi(locale, "gsClientNotConfigured")}</span>
                      )}
                    </span>
                    <div className={styles.clientDesc}>{c.description}</div>
                  </span>
                </label>
              ))}

              <div className={styles.clientsFooter}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => ctrl.runHostClients("add")}
                  disabled={ctrl.hostBusy}
                >
                  {tUi(locale, "gsClientConfigureSelected")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void handleRemoveClick()}
                  disabled={ctrl.hostBusy}
                >
                  {tUi(locale, "gsClientRemoveEllipsis")}
                </button>
                {ctrl.hostBusy ? (
                  <span
                    className={styles.savedSecretMeta}
                    style={{ display: "inline-flex", gap: 6, alignItems: "center" }}
                  >
                    <Loader2 size={14} className="spin" aria-hidden="true" /> {tUi(locale, "gsClientHostBusy")}
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>

        {ctrl.hostError ? (
          <div className={styles.errorBox} role="alert">
            <XCircle size={16} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
            <span>{ctrl.hostError}</span>
          </div>
        ) : null}

        {ctrl.hostOutput ? <pre className={styles.outputPre}>{ctrl.hostOutput}</pre> : null}

        {options.helpDisplay !== "external" ? (
          <details className={styles.notesAccordion}>
            <summary>{tUi(locale, "gsClientNotesSummary")}</summary>
            <p>
              <strong>{tUi(locale, "gsClientNotesBrowserLead")}</strong>
              {tUi(locale, "gsClientNotesBrowserBefore")}
              <code className={styles.inlineCode}>10.*</code>
              {tUi(locale, "gsClientNotesBrowserAfter")}
            </p>
            <p>
              <strong>{tUi(locale, "gsClientNotesPostmanLead")}</strong>
              {tUi(locale, "gsClientNotesPostmanBefore")}
              <em>{tUi(locale, "gsClientNotesPostmanCustom")}</em>
              {tUi(locale, "gsClientNotesPostmanMid")}
              <code className={styles.inlineCode}>127.0.0.1:8481</code>
              {tUi(locale, "gsClientNotesPostmanMid2")}
              <em>{tUi(locale, "gsClientNotesPostmanSsl")}</em>
              {tUi(locale, "gsClientNotesPostmanAfter")}
            </p>
          </details>
        ) : null}
      </div>
    );
  }

  // riepilogo
  const summarySteps = STEPS.slice(1, -1);
  return (
    <div className={styles.stack}>
      <div className={styles.summaryList}>
        {summarySteps.map((s) => {
          const st = ctrl.stepStates[s.id];
          return (
            <div key={s.id} className={styles.summaryRow}>
              <div className={styles.summaryLeft}>
                {st === "done" ? (
                  <CheckCircle2 size={17} style={{ color: "var(--ok)", flex: "none" }} aria-hidden="true" />
                ) : st === "redo" || s.mandatory ? (
                  <AlertTriangle size={17} style={{ color: "var(--warn)", flex: "none" }} aria-hidden="true" />
                ) : (
                  <Circle size={16} style={{ color: "var(--muted)", flex: "none" }} aria-hidden="true" />
                )}
                <div>
                  <div className={styles.summaryLabel}>{stepLabel(locale, s)}</div>
                  <div className={styles.summaryMeta}>{ctrl.getStepSummary(s.id)}</div>
                </div>
              </div>
              <div className={styles.summaryRight}>
                {st === "done" ? (
                  <span className={`${styles.statusPill} ${styles.pillOk}`}>
                    <Check size={12} aria-hidden="true" /> {tUi(locale, "gsSummaryDone")}
                  </span>
                ) : s.mandatory ? (
                  <span className={`${styles.statusPill} ${styles.pillWarn}`}>
                    {tUi(locale, "gsSummaryTodo")}
                  </span>
                ) : (
                  <span className={`${styles.statusPill} ${styles.pillMuted}`}>
                    {s.id === "gcloud"
                      ? tUi(locale, "gsSummaryLaterConnection")
                      : tUi(locale, "gsSummaryLaterConfig")}
                  </span>
                )}
                <button
                  type="button"
                  className="btn quiet"
                  style={{ height: 30, padding: "0 10px", fontSize: 12.5 }}
                  onClick={() => ctrl.goToStep(s.id)}
                >
                  {st === "done" ? tUi(locale, "gsSummaryReview") : tUi(locale, "gsSummaryOpen")}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.callout}>
        <Info size={17} className={styles.calloutInfoIcon} aria-hidden="true" />
        <span>
          <strong>{tUi(locale, "gsSummaryReassureLead")}</strong>
          {tUi(locale, "gsSummaryReassureBody")}
        </span>
      </div>
    </div>
  );
}

export function getPrimaryActionLabel(step: StepId, ctrl: GuidedSetupController, locale: Locale): string | null {
  if (step === "riepilogo") return tUi(locale, "gsPrimaryGoToConnection");
  if (step === "benvenuto") return tUi(locale, "gsPrimaryStart");
  if (step === "condivisa") {
    if (ctrl.sharedMode === "import-preview") return tUi(locale, "gsPrimaryImportAndContinue");
    if (ctrl.sharedMode === "manual-1") return tUi(locale, "gsPrimaryNextLevel2");
    if (ctrl.sharedMode === "manual-2") return tUi(locale, "gsPrimarySaveAndContinue");
    return tUi(locale, "gsPrimaryContinue");
  }
  if (step === "level1") {
    if (ctrl.stepStates.level1 === "done" || ctrl.stepStates.level1 === "redo") {
      return tUi(locale, "gsPrimaryContinue");
    }
    if (ctrl.runtime.level1FreeCheck) return null;
    return ctrl.error ? tUi(locale, "gsPrimaryRetryVerify") : tUi(locale, "gsPrimaryVerifyGateway");
  }
  if (step === "level2") {
    if (ctrl.stepStates.level2 === "done" || ctrl.stepStates.level2 === "redo") {
      return tUi(locale, "gsPrimaryContinue");
    }
    if (ctrl.runtime.level2FreeCheck) return null;
    return ctrl.error ? tUi(locale, "gsPrimaryRetryVerify") : tUi(locale, "gsPrimaryVerifyServer");
  }
  if (step === "gcloud") {
    return ctrl.runtime.gcloudUp ? tUi(locale, "gsPrimaryContinue") : null;
  }
  if (step === "kibana_collaudo" || step === "kibana_produzione") {
    if (ctrl.stepStates[step] === "done") return tUi(locale, "gsPrimaryContinue");
    return tUi(locale, "gsPrimaryTestKibana");
  }
  return tUi(locale, "gsPrimaryContinue");
}
