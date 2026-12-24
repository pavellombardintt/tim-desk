import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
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
  MoreHorizontal,
  Network,
  Pencil,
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
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { useDesk } from "../../web/src/state/DeskContext";
import { FIELDS, GROUP_DESCRIPTIONS, GROUP_LABELS } from "./data";
import { AddSecretDialog, PostmanImportDialog, SharedExportDialog, SharedImportDialog } from "./SharedDialogs";
import { StructuredField } from "./StructuredField";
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

const CATEGORY_ORDER: readonly CategoryId[] = [
  "secrets",
  "host-clients",
  "page-key",
  "levels",
  "environments",
  "network-clients",
  "personal",
  "guided",
];

interface EditTarget {
  secret: DeskSecretItem;
  slot: SecretSlot;
}

interface VariantBProps {
  state: ConfigPrototypeState;
}

export function VariantB({ state }: VariantBProps) {
  const { showToast } = useDesk();
  const [category, setCategory] = useState<CategoryId>("secrets");
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [dialogValue, setDialogValue] = useState("");
  const [dialogShowVal, setDialogShowVal] = useState(false);
  const [dialogErr, setDialogErr] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement | null>(null);
  const navRefs = useRef<Partial<Record<CategoryId, HTMLButtonElement | null>>>({});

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
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;
    const fields = FIELDS.filter((f) => {
      if (f.path === "personal.chat_model") return false;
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

  const selectCategory = (next: CategoryId) => {
    setQuery("");
    setCategory(next);
  };

  const onRailKeyDown = (current: CategoryId, e: KeyboardEvent<HTMLButtonElement>) => {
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

  const openSecretDialog = (secret: DeskSecretItem, slot: SecretSlot) => {
    setEditTarget({ secret, slot });
    setDialogValue("");
    setDialogShowVal(false);
    setDialogErr(null);
  };

  const saveSecretDialog = () => {
    if (!editTarget) return;
    const err = state.setSecretValue(editTarget.secret.name, editTarget.slot.environment, dialogValue);
    if (err) {
      setDialogErr(err);
      return;
    }
    setEditTarget(null);
  };

  const copyRawSecretValue = (secret: DeskSecretItem, slot: SecretSlot) => {
    if (!slot.value) return;
    void navigator.clipboard?.writeText(slot.value).catch(() => {});
    showToast(
      slot.environment
        ? `Valore di ${secret.name} (${slot.environment}) copiato`
        : `Valore di ${secret.name} copiato`,
    );
  };

  const renderSlotCell = (secret: DeskSecretItem, slot: SecretSlot | undefined, envLabel: string) => {
    if (!slot) {
      return (
        <div className={styles.slotWidget}>
          <span className={styles.mobileEnvTag}>{envLabel}</span>
          <span className={styles.naCell}>Non previsto per questo ambiente</span>
        </div>
      );
    }

    const k = slotKey(secret.name, slot.environment);
    const isRev = Boolean(state.revealed[k]);
    const scopeText = slot.environment ? `${secret.name} (${slot.environment})` : secret.name;

    if (!slot.set) {
      return (
        <div className={styles.slotWidget}>
          <span className={styles.mobileEnvTag}>{envLabel}</span>
          <div className={`${styles.emptySlotBox} ${slot.missing ? styles.emptySlotBoxMissing : ""}`}>
            <div>
              {slot.missing ? (
                <span className={`${styles.statusBadge} ${styles.warn}`}>
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>Da impostare</span>
                </span>
              ) : (
                <span className={styles.muted}>Non impostato</span>
              )}
            </div>
            <button
              type="button"
              className={`btn ${slot.missing ? "primary" : ""}`}
              style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
              aria-label={`Imposta ${scopeText}`}
              onClick={() => openSecretDialog(secret, slot)}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Imposta</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={styles.slotWidget}>
        <span className={styles.mobileEnvTag}>{envLabel}</span>

        <div className={styles.slotMetaRow}>
          {slot.lastRejected ? (
            <span className={`${styles.statusBadge} ${styles.bad}`}>
              <XCircle size={14} aria-hidden="true" />
              <span>Rifiutato ({slot.lastRejected})</span>
            </span>
          ) : (
            <span className={`${styles.statusBadge} ${styles.ok}`}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Impostato</span>
            </span>
          )}
          <span className={styles.muted}>
            {slot.setAt} · uso: {slot.lastUsed ?? "mai"}
          </span>
        </div>

        <div className={styles.secretControlBar}>
          <div className={`${styles.secretFieldBox} ${isRev ? styles.secretFieldBoxRevealed : ""}`}>
            <span className={`${styles.secretValueText} ${isRev ? "" : styles.secretValueMasked}`}>
              {isRev ? slot.value : "••••••••••••••"}
            </span>
            <button
              type="button"
              className={styles.insideIconBtn}
              aria-label={`${isRev ? "Nascondi" : "Mostra"} valore di ${scopeText}`}
              title={isRev ? "Nascondi valore" : "Mostra valore"}
              onClick={() => state.toggleReveal(secret.name, slot.environment)}
            >
              {isRev ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>
          </div>

          <button
            type="button"
            className={`btn ${slot.lastRejected ? "primary" : ""} ${styles.slotActionBtn}`}
            aria-label={`Modifica ${scopeText}`}
            onClick={() => openSecretDialog(secret, slot)}
          >
            <Pencil size={13} aria-hidden="true" />
            <span>Modifica</span>
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={styles.moreBtn}
                aria-label={`Altre azioni per ${scopeText}`}
                title="Altre azioni"
              >
                <MoreHorizontal size={15} aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.menuContent} align="end" sideOffset={6}>
                <DropdownMenu.Item className={styles.menuItem} onSelect={() => copyRawSecretValue(secret, slot)}>
                  <Copy size={14} aria-hidden="true" />
                  <span>Copia valore</span>
                </DropdownMenu.Item>
                <DropdownMenu.Item className={styles.menuItem} onSelect={() => openSecretDialog(secret, slot)}>
                  <Pencil size={14} aria-hidden="true" />
                  <span>Sostituisci valore…</span>
                </DropdownMenu.Item>
                <DropdownMenu.Separator className={styles.menuSep} />
                <DropdownMenu.Item
                  className={`${styles.menuItem} ${styles.menuItemDanger}`}
                  onSelect={() => void state.deleteSecretValue(secret.name, slot.environment)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Elimina valore…</span>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    );
  };

  const renderSecretsMatrix = (list: DeskSecretItem[]) => {
    const netList = list.filter((s) => s.network);
    const envList = list.filter((s) => !s.network);

    return (
      <>
        {netList.length > 0 ? (
          <>
            <h3 className={styles.sectionLabel}>
              <Lock size={13} aria-hidden="true" />
              <span>Segreti di rete</span>
            </h3>
            <div className={styles.netGrid}>
              {netList.map((s) => {
                const slot = s.values[0];
                const alert = Boolean(slot?.missing || slot?.lastRejected);
                return (
                  <article key={s.name} className={`${styles.netCard} ${alert ? styles.netCardAlert : ""}`}>
                    <div className={styles.netCardTop}>
                      <div>
                        <code className={styles.monoName}>{s.name}</code>
                        <div className={styles.secPurpose}>{s.purpose}</div>
                      </div>
                      <span className={styles.pill}>Segreto di rete</span>
                    </div>
                    {renderSlotCell(s, slot, "Rete")}
                  </article>
                );
              })}
            </div>
          </>
        ) : null}

        {envList.length > 0 ? (
          <>
            <div className={styles.sectionBar}>
              <h3 className={styles.sectionLabel}>
                <KeyRound size={13} aria-hidden="true" />
                <span>Segreti per ambiente ({envList.length})</span>
              </h3>
              {!searchResults ? (
                <div className={styles.sectionBarActions}>
                  <button
                    type="button"
                    className="btn"
                    style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
                    onClick={() => setPmOpen(true)}
                  >
                    <FileJson size={14} aria-hidden="true" />
                    <span>Importa da Postman…</span>
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
                    onClick={() => setAddOpen(true)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Nuovo segreto</span>
                  </button>
                </div>
              ) : null}
            </div>
            <div className={styles.matrixWrap}>
              <table className={styles.matrixTable}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "28%" }}>
                      Segreto e segnaposto
                    </th>
                    <th scope="col" style={{ width: "36%" }}>
                      Collaudo
                    </th>
                    <th scope="col" style={{ width: "36%" }}>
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
                          <div className={styles.secNameCell}>
                            <code className={styles.monoName}>{s.name}</code>
                            <span className={styles.secPurpose}>{s.purpose}</span>
                            <button
                              type="button"
                              className={styles.tokenBtn}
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

  const renderGroupCard = (group: ConfigGroup, spanFull = false) => {
    // personal.chat_model belongs to the Desk chat section (#36), not Configuration.
    const fields = FIELDS.filter((f) => f.group === group && f.path !== "personal.chat_model");
    return (
      <section key={group} className={`${styles.surfaceCard} ${spanFull ? styles.cardSpanFull : ""}`}>
        <div className={styles.cardHead}>
          <div>
            <h3 className={styles.subTitle}>{GROUP_LABELS[group]}</h3>
            <p className={styles.paneSub}>{GROUP_DESCRIPTIONS[group]}</p>
          </div>
        </div>
        <div className={styles.twoColFields}>
          {fields.map((f) => (
            <div
              key={f.path}
              className={
                f.kind !== "text" && f.kind !== "language"
                  ? styles.fullWidth
                  : f.path === "personal.browser"
                    ? styles.fullWidth
                    : ""
              }
            >
              <StructuredField
                field={f}
                value={state.draft[f.path] ?? ""}
                dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                error={state.fieldErrors[f.path]}
                hostHelperPresent={state.hostHelperPresent}
                onChange={(val) => state.updateDraft(f.path, val)}
                idPrefix="vb"
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.rail} aria-label="Indice e ricerca configurazione">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className={styles.searchInput}
            placeholder="Filtra campi o segreti…"
            aria-label="Filtra campi, segreti o client (scorciatoia barra)"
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
              aria-label="Pulisci ricerca"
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

        <nav aria-label="Categorie di configurazione" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className={styles.railSection}>
            <div className={styles.railHeading}>Segreti e PC</div>
            <button
              ref={(el) => {
                navRefs.current.secrets = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "secrets" ? "page" : undefined}
              onClick={() => selectCategory("secrets")}
              onKeyDown={(e) => onRailKeyDown("secrets", e)}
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
              ref={(el) => {
                navRefs.current["host-clients"] = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "host-clients" ? "page" : undefined}
              onClick={() => selectCategory("host-clients")}
              onKeyDown={(e) => onRailKeyDown("host-clients", e)}
            >
              <Laptop size={15} aria-hidden="true" />
              <span className={styles.railLabel}>Client sull&apos;host</span>
              <span className={styles.railBadge}>
                {state.hostHelperPresent ? `${installedClientsCount}/${state.clients.length}` : "off"}
              </span>
            </button>

            <button
              ref={(el) => {
                navRefs.current["page-key"] = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "page-key" ? "page" : undefined}
              onClick={() => selectCategory("page-key")}
              onKeyDown={(e) => onRailKeyDown("page-key", e)}
            >
              <ShieldAlert size={15} aria-hidden="true" />
              <span className={styles.railLabel}>Chiave della pagina</span>
            </button>
          </div>

          <div className={styles.railSection}>
            <div className={styles.railHeading}>Configurazione condivisa</div>
            <button
              ref={(el) => {
                navRefs.current.levels = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "levels" ? "page" : undefined}
              onClick={() => selectCategory("levels")}
              onKeyDown={(e) => onRailKeyDown("levels", e)}
            >
              <Network size={15} aria-hidden="true" />
              <span className={styles.railLabel}>1° e 2° livello</span>
              {isDirtyCategory(["level1", "level2"]) ? <span className={styles.railDirty} aria-label="Modificato" /> : null}
            </button>

            <button
              ref={(el) => {
                navRefs.current.environments = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "environments" ? "page" : undefined}
              onClick={() => selectCategory("environments")}
              onKeyDown={(e) => onRailKeyDown("environments", e)}
            >
              <Globe size={15} aria-hidden="true" />
              <span className={styles.railLabel}>Rete e ambienti</span>
              {isDirtyCategory(["corporate_network", "collaudo", "produzione"]) ? (
                <span className={styles.railDirty} aria-label="Modificato" />
              ) : null}
            </button>

            <button
              ref={(el) => {
                navRefs.current["network-clients"] = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "network-clients" ? "page" : undefined}
              onClick={() => selectCategory("network-clients")}
              onKeyDown={(e) => onRailKeyDown("network-clients", e)}
            >
              <Server size={15} aria-hidden="true" />
              <span className={styles.railLabel}>GitLab e cluster kube</span>
              {isDirtyCategory(["clients"]) ? <span className={styles.railDirty} aria-label="Modificato" /> : null}
            </button>
          </div>

          <div className={styles.railSection}>
            <div className={styles.railHeading}>Personale e avvio</div>
            <button
              ref={(el) => {
                navRefs.current.personal = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "personal" ? "page" : undefined}
              onClick={() => selectCategory("personal")}
              onKeyDown={(e) => onRailKeyDown("personal", e)}
            >
              <User size={15} aria-hidden="true" />
              <span className={styles.railLabel}>Configurazione personale</span>
              {isDirtyCategory(["personal"]) ? <span className={styles.railDirty} aria-label="Modificato" /> : null}
            </button>

            <button
              ref={(el) => {
                navRefs.current.guided = el;
              }}
              type="button"
              className={styles.railItem}
              aria-current={!normalizedQuery && category === "guided" ? "page" : undefined}
              onClick={() => selectCategory("guided")}
              onKeyDown={(e) => onRailKeyDown("guided", e)}
            >
              <Compass size={15} aria-hidden="true" />
              <span className={styles.railLabel}>Configurazione guidata</span>
              {state.setup.open ? <span className={`${styles.railBadge} ${styles.railBadgeWarn}`}>!</span> : null}
            </button>
          </div>
        </nav>

        <div className={styles.railFoot}>
          <div className={styles.railFootBtns}>
            <button
              type="button"
              className={`btn ${styles.railFootBtn}`}
              onClick={() => setExpOpen(true)}
            >
              <Download size={13} aria-hidden="true" />
              <span>Esporta</span>
            </button>
            <button
              type="button"
              className={`btn ${styles.railFootBtn}`}
              onClick={() => setImpOpen(true)}
            >
              <Upload size={13} aria-hidden="true" />
              <span>Importa</span>
            </button>
          </div>
        </div>
      </aside>

      <div className={styles.detail}>
        <div className="sr-only" role="status" aria-live="polite">
          {searchResults ? `${searchResults.total} risultati trovati per ${query}` : ""}
        </div>

        {!searchResults && state.setup.open ? (
          <div className={styles.alertStrip} role="status">
            <AlertTriangle size={17} style={{ color: "var(--warn)", flexShrink: 0 }} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <strong>Configurazione guidata da completare.</strong> Manca: {state.setup.missing.join(" · ")}.
            </div>
            <button
              type="button"
              className="btn primary"
              style={{ height: 32, fontSize: 12.5 }}
              onClick={() => state.openGuidedSetup("resume")}
            >
              Riprendi guidata
            </button>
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
                    <div className={styles.twoColFields}>
                      {searchResults.fields.map((f) => (
                        <div key={f.path} className={f.kind !== "text" && f.kind !== "language" ? styles.fullWidth : ""}>
                          <div className={styles.muted} style={{ marginBottom: 4 }}>
                            {f.part === "shared" ? "Configurazione condivisa" : "Configurazione personale"} ›{" "}
                            {GROUP_LABELS[f.group]}
                          </div>
                          <StructuredField
                            field={f}
                            value={state.draft[f.path] ?? ""}
                            dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                            error={state.fieldErrors[f.path]}
                            hostHelperPresent={state.hostHelperPresent}
                            onChange={(val) => state.updateDraft(f.path, val)}
                            idPrefix="vbs"
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                {searchResults.clients.length > 0 ? (
                  <section className={styles.surfaceCard}>
                    <h3 className={styles.subTitle}>Client sull&apos;host ({searchResults.clients.length})</h3>
                    <div className={styles.clientsGrid}>
                      {searchResults.clients.map((c) => (
                        <div key={c.name} className={styles.clientCard} onClick={() => selectCategory("host-clients")}>
                          <div style={{ flex: 1 }}>
                            <strong>{c.label}</strong>{" "}
                            <span className={`${styles.pill} ${c.installed ? styles.pillOk : ""}`}>
                              {c.installed ? "Configurato" : "Non configurato"}
                            </span>
                            <div className={styles.secPurpose}>{c.description}</div>
                          </div>
                        </div>
                      ))}
                    </div>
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
                  Password e chiavi salvate nel Desk. L&apos;agente non vede mai i valori: nelle richieste si usano i
                  segnaposto <code>{"{{secret:NOME}}"}</code>.
                </p>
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
                  Indirizzi, certificati e domini necessari per collegare la rete TIM.
                </p>
              </div>
            </div>
            <div className={styles.cardsGrid}>
              {renderGroupCard("level1")}
              {renderGroupCard("level2")}
            </div>
          </>
        ) : null}

        {!searchResults && category === "environments" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Rete aziendale e ambienti</h2>
                <p className={styles.paneSub}>
                  Indirizzi di collaudo e produzione, pagine Kibana e proxy aziendale.
                </p>
              </div>
            </div>
            <div className={styles.cardsGrid}>
              {renderGroupCard("collaudo")}
              {renderGroupCard("produzione")}
              {renderGroupCard("corporate_network", true)}
            </div>
          </>
        ) : null}

        {!searchResults && category === "network-clients" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>GitLab e cluster Kubernetes</h2>
                <p className={styles.paneSub}>
                  Indirizzo GitLab TIM e cluster Kubernetes utilizzati dai programmi configurati su questo PC.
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
                <p className={styles.paneSub}>Preferenze e percorsi validi solo su questo PC.</p>
              </div>
            </div>
            <div className={styles.cardsGrid}>
              <section className={styles.surfaceCard}>
                <div className={styles.cardHead}>
                  <div>
                    <h3 className={styles.subTitle}>Profilo e interfaccia</h3>
                    <p className={styles.paneSub}>Matricola, lingua, tema e browser predefinito per la pagina.</p>
                  </div>
                </div>
                <div className={styles.twoColFields}>
                  {(["personal.matricola", "personal.language", "personal.theme", "personal.browser"] as const).map(
                    (path) => {
                      const f = FIELDS.find((x) => x.path === path);
                      if (!f) return null;
                      const full = path === "personal.theme" || path === "personal.browser";
                      return (
                        <div key={f.path} className={full ? styles.fullWidth : ""}>
                          <StructuredField
                            field={f}
                            value={state.draft[f.path] ?? ""}
                            dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                            error={state.fieldErrors[f.path]}
                            hostHelperPresent={state.hostHelperPresent}
                            onChange={(val) => state.updateDraft(f.path, val)}
                            idPrefix="vb"
                          />
                        </div>
                      );
                    },
                  )}
                </div>
              </section>

              <section className={styles.surfaceCard}>
                <div className={styles.cardHead}>
                  <div>
                    <h3 className={styles.subTitle}>Cartelle locali</h3>
                    <p className={styles.paneSub}>Cartelle di questo PC lette da Chiamate e dalla chat.</p>
                  </div>
                </div>
                <div className={styles.twoColFields}>
                  {(["personal.postman_folders", "personal.chat_folders"] as const).map((path) => {
                    const f = FIELDS.find((x) => x.path === path);
                    if (!f) return null;
                    return (
                      <div key={f.path} className={styles.fullWidth}>
                        <StructuredField
                          field={f}
                          value={state.draft[f.path] ?? ""}
                          dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                          error={state.fieldErrors[f.path]}
                          hostHelperPresent={state.hostHelperPresent}
                          onChange={(val) => state.updateDraft(f.path, val)}
                          idPrefix="vb"
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        ) : null}

        {!searchResults && category === "host-clients" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>Client sull&apos;host</h2>
                <p className={styles.paneSub}>
                  Programmi e collegamenti configurabili automaticamente su questo PC per usare la rete TIM.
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
                <div className={styles.clientsGrid}>
                  {state.clients.map((c) => (
                    <label key={c.name} className={styles.clientCard}>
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
                        <div className={styles.secPurpose} style={{ marginTop: 4 }}>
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
                  Procedura guidata per impostare e verificare i collegamenti iniziali passo dopo passo.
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
                  Riavviandola vengono riproposti i passi con i valori attuali; i collegamenti già attivi restano
                  aperti.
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
                  Chiave di sicurezza che consente al browser di accedere a TIM Desk.
                </p>
              </div>
            </div>
            <section className={styles.surfaceCard}>
              <p className={styles.paneSub} style={{ margin: 0 }}>
                La rigenerazione revoca subito l&apos;accesso agli altri browser aperti, che andranno riaperti da{" "}
                <strong>Apri TIM Desk</strong> o da una notifica. Il browser attuale resta collegato.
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
            <div className={styles.paneActions}>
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

      {/* Dedicated spacious Secret Edit / Set Dialog */}
      <Dialog.Root
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={styles.dlgOverlay} />
          <Dialog.Content className={styles.dlgContent} aria-describedby="sec-edit-desc">
            {editTarget ? (
              <>
                <div className={styles.dlgHead}>
                  <div>
                    <Dialog.Title className={styles.dlgTitle}>
                      {editTarget.slot.set ? "Modifica" : "Imposta"}{" "}
                      <code className={styles.monoName}>{editTarget.secret.name}</code>
                    </Dialog.Title>
                    <p id="sec-edit-desc" className={styles.secPurpose}>
                      {editTarget.secret.purpose} ·{" "}
                      <strong>{editTarget.slot.environment ?? "segreto di rete"}</strong>
                    </p>
                  </div>
                  <Dialog.Close asChild>
                    <button type="button" className="btn icon" aria-label="Chiudi">
                      <X size={16} aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className={styles.dlgBody}>
                  {editTarget.slot.set ? (
                    <div className={styles.dlgMetaStrip}>
                      <span>Impostato: {editTarget.slot.setAt}</span>
                      <span>·</span>
                      <span>Ultimo uso: {editTarget.slot.lastUsed ?? "mai"}</span>
                      {editTarget.slot.lastRejected ? (
                        <>
                          <span>·</span>
                          <span className={styles.bad} style={{ fontWeight: 600 }}>
                            Rifiutato: {editTarget.slot.lastRejected}
                          </span>
                        </>
                      ) : null}
                    </div>
                  ) : null}

                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <label htmlFor="secret-dlg-input" style={{ fontSize: 13, fontWeight: 600 }}>
                      {editTarget.slot.set ? "Nuovo valore" : "Valore del segreto"}
                    </label>
                    <div className={styles.passwordWrap}>
                      <input
                        id="secret-dlg-input"
                        type={dialogShowVal ? "text" : "password"}
                        className={styles.passwordInput}
                        placeholder="Incolla o scrivi il valore…"
                        autoComplete="new-password"
                        autoFocus
                        value={dialogValue}
                        onChange={(e) => {
                          setDialogValue(e.target.value);
                          setDialogErr(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveSecretDialog();
                        }}
                      />
                      <button
                        type="button"
                        className={styles.passwordEye}
                        aria-label={dialogShowVal ? "Nascondi testo" : "Mostra testo"}
                        title={dialogShowVal ? "Nascondi testo" : "Mostra testo"}
                        onClick={() => setDialogShowVal((v) => !v)}
                      >
                        {dialogShowVal ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                      </button>
                    </div>
                    {dialogErr ? (
                      <div className={styles.bad} role="alert" style={{ fontSize: 12.5 }}>
                        {dialogErr}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className={styles.dlgFoot}>
                  <div>
                    {editTarget.slot.set ? (
                      <button
                        type="button"
                        className={`btn ${styles.dangerGhostBtn}`}
                        onClick={() => {
                          const target = editTarget;
                          setEditTarget(null);
                          void state.deleteSecretValue(target.secret.name, target.slot.environment);
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Elimina valore</span>
                      </button>
                    ) : null}
                  </div>
                  <div className={styles.paneActions}>
                    <Dialog.Close asChild>
                      <button type="button" className="btn">
                        Annulla
                      </button>
                    </Dialog.Close>
                    <button type="button" className="btn primary" onClick={saveSecretDialog}>
                      Salva valore
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AddSecretDialog open={addOpen} onOpenChange={setAddOpen} state={state} />
      <PostmanImportDialog open={pmOpen} onOpenChange={setPmOpen} state={state} />
      <SharedImportDialog open={impOpen} onOpenChange={setImpOpen} state={state} />
      <SharedExportDialog open={expOpen} onOpenChange={setExpOpen} onConfirmExport={state.exportShared} />
    </div>
  );
}
