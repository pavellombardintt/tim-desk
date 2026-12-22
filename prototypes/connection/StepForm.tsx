import { Check, Copy, ExternalLink, KeyRound, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import type { ConnectionProtoController, ProtoStep } from "./types";
import styles from "./StepForm.module.css";

interface StepFormProps {
  step: ProtoStep;
  controller: ConnectionProtoController;
  density?: "default" | "spotlight" | "compact";
}

export function StepForm({ step, controller, density = "default" }: StepFormProps) {
  const { state, submitPsk, submitOtp1, submitLevel2, submitGcloud, skipGcloud, cancelStep } = controller;
  const [psk, setPsk] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [changePw, setChangePw] = useState(false);
  const [code, setCode] = useState("");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOtp("");
    setPassword("");
    setCode("");
    setChangePw(false);
    inputRef.current?.focus();
  }, [step.name, step.passwordNeeded]);

  const onSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    if (state.busy) return;
    if (step.name === "psk") submitPsk(psk);
    else if (step.name === "otp1") submitOtp1(otp);
    else if (step.name === "level2") submitLevel2(otp, step.passwordNeeded || changePw ? password : undefined);
    else if (step.name === "gcloud") submitGcloud(code);
  };

  const copyUrl = () => {
    if (!step.url) return;
    void navigator.clipboard?.writeText(step.url);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const rootClass = `${styles.form} ${styles[density]}`;

  if (step.name === "psk") {
    return (
      <form className={rootClass} onSubmit={onSubmit}>
        <p className={styles.hint}>
          Prima volta: inserisci la PSK del 1° livello (si salva nei segreti del Desk).
        </p>
        <div className={styles.row}>
          <input
            ref={inputRef}
            type="password"
            className={styles.input}
            placeholder="PSK 1° livello"
            autoComplete="new-password"
            value={psk}
            onChange={(e) => setPsk(e.target.value)}
            disabled={state.busy}
          />
          <button type="submit" className="btn primary" disabled={state.busy || !psk.trim()}>
            Salva e continua
          </button>
          <button type="button" className="btn" onClick={cancelStep} disabled={state.busy}>
            Annulla
          </button>
        </div>
      </form>
    );
  }

  if (step.name === "otp1") {
    return (
      <form className={rootClass} onSubmit={onSubmit}>
        <label className={styles.label} htmlFor={`otp1-${density}`}>
          OTP PingID · 1° livello
        </label>
        <div className={styles.row}>
          <input
            ref={inputRef}
            id={`otp1-${density}`}
            className={`${styles.input} ${styles.otpInput}`}
            inputMode="numeric"
            maxLength={8}
            autoComplete="one-time-code"
            placeholder="000 000"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            disabled={state.busy}
          />
          <button type="submit" className="btn primary" disabled={state.busy || !otp.trim()}>
            {state.busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : null}
            Connetti
          </button>
          <button type="button" className="btn" onClick={cancelStep} disabled={state.busy}>
            Annulla
          </button>
        </div>
        <p className={styles.micro}>Suggerimento prototipo: scrivi <code className="mono">000000</code> per simulare un rifiuto.</p>
      </form>
    );
  }

  if (step.name === "level2") {
    const showPw = Boolean(step.passwordNeeded || changePw);
    return (
      <form className={rootClass} onSubmit={onSubmit}>
        {showPw ? (
          <div className={styles.fieldBlock}>
            <label className={styles.label} htmlFor={`pw2-${density}`}>
              Password del 2° livello
            </label>
            <input
              ref={step.passwordNeeded ? inputRef : undefined}
              id={`pw2-${density}`}
              type="password"
              className={styles.input}
              autoComplete="current-password"
              placeholder="Password aziendale"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={state.busy}
            />
            <span className={styles.micro}>Salvata nei segreti del Desk appena accettata.</span>
          </div>
        ) : (
          <div className={styles.savedPwRow}>
            <KeyRound size={14} aria-hidden="true" />
            <span>Password salvata nel Desk</span>
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => setChangePw(true)}
              disabled={state.busy}
            >
              Cambia
            </button>
          </div>
        )}

        <div className={styles.fieldBlock}>
          <label className={styles.label} htmlFor={`otp2-${density}`}>
            Nuova OTP PingID · 2° livello
          </label>
          <div className={styles.row}>
            <input
              ref={step.passwordNeeded ? undefined : inputRef}
              id={`otp2-${density}`}
              className={`${styles.input} ${styles.otpInput}`}
              inputMode="numeric"
              maxLength={8}
              autoComplete="one-time-code"
              placeholder="000 000"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              disabled={state.busy}
            />
            <button
              type="submit"
              className="btn primary"
              disabled={state.busy || !otp.trim() || (showPw && !password.trim())}
            >
              {state.busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : null}
              Connetti
            </button>
            <button type="button" className="btn" onClick={cancelStep} disabled={state.busy}>
              Annulla
            </button>
          </div>
          <p className={styles.micro}>Usa una OTP nuova (non quella del 1° livello). Scrivi <code className="mono">000000</code> per simulare un errore.</p>
        </div>
      </form>
    );
  }

  return (
    <form className={rootClass} onSubmit={onSubmit}>
      <div className={styles.gcloudStep}>
        <span className={styles.stepNum}>1</span>
        <div className={styles.gcloudBody}>
          <span className={styles.label}>Accedi con l&apos;account aziendale Google</span>
          <div className={styles.urlActions}>
            <a
              href={step.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`btn ${styles.openLinkBtn}`}
              onClick={(e) => e.preventDefault()}
              title="Link dimostrativo del prototipo"
            >
              <ExternalLink size={14} aria-hidden="true" />
              Apri pagina Google
            </a>
            <button type="button" className="btn quiet" onClick={copyUrl}>
              {copiedUrl ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copiedUrl ? "Copiato" : "Copia link"}
            </button>
          </div>
        </div>
      </div>

      <div className={styles.gcloudStep}>
        <span className={styles.stepNum}>2</span>
        <div className={styles.gcloudBody}>
          <label className={styles.label} htmlFor={`gcloud-code-${density}`}>
            Incolla il codice restituito da Google
          </label>
          <div className={styles.row}>
            <input
              ref={inputRef}
              id={`gcloud-code-${density}`}
              className={`${styles.input} mono`}
              autoComplete="off"
              placeholder="4/0AeaYSH…"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={state.busy}
            />
            <button type="submit" className="btn primary" disabled={state.busy || !code.trim()}>
              {state.busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : null}
              Conferma
            </button>
          </div>
        </div>
      </div>

      <div className={styles.skipRow}>
        <button type="button" className={styles.linkBtn} onClick={skipGcloud} disabled={state.busy}>
          Salta per ora (kubectl e Google Cloud non mi servono)
        </button>
      </div>
    </form>
  );
}
