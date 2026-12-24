import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Download, FileJson, KeyRound, ShieldCheck, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import type { ConfigurationState } from "./useConfigurationState";
import styles from "./SharedControls.module.css";

interface AddSecretDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ConfigurationState;
}

export function AddSecretDialog({ open, onOpenChange, state }: AddSecretDialogProps) {
  const { locale } = useDesk();
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [env, setEnv] = useState<"collaudo" | "produzione">("collaudo");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setName("");
    setPurpose("");
    setEnv("collaudo");
    setValue("");
    setError(null);
    setBusy(false);
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const err = await state.addCustomSecret(name, purpose, env, value);
      if (err) {
        setError(err);
        return;
      }
      reset();
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const placeholderName = locale === "it" ? "NOME" : "NAME";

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
            <Dialog.Title className={styles.dialogTitle}>{tUi(locale, "cfgAddSecretTitle")}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="add-secret-desc" className={styles.muted}>
              {tUi(locale, "cfgAddSecretDescPrefix")}
              <code>{`{{secret:${name.trim() || placeholderName}}}`}</code>.
            </p>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.labelRow} htmlFor="dlg-sec-name">
                  {tUi(locale, "cfgAddSecretNameLabel")}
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
                <span className={styles.labelRow} id="dlg-sec-env-label">
                  {tUi(locale, "cfgAddSecretEnvLabel")}
                </span>
                <div
                  className={styles.envSegmented}
                  role="radiogroup"
                  aria-labelledby="dlg-sec-env-label"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={env === "collaudo"}
                    className={`${styles.envSegBtn} ${env === "collaudo" ? styles.envSegActiveCollaudo : ""}`}
                    onClick={() => setEnv("collaudo")}
                  >
                    <span className={`${styles.envDot} ${styles.envDotCollaudo}`} aria-hidden="true" />
                    <span>{tUi(locale, "cfgSecretsColCollaudo")}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={env === "produzione"}
                    className={`${styles.envSegBtn} ${env === "produzione" ? styles.envSegActiveProduzione : ""}`}
                    onClick={() => setEnv("produzione")}
                  >
                    <span className={`${styles.envDot} ${styles.envDotProduzione}`} aria-hidden="true" />
                    <span>{tUi(locale, "cfgSecretsColProduzione")}</span>
                  </button>
                </div>
              </div>

              <div className={`${styles.field} ${styles.fullSpan}`}>
                <label className={styles.labelRow} htmlFor="dlg-sec-purpose">
                  {tUi(locale, "cfgAddSecretPurposeLabel")}
                </label>
                <input
                  id="dlg-sec-purpose"
                  className={styles.input}
                  value={purpose}
                  placeholder={tUi(locale, "cfgAddSecretPurposePlaceholder")}
                  autoComplete="off"
                  onChange={(e) => {
                    setPurpose(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className={`${styles.field} ${styles.fullSpan}`}>
                <label className={styles.labelRow} htmlFor="dlg-sec-val">
                  {tUi(locale, "cfgAddSecretValueLabel")}
                </label>
                <input
                  id="dlg-sec-val"
                  type="password"
                  className={`${styles.input} ${styles.inputMono}`}
                  value={value}
                  placeholder={tUi(locale, "cfgAddSecretValuePlaceholder")}
                  autoComplete="new-password"
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submit();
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
                {tUi(locale, "cancel")}
              </button>
            </Dialog.Close>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void submit()}>
              {tUi(locale, "cfgAddSecretSave")}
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
  state: ConfigurationState;
}

export function PostmanImportDialog({ open, onOpenChange, state }: PostmanImportDialogProps) {
  const { locale } = useDesk();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const selectedCount = state.pmCandidates.filter((c) => c.selected).length;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={`${styles.dialog} ${styles.dialogWide}`} aria-describedby="pm-dlg-desc">
          <div className={styles.dialogHead}>
            <FileJson size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>{tUi(locale, "cfgPmTitle")}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="pm-dlg-desc" className={styles.muted}>
              {tUi(locale, "cfgPmDescPrefix")}
              <code>{tUi(locale, "cfgPaneSecretsPlaceholderToken")}</code>.
            </p>

            <div className={styles.dropBox}>
              <div>
                <strong>{tUi(locale, "cfgPmDropTitle")}</strong>
                <div className={styles.muted}>{tUi(locale, "cfgPmDropSub")}</div>
              </div>
              <div className={styles.dropActions}>
                <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgPmChooseFile")}</span>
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
                        aria-label={tUi(locale, "cfgPmSelectAria", { name: c.name })}
                        onChange={(e) => state.updatePmCandidate(c.id, { selected: e.target.checked })}
                      />
                      <div>
                        <div className={styles.pmWhere}>
                          {c.where}
                          {c.also > 0 ? (
                            <span className={styles.muted}>{tUi(locale, "cfgPmAlso", { count: c.also })}</span>
                          ) : null}
                        </div>
                        <div className={styles.pmMeta}>
                          {"•".repeat(Math.min(c.value.length, 10))} ·{" "}
                          {tUi(locale, "cfgPmChars", { count: c.value.length })}
                          {replaces ? (
                            <span className={styles.pmReplace}>{tUi(locale, "cfgPmReplaces")}</span>
                          ) : null}
                        </div>
                      </div>
                      <input
                        type="text"
                        className={`${styles.input} ${styles.inputMono}`}
                        value={c.name}
                        aria-label={tUi(locale, "cfgPmNameAria")}
                        onChange={(e) => state.updatePmCandidate(c.id, { name: e.target.value })}
                      />
                      <select
                        className={styles.select}
                        value={c.environment}
                        aria-label={tUi(locale, "cfgPmEnvAria")}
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
                {tUi(locale, "cfgPmClear")}
              </button>
            ) : null}
            <Dialog.Close asChild>
              <button type="button" className="btn">
                {tUi(locale, "close")}
              </button>
            </Dialog.Close>
            <button
              type="button"
              className="btn primary"
              disabled={selectedCount === 0 || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  if (await state.savePostmanCandidates()) onOpenChange(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tUi(locale, "cfgPmSaveSelected", { count: selectedCount })}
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
  state: ConfigurationState;
}

export function SharedImportDialog({ open, onOpenChange, state }: SharedImportDialogProps) {
  const { locale } = useDesk();
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby="imp-shared-desc">
          <div className={styles.dialogHead}>
            <Upload size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>{tUi(locale, "cfgImportDlgTitle")}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="imp-shared-desc" className={styles.muted}>
              {tUi(locale, "cfgImportDlgDesc")}
            </p>

            <div className={styles.exportList}>
              <div className={styles.exportCard}>
                <CheckCircle2 size={17} className={styles.exportIconAccent} aria-hidden="true" />
                <div>
                  <strong>{tUi(locale, "cfgImportDlgReplacesLead")}</strong>
                  {tUi(locale, "cfgImportDlgReplacesBody")}
                </div>
              </div>

              <div className={`${styles.exportCard} ${styles.exportCardSafe}`}>
                <ShieldCheck size={17} className={styles.exportIconOk} aria-hidden="true" />
                <div>
                  <strong>{tUi(locale, "cfgImportDlgUnchangedLead")}</strong>
                  {tUi(locale, "cfgImportDlgUnchangedBody")}
                </div>
              </div>
            </div>

            <div className={styles.dropBox}>
              <div>
                <strong>{tUi(locale, "cfgImportDlgDropTitle")}</strong>
                <div className={styles.muted}>{tUi(locale, "cfgImportDlgDropSub")}</div>
              </div>
              <div className={styles.dropActions}>
                <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgPmChooseFile")}</span>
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
          </div>

          <div className={styles.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className="btn">
                {tUi(locale, "cancel")}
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
  const { locale } = useDesk();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby="exp-shared-desc">
          <div className={styles.dialogHead}>
            <Download size={18} aria-hidden="true" />
            <Dialog.Title className={styles.dialogTitle}>{tUi(locale, "cfgExportDlgTitle")}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.dialogBody}>
            <p id="exp-shared-desc" className={styles.muted}>
              {tUi(locale, "cfgExportDlgDesc")}
            </p>

            <div className={styles.exportList}>
              <div className={styles.exportCard}>
                <CheckCircle2 size={17} className={styles.exportIconAccent} aria-hidden="true" />
                <div>
                  <strong>{tUi(locale, "cfgExportDlgContainsLead")}</strong>
                  {tUi(locale, "cfgExportDlgContainsBody")}
                </div>
              </div>

              <div className={`${styles.exportCard} ${styles.exportCardSafe}`}>
                <ShieldCheck size={17} className={styles.exportIconOk} aria-hidden="true" />
                <div>
                  <strong>{tUi(locale, "cfgExportDlgExcludedLead")}</strong>
                  {tUi(locale, "cfgExportDlgExcludedBody")}
                </div>
              </div>
            </div>
          </div>

          <div className={styles.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className="btn">
                {tUi(locale, "cancel")}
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
              <span>{tUi(locale, "cfgExportDlgDownload")}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
