import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Download, FileJson, KeyRound, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import type { ConfigPrototypeState } from "./useConfigPrototypeState";
import styles from "./SharedControls.module.css";

interface AddSecretDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ConfigPrototypeState;
}

export function AddSecretDialog({ open, onOpenChange, state }: AddSecretDialogProps) {
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [env, setEnv] = useState<"collaudo" | "produzione">("collaudo");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setPurpose("");
    setEnv("collaudo");
    setValue("");
    setError(null);
  };

  const submit = () => {
    const err = state.addCustomSecret(name, purpose, env, value);
    if (err) {
      setError(err);
      return;
    }
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby="add-secret-desc">
          <div className={styles.dialogHead}>
            <KeyRound size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>Nuovo segreto del Desk</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="add-secret-desc" className={styles.muted}>
              Salvato nel volume <code>tim-desk-secrets</code> e mai mostrato all&apos;agente. L&apos;agente lo usa
              scrivendo il segnaposto <code>{`{{secret:${name.trim() || "NOME"}}}`}</code>.
            </p>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.labelRow} htmlFor="dlg-sec-name">
                  Nome
                </label>
                <input
                  id="dlg-sec-name"
                  className={`${styles.input} ${styles.inputMono}`}
                  value={name}
                  placeholder="CLIENT_SECRET_MAILBOT"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.labelRow} htmlFor="dlg-sec-env">
                  Ambiente
                </label>
                <select
                  id="dlg-sec-env"
                  className={styles.select}
                  value={env}
                  onChange={(e) => setEnv(e.target.value as "collaudo" | "produzione")}
                >
                  <option value="collaudo">collaudo</option>
                  <option value="produzione">produzione</option>
                </select>
              </div>

              <div className={`${styles.field} ${styles.fullSpan}`}>
                <label className={styles.labelRow} htmlFor="dlg-sec-purpose">
                  A cosa serve
                </label>
                <input
                  id="dlg-sec-purpose"
                  className={styles.input}
                  value={purpose}
                  placeholder="Es. OAuth2 client secret del BFF Mailbot"
                  autoComplete="off"
                  onChange={(e) => {
                    setPurpose(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className={`${styles.field} ${styles.fullSpan}`}>
                <label className={styles.labelRow} htmlFor="dlg-sec-val">
                  Valore
                </label>
                <input
                  id="dlg-sec-val"
                  type="password"
                  className={`${styles.input} ${styles.inputMono}`}
                  value={value}
                  placeholder="Valore segreto per questo ambiente"
                  autoComplete="new-password"
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submit();
                  }}
                />
              </div>
            </div>

            {error ? (
              <div className={styles.noticeErr} role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className={styles.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className="btn">
                Annulla
              </button>
            </Dialog.Close>
            <button type="button" className="btn primary" onClick={submit}>
              Salva segreto
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface PostmanImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ConfigPrototypeState;
}

export function PostmanImportDialog({ open, onOpenChange, state }: PostmanImportDialogProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const selectedCount = state.pmCandidates.filter((c) => c.selected).length;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={`${styles.dialog} ${styles.dialogWide}`} aria-describedby="pm-dlg-desc">
          <div className={styles.dialogHead}>
            <FileJson size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>Importa segreti da Postman</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="pm-dlg-desc" className={styles.muted}>
              Collection e ambienti Postman (v2.1) vengono letti solo nel browser: solo i campi che spunti entrano nei
              segreti del Desk, poi usabili come <code>{"{{secret:NOME}}"}</code>.
            </p>

            <div className={styles.dropBox}>
              <div>
                <strong>Scegli uno o più file JSON di Postman</strong>
                <div className={styles.muted}>Oppure carica l&apos;esempio per provare subito la selezione.</div>
              </div>
              <div className={styles.dropActions}>
                <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} aria-hidden="true" />
                  <span>Scegli file…</span>
                </button>
                <button type="button" className="btn quiet" onClick={state.loadSamplePostman}>
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Carica esempio</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files) void state.loadPostmanFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            {state.pmMessage ? <div className={styles.noticeOk}>{state.pmMessage}</div> : null}

            {state.pmCandidates.length > 0 ? (
              <div>
                {state.pmCandidates.map((c) => {
                  const replaces = state.wouldReplaceSecret(c.name, c.environment);
                  return (
                    <div key={c.id} className={styles.pmRow}>
                      <input
                        type="checkbox"
                        checked={c.selected}
                        aria-label={`Seleziona ${c.name}`}
                        onChange={(e) => state.updatePmCandidate(c.id, { selected: e.target.checked })}
                      />
                      <div>
                        <div className={styles.pmWhere}>
                          {c.where}
                          {c.also > 0 ? <span className={styles.muted}> (e altri {c.also})</span> : null}
                        </div>
                        <div className={styles.pmMeta}>
                          {"•".repeat(Math.min(c.value.length, 10))} · {c.value.length} caratteri
                          {replaces ? (
                            <span className={styles.pmReplace}> · sostituisce il valore attuale</span>
                          ) : null}
                        </div>
                      </div>
                      <input
                        type="text"
                        className={`${styles.input} ${styles.inputMono}`}
                        value={c.name}
                        aria-label="Nome del segreto"
                        onChange={(e) => state.updatePmCandidate(c.id, { name: e.target.value })}
                      />
                      <select
                        className={styles.select}
                        value={c.environment}
                        aria-label="Ambiente"
                        onChange={(e) =>
                          state.updatePmCandidate(c.id, {
                            environment: e.target.value as "collaudo" | "produzione",
                          })
                        }
                      >
                        <option value="collaudo">collaudo</option>
                        <option value="produzione">produzione</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {state.pmError ? (
              <div className={styles.noticeErr} role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{state.pmError}</span>
              </div>
            ) : null}
          </div>

          <div className={styles.dialogFoot}>
            {state.pmCandidates.length > 0 ? (
              <button type="button" className="btn quiet" onClick={state.clearPostman}>
                Svuota elenco
              </button>
            ) : null}
            <Dialog.Close asChild>
              <button type="button" className="btn">
                Chiudi
              </button>
            </Dialog.Close>
            <button
              type="button"
              className="btn primary"
              disabled={selectedCount === 0}
              onClick={() => {
                if (state.savePostmanCandidates()) onOpenChange(false);
              }}
            >
              Salva selezionati ({selectedCount})
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface SharedImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ConfigPrototypeState;
}

export function SharedImportDialog({ open, onOpenChange, state }: SharedImportDialogProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby="imp-shared-desc">
          <div className={styles.dialogHead}>
            <Upload size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>Importa configurazione condivisa</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="imp-shared-desc" className={styles.muted}>
              Carica un file JSON con la configurazione condivisa di TIM Desk.
            </p>

            <div className={styles.exportList}>
              <div className={styles.exportCard}>
                <CheckCircle2 size={17} className={styles.exportIconAccent} aria-hidden="true" />
                <div>
                  <strong>Cosa viene sostituito:</strong> le impostazioni condivise (1° e 2° livello, rete aziendale,
                  host e Kibana di collaudo e produzione, GitLab TIM e cluster Kubernetes).
                </div>
              </div>

              <div className={`${styles.exportCard} ${styles.exportCardSafe}`}>
                <ShieldCheck size={17} className={styles.exportIconOk} aria-hidden="true" />
                <div>
                  <strong>Cosa resta invariato:</strong> i segreti del Desk e la tua configurazione personale
                  (matricola, cartelle locali, browser).
                </div>
              </div>
            </div>

            <div className={styles.dropBox}>
              <div>
                <strong>File JSON di configurazione condivisa</strong>
                <div className={styles.muted}>
                  Formato esportato da TIM Desk (<code>shared</code>).
                </div>
              </div>
              <div className={styles.dropActions}>
                <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} aria-hidden="true" />
                  <span>Scegli file…</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) {
                      onOpenChange(false);
                      void state.importSharedFromFile(f);
                    }
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              className="btn"
              onClick={() => {
                onOpenChange(false);
                void state.importSampleShared();
              }}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Simula import con file di esempio</span>
            </button>
          </div>

          <div className={styles.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className="btn">
                Annulla
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface SharedExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmExport: () => void;
}

export function SharedExportDialog({ open, onOpenChange, onConfirmExport }: SharedExportDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby="exp-shared-desc">
          <div className={styles.dialogHead}>
            <Download size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>Esporta configurazione condivisa</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="exp-shared-desc" className={styles.muted}>
              Scarica un file JSON con la configurazione condivisa di TIM Desk.
            </p>

            <div className={styles.exportList}>
              <div className={styles.exportCard}>
                <CheckCircle2 size={17} className={styles.exportIconAccent} aria-hidden="true" />
                <div>
                  <strong>Cosa contiene il file:</strong> le impostazioni condivise (1° e 2° livello, rete aziendale,
                  host e Kibana di collaudo e produzione, GitLab TIM e cluster Kubernetes).
                </div>
              </div>

              <div className={`${styles.exportCard} ${styles.exportCardSafe}`}>
                <ShieldCheck size={17} className={styles.exportIconOk} aria-hidden="true" />
                <div>
                  <strong>Cosa resta escluso:</strong> nessun segreto del Desk (PSK, password, API key) e nessun dato
                  personale (matricola, cartelle locali, browser).
                </div>
              </div>
            </div>
          </div>

          <div className={styles.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className="btn">
                Annulla
              </button>
            </Dialog.Close>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onConfirmExport();
                onOpenChange(false);
              }}
            >
              <Download size={14} aria-hidden="true" />
              <span>Scarica file JSON</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
