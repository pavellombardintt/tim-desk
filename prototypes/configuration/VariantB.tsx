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
  Globe,
  KeyRound,
  Laptop,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  X,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";

import { FIELDS, GROUP_DESCRIPTIONS, GROUP_LABELS } from "./data";
import { FieldControl } from "./FieldControl";
import { AddSecretDialog, PostmanImportDialog, SharedImportDialog } from "./SharedDialogs";
import type { ConfigGroup, DeskSecretItem, SecretSlot } from "./types";
import { slotKey, type ConfigPrototypeState } from "./useConfigPrototypeState";
import styles from "./VariantB.module.css";

type CategoryId =
  | "secrets"
  | "levels"
  | "environments"
  | "network-clients"
  | "personal"
  | "host-clients"
  | "guided"
  | "page-key";

interface VariantBProps {
  state: ConfigPrototypeState;
}

export function VariantB({ state }: VariantBProps) {
  const [category, setCategory] = useState<CategoryId>("secrets");
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const [editErr, setEditErr] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;
    const fields = FIELDS.filter((f) => {
      const hay = `${f.label} ${GROUP_LABELS[f.group]} ${f.path} ${state.draft[f.path] ?? ""}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
    const secrets = state.secrets.filter((s) =>
      `${s.name} ${s.purpose} {{secret:${s.name}}}`.toLowerCase().includes(normalizedQuery),
    );
    const clients = state.clients.filter((c) =>
      `${c.label} ${c.name} ${c.description}`.toLowerCase().includes(normalizedQuery),
    );
    return { fields, secrets, clients, total: fields.length + secrets.length + clients.length };
  }, [normalizedQuery, state.clients, state.draft, state.secrets]);

  const installedClientsCount = state.clients.filter((c) => c.installed).length;

  const isDirtyCategory = (groups: ConfigGroup[]) => groups.some((g) => state.dirtyGroups.has(g));

  const startEdit = (name: string, env: "collaudo" | "produzione" | null) => {
    setEditingKey(slotKey(name, env));
    setEditVal("");
    setEditErr(null);
  };

  const commitEdit = (name: string, env: "collaudo" | "produzione" | null) => {
    const err = state.setSecretValue(name, env, editVal);
    if (err) {
      setEditErr(err);
      return;
    }
    setEditingKey(null);
    setEditVal("");
    setEditErr(null);
  };

  const renderSlotCell = (secret: DeskSecretItem, slot: SecretSlot | undefined) => {
    if (!slot) return <span className={styles.naCell}>Non previsto</span>;
    const k = slotKey(secret.name, slot.environment);
    const isRev = Boolean(state.revealed[k]);
    const isEd = editingKey === k;

    return (
      <div className={styles.cellBox}>
        <div className={styles.cellStatus}>
          {slot.lastRejected ? (
            <span className={styles.bad} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <XCircle size={13} aria-hidden="true" />
              Rifiutato ({slot.lastRejected})
            </span>
          ) : slot.set ? (
            <span className={styles.ok} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 size={13} aria-hidden="true" />
              Impostato
            </span>
          ) : slot.missing ? (
            <span className={styles.warn} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <AlertTriangle size={13} aria-hidden="true" />
              Da impostare
            </span>
          ) : (
            <span className={styles.muted}>Non impostato</span>
          )}
        </div>

        {slot.set ? (
          <div className={styles.muted}>
            {slot.setAt} · uso: {slot.lastUsed ?? "mai"}
          </div>
        ) : null}

        <div className={styles.valLine}>
          {slot.set ? (
            <>
              <code className={styles.codeVal}>{isRev ? slot.value : "••••••••"}</code>
              <button
                type="button"
                className={`btn icon ${styles.tinyIcon}`}
                aria-label={isRev ? "Nascondi valore" : "Mostra valore"}
                onClick={() => state.toggleReveal(secret.name, slot.environment)}
              >
                {isRev ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
              </button>
            </>
          ) : null}

          <button
            type="button"
            className={`btn ${slot.missing || slot.lastRejected ? "primary" : ""} ${styles.tinyBtn}`}
            onClick={() => startEdit(secret.name, slot.environment)}
          >
            {slot.set ? "Cambia" : "Imposta"}
          </button>

          {slot.set ? (
            <button
              type="button"
              className={`btn icon ${styles.tinyIcon}`}
              aria-label={`Cancella ${secret.name}`}
              onClick={() => void state.deleteSecretValue(secret.name, slot.environment)}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {isEd ? (
          <div>
            <div className={styles.inlineEditor}>
              <input
                type="password"
                className={styles.inlineInput}
                placeholder="Nuovo valore"
                autoComplete="new-password"
                autoFocus
                value={editVal}
                onChange={(e) => {
                  setEditVal(e.target.value);
                  setEditErr(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit(secret.name, slot.environment);
                  if (e.key === "Escape") setEditingKey(null);
                }}
              />
              <button
                type="button"
                className={`btn primary ${styles.tinyBtn}`}
                onClick={() => commitEdit(secret.name, slot.environment)}
              >
                Salva
              </button>
              <button
                type="button"
                className={`btn quiet ${styles.tinyBtn}`}
                onClick={() => setEditingKey(null)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
            {editErr ? <div className={styles.bad} style={{ fontSize: 11.5, marginTop: 4 }}>{editErr}</div> : null}
          </div>
        ) : null}
      </div>
    );
  };

  const renderSecretsMatrix = (list: DeskSecretItem[]) => {
    const netList = list.filter((s) => s.network);
    const envList = list.filter((s) => !s.network);

    return (
      <>
        {netList.length > 0 ? (
          <div className={styles.netGrid}>
            {netList.map((s) => {
              const slot = s.values[0];
              const alert = Boolean(slot?.missing || slot?.lastRejected);
              return (
                <article key={s.name} className={`${styles.netTile} ${alert ? styles.netTileAlert : ""}`}>
                  <div className={styles.netHead}>
                    <code className={styles.monoName}>{s.name}</code>
                    <span className={styles.pill}>Segreto di rete</span>
                  </div>
                  <div className={styles.secPurpose}>{s.purpose}</div>
                  {renderSlotCell(s, slot)}
                </article>
              );
            })}
          </div>
        ) : null}

        {envList.length > 0 ? (
          <div className={styles.matrixWrap}>
            <table className={styles.matrixTable}>
              <thead>
                <tr>
                  <th style={{ width: "34%" }}>Segreto &amp; segnaposto</th>
                  <th style={{ width: "33%" }}>Collaudo</th>
                  <th style={{ width: "33%" }}>Produzione</th>
                </tr>
              </thead>
              <tbody>
                {envList.map((s) => {
                  const col = s.values.find((v) => v.environment === "collaudo");
                  const prod = s.values.find((v) => v.environment === "produzione");
                  const copied = state.copiedKey === s.name;
                  return (
                    <tr key={s.name}>
                      <td>
                        <div className={styles.secNameCell}>
                          <code className={styles.monoName}>{s.name}</code>
                          <span className={styles.secPurpose}>{s.purpose}</span>
                          <button
                            type="button"
                            className={styles.tokenBtn}
                            onClick={() => state.copyPlaceholder(s.name)}
                          >
                            {copied ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                            <span>{copied ? "Copiato" : `{{secret:${s.name}}}`}</span>
                          </button>
                        </div>
                      </td>
                      <td>{renderSlotCell(s, col)}</td>
                      <td>{renderSlotCell(s, prod)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </>
    );
  };

  const renderGroupCard = (group: ConfigGroup) => {
    const fields = FIELDS.filter((f) => f.group === group);
    return (
      <section key={group} className={styles.surfaceCard}>
        <div>
          <h3 className={styles.subTitle}>{GROUP_LABELS[group]}</h3>
          <p className={styles.paneSub}>{GROUP_DESCRIPTIONS[group]}</p>
        </div>
        <div className={styles.twoColFields}>
          {fields.map((f) => (
            <div key={f.path} className={f.kind !== "text" && f.kind !== "language" ? styles.fullWidth : ""}>
              <FieldControl
                field={f}
                value={state.draft[f.path] ?? ""}
                dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                error={state.fieldErrors[f.path]}
                onChange={(val) => state.updateDraft(f.path, val)}
                idPrefix="vb"
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  const selectCategory = (next: CategoryId) => {
    setQuery("");
    setCategory(next);
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.rail} aria-label="Indice configurazione">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Filtra campi o segreti…"
            aria-label="Filtra campi, segreti o client"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button
              type="button"
              className={styles.searchClear}
              aria-label="Pulisci ricerca"
              onClick={() => setQuery("")}
            >
              <X size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className={styles.railSection}>
          <div className={styles.railHeading}>Segreti e PC</div>
          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "secrets" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("secrets")}
          >
            <KeyRound size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Segreti del Desk</span>
            {state.secretAlerts.total > 0 ? (
              <span className={`${styles.railBadge} ${styles.railBadgeWarn}`}>{state.secretAlerts.total}</span>
            ) : (
              <span className={styles.railBadge}>{state.secrets.length}</span>
            )}
          </button>

          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "host-clients" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("host-clients")}
          >
            <Laptop size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Client sull&apos;host</span>
            <span className={styles.railBadge}>
              {state.hostHelperPresent ? `${installedClientsCount}/${state.clients.length}` : "off"}
            </span>
          </button>

          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "page-key" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("page-key")}
          >
            <ShieldAlert size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Chiave della pagina</span>
          </button>
        </div>

        <div className={styles.railSection}>
          <div className={styles.railHeading}>Configurazione condivisa</div>
          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "levels" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("levels")}
          >
            <Network size={15} aria-hidden="true" />
            <span className={styles.railLabel}>1° e 2° livello</span>
            {isDirtyCategory(["level1", "level2"]) ? <span className={styles.railDirty} /> : null}
          </button>

          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "environments" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("environments")}
          >
            <Globe size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Rete e ambienti</span>
            {isDirtyCategory(["corporate_network", "collaudo", "produzione"]) ? <span className={styles.railDirty} /> : null}
          </button>

          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "network-clients" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("network-clients")}
          >
            <Server size={15} aria-hidden="true" />
            <span className={styles.railLabel}>GitLab e cluster kube</span>
            {isDirtyCategory(["clients"]) ? <span className={styles.railDirty} /> : null}
          </button>
        </div>

        <div className={styles.railSection}>
          <div className={styles.railHeading}>Personale e avvio</div>
          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "personal" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("personal")}
          >
            <User size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Configurazione personale</span>
            {isDirtyCategory(["personal"]) ? <span className={styles.railDirty} /> : null}
          </button>

          <button
            type="button"
            className={`${styles.railItem} ${!normalizedQuery && category === "guided" ? styles.railItemActive : ""}`}
            onClick={() => selectCategory("guided")}
          >
            <Compass size={15} aria-hidden="true" />
            <span className={styles.railLabel}>Configurazione guidata</span>
            {state.setup.open ? <span className={`${styles.railBadge} ${styles.railBadgeWarn}`}>!</span> : null}
          </button>
        </div>

        <div className={styles.railFoot}>
          <button
            type="button"
            className={`btn ${styles.railFootBtn}`}
            title="Esporta solo configurazione condivisa (senza segreti)"
            onClick={state.exportShared}
          >
            <Download size={13} aria-hidden="true" />
            <span>Esporta</span>
          </button>
          <button
            type="button"
            className={`btn ${styles.railFootBtn}`}
            title="Importa configurazione condivisa JSON"
            onClick={() => setImpOpen(true)}
          >
            <Upload size={13} aria-hidden="true" />
            <span>Importa</span>
          </button>
        </div>
      </aside>

      <div className={styles.detail}>
        {state.dirtyPaths.length > 0 ? (
          <div className={styles.dirtyStrip} role="region" aria-label="Modifiche non salvate">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Save size={15} aria-hidden="true" />
              {state.dirtyPaths.length === 1
                ? "1 campo modificato"
                : `${state.dirtyPaths.length} campi modificati`}
            </span>
            <div className={styles.paneActions}>
              <button type="button" className="btn quiet" style={{ height: 30 }} onClick={() => state.discardDraft()}>
                Scarta
              </button>
              <button type="button" className="btn primary" style={{ height: 30 }} onClick={() => state.saveConfig()}>
                Salva modifiche
              </button>
            </div>
          </div>
        ) : null}

        {searchResults ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Risultati per “{query}”</h2>
                <p className={styles.paneSub}>
                  {searchResults.total} elementi trovati tra segreti, configurazione e client sull&apos;host.
                </p>
              </div>
              <button type="button" className="btn quiet" onClick={() => setQuery("")}>
                Torna alle categorie
              </button>
            </div>

            {searchResults.total === 0 ? (
              <div className={styles.emptySearch}>
                Nessun campo, segreto o client corrisponde a “{query}”.
              </div>
            ) : (
              <>
                {searchResults.secrets.length > 0 ? renderSecretsMatrix(searchResults.secrets) : null}

                {searchResults.fields.length > 0 ? (
                  <section className={styles.surfaceCard}>
                    <h3 className={styles.subTitle}>Campi di configurazione ({searchResults.fields.length})</h3>
                    {searchResults.fields.map((f) => (
                      <div key={f.path}>
                        <div className={styles.muted} style={{ marginBottom: 4 }}>
                          {f.part === "shared" ? "Configurazione condivisa" : "Configurazione personale"} ›{" "}
                          {GROUP_LABELS[f.group]}
                        </div>
                        <FieldControl
                          field={f}
                          value={state.draft[f.path] ?? ""}
                          dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                          error={state.fieldErrors[f.path]}
                          onChange={(val) => state.updateDraft(f.path, val)}
                          idPrefix="vbs"
                        />
                      </div>
                    ))}
                  </section>
                ) : null}

                {searchResults.clients.length > 0 ? (
                  <section className={styles.surfaceCard}>
                    <h3 className={styles.subTitle}>Client sull&apos;host ({searchResults.clients.length})</h3>
                    {searchResults.clients.map((c) => (
                      <div key={c.name} className={styles.clientItem} onClick={() => selectCategory("host-clients")}>
                        <div style={{ flex: 1 }}>
                          <strong>{c.label}</strong>{" "}
                          <span className={`${styles.pill} ${c.installed ? styles.pillOk : ""}`}>
                            {c.installed ? "Configurato" : "Non configurato"}
                          </span>
                          <div className={styles.secPurpose}>{c.description}</div>
                        </div>
                      </div>
                    ))}
                  </section>
                ) : null}
              </>
            )}
          </>
        ) : null}

        {!searchResults && category === "secrets" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Segreti del Desk</h2>
                <p className={styles.paneSub}>
                  Confronto rapido collaudo/produzione. L&apos;agente non li legge mai: usa i segnaposto{" "}
                  <code>{"{{secret:NOME}}"}</code>.
                </p>
              </div>
              <div className={styles.paneActions}>
                <button type="button" className="btn" onClick={() => setPmOpen(true)}>
                  <FileJson size={15} aria-hidden="true" />
                  <span>Importa da Postman…</span>
                </button>
                <button type="button" className="btn primary" onClick={() => setAddOpen(true)}>
                  <Plus size={15} aria-hidden="true" />
                  <span>Nuovo segreto</span>
                </button>
              </div>
            </div>
            {renderSecretsMatrix(state.secrets)}
          </>
        ) : null}

        {!searchResults && category === "levels" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>1° e 2° livello</h2>
                <p className={styles.paneSub}>
                  Parte della <strong>configurazione condivisa</strong> esportabile per i colleghi.
                </p>
              </div>
            </div>
            {renderGroupCard("level1")}
            {renderGroupCard("level2")}
          </>
        ) : null}

        {!searchResults && category === "environments" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Rete aziendale e ambienti</h2>
                <p className={styles.paneSub}>
                  PAC aziendale, host riconosciuti dalla guardia e Kibana di collaudo e produzione (condivisa).
                </p>
              </div>
            </div>
            {renderGroupCard("collaudo")}
            {renderGroupCard("produzione")}
            {renderGroupCard("corporate_network")}
          </>
        ) : null}

        {!searchResults && category === "network-clients" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>GitLab e cluster Kubernetes</h2>
                <p className={styles.paneSub}>
                  Parte condivisa letta da <strong>Client sull&apos;host</strong> quando configuri git e kube.
                </p>
              </div>
            </div>
            {renderGroupCard("clients")}
          </>
        ) : null}

        {!searchResults && category === "personal" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Configurazione personale</h2>
                <p className={styles.paneSub}>Solo su questo PC: non viene mai esportata né condivisa.</p>
              </div>
            </div>
            {renderGroupCard("personal")}
          </>
        ) : null}

        {!searchResults && category === "host-clients" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Client sull&apos;host</h2>
                <p className={styles.paneSub}>
                  Esegue <code>desk-clients.ps1</code> tramite <code>host-helper.ps1</code> su questo PC.
                </p>
              </div>
              <button
                type="button"
                className="btn quiet"
                disabled={state.clientBusy}
                onClick={state.refreshClients}
              >
                <RefreshCw size={14} className={state.clientBusy ? "spin" : ""} aria-hidden="true" />
                <span>Aggiorna</span>
              </button>
            </div>

            {!state.hostHelperPresent ? (
              <div className={styles.warnBox}>
                <AlertTriangle size={17} className={styles.warn} aria-hidden="true" />
                <span>{state.hostHelperMessage}</span>
              </div>
            ) : (
              <section className={styles.surfaceCard}>
                <div>
                  {state.clients.map((c) => (
                    <label key={c.name} className={styles.clientItem}>
                      <input
                        type="checkbox"
                        checked={Boolean(state.selectedClients[c.name])}
                        disabled={state.clientBusy}
                        onChange={() => state.toggleClient(c.name)}
                        style={{ marginTop: 3 }}
                      />
                      <span style={{ flex: 1 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong>{c.label}</strong>
                          <span className={`${styles.pill} ${c.installed ? styles.pillOk : ""}`}>
                            {c.installed ? "Configurato" : "Non configurato"}
                          </span>
                          {!c.canAdd ? <span className={`${styles.pill} ${styles.pillWarn}`}>Solo rimozione</span> : null}
                        </span>
                        <div className={styles.secPurpose} style={{ marginTop: 2 }}>
                          {c.description}
                        </div>
                      </span>
                    </label>
                  ))}
                </div>
                <div className={styles.paneActions}>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("add")}
                  >
                    Configura
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("remove")}
                  >
                    Rimuovi…
                  </button>
                </div>
                {state.clientError ? <div className={styles.bad}>{state.clientError}</div> : null}
                {state.clientOutput ? <pre className={styles.outputPre}>{state.clientOutput}</pre> : null}
              </section>
            )}
          </>
        ) : null}

        {!searchResults && category === "guided" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Configurazione guidata</h2>
                <p className={styles.paneSub}>
                  Percorso passo-passo con verifiche live sui due livelli, Kibana e client.
                </p>
              </div>
            </div>
            <section className={styles.surfaceCard}>
              <div>
                <strong>
                  {state.setup.completedAt
                    ? `Completata il ${state.setup.completedAt}`
                    : "Non ancora completata"}
                </strong>
                <p className={styles.paneSub}>
                  Rifarla ripropone i passi con i valori attuali senza scollegare i livelli già attivi.
                </p>
              </div>
              {state.setup.missing.length > 0 ? (
                <div className={styles.warnBox}>
                  <AlertTriangle size={16} className={styles.warn} aria-hidden="true" />
                  <span>Manca: {state.setup.missing.join(" · ")}</span>
                </div>
              ) : null}
              <div className={styles.paneActions}>
                {state.setup.open ? (
                  <button type="button" className="btn primary" onClick={() => state.openGuidedSetup("resume")}>
                    Riprendi
                  </button>
                ) : null}
                <button type="button" className="btn" onClick={() => state.openGuidedSetup("restart")}>
                  Rifai la configurazione guidata
                </button>
              </div>
            </section>
          </>
        ) : null}

        {!searchResults && category === "page-key" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Chiave della pagina</h2>
                <p className={styles.paneSub}>
                  Controlla l&apos;accesso dei browser locali a questa pagina e a segreti, configurazione e conferme.
                </p>
              </div>
            </div>
            <section className={styles.surfaceCard}>
              <p className={styles.paneSub} style={{ margin: 0 }}>
                Rigenerandola, ogni altro browser aperto perde l&apos;accesso e va riaperto da{" "}
                <strong>Apri TIM Desk</strong> nel menu Start o da una notifica. Questo browser resta sbloccato.
              </p>
              <div>
                <button type="button" className="btn danger" onClick={() => void state.regeneratePageKey()}>
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Rigenera chiave della pagina</span>
                </button>
              </div>
              {state.pageKeyRegeneratedAt ? (
                <div className={styles.ok} style={{ fontSize: 13, fontWeight: 600 }}>
                  Chiave rigenerata ({state.pageKeyRegeneratedAt}): gli altri browser hanno perso l&apos;accesso.
                </div>
              ) : null}
            </section>
          </>
        ) : null}
      </div>

      <AddSecretDialog open={addOpen} onOpenChange={setAddOpen} state={state} />
      <PostmanImportDialog open={pmOpen} onOpenChange={setPmOpen} state={state} />
      <SharedImportDialog open={impOpen} onOpenChange={setImpOpen} state={state} />
    </div>
  );
}
