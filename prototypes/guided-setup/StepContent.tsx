import * as Dialog from "@radix-ui/react-dialog";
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

import { FIELD_HELP, STEPS, type SetupConfigValues, type StepId } from "./data";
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
  const [openHelp, setOpenHelp] = useState(false);
  const helpText = helpKey ? FIELD_HELP[helpKey] : undefined;

  return (
    <div className={styles.field}>
      <div className={styles.fieldHeader}>
        <label className={styles.fieldLabel} htmlFor={id}>
          <span>{label}</span>
          {required ? <span className={styles.reqTag}>obbligatorio</span> : null}
          {optional ? <span className={styles.optTag}>facoltativo</span> : null}
        </label>
        {helpText && helpDisplay === "collapsible" ? (
          <button
            type="button"
            className={styles.helpToggle}
            aria-expanded={openHelp}
            onClick={() => setOpenHelp((v) => !v)}
          >
            <HelpCircle size={13} aria-hidden="true" />
            <span>{openHelp ? "Nascondi aiuto" : "Dove trovarlo?"}</span>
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

      {helpText && helpDisplay === "inline" ? (
        <span className={styles.helpInline}>{helpText}</span>
      ) : null}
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
  const allRows: [string, string][] = [
    ["1° livello · Gateway", values.level1Gateway ?? ""],
    ["1° livello · Gruppo", values.level1Group ?? ""],
    ["1° livello · Dominio utente", values.level1UserDomain ?? ""],
    ["2° livello · Server", values.level2Server ?? ""],
    ["Rete aziendale · URL del PAC", values.pacUrl ?? ""],
    ["Collaudo · Kibana", values.kibanaCollaudo ?? ""],
    ["Produzione · Kibana", values.kibanaProduzione ?? ""],
    ["Client · GitLab TIM", values.gitlabHost ?? ""],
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
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);

  if (step === "benvenuto") {
    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          TIM Desk gestisce 1° livello, 2° livello e gcloud in un container locale, con una corsia
          utente per i tuoi strumenti e una corsia agente sotto guardia.
        </p>

        <ul className={styles.checklist}>
          <li className={styles.checkItem}>
            <UserCheck size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>Matricola e credenziali</span>
              <span className={styles.checkSub}>Matricola TIM, PSK del 1° livello e password del 2° livello.</span>
            </span>
          </li>
          <li className={styles.checkItem}>
            <Smartphone size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>App PingID sul telefono</span>
              <span className={styles.checkSub}>Serviranno due OTP: una per il 1° livello e una per il 2° livello.</span>
            </span>
          </li>
          <li className={styles.checkItem}>
            <FileJson size={17} className={styles.checkIcon} aria-hidden="true" />
            <span>
              <span className={styles.checkTitle}>File condiviso (o FortiClient / Ivanti)</span>
              <span className={styles.checkSub}>
                Se un collega ha esportato la configurazione condivisa, importala in un clic.
              </span>
            </span>
          </li>
        </ul>

        <div className={`${styles.callout} ${styles.calloutWarn}`}>
          <AlertTriangle size={17} className={styles.calloutWarnIcon} aria-hidden="true" />
          <div>
            <strong>Scollega FortiClient prima di iniziare:</strong> il 1° livello accetta una sola
            sessione attiva per utente.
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
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) ctrl.importSharedFile(f);
          }}
        />

        <p className={styles.lead}>
          Importa il file JSON esportato da un collega (senza segreti né dati personali), oppure
          inserisci a mano i dati dei due livelli.
        </p>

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
                <span className={styles.recommendedTag}>Più veloce</span>
              </div>
              <span className={styles.choiceTileTitle}>Importa file condiviso…</span>
              <span className={styles.choiceTileDesc}>
                Carica il file esportato da Configurazione di un collega con gateway, server, domini e host.
              </span>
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
              <span className={styles.choiceTileTitle}>Compila a mano</span>
              <span className={styles.choiceTileDesc}>
                Inserisci i 5 campi essenziali in due passaggi guidati da FortiClient e Ivanti.
              </span>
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
              <span>Importa file…</span>
            </button>
            <button
              type="button"
              className={`btn ${isManual ? "primary" : ""}`}
              onClick={() => ctrl.setSharedMode("manual-1")}
            >
              <PencilLine size={15} aria-hidden="true" />
              <span>Compila a mano</span>
            </button>
            <button
              type="button"
              className="btn quiet"
              onClick={ctrl.loadSampleSharedImport}
              title="Azione demo del prototipo per simulare l'importazione di un file"
            >
              <FileJson size={15} aria-hidden="true" />
              <span>Usa file di esempio (demo)</span>
            </button>
          </div>
        )}

        {options.sharedChoiceStyle === "tiles" ? (
          <div className={styles.actionRow}>
            <button
              type="button"
              className="btn quiet"
              onClick={ctrl.loadSampleSharedImport}
              title="Azione demo del prototipo per simulare l'importazione di un file"
            >
              <FileJson size={15} aria-hidden="true" />
              <span>Simula importazione file di un collega (demo)</span>
            </button>
          </div>
        ) : null}

        {ctrl.sharedMode === "import-preview" && ctrl.importedDraft ? (
          <SharedPreviewTable
            title={`Anteprima: ${ctrl.importedFileName ?? "configurazione-condivisa.json"}`}
            values={ctrl.importedDraft}
            badge="Premi Continua per importare"
          />
        ) : null}

        {ctrl.sharedMode === "manual-1" ? (
          <div className={styles.stack}>
            <div className={styles.subPartHead}>
              <div>
                <div className={styles.subPartTitle}>1° livello</div>
                <div className={styles.subPartSub}>Valori dal profilo VPN in FortiClient.</div>
              </div>
              <span className={styles.subPartPill}>Parte 1 di 2</span>
            </div>
            <div className={styles.fields}>
              <FormField
                id="gs-l1-gateway"
                label="Gateway"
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
                label="Gruppo"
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
                label="Dominio dell'utente"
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
                <div className={styles.subPartTitle}>2° livello e rete aziendale</div>
                <div className={styles.subPartSub}>
                  Server da Ivanti Secure Access; il certificato viene letto al passo 2° livello.
                </div>
              </div>
              <span className={styles.subPartPill}>Parte 2 di 2</span>
            </div>
            <div className={styles.fields}>
              <FormField
                id="gs-l2-server"
                label="Server"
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
                label="URL del PAC"
                helpKey="shared.pac_url"
                optional
                value={ctrl.config.pacUrl}
                placeholder="http://pac.corp.example.it/proxy.pac"
                helpDisplay={options.helpDisplay}
                onChange={(v) => ctrl.setConfigField("pacUrl", v)}
                onEnter={ctrl.continueCurrentStep}
              />
            </div>
            <p className={styles.helpInline}>
              Domini, reti e host degli ambienti si aggiungono con un'importazione o in Configurazione.
            </p>
          </div>
        ) : null}

        {ctrl.sharedMode === "idle" && sharedDone ? (
          <SharedPreviewTable title="Valori attuali salvati" values={ctrl.config} badge="Completa" />
        ) : null}
      </div>
    );
  }

  if (step === "matricola") {
    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          È il tuo utente per 1° livello, 2° livello e Kibana produzione. Resta solo nella tua
          configurazione personale.
        </p>
        <div className={styles.fields}>
          <FormField
            id="gs-matricola"
            label="Matricola"
            required
            value={ctrl.config.matricola}
            placeholder="A012345"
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
          Segreto di rete del 1° livello. Salvato nei segreti locali (
          <code className={styles.inlineCode}>PSK_1_LIVELLO</code>), non viene più richiesto.
        </p>
        {saved ? (
          <div className={styles.savedSecret}>
            <div className={styles.savedSecretLeft}>
              <CheckCircle2 size={18} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <div>
                <strong>PSK del 1° livello salvata nel Desk</strong>
                <div className={styles.savedSecretMeta}>
                  Impostata {ctrl.secrets.psk.setAt ?? "nel Desk"}
                </div>
              </div>
            </div>
            <button type="button" className="btn quiet" onClick={() => ctrl.setPskEditing(true)}>
              Cambia
            </button>
          </div>
        ) : (
          <div className={styles.fields}>
            <FormField
              id="gs-psk"
              label="PSK del 1° livello"
              type="password"
              required
              value={ctrl.pskDraft}
              placeholder="Inserisci la Pre-Shared Key"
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
    const freeOk = ctrl.runtime.level1FreeCheck;
    const showStepper = options.levelStyle === "stepper" || options.levelStyle === "spotlight-stepper";
    const isSpotlight = options.levelStyle === "spotlight" || options.levelStyle === "spotlight-stepper";

    const inner = ctrl.busy ? (
      <div className={styles.busyBanner} role="status" aria-live="polite">
        <Loader2 size={18} className="spin" aria-hidden="true" />
        <span>{ctrl.busyMessage ?? "Il Desk sta lavorando al 1° livello…"}</span>
      </div>
    ) : st === "done" ? (
      <div className={`${styles.callout} ${styles.calloutOk}`}>
        <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
        <div>
          <strong>1° livello attivo e verificato</strong>
          {ctrl.runtime.level1Address ? (
            <>
              {" "}
              (<code className={styles.inlineCode}>{ctrl.runtime.level1Address}</code>)
            </>
          ) : null}
          {ctrl.runtime.pacAt ? (
            <div className={styles.savedSecretMeta}>
              PAC aziendale scaricato alle {ctrl.runtime.pacAt}.
            </div>
          ) : null}
        </div>
      </div>
    ) : st === "redo" ? (
      <div className={`${styles.callout} ${styles.calloutWarn}`}>
        <AlertTriangle size={18} className={styles.calloutWarnIcon} aria-hidden="true" />
        <div>
          <strong>Dati del 1° livello cambiati dopo il collegamento.</strong> Premendo{" "}
          <strong>Continua</strong> il Desk chiude i livelli attivi e ripete la verifica con una
          nuova OTP.
        </div>
      </div>
    ) : !freeOk ? (
      <div className={styles.stack}>
        <p className={styles.lead}>
          Prima una <strong>verifica gratuita</strong>: il Desk controlla che{" "}
          <code className={styles.inlineCode}>{ctrl.config.level1Gateway || "(gateway)"}</code> si
          risolva via DNS, senza consumare un codice PingID.
        </p>
        <div className={`${styles.callout} ${styles.calloutWarn}`}>
          <AlertTriangle size={17} className={styles.calloutWarnIcon} aria-hidden="true" />
          <span>Verifica che FortiClient sia scollegato prima di procedere.</span>
        </div>
      </div>
    ) : (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>
            Gateway <code className={styles.inlineCode}>{ctrl.config.level1Gateway}</code>{" "}
            raggiungibile. Inserisci l'OTP PingID per collegarti.
          </span>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="gs-otp-l1">
            OTP PingID
          </label>
          <div className={styles.otpRow}>
            <input
              id="gs-otp-l1"
              className={styles.otpInput}
              inputMode="numeric"
              maxLength={8}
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
              <span>{ctrl.error ? "Riprova" : "Collega"}</span>
            </button>
          </div>
          <span className={styles.helpInline}>
            Demo prototipo: inserisci qualsiasi codice di 6 cifre (oppure{" "}
            <code className={styles.inlineCode}>000000</code> per provare un rifiuto).
          </span>
        </div>
      </div>
    );

    return (
      <div className={styles.stack}>
        {showStepper ? (
          <div className={styles.miniSteps} aria-label="Sottofasi 1° livello">
            <span
              className={`${styles.miniStep} ${
                freeOk || st === "done" ? styles.miniStepDone : styles.miniStepActive
              }`}
            >
              {freeOk || st === "done" ? <Check size={14} /> : <Circle size={13} />}
              1. Verifica DNS
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span
              className={`${styles.miniStep} ${
                st === "done" ? styles.miniStepDone : freeOk ? styles.miniStepActive : ""
              }`}
            >
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              2. OTP PingID
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span className={`${styles.miniStep} ${st === "done" ? styles.miniStepDone : ""}`}>
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              3. Attivo
            </span>
          </div>
        ) : null}
        {isSpotlight ? <div className={styles.spotlight}>{inner}</div> : inner}
      </div>
    );
  }

  if (step === "level2") {
    const st = ctrl.stepStates.level2;
    const freeOk = ctrl.runtime.level2FreeCheck;
    const serverPin = ctrl.runtime.level2ServerPin;
    const pinTrusted = !serverPin || ctrl.config.level2Pins.includes(serverPin);
    const hasMismatch = Boolean(serverPin && !pinTrusted && ctrl.config.level2Pins.length > 0);
    const askPassword = !ctrl.secrets.password2.set || ctrl.password2Editing;
    const showStepper = options.levelStyle === "stepper" || options.levelStyle === "spotlight-stepper";
    const isSpotlight = options.levelStyle === "spotlight" || options.levelStyle === "spotlight-stepper";

    const inner = ctrl.busy ? (
      <div className={styles.busyBanner} role="status" aria-live="polite">
        <Loader2 size={18} className="spin" aria-hidden="true" />
        <span>{ctrl.busyMessage ?? "Il Desk sta lavorando al 2° livello…"}</span>
      </div>
    ) : st === "done" ? (
      <div className={`${styles.callout} ${styles.calloutOk}`}>
        <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
        <div>
          <strong>2° livello attivo e verificato</strong>
          {ctrl.runtime.level2Address ? (
            <>
              {" "}
              (<code className={styles.inlineCode}>{ctrl.runtime.level2Address}</code>)
            </>
          ) : null}
          {serverPin ? (
            <div className={styles.savedSecretMeta}>Certificato del server confermato e salvato.</div>
          ) : null}
        </div>
      </div>
    ) : st === "redo" ? (
      <div className={`${styles.callout} ${styles.calloutWarn}`}>
        <AlertTriangle size={18} className={styles.calloutWarnIcon} aria-hidden="true" />
        <div>
          <strong>Dati del 2° livello cambiati.</strong> Premendo <strong>Continua</strong> il Desk
          scollega il 2° livello e rifà la verifica.
        </div>
      </div>
    ) : !freeOk ? (
      <p className={styles.lead}>
        Verifica gratuita sulla porta 443 di{" "}
        <code className={styles.inlineCode}>{ctrl.config.level2Server || "(server)"}</code> attraverso
        il 1° livello, per leggere il certificato del server prima di chiedere l'OTP.
      </p>
    ) : !pinTrusted && serverPin ? (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>Il server risponde sulla porta 443.</span>
        </div>

        <div className={styles.pinCard}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650 }}>
            <ShieldAlert size={18} style={{ color: "var(--warn)" }} aria-hidden="true" />
            <span>
              {hasMismatch
                ? "Il certificato del server è diverso da quello salvato"
                : "Conferma il certificato del server"}
            </span>
          </div>
          <p className={styles.lead} style={{ fontSize: 13.5 }}>
            {hasMismatch
              ? "Se il server ha ruotato il certificato, conferma il nuovo pin; altrimenti ricontrolla il server al passo Configurazione condivisa."
              : "Il Desk salva questo pin in Configurazione e si collegherà solo a server con lo stesso certificato."}
          </p>
          <div>
            <div className={styles.savedSecretMeta} style={{ marginBottom: 4 }}>
              Pin presentato dal server
            </div>
            <div className={styles.pinValue}>{serverPin}</div>
          </div>
          {hasMismatch ? (
            <div>
              <div className={styles.savedSecretMeta} style={{ marginBottom: 4 }}>
                Pin salvato in precedenza
              </div>
              <div className={styles.pinValue}>{ctrl.config.level2Pins.join(", ")}</div>
            </div>
          ) : null}
          <div className={styles.actionRow}>
            <button type="button" className="btn primary" onClick={ctrl.confirmServerPin}>
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Conferma il certificato</span>
            </button>
            {hasMismatch ? (
              <button
                type="button"
                className="btn"
                onClick={() => ctrl.goToStep("condivisa")}
              >
                Controlla Configurazione condivisa
              </button>
            ) : null}
          </div>
        </div>
      </div>
    ) : (
      <div className={styles.stack}>
        <div className={`${styles.callout} ${styles.calloutOk}`}>
          <CheckCircle2 size={17} className={styles.calloutOkIcon} aria-hidden="true" />
          <span>Server 443 raggiungibile e certificato confermato.</span>
        </div>

        {askPassword ? (
          <div className={styles.fields}>
            <FormField
              id="gs-l2-password"
              label="Password del 2° livello"
              type="password"
              required
              value={ctrl.password2Draft}
              placeholder="Password VPN 2° livello"
              helpDisplay={options.helpDisplay}
              onChange={ctrl.setPassword2Draft}
            />
            <span className={styles.helpInline}>
              Salvata nei segreti del Desk solo quando il 2° livello la accetta.
            </span>
          </div>
        ) : (
          <div className={styles.savedSecret}>
            <div className={styles.savedSecretLeft}>
              <CheckCircle2 size={17} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <span>
                <strong>Password del 2° livello salvata</strong>{" "}
                <span className={styles.savedSecretMeta}>({ctrl.secrets.password2.setAt})</span>
              </span>
            </div>
            <button
              type="button"
              className="btn quiet"
              onClick={() => ctrl.setPassword2Editing(true)}
            >
              Cambia
            </button>
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="gs-otp-l2">
            Nuova OTP PingID <span className={styles.optTag}>diversa dal 1° livello</span>
          </label>
          <div className={styles.otpRow}>
            <input
              id="gs-otp-l2"
              className={styles.otpInput}
              inputMode="numeric"
              maxLength={8}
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
              <span>{ctrl.error ? "Riprova" : "Collega"}</span>
            </button>
          </div>
        </div>
      </div>
    );

    return (
      <div className={styles.stack}>
        {showStepper ? (
          <div className={styles.miniSteps} aria-label="Sottofasi 2° livello">
            <span
              className={`${styles.miniStep} ${
                freeOk || st === "done" ? styles.miniStepDone : styles.miniStepActive
              }`}
            >
              {freeOk || st === "done" ? <Check size={14} /> : <Circle size={13} />}
              1. Porta 443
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
              2. Certificato
            </span>
            <ArrowRight size={13} className={styles.miniArrow} aria-hidden="true" />
            <span
              className={`${styles.miniStep} ${
                st === "done" ? styles.miniStepDone : freeOk && pinTrusted ? styles.miniStepActive : ""
              }`}
            >
              {st === "done" ? <Check size={14} /> : <Circle size={13} />}
              3. Password + OTP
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
              <strong>Passi obbligatori completati:</strong> 1° e 2° livello sono su. I prossimi 4
              passi sono facoltativi.
            </div>
            <button type="button" className="btn" onClick={ctrl.skipAllOptional}>
              Salta tutti i facoltativi → Riepilogo
            </button>
          </div>
        ) : null}

        <p className={styles.lead}>
          Serve per kubectl, Lens e Apigee. Puoi saltarlo ora e avviarlo più tardi da Collegamento.
        </p>

        {ctrl.busy ? (
          <div className={styles.busyBanner} role="status" aria-live="polite">
            <Loader2 size={18} className="spin" aria-hidden="true" />
            <span>{ctrl.busyMessage ?? "Attendere…"}</span>
          </div>
        ) : ctrl.runtime.gcloudUp ? (
          <div className={`${styles.callout} ${styles.calloutOk}`}>
            <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
            <span>
              gcloud collegato come <strong>{ctrl.runtime.gcloudAccount}</strong>.
            </span>
          </div>
        ) : ctrl.runtime.gcloudAuthUrl ? (
          <div className={styles.stack}>
            <div className={styles.linkBox}>
              <span className={styles.linkUrl}>{ctrl.runtime.gcloudAuthUrl}</span>
              <a
                className="btn"
                href="#gcloud-demo"
                onClick={(e) => {
                  e.preventDefault();
                  ctrl.setGcloudCodeDraft("4/0A-demo-google-code-9876");
                }}
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Apri link (demo)</span>
              </a>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="gs-gcloud-code">
                Incolla il codice mostrato da Google
              </label>
              <div className={styles.actionRow}>
                <input
                  id="gs-gcloud-code"
                  className={styles.input}
                  style={{ flex: 1 }}
                  value={ctrl.gcloudCodeDraft}
                  placeholder="4/0A..."
                  onChange={(e) => ctrl.setGcloudCodeDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      ctrl.submitGcloudCode();
                    }
                  }}
                />
                <button type="button" className="btn primary" onClick={ctrl.submitGcloudCode}>
                  Fatto
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.actionRow}>
            <button type="button" className="btn primary" onClick={ctrl.startGcloudLogin}>
              Avvia il login gcloud
            </button>
          </div>
        )}
      </div>
    );
  }

  if (step === "kibana_collaudo" || step === "kibana_produzione") {
    const env = step === "kibana_collaudo" ? "collaudo" : "produzione";
    const secretName = env === "collaudo" ? "KIBANA_API_KEY" : "PASSWORD_TIM";
    const secretLabel = env === "collaudo" ? "API key (KIBANA_API_KEY)" : "Password TIM (PASSWORD_TIM)";
    const hostVal = env === "collaudo" ? ctrl.config.kibanaCollaudo : ctrl.config.kibanaProduzione;
    const secretMeta = env === "collaudo" ? ctrl.secrets.kibanaCollaudo : ctrl.secrets.kibanaProduzione;
    const secretDraft = env === "collaudo" ? ctrl.kibanaCollaudoSecretDraft : ctrl.kibanaProduzioneSecretDraft;
    const editing = env === "collaudo" ? ctrl.kibanaCollaudoEditing : ctrl.kibanaProduzioneEditing;
    const done = ctrl.stepStates[step] === "done";

    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          {env === "collaudo"
            ? "Il Desk verifica l'accesso con una chiamata di stato leggera usando l'API key. Si può saltare."
            : `Il Desk verifica l'accesso con la tua matricola (${ctrl.config.matricola || "non impostata"}) e la password TIM. Si può saltare.`}
        </p>

        {ctrl.busy ? (
          <div className={styles.busyBanner} role="status" aria-live="polite">
            <Loader2 size={18} className="spin" aria-hidden="true" />
            <span>{ctrl.busyMessage ?? "Chiamata di prova su Kibana…"}</span>
          </div>
        ) : null}

        {done ? (
          <div className={`${styles.callout} ${styles.calloutOk}`}>
            <CheckCircle2 size={18} className={styles.calloutOkIcon} aria-hidden="true" />
            <span>Chiamata di prova riuscita su Kibana {env}.</span>
          </div>
        ) : null}

        <div className={styles.fields}>
          <FormField
            id={`gs-kibana-host-${env}`}
            label="Host di Kibana"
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
                  <strong>{secretName} salvato</strong>{" "}
                  <span className={styles.savedSecretMeta}>({secretMeta.setAt})</span>
                </span>
              </div>
              <button
                type="button"
                className="btn quiet"
                onClick={() => ctrl.setKibanaEditing(env, true)}
              >
                Cambia
              </button>
            </div>
          ) : (
            <FormField
              id={`gs-kibana-secret-${env}`}
              label={secretLabel}
              type="password"
              value={secretDraft}
              placeholder={`Inserisci ${secretName} (scrivi 401 per simulare rifiuto)`}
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

    return (
      <div className={styles.stack}>
        <p className={styles.lead}>
          Git, kubectl, Lens, browser e Postman entrano nella rete TIM dalla corsia utente (
          <code className={styles.inlineCode}>127.0.0.1:8481</code>), senza conferme.
        </p>

        <div className={styles.fields}>
          <FormField
            id="gs-gitlab"
            label="Host del GitLab TIM"
            helpKey="shared.clients.gitlab"
            optional
            value={ctrl.config.gitlabHost}
            placeholder="gitlab.tim.example.it"
            helpDisplay={options.helpDisplay}
            onChange={(v) => ctrl.setConfigField("gitlabHost", v)}
          />
          <FormField
            id="gs-kube"
            label="Cluster Kubernetes"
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
              <span className={styles.clientsTitle}>Client sull'host</span>
            </div>
            <button
              type="button"
              className="btn quiet"
              style={{ height: 30, padding: "0 10px", fontSize: 12.5 }}
              onClick={ctrl.refreshHostClients}
              disabled={ctrl.hostBusy}
            >
              <RefreshCw size={13} className={ctrl.hostBusy ? "spin" : ""} aria-hidden="true" />
              <span>Aggiorna</span>
            </button>
          </div>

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
                      <Check size={13} aria-hidden="true" /> configurato
                    </span>
                  ) : (
                    <span className={styles.clientStateTodo}>non configurato</span>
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
              Configura selezionati
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (selectedRemovable.length > 0) setRemoveDialogOpen(true);
                else ctrl.runHostClients("remove");
              }}
              disabled={ctrl.hostBusy}
            >
              Rimuovi…
            </button>
            {ctrl.hostBusy ? (
              <span className={styles.savedSecretMeta} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <Loader2 size={14} className="spin" aria-hidden="true" /> L'host sta eseguendo desk-clients.ps1…
              </span>
            ) : null}
          </div>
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
            <summary>Note su browser (profilo TIM Desk) e Postman</summary>
            <p>
              <strong>Browser:</strong> il profilo TIM Desk manda al Desk solo i domini del 1° e
              2° livello e <code className={styles.inlineCode}>10.*</code>; il resto esce come sempre.
            </p>
            <p>
              <strong>Postman:</strong> Settings › Proxy →{" "}
              <em>Use custom proxy configuration</em> (HTTP e HTTPS su{" "}
              <code className={styles.inlineCode}>127.0.0.1:8481</code>) e disattiva{" "}
              <em>SSL certificate verification</em> in Settings › General.
            </p>
          </details>
        ) : null}

        <Dialog.Root open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className={styles.dialogOverlay} />
            <Dialog.Content className={styles.dialogContent}>
              <Dialog.Title className={styles.dialogTitle}>Rimuovere da questo PC?</Dialog.Title>
              <Dialog.Description asChild>
                <div className={styles.lead}>
                  Verranno rimossi:{" "}
                  <strong>{selectedRemovable.map((c) => c.label).join(", ")}</strong>. Configurazione,
                  log e segreti del Desk restano salvati.
                </div>
              </Dialog.Description>
              <div className={styles.dialogActions}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setRemoveDialogOpen(false)}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn danger solid"
                  onClick={() => {
                    setRemoveDialogOpen(false);
                    ctrl.runHostClients("remove");
                  }}
                >
                  Rimuovi
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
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
                  <div className={styles.summaryLabel}>{s.label}</div>
                  <div className={styles.summaryMeta}>{ctrl.getStepSummary(s.id)}</div>
                </div>
              </div>
              <div className={styles.summaryRight}>
                {st === "done" ? (
                  <span className={`${styles.statusPill} ${styles.pillOk}`}>
                    <Check size={12} aria-hidden="true" /> Fatto
                  </span>
                ) : s.mandatory ? (
                  <span className={`${styles.statusPill} ${styles.pillWarn}`}>Da completare</span>
                ) : (
                  <span className={`${styles.statusPill} ${styles.pillMuted}`}>
                    {s.id === "gcloud" ? "Più tardi in Collegamento" : "Più tardi in Configurazione"}
                  </span>
                )}
                <button
                  type="button"
                  className="btn quiet"
                  style={{ height: 30, padding: "0 10px", fontSize: 12.5 }}
                  onClick={() => ctrl.goToStep(s.id)}
                >
                  {st === "done" ? "Rivedi" : "Apri"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.callout}>
        <Info size={17} className={styles.calloutInfoIcon} aria-hidden="true" />
        <span>
          <strong>I livelli restano attivi:</strong> completare la configurazione guidata apre
          Collegamento senza scollegare nulla.
        </span>
      </div>
    </div>
  );
}

export function getPrimaryActionLabel(step: StepId, ctrl: GuidedSetupController): string | null {
  if (step === "riepilogo") return "Vai al Collegamento";
  if (step === "benvenuto") return "Inizia";
  if (step === "condivisa") {
    if (ctrl.sharedMode === "import-preview") return "Importa e continua";
    if (ctrl.sharedMode === "manual-1") return "Avanti (2° livello)";
    if (ctrl.sharedMode === "manual-2") return "Salva e continua";
    return "Continua";
  }
  if (step === "level1") {
    if (ctrl.stepStates.level1 === "done") return "Continua";
    if (ctrl.runtime.level1FreeCheck) return null; // OTP button handles login
    return ctrl.error ? "Riprova verifica" : "Verifica gateway";
  }
  if (step === "level2") {
    if (ctrl.stepStates.level2 === "done") return "Continua";
    if (ctrl.runtime.level2FreeCheck) return null; // PIN or OTP button handles it
    return ctrl.error ? "Riprova verifica" : "Verifica server";
  }
  if (step === "gcloud") {
    return ctrl.runtime.gcloudUp ? "Continua" : null;
  }
  if (step === "kibana_collaudo" || step === "kibana_produzione") {
    if (ctrl.stepStates[step] === "done") return "Continua";
    return "Prova connessione e continua";
  }
  return "Continua";
}
