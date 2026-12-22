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
  Lock,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { FIELDS, GROUP_DESCRIPTIONS, GROUP_LABELS } from "./data";
import { FieldControl } from "./FieldControl";
import { AddSecretDialog, PostmanImportDialog, SharedImportDialog } from "./SharedDialogs";
import type { ConfigGroup, DeskSecretItem, SecretSlot } from "./types";
import { slotKey, type ConfigPrototypeState } from "./useConfigPrototypeState";
import styles from "./VariantD.module.css";

type CategoryId = "secrets" | "levels" | "environments" | "personal" | "host-clients" | "maintenance";

const CATEGORY_ORDER: readonly CategoryId[] = [
  "secrets",
  "levels",
  "environments",
  "personal",
  "host-clients",
  "maintenance",
];

const QUICK_SEARCH_SUGGESTIONS = ["kibana", "matricola", "pin", "mailbot", "chrome"];

interface VariantDProps {
  state: ConfigPrototypeState;
}

export function VariantD({ state }: VariantDProps) {
  const [category, setCategory] = useState<CategoryId>("secrets");
  const [railOpen, setRailOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const [editErr, setEditErr] = useState<string | null>(null);
  const [highlightSecret, setHighlightSecret] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const navRefs = useRef<Partial<Record<CategoryId, HTMLButtonElement | null>>>({});

  // Press "/" outside editable fields to jump straight to search.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setRailOpen(true);
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;
    const fields = FIELDS.filter((f) =>
      `${f.label} ${GROUP_LABELS[f.group]} ${f.path} ${state.draft[f.path] ?? ""}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
    const secrets = state.secrets.filter((s) =>
      `${s.name} ${s.purpose} {{secret:${s.name}}}`.toLowerCase().includes(normalizedQuery),
    );
    const clients = state.clients.filter((c) =>
      `${c.label} ${c.name} ${c.description}`.toLowerCase().includes(normalizedQuery),
    );
    return { fields, secrets, clients, total: fields.length + secrets.length + clients.length };
  }, [normalizedQuery, state.clients, state.draft, state.secrets]);

  const installedClientsCount = state.clients.filter((c) => c.installed).length;
  const firstAlertSecret = useMemo(
    () => state.secrets.find((s) => s.values.some((v) => v.lastRejected || v.missing)) ?? null,
    [state.secrets],
  );

  const isDirtyIn = (groups: ConfigGroup[]) => groups.some((g) => state.dirtyGroups.has(g));

  const selectCategory = (next: CategoryId) => {
    setQuery("");
    setCategory(next);
  };

  const onNavKeyDown = (current: CategoryId, e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = CATEGORY_ORDER.indexOf(current);
    let nextIdx: number | null = null;
    if (e.key === "ArrowDown") nextIdx = (idx + 1) % CATEGORY_ORDER.length;
    else if (e.key === "ArrowUp") nextIdx = (idx - 1 + CATEGORY_ORDER.length) % CATEGORY_ORDER.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = CATEGORY_ORDER.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const nextId = CATEGORY_ORDER[nextIdx]!;
    selectCategory(nextId);
    navRefs.current[nextId]?.focus();
  };

  const jumpToAlertSecret = () => {
    if (!firstAlertSecret) return;
    selectCategory("secrets");
    setHighlightSecret(firstAlertSecret.name);
    const slot = firstAlertSecret.values.find((v) => v.lastRejected || v.missing) ?? firstAlertSecret.values[0];
    if (slot) {
      setEditingKey(slotKey(firstAlertSecret.name, slot.environment));
      setEditVal("");
      setEditErr(null);
    }
    window.setTimeout(() => setHighlightSecret(null), 2600);
  };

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

  const renderSlotCell = (secret: DeskSecretItem, slot: SecretSlot | undefined, envLabel: string) => {
    if (!slot) {
      return (
        <div className={styles.slotCell}>
          <span className={styles.mobileEnvLabel}>{envLabel}</span>
          <span className={styles.naText}>Non previsto</span>
        </div>
      );
    }
    const k = slotKey(secret.name, slot.environment);
    const isRev = Boolean(state.revealed[k]);
    const isEd = editingKey === k;
    const scopeName = slot.environment ? `${secret.name} per ${slot.environment}` : secret.name;

    return (
      <div className={styles.slotCell}>
        <span className={styles.mobileEnvLabel}>{envLabel}</span>

        <div>
          {slot.lastRejected ? (
            <span className={`${styles.statusLine} ${styles.bad}`}>
              <XCircle size={14} aria-hidden="true" />
              <span>Rifiutato ({slot.lastRejected})</span>
            </span>
          ) : slot.set ? (
            <span className={`${styles.statusLine} ${styles.ok}`}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Impostato</span>
            </span>
          ) : slot.missing ? (
            <span className={`${styles.statusLine} ${styles.warn}`}>
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Da impostare</span>
            </span>
          ) : (
            <span className={styles.muted}>Non impostato</span>
          )}
        </div>

        {slot.set ? (
          <div className={styles.muted}>
            {slot.setAt} · ultimo uso: {slot.lastUsed ?? "mai"}
          </div>
        ) : null}

        <div className={styles.slotActionRow}>
          {slot.set ? (
            <>
              <code className={styles.valChip}>{isRev ? slot.value : "••••••••"}</code>
              <button
                type="button"
                className={`btn icon ${styles.btnIconSm}`}
                aria-label={`${isRev ? "Nascondi" : "Mostra"} valore di ${scopeName}`}
                title={isRev ? "Nascondi valore" : "Mostra valore"}
                onClick={() => state.toggleReveal(secret.name, slot.environment)}
              >
                {isRev ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              </button>
            </>
          ) : null}

          <button
            type="button"
            className={`btn ${slot.missing || slot.lastRejected ? "primary" : ""} ${styles.btnSm}`}
            aria-label={`${slot.set ? "Cambia" : "Imposta"} ${scopeName}`}
            onClick={() => startEdit(secret.name, slot.environment)}
          >
            {slot.set ? "Cambia" : "Imposta"}
          </button>

          {slot.set ? (
            <button
              type="button"
              className={`btn icon ${styles.btnIconSm}`}
              aria-label={`Cancella valore di ${scopeName}`}
              title="Cancella valore"
              onClick={() => void state.deleteSecretValue(secret.name, slot.environment)}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {isEd ? (
          <div>
            <div className={styles.inlineEdit}>
              <input
                type="password"
                className={styles.inlineInput}
                placeholder="Nuovo valore…"
                aria-label={`Nuovo valore per ${scopeName}`}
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
                className={`btn primary ${styles.btnSm}`}
                onClick={() => commitEdit(secret.name, slot.environment)}
              >
                Salva
              </button>
              <button
                type="button"
                className={`btn quiet ${styles.btnSm}`}
                aria-label="Annulla modifica"
                onClick={() => setEditingKey(null)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
            {editErr ? (
              <div className={styles.bad} role="alert" style={{ fontSize: 12, marginTop: 4 }}>
                {editErr}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  const renderSecretsView = (list: DeskSecretItem[]) => {
    const netList = list.filter((s) => s.network);
    const envList = list.filter((s) => !s.network);

    return (
      <>
        {netList.length > 0 ? (
          <>
            <h3 className={styles.sectionLabel}>
              <Lock size={13} aria-hidden="true" />
              <span>Segreti di rete (valore unico)</span>
            </h3>
            <div className={styles.netGrid}>
              {netList.map((s) => {
                const slot = s.values[0];
                const alert = Boolean(slot?.missing || slot?.lastRejected);
                const hl = highlightSecret === s.name;
                return (
                  <article
                    key={s.name}
                    className={`${styles.netTile} ${alert ? styles.tileAlert : ""} ${hl ? styles.tileHighlight : ""}`}
                  >
                    <div className={styles.netHead}>
                      <code className={styles.monoName}>{s.name}</code>
                      <span className={styles.pill}>Segreto di rete</span>
                    </div>
                    <div className={styles.secPurpose}>{s.purpose}</div>
                    {renderSlotCell(s, slot, "Rete")}
                  </article>
                );
              })}
            </div>
          </>
        ) : null}

        {envList.length > 0 ? (
          <>
            <h3 className={styles.sectionLabel}>
              <KeyRound size={13} aria-hidden="true" />
              <span>Segreti per ambiente ({envList.length})</span>
            </h3>
            <div className={styles.matrixCard}>
              <table className={styles.matrixTable}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "36%" }}>
                      Segreto e segnaposto
                    </th>
                    <th scope="col" style={{ width: "32%" }}>
                      Collaudo
                    </th>
                    <th scope="col" style={{ width: "32%" }}>
                      Produzione
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {envList.map((s) => {
                    const col = s.values.find((v) => v.environment === "collaudo");
                    const prod = s.values.find((v) => v.environment === "produzione");
                    const hasAlert = s.values.some((v) => v.lastRejected || v.missing);
                    const copied = state.copiedKey === s.name;
                    return (
                      <tr key={s.name} className={hasAlert ? styles.matrixRowAlert : undefined}>
                        <th scope="row">
                          <div className={styles.secNameBlock}>
                            <code className={styles.monoName}>{s.name}</code>
                            <span className={styles.secPurpose}>{s.purpose}</span>
                            <button
                              type="button"
                              className={styles.placeholderBtn}
                              aria-label={`Copia segnaposto {{secret:${s.name}}}`}
                              onClick={() => state.copyPlaceholder(s.name)}
                            >
                              {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                              <span>{copied ? "Copiato" : `{{secret:${s.name}}}`}</span>
                            </button>
                          </div>
                        </th>
                        <td>{renderSlotCell(s, col, "Collaudo")}</td>
                        <td>{renderSlotCell(s, prod, "Produzione")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </>
    );
  };

  const renderGroupCard = (group: ConfigGroup) => {
    const fields = FIELDS.filter((f) => f.group === group);
    return (
      <section key={group} className={styles.card}>
        <div className={styles.cardHead}>
          <div>
            <h3 className={styles.cardTitle}>{GROUP_LABELS[group]}</h3>
            <p className={styles.cardDesc}>{GROUP_DESCRIPTIONS[group]}</p>
          </div>
        </div>
        <div className={styles.twoCol}>
          {fields.map((f) => (
            <div key={f.path} className={f.kind !== "text" && f.kind !== "language" ? styles.spanAll : ""}>
              <FieldControl
                field={f}
                value={state.draft[f.path] ?? ""}
                dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                error={state.fieldErrors[f.path]}
                onChange={(val) => state.updateDraft(f.path, val)}
                idPrefix="vd"
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  const renderSharedBanner = () => (
    <div className={styles.shareBar}>
      <div className={styles.shareCopy}>
        <Share2 size={16} aria-hidden="true" style={{ color: "var(--accent-text)", flexShrink: 0 }} />
        <span>
          <strong>Configurazione condivisa:</strong> solo questi campi (Livelli, rete, ambienti e client) escono con{" "}
          <strong>Esporta</strong>, senza segreti e senza dati personali.
        </span>
      </div>
      <div className={styles.headActions}>
        <button type="button" className={`btn ${styles.btnSm}`} onClick={state.exportShared}>
          <Download size={14} aria-hidden="true" />
          <span>Esporta condivisa</span>
        </button>
        <button type="button" className={`btn ${styles.btnSm}`} onClick={() => setImpOpen(true)}>
          <Upload size={14} aria-hidden="true" />
          <span>Importa…</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className={`${styles.shell} ${railOpen ? "" : styles.shellRailHidden}`}>
      {railOpen ? (
        <aside className={styles.rail} aria-label="Indice e ricerca configurazione">
          <div className={styles.railTop}>
            <div className={styles.searchWrap}>
              <Search size={14} className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                className={styles.searchInput}
                placeholder="Cerca…"
                aria-label="Cerca in tutta la configurazione (scorciatoia barra)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) {
                    e.preventDefault();
                    setQuery("");
                  }
                }}
              />
              {query ? (
                <button
                  type="button"
                  className={styles.searchClear}
                  aria-label="Azzera ricerca"
                  onClick={() => setQuery("")}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : (
                <kbd className={styles.kbdHint} aria-hidden="true">
                  /
                </kbd>
              )}
            </div>

            <button
              type="button"
              className={`btn icon ${styles.railCollapseBtn}`}
              aria-label="Nascondi indice laterale"
              title="Nascondi indice"
              onClick={() => setRailOpen(false)}
            >
              <PanelLeftClose size={16} aria-hidden="true" />
            </button>
          </div>

          {!query ? (
            <div className={styles.quickHints} aria-label="Ricerche rapide">
              {QUICK_SEARCH_SUGGESTIONS.map((term) => (
                <button
                  key={term}
                  type="button"
                  className={styles.quickChip}
                  onClick={() => setQuery(term)}
                >
                  {term}
                </button>
              ))}
            </div>
          ) : null}

          <nav aria-label="Categorie di configurazione" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className={styles.navGroup}>
              <div className={styles.groupLabel}>
                <span>Segreti</span>
                <span className={styles.groupSub}>mai all&apos;agente</span>
              </div>
              <button
                ref={(el) => {
                  navRefs.current.secrets = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "secrets" ? "page" : undefined}
                onClick={() => selectCategory("secrets")}
                onKeyDown={(e) => onNavKeyDown("secrets", e)}
              >
                <KeyRound size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Segreti del Desk</span>
                {state.secretAlerts.total > 0 ? (
                  <span className={`${styles.navCount} ${styles.navCountWarn}`} aria-label={`${state.secretAlerts.total} da verificare`}>
                    {state.secretAlerts.total}
                  </span>
                ) : (
                  <span className={styles.navCount}>{state.secrets.length}</span>
                )}
              </button>
            </div>

            <div className={styles.navGroup}>
              <div className={styles.groupLabel}>
                <span>Condivisa</span>
                <span className={styles.groupSub}>esportabile</span>
              </div>
              <button
                ref={(el) => {
                  navRefs.current.levels = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "levels" ? "page" : undefined}
                onClick={() => selectCategory("levels")}
                onKeyDown={(e) => onNavKeyDown("levels", e)}
              >
                <Network size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Livelli e rete</span>
                {isDirtyIn(["level1", "level2", "corporate_network"]) ? (
                  <span className={styles.dirtyDot} aria-label="Modifiche non salvate" />
                ) : null}
              </button>

              <button
                ref={(el) => {
                  navRefs.current.environments = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "environments" ? "page" : undefined}
                onClick={() => selectCategory("environments")}
                onKeyDown={(e) => onNavKeyDown("environments", e)}
              >
                <Globe size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Ambienti e client</span>
                {isDirtyIn(["collaudo", "produzione", "clients"]) ? (
                  <span className={styles.dirtyDot} aria-label="Modifiche non salvate" />
                ) : null}
              </button>
            </div>

            <div className={styles.navGroup}>
              <div className={styles.groupLabel}>
                <span>Questo PC</span>
                <span className={styles.groupSub}>locale</span>
              </div>
              <button
                ref={(el) => {
                  navRefs.current.personal = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "personal" ? "page" : undefined}
                onClick={() => selectCategory("personal")}
                onKeyDown={(e) => onNavKeyDown("personal", e)}
              >
                <User size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Configurazione personale</span>
                {isDirtyIn(["personal"]) ? (
                  <span className={styles.dirtyDot} aria-label="Modifiche non salvate" />
                ) : null}
              </button>

              <button
                ref={(el) => {
                  navRefs.current["host-clients"] = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "host-clients" ? "page" : undefined}
                onClick={() => selectCategory("host-clients")}
                onKeyDown={(e) => onNavKeyDown("host-clients", e)}
              >
                <Laptop size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Client sull&apos;host</span>
                <span className={styles.navCount}>
                  {state.hostHelperPresent ? `${installedClientsCount}/${state.clients.length}` : "off"}
                </span>
              </button>

              <button
                ref={(el) => {
                  navRefs.current.maintenance = el;
                }}
                type="button"
                className={styles.navBtn}
                aria-current={!normalizedQuery && category === "maintenance" ? "page" : undefined}
                onClick={() => selectCategory("maintenance")}
                onKeyDown={(e) => onNavKeyDown("maintenance", e)}
              >
                <ShieldAlert size={15} aria-hidden="true" />
                <span className={styles.navLabel}>Guidata e chiave</span>
                {state.setup.open ? (
                  <span className={`${styles.navCount} ${styles.navCountWarn}`}>!</span>
                ) : null}
              </button>
            </div>
          </nav>
        </aside>
      ) : null}

      <div className={styles.pane}>
        {/* Accessible screen-reader announcement for search */}
        <div className="sr-only" role="status" aria-live="polite">
          {searchResults
            ? `${searchResults.total} risultati trovati per ${query}`
            : ""}
        </div>

        {!railOpen ? (
          <div className={styles.collapsedBar}>
            <button
              type="button"
              className={`btn ${styles.btnSm}`}
              onClick={() => setRailOpen(true)}
            >
              <PanelLeftOpen size={14} aria-hidden="true" />
              <span>Mostra indice</span>
            </button>
            <div className={styles.searchWrap} style={{ maxWidth: 320 }}>
              <Search size={14} className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                className={styles.searchInput}
                style={{ height: 30 }}
                placeholder="Cerca campo o segreto…"
                aria-label="Cerca in tutta la configurazione"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className={styles.searchClear}
                  aria-label="Azzera ricerca"
                  onClick={() => setQuery("")}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Actionable alert banner whenever Guided setup is open or secrets need attention */}
        {!searchResults && (state.setup.open || state.secretAlerts.total > 0) ? (
          <div className={styles.alertBanner} role="status">
            <AlertTriangle size={18} className={styles.alertIcon} aria-hidden="true" />
            <div className={styles.alertCopy}>
              {state.setup.open ? (
                <>
                  <strong>Configurazione guidata da completare.</strong> Manca:{" "}
                  {state.setup.missing.join(" · ")}.
                </>
              ) : (
                <>
                  <strong>Segreti da aggiornare:</strong>{" "}
                  {state.secretAlerts.rejectedCount > 0
                    ? `${state.secretAlerts.rejectedCount} rifiutati di recente`
                    : ""}
                  {state.secretAlerts.rejectedCount > 0 && state.secretAlerts.missingCount > 0 ? " · " : ""}
                  {state.secretAlerts.missingCount > 0 ? `${state.secretAlerts.missingCount} da impostare` : ""}.
                </>
              )}
            </div>
            {state.setup.open ? (
              <button
                type="button"
                className={`btn primary ${styles.btnSm}`}
                onClick={() => state.openGuidedSetup("resume")}
              >
                Riprendi guidata
              </button>
            ) : firstAlertSecret ? (
              <button
                type="button"
                className={`btn primary ${styles.btnSm}`}
                onClick={jumpToAlertSecret}
              >
                Aggiorna {firstAlertSecret.name}
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Global search view */}
        {searchResults ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Risultati per “{query}”</h2>
                  <span className={styles.scopePill}>{searchResults.total} trovati</span>
                </div>
                <p className={styles.paneSub}>
                  Puoi modificare direttamente i campi o i segreti trovati senza cambiare sezione.
                </p>
              </div>
              <button type="button" className="btn quiet" onClick={() => setQuery("")}>
                Torna alla categoria
              </button>
            </div>

            {searchResults.total === 0 ? (
              <div className={styles.emptySearch}>
                <div>Nessun campo, segreto o client corrisponde a “{query}”.</div>
                <button type="button" className="btn" onClick={() => setQuery("")}>
                  Azzera ricerca
                </button>
              </div>
            ) : (
              <>
                {searchResults.secrets.length > 0 ? renderSecretsView(searchResults.secrets) : null}

                {searchResults.fields.length > 0 ? (
                  <section className={styles.card}>
                    <div className={styles.cardHead}>
                      <h3 className={styles.cardTitle}>Campi di configurazione ({searchResults.fields.length})</h3>
                    </div>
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
                          idPrefix="vds"
                        />
                      </div>
                    ))}
                  </section>
                ) : null}

                {searchResults.clients.length > 0 ? (
                  <section className={styles.card}>
                    <div className={styles.cardHead}>
                      <h3 className={styles.cardTitle}>Client sull&apos;host ({searchResults.clients.length})</h3>
                      <button
                        type="button"
                        className={`btn ${styles.btnSm}`}
                        onClick={() => selectCategory("host-clients")}
                      >
                        Apri Client sull&apos;host
                      </button>
                    </div>
                    {searchResults.clients.map((c) => (
                      <div key={c.name} className={styles.clientRow} onClick={() => selectCategory("host-clients")}>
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

        {/* Category 1: Secrets */}
        {!searchResults && category === "secrets" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Segreti del Desk</h2>
                  <span className={`${styles.scopePill} ${styles.scopeSecret}`}>
                    <Lock size={12} aria-hidden="true" />
                    <span>Volume tim-desk-secrets · mai visibili all&apos;agente</span>
                  </span>
                </div>
                <p className={styles.paneSub}>
                  Confronta i valori di collaudo e produzione. L&apos;agente scrive{" "}
                  <code>{"{{secret:NOME}}"}</code> e il Desk sostituisce il valore in uscita.
                </p>
              </div>
              <div className={styles.headActions}>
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
            {renderSecretsView(state.secrets)}
          </>
        ) : null}

        {/* Category 2: Shared Levels & Corporate Network */}
        {!searchResults && category === "levels" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Livelli e rete aziendale</h2>
                  <span className={`${styles.scopePill} ${styles.scopeShared}`}>
                    <Share2 size={12} aria-hidden="true" />
                    <span>Configurazione condivisa · esportabile</span>
                  </span>
                </div>
                <p className={styles.paneSub}>
                  Gateway, domini, reti CIDR e PAC uguali per tutto il team.
                </p>
              </div>
            </div>
            {renderSharedBanner()}
            {renderGroupCard("level1")}
            {renderGroupCard("level2")}
            {renderGroupCard("corporate_network")}
          </>
        ) : null}

        {/* Category 3: Shared Environments & Network Clients */}
        {!searchResults && category === "environments" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Ambienti e client di rete</h2>
                  <span className={`${styles.scopePill} ${styles.scopeShared}`}>
                    <Share2 size={12} aria-hidden="true" />
                    <span>Configurazione condivisa · esportabile</span>
                  </span>
                </div>
                <p className={styles.paneSub}>
                  Host riconosciuti dalla guardia della corsia agente, Kibana, GitLab TIM e cluster Kubernetes.
                </p>
              </div>
            </div>
            {renderSharedBanner()}
            {renderGroupCard("collaudo")}
            {renderGroupCard("produzione")}
            {renderGroupCard("clients")}
          </>
        ) : null}

        {/* Category 4: Personal */}
        {!searchResults && category === "personal" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Configurazione personale</h2>
                  <span className={styles.scopePill}>Solo su questo PC · mai esportata</span>
                </div>
                <p className={styles.paneSub}>
                  La tua matricola, le cartelle locali di Postman e chat, il browser e la lingua della pagina.
                </p>
              </div>
            </div>
            {renderGroupCard("personal")}
          </>
        ) : null}

        {/* Category 5: Host Clients */}
        {!searchResults && category === "host-clients" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Client sull&apos;host</h2>
                  <span className={styles.scopePill}>Solo su questo PC</span>
                </div>
                <p className={styles.paneSub}>
                  Configura o rimuove i client su Windows tramite <code>host-helper.ps1</code> (<code>desk-clients.ps1</code>).
                </p>
              </div>
              <button
                type="button"
                className="btn quiet"
                disabled={state.clientBusy}
                onClick={state.refreshClients}
              >
                <RefreshCw size={14} className={state.clientBusy ? "spin" : ""} aria-hidden="true" />
                <span>Aggiorna stato</span>
              </button>
            </div>

            {!state.hostHelperPresent ? (
              <div className={styles.alertBanner} role="alert">
                <AlertTriangle size={17} className={styles.alertIcon} aria-hidden="true" />
                <div className={styles.alertCopy}>{state.hostHelperMessage}</div>
              </div>
            ) : (
              <section className={styles.card}>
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
                <div className={styles.headActions}>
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
                  {state.clientBusy ? <span className={styles.muted}>L&apos;host sta lavorando…</span> : null}
                </div>
                {state.clientError ? (
                  <div className={styles.bad} role="alert">
                    {state.clientError}
                  </div>
                ) : null}
                {state.clientOutput ? <pre className={styles.outputPre}>{state.clientOutput}</pre> : null}
              </section>
            )}
          </>
        ) : null}

        {/* Category 6: Guided Setup & Page Key */}
        {!searchResults && category === "maintenance" ? (
          <>
            <div className={styles.paneHead}>
              <div>
                <div className={styles.titleRow}>
                  <h2 className={styles.paneTitle}>Configurazione guidata e chiave della pagina</h2>
                  <span className={styles.scopePill}>Manutenzione e sicurezza</span>
                </div>
                <p className={styles.paneSub}>
                  Riprendi il percorso guidato con verifiche live oppure revoca l&apos;accesso agli altri browser aperti.
                </p>
              </div>
            </div>

            <section className={styles.card}>
              <div className={styles.cardHead}>
                <div>
                  <h3 className={styles.cardTitle}>
                    <Compass size={16} aria-hidden="true" />
                    <span>Configurazione guidata</span>
                  </h3>
                  <p className={styles.cardDesc}>
                    {state.setup.completedAt
                      ? `Completata il ${state.setup.completedAt}.`
                      : "Non ancora completata."}{" "}
                    Rifarla ripropone i passi con i valori attuali senza scollegare i livelli già attivi.
                  </p>
                </div>
                <div className={styles.headActions}>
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
              {state.setup.missing.length > 0 ? (
                <div className={styles.alertBanner}>
                  <AlertTriangle size={16} className={styles.alertIcon} aria-hidden="true" />
                  <div className={styles.alertCopy}>Manca: {state.setup.missing.join(" · ")}</div>
                </div>
              ) : null}
            </section>

            <section className={`${styles.card} ${styles.cardDanger}`}>
              <div className={styles.cardHead}>
                <div>
                  <h3 className={styles.cardTitle}>
                    <ShieldAlert size={16} aria-hidden="true" />
                    <span>Chiave della pagina</span>
                  </h3>
                  <p className={styles.cardDesc}>
                    Sblocca la pagina nei browser aperti da <strong>Apri TIM Desk</strong> o da una notifica. Rigenerarla
                    disconnette subito ogni altro browser aperto; questo resta dentro.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => void state.regeneratePageKey()}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Rigenera</span>
                </button>
              </div>
              {state.pageKeyRegeneratedAt ? (
                <div className={`${styles.statusLine} ${styles.ok}`}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>
                    Chiave rigenerata ({state.pageKeyRegeneratedAt}): gli altri browser hanno perso l&apos;accesso.
                  </span>
                </div>
              ) : null}
            </section>
          </>
        ) : null}

        {/* Sticky bottom Save bar */}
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
            <div className={styles.headActions}>
              <button type="button" className="btn quiet" onClick={() => state.discardDraft()}>
                Scarta
              </button>
              <button type="button" className="btn primary" onClick={() => state.saveConfig()}>
                Salva configurazione
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <AddSecretDialog open={addOpen} onOpenChange={setAddOpen} state={state} />
      <PostmanImportDialog open={pmOpen} onOpenChange={setPmOpen} state={state} />
      <SharedImportDialog open={impOpen} onOpenChange={setImpOpen} state={state} />
    </div>
  );
}
