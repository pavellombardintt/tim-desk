import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  Laptop,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  XCircle,
} from "lucide-react";
import { useState } from "react";

import { FIELDS, GROUP_DESCRIPTIONS, GROUP_LABELS } from "./data";
import { FieldControl } from "./FieldControl";
import { AddSecretDialog, PostmanImportDialog, SharedImportDialog } from "./SharedDialogs";
import type { ConfigGroup, DeskSecretItem, SecretSlot } from "./types";
import { slotKey, type ConfigPrototypeState } from "./useConfigPrototypeState";
import styles from "./VariantA.module.css";

type TabId = "secrets" | "shared" | "personal" | "clients";

const SHARED_GROUPS: readonly ConfigGroup[] = [
  "level1",
  "level2",
  "collaudo",
  "produzione",
  "corporate_network",
  "clients",
];

interface VariantAProps {
  state: ConfigPrototypeState;
}

export function VariantA({ state }: VariantAProps) {
  const [tab, setTab] = useState<TabId>("secrets");
  const [addSecretOpen, setAddSecretOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const sharedDirty = state.dirtyPaths.some((p) => p.startsWith("shared."));
  const personalDirty = state.dirtyPaths.some((p) => p.startsWith("personal."));
  const networkSecrets = state.secrets.filter((s) => s.network);
  const envSecrets = state.secrets.filter((s) => !s.network);

  const beginEdit = (name: string, env: "collaudo" | "produzione" | null) => {
    setEditingKey(slotKey(name, env));
    setEditValue("");
    setEditError(null);
  };

  const commitEdit = (name: string, env: "collaudo" | "produzione" | null) => {
    const err = state.setSecretValue(name, env, editValue);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingKey(null);
    setEditValue("");
    setEditError(null);
  };

  const renderSlot = (secret: DeskSecretItem, slot: SecretSlot) => {
    const k = slotKey(secret.name, slot.environment);
    const isRevealed = Boolean(state.revealed[k]);
    const isEditing = editingKey === k;
    const envClass =
      slot.environment === "produzione"
        ? styles.envProd
        : slot.environment === "collaudo"
          ? styles.envCollaudo
          : "";

    return (
      <div key={k} className={styles.slotRow}>
        <div className={styles.slotMain}>
          <span className={`${styles.envChip} ${envClass}`}>{slot.environment ?? "rete"}</span>

          {slot.lastRejected ? (
            <span className={`${styles.statusBadge} ${styles.statusBad}`}>
              <XCircle size={14} aria-hidden="true" />
              <span>Rifiutato ({slot.lastRejected})</span>
            </span>
          ) : slot.set ? (
            <span className={`${styles.statusBadge} ${styles.statusOk}`}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Impostato ({slot.setAt})</span>
            </span>
          ) : slot.missing ? (
            <span className={`${styles.statusBadge} ${styles.statusWarn}`}>
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Da impostare</span>
            </span>
          ) : (
            <span className={`${styles.statusBadge} ${styles.statusMuted}`}>Non impostato</span>
          )}

          {slot.set ? (
            <span className={styles.metaText}>
              Ultimo uso: {slot.lastUsed ?? "mai"}
            </span>
          ) : null}

          <span className={styles.slotSpacer} />

          {slot.set ? (
            <code className={styles.secretVal}>{isRevealed ? slot.value : "••••••••••••"}</code>
          ) : null}

          <div className={styles.slotActions}>
            {slot.set ? (
              <button
                type="button"
                className={`btn icon ${styles.btnIconSm}`}
                aria-label={isRevealed ? "Nascondi valore" : "Mostra valore"}
                title={isRevealed ? "Nascondi valore" : "Mostra valore"}
                onClick={() => state.toggleReveal(secret.name, slot.environment)}
              >
                {isRevealed ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              </button>
            ) : null}

            <button
              type="button"
              className={`btn ${slot.missing || slot.lastRejected ? "primary" : ""} ${styles.btnSm}`}
              onClick={() => beginEdit(secret.name, slot.environment)}
            >
              {slot.set ? "Cambia" : "Imposta"}
            </button>

            {slot.set ? (
              <button
                type="button"
                className={`btn icon ${styles.btnIconSm}`}
                aria-label={`Cancella ${secret.name}`}
                title="Cancella valore"
                onClick={() => void state.deleteSecretValue(secret.name, slot.environment)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {isEditing ? (
          <div className={styles.editInline}>
            <input
              type="password"
              className={styles.editInput}
              placeholder="Inserisci nuovo valore…"
              autoComplete="new-password"
              autoFocus
              value={editValue}
              onChange={(e) => {
                setEditValue(e.target.value);
                setEditError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit(secret.name, slot.environment);
                if (e.key === "Escape") setEditingKey(null);
              }}
            />
            <button
              type="button"
              className={`btn primary ${styles.btnSm}`}
              onClick={() => commitEdit(secret.name, slot.environment)}
            >
              Salva
            </button>
            <button
              type="button"
              className={`btn quiet ${styles.btnSm}`}
              onClick={() => setEditingKey(null)}
            >
              Annulla
            </button>
            {editError ? <span className={styles.editErr}>{editError}</span> : null}
          </div>
        ) : null}
      </div>
    );
  };

  const renderSecretCard = (secret: DeskSecretItem) => {
    const hasAlert = secret.values.some((v) => v.missing || v.lastRejected);
    const copied = state.copiedKey === secret.name;
    return (
      <article key={secret.name} className={`${styles.secretCard} ${hasAlert ? styles.secretCardAlert : ""}`}>
        <div className={styles.secretTop}>
          <code className={styles.secretName}>{secret.name}</code>
          <span className={styles.secretPurpose}>{secret.purpose}</span>
          {!secret.network ? (
            <button
              type="button"
              className={styles.placeholderBtn}
              title="Copia segnaposto per agente o Chiamate"
              onClick={() => state.copyPlaceholder(secret.name)}
            >
              {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
              <span>{copied ? "Copiato" : `{{secret:${secret.name}}}`}</span>
            </button>
          ) : null}
        </div>
        <div className={styles.slotList}>{secret.values.map((slot) => renderSlot(secret, slot))}</div>
      </article>
    );
  };

  return (
    <div className={styles.wrap}>
      {state.setup.open || state.secretAlerts.total > 0 ? (
        <div className={styles.alertStrip} role="status">
          <AlertTriangle size={18} className={styles.alertIcon} aria-hidden="true" />
          <div className={styles.alertText}>
            {state.setup.open ? (
              <>
                <strong>Configurazione guidata da completare.</strong> Manca:{" "}
                {state.setup.missing.join(" · ")}.
              </>
            ) : (
              <>
                <strong>Attenzione sui segreti:</strong>{" "}
                {state.secretAlerts.rejectedCount > 0
                  ? `${state.secretAlerts.rejectedCount} rifiutati di recente`
                  : ""}
                {state.secretAlerts.rejectedCount > 0 && state.secretAlerts.missingCount > 0 ? " · " : ""}
                {state.secretAlerts.missingCount > 0
                  ? `${state.secretAlerts.missingCount} da impostare`
                  : ""}
                .
              </>
            )}
          </div>
          <div className={styles.alertActions}>
            {state.setup.open ? (
              <button
                type="button"
                className={`btn primary ${styles.btnSm}`}
                onClick={() => state.openGuidedSetup("resume")}
              >
                Riprendi guidata
              </button>
            ) : tab !== "secrets" ? (
              <button
                type="button"
                className={`btn ${styles.btnSm}`}
                onClick={() => setTab("secrets")}
              >
                Vai ai segreti
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={styles.tabBar} role="tablist" aria-label="Aree di configurazione">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "secrets"}
          className={styles.tab}
          onClick={() => setTab("secrets")}
        >
          <KeyRound size={16} aria-hidden="true" />
          <span>Segreti</span>
          {state.secretAlerts.total > 0 ? (
            <span className={styles.tabChipWarn}>{state.secretAlerts.total}</span>
          ) : null}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "shared"}
          className={styles.tab}
          onClick={() => setTab("shared")}
        >
          <Share2 size={16} aria-hidden="true" />
          <span>Configurazione condivisa</span>
          {sharedDirty ? <span className={styles.tabDirty} aria-label="Modifiche non salvate" /> : null}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "personal"}
          className={styles.tab}
          onClick={() => setTab("personal")}
        >
          <User size={16} aria-hidden="true" />
          <span>Configurazione personale</span>
          {personalDirty ? <span className={styles.tabDirty} aria-label="Modifiche non salvate" /> : null}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "clients"}
          className={styles.tab}
          onClick={() => setTab("clients")}
        >
          <Laptop size={16} aria-hidden="true" />
          <span>Client e sicurezza</span>
        </button>
      </div>

      {tab === "secrets" ? (
        <div role="tabpanel" className={styles.stack}>
          <div className={styles.panelHead}>
            <p className={styles.panelNote}>
              Valori nel volume <code>tim-desk-secrets</code>, mai visibili all&apos;agente: per usarli scrivi il
              segnaposto <code>{"{{secret:NOME}}"}</code> e il Desk li sostituisce in uscita per l&apos;ambiente chiamato.
            </p>
            <div className={styles.panelActions}>
              <button type="button" className="btn" onClick={() => setPmOpen(true)}>
                <FileJson size={15} aria-hidden="true" />
                <span>Importa da Postman…</span>
              </button>
              <button type="button" className="btn primary" onClick={() => setAddSecretOpen(true)}>
                <Plus size={15} aria-hidden="true" />
                <span>Nuovo segreto</span>
              </button>
            </div>
          </div>

          <section className={styles.secretSection}>
            <h2 className={styles.sectionHeading}>
              <Lock size={14} aria-hidden="true" />
              <span>Segreti di rete (valore unico)</span>
            </h2>
            {networkSecrets.map(renderSecretCard)}
          </section>

          <section className={styles.secretSection}>
            <h2 className={styles.sectionHeading}>
              <KeyRound size={14} aria-hidden="true" />
              <span>Segreti per ambiente ({envSecrets.length})</span>
            </h2>
            {envSecrets.map(renderSecretCard)}
          </section>
        </div>
      ) : null}

      {tab === "shared" ? (
        <div role="tabpanel" className={styles.stack}>
          <div className={styles.panelHead}>
            <div className={styles.infoBanner}>
              <Share2 size={16} aria-hidden="true" />
              <span>
                <strong>Solo questa scheda esce con Esporta:</strong> uguale per tutti i colleghi, senza segreti e senza
                dati personali.
              </span>
            </div>
            <div className={styles.panelActions}>
              <button type="button" className="btn" onClick={state.exportShared}>
                <Download size={15} aria-hidden="true" />
                <span>Esporta</span>
              </button>
              <button type="button" className="btn" onClick={() => setImportOpen(true)}>
                <Upload size={15} aria-hidden="true" />
                <span>Importa…</span>
              </button>
            </div>
          </div>

          <div className={styles.groupGrid}>
            {SHARED_GROUPS.map((group) => {
              const fields = FIELDS.filter((f) => f.group === group);
              return (
                <section key={group} className={styles.groupCard}>
                  <div className={styles.groupHead}>
                    <h2 className={styles.groupTitle}>{GROUP_LABELS[group]}</h2>
                    <p className={styles.groupDesc}>{GROUP_DESCRIPTIONS[group]}</p>
                  </div>
                  {fields.map((f) => (
                    <FieldControl
                      key={f.path}
                      field={f}
                      value={state.draft[f.path] ?? ""}
                      dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                      error={state.fieldErrors[f.path]}
                      onChange={(val) => state.updateDraft(f.path, val)}
                      idPrefix="va"
                    />
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === "personal" ? (
        <div role="tabpanel" className={styles.stack}>
          <div className={styles.personalCard}>
            <div className={styles.groupHead}>
              <h2 className={styles.groupTitle}>
                <User size={16} aria-hidden="true" />
                <span>Configurazione personale</span>
                <span className={styles.pill}>Solo su questo PC · mai esportata</span>
              </h2>
              <p className={styles.groupDesc}>Chi sei, le tue cartelle locali e le preferenze della pagina.</p>
            </div>
            {FIELDS.filter((f) => f.part === "personal").map((f) => (
              <FieldControl
                key={f.path}
                field={f}
                value={state.draft[f.path] ?? ""}
                dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                error={state.fieldErrors[f.path]}
                onChange={(val) => state.updateDraft(f.path, val)}
                idPrefix="va"
              />
            ))}
          </div>
        </div>
      ) : null}

      {tab === "clients" ? (
        <div role="tabpanel" className={styles.stack}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>
                <Laptop size={16} aria-hidden="true" />
                <span>Client sull&apos;host</span>
              </h2>
              <button
                type="button"
                className={`btn quiet ${styles.btnSm}`}
                disabled={state.clientBusy}
                onClick={state.refreshClients}
              >
                <RefreshCw size={14} className={state.clientBusy ? "spin" : ""} aria-hidden="true" />
                <span>Aggiorna</span>
              </button>
            </div>
            <p className={styles.panelNote}>
              Eseguito da <code>host-helper.ps1</code> su questo PC (<code>desk-clients.ps1</code>). Git e i profili
              TIM Desk leggono la configurazione salvata; kube usa il login gcloud del Desk.
            </p>

            {!state.hostHelperPresent ? (
              <div className={styles.alertStrip}>
                <AlertTriangle size={16} className={styles.alertIcon} aria-hidden="true" />
                <span className={styles.alertText}>{state.hostHelperMessage}</span>
              </div>
            ) : (
              <>
                <div>
                  {state.clients.map((c) => (
                    <label key={c.name} className={styles.clientRow}>
                      <input
                        type="checkbox"
                        checked={Boolean(state.selectedClients[c.name])}
                        disabled={state.clientBusy}
                        onChange={() => state.toggleClient(c.name)}
                        style={{ marginTop: 3 }}
                      />
                      <span className={styles.clientInfo}>
                        <span className={styles.clientTop}>
                          <strong>{c.label}</strong>
                          <span className={`${styles.pill} ${c.installed ? styles.pillOk : ""}`}>
                            {c.installed ? "Configurato" : "Non configurato"}
                          </span>
                          {!c.canAdd ? <span className={`${styles.pill} ${styles.pillWarn}`}>Solo rimozione</span> : null}
                        </span>
                        <span className={styles.clientDesc}>{c.description}</span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className={styles.panelActions}>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("add")}
                  >
                    Configura selezionati
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("remove")}
                  >
                    Rimuovi…
                  </button>
                  {state.clientBusy ? <span className={styles.metaText}>L&apos;host sta lavorando…</span> : null}
                </div>

                {state.clientError ? <div className={styles.editErr}>{state.clientError}</div> : null}
                {state.clientOutput ? <pre className={styles.outputPre}>{state.clientOutput}</pre> : null}
              </>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>
                <Compass size={16} aria-hidden="true" />
                <span>Configurazione guidata</span>
              </h2>
              <div className={styles.panelActions}>
                {state.setup.open ? (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => state.openGuidedSetup("resume")}
                  >
                    Riprendi
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn"
                  onClick={() => state.openGuidedSetup("restart")}
                >
                  Rifai la configurazione guidata
                </button>
              </div>
            </div>
            <p className={styles.panelNote}>
              {state.setup.completedAt
                ? `Completata il ${state.setup.completedAt}.`
                : "Non ancora completata."}{" "}
              Rifarla ripropone i passi con i valori attuali: i livelli già su restano collegati.
            </p>
          </section>

          <section className={`${styles.card} ${styles.dangerCard}`}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>
                <ShieldAlert size={16} aria-hidden="true" />
                <span>Chiave della pagina</span>
              </h2>
              <button
                type="button"
                className="btn danger"
                onClick={() => void state.regeneratePageKey()}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Rigenera</span>
              </button>
            </div>
            <p className={styles.panelNote}>
              Sblocca questa pagina nei browser aperti da <strong>Apri TIM Desk</strong> o dalle notifiche. Rigenerarla
              disconnette subito gli altri browser aperti; questo resta dentro.
            </p>
            {state.pageKeyRegeneratedAt ? (
              <div className={styles.infoBanner}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Chiave rigenerata ({state.pageKeyRegeneratedAt}): gli altri browser hanno perso l&apos;accesso.</span>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {state.dirtyPaths.length > 0 ? (
        <div className={styles.saveBar} role="region" aria-label="Modifiche non salvate">
          <span className={styles.saveBarText}>
            <Save size={16} aria-hidden="true" />
            <span>
              {state.dirtyPaths.length === 1
                ? "1 campo modificato non salvato"
                : `${state.dirtyPaths.length} campi modificati non salvati`}
            </span>
          </span>
          <div className={styles.saveBarActions}>
            <button type="button" className="btn quiet" onClick={() => state.discardDraft()}>
              Scarta
            </button>
            <button type="button" className="btn primary" onClick={() => state.saveConfig()}>
              Salva configurazione
            </button>
          </div>
        </div>
      ) : null}

      <AddSecretDialog open={addSecretOpen} onOpenChange={setAddSecretOpen} state={state} />
      <PostmanImportDialog open={pmOpen} onOpenChange={setPmOpen} state={state} />
      <SharedImportDialog open={importOpen} onOpenChange={setImportOpen} state={state} />
    </div>
  );
}
