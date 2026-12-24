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

import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import { FIELDS, fieldLabel, groupDescription, groupLabel } from "./fields";
import { AddSecretDialog, PostmanImportDialog, SharedExportDialog, SharedImportDialog } from "./SharedDialogs";
import { StructuredField } from "./StructuredField";
import type { ConfigGroup, DeskSecretItem, SecretSlot } from "./types";
import { slotKey, type ConfigurationState } from "./useConfigurationState";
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
  state: ConfigurationState;
}

export function VariantB({ state }: VariantBProps) {
  const { locale } = useDesk();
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
  const [dialogBusy, setDialogBusy] = useState(false);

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
      const hay = `${fieldLabel(locale, f.path)} ${groupLabel(locale, f.group)} ${f.path} ${state.draft[f.path] ?? ""}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
    const secrets = state.secrets.filter((s) =>
      `${s.name} ${s.purpose} {{secret:${s.name}}}`.toLowerCase().includes(normalizedQuery),
    );
    const clients = state.clients.filter((c) =>
      `${c.label} ${c.name} ${c.description}`.toLowerCase().includes(normalizedQuery),
    );
    return { fields, secrets, clients, total: fields.length + secrets.length + clients.length };
  }, [locale, normalizedQuery, state.clients, state.draft, state.secrets]);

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
    setDialogBusy(false);
  };

  const saveSecretDialog = async () => {
    if (!editTarget || dialogBusy) return;
    setDialogBusy(true);
    try {
      const err = await state.setSecretValue(editTarget.secret.name, editTarget.slot.environment, dialogValue);
      if (err) {
        setDialogErr(err);
        return;
      }
      setEditTarget(null);
    } finally {
      setDialogBusy(false);
    }
  };

  const renderEnvDot = (env: "collaudo" | "produzione" | null | undefined) => {
    if (env === "collaudo") {
      return <span className={`${styles.envDot} ${styles.envDotCollaudo}`} aria-hidden="true" />;
    }
    if (env === "produzione") {
      return <span className={`${styles.envDot} ${styles.envDotProduzione}`} aria-hidden="true" />;
    }
    return null;
  };

  const renderSlotCell = (
    secret: DeskSecretItem,
    slot: SecretSlot | undefined,
    envLabel: string,
    columnEnv?: "collaudo" | "produzione",
  ) => {
    const mobileDot = renderEnvDot(columnEnv ?? slot?.environment);
    if (!slot) {
      return (
        <div className={styles.slotWidget}>
          <span className={styles.mobileEnvTag}>
            {mobileDot}
            <span>{envLabel}</span>
          </span>
          <span className={styles.naCell}>{tUi(locale, "cfgSecretNotExpected")}</span>
        </div>
      );
    }

    const k = slotKey(secret.name, slot.environment);
    const revealedVal = state.revealed[k];
    const isRev = revealedVal !== undefined;
    const scopeText = slot.environment ? `${secret.name} (${slot.environment})` : secret.name;

    if (!slot.set) {
      return (
        <div className={styles.slotWidget}>
          <span className={styles.mobileEnvTag}>
            {mobileDot}
            <span>{envLabel}</span>
          </span>
          <div className={`${styles.emptySlotBox} ${slot.missing ? styles.emptySlotBoxMissing : ""}`}>
            <div>
              {slot.missing ? (
                <span className={`${styles.statusBadge} ${styles.warn}`}>
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgSecretToSet")}</span>
                </span>
              ) : (
                <span className={styles.muted}>{tUi(locale, "cfgSecretNotSet")}</span>
              )}
            </div>
            <button
              type="button"
              className={`btn ${slot.missing ? "primary" : ""}`}
              style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
              aria-label={tUi(locale, "cfgSecretSetAria", { scope: scopeText })}
              onClick={() => openSecretDialog(secret, slot)}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgSecretSetBtn")}</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={styles.slotWidget}>
        <span className={styles.mobileEnvTag}>
          {mobileDot}
          <span>{envLabel}</span>
        </span>

        <div className={styles.slotMetaRow}>
          {slot.lastRejected ? (
            <span className={`${styles.statusBadge} ${styles.bad}`}>
              <XCircle size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgSecretRejected", { at: slot.lastRejected })}</span>
            </span>
          ) : (
            <span className={`${styles.statusBadge} ${styles.ok}`}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgSecretSetBadge")}</span>
            </span>
          )}
          <span className={styles.muted}>
            {tUi(locale, "cfgSecretUsageMeta", {
              setAt: slot.setAt ?? "—",
              lastUsed: slot.lastUsed ?? tUi(locale, "cfgSecretNeverUsed"),
            })}
          </span>
        </div>

        <div className={styles.secretControlBar}>
          <div className={`${styles.secretFieldBox} ${isRev ? styles.secretFieldBoxRevealed : ""}`}>
            <span className={`${styles.secretValueText} ${isRev ? "" : styles.secretValueMasked}`}>
              {isRev ? revealedVal : "••••••••••••••"}
            </span>
            <button
              type="button"
              className={styles.insideIconBtn}
              aria-label={
                isRev
                  ? tUi(locale, "cfgSecretHideAria", { scope: scopeText })
                  : tUi(locale, "cfgSecretShowAria", { scope: scopeText })
              }
              title={isRev ? tUi(locale, "cfgSecretHideTitle") : tUi(locale, "cfgSecretShowTitle")}
              onClick={() => void state.toggleReveal(secret.name, slot.environment)}
            >
              {isRev ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>
          </div>

          <button
            type="button"
            className={`btn ${slot.lastRejected ? "primary" : ""} ${styles.slotActionBtn}`}
            aria-label={tUi(locale, "cfgSecretEditAria", { scope: scopeText })}
            onClick={() => openSecretDialog(secret, slot)}
          >
            <Pencil size={13} aria-hidden="true" />
            <span>{tUi(locale, "cfgSecretEditBtn")}</span>
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={styles.moreBtn}
                aria-label={tUi(locale, "cfgSecretMoreAria", { scope: scopeText })}
                title={tUi(locale, "cfgSecretMoreTitle")}
              >
                <MoreHorizontal size={15} aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.menuContent} align="end" sideOffset={6}>
                <DropdownMenu.Item
                  className={styles.menuItem}
                  onSelect={() => void state.copySecretValue(secret.name, slot.environment)}
                >
                  <Copy size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgSecretCopyValue")}</span>
                </DropdownMenu.Item>
                <DropdownMenu.Item className={styles.menuItem} onSelect={() => openSecretDialog(secret, slot)}>
                  <Pencil size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgSecretReplaceValue")}</span>
                </DropdownMenu.Item>
                <DropdownMenu.Separator className={styles.menuSep} />
                <DropdownMenu.Item
                  className={`${styles.menuItem} ${styles.menuItemDanger}`}
                  onSelect={() => void state.deleteSecretValue(secret.name, slot.environment)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgSecretDeleteValueEllipsis")}</span>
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
              <span>{tUi(locale, "cfgSecretsNetworkHeading")}</span>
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
                      <span className={`${styles.pill} ${styles.pillAccent}`}>
                        {tUi(locale, "cfgSecretNetworkPill")}
                      </span>
                    </div>
                    {renderSlotCell(s, slot, tUi(locale, "cfgSecretNetworkEnvLabel"))}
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
                <span>{tUi(locale, "cfgSecretsEnvHeading", { count: envList.length })}</span>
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
                    <span>{tUi(locale, "cfgSecretsImportPostman")}</span>
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
                    onClick={() => setAddOpen(true)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>{tUi(locale, "cfgSecretsNew")}</span>
                  </button>
                </div>
              ) : null}
            </div>
            <div className={styles.matrixWrap}>
              <table className={styles.matrixTable}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.colName} style={{ width: "28%" }}>
                      {tUi(locale, "cfgSecretsColName")}
                    </th>
                    <th scope="col" className={styles.colCollaudo} style={{ width: "36%" }}>
                      <span className={styles.envColHead}>
                        <span className={`${styles.envDot} ${styles.envDotCollaudo}`} aria-hidden="true" />
                        <span>{tUi(locale, "cfgSecretsColCollaudo")}</span>
                      </span>
                    </th>
                    <th scope="col" className={styles.colProduzione} style={{ width: "36%" }}>
                      <span className={styles.envColHead}>
                        <span className={`${styles.envDot} ${styles.envDotProduzione}`} aria-hidden="true" />
                        <span>{tUi(locale, "cfgSecretsColProduzione")}</span>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {envList.map((s) => {
                    const col = s.values.find((v) => v.environment === "collaudo");
                    const prod = s.values.find((v) => v.environment === "produzione");
                    const hasAlert = s.values.some((v) => v.lastRejected || v.missing);
                    const copied = state.copiedKey === s.name;
                    const token = `{{secret:${s.name}}}`;
                    return (
                      <tr key={s.name} className={hasAlert ? styles.matrixRowAlert : undefined}>
                        <th scope="row">
                          <div className={styles.secNameCell}>
                            <code className={styles.monoName}>{s.name}</code>
                            <span className={styles.secPurpose}>{s.purpose}</span>
                            <button
                              type="button"
                              className={styles.tokenBtn}
                              aria-label={tUi(locale, "cfgSecretCopyPlaceholderAria", { token })}
                              onClick={() => state.copyPlaceholder(s.name)}
                            >
                              {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                              <span>{copied ? tUi(locale, "cfgSecretCopied") : token}</span>
                            </button>
                          </div>
                        </th>
                        <td>{renderSlotCell(s, col, tUi(locale, "cfgSecretsColCollaudo"), "collaudo")}</td>
                        <td>{renderSlotCell(s, prod, tUi(locale, "cfgSecretsColProduzione"), "produzione")}</td>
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
    const fields = FIELDS.filter((f) => f.group === group);
    const accentClass =
      group === "collaudo"
        ? styles.cardCollaudo
        : group === "produzione"
          ? styles.cardProduzione
          : "";
    return (
      <section key={group} className={`${styles.surfaceCard} ${accentClass} ${spanFull ? styles.cardSpanFull : ""}`}>
        <div className={styles.cardHead}>
          <div>
            <h3 className={styles.subTitle}>
              {group === "collaudo" || group === "produzione" ? renderEnvDot(group) : null}
              <span>{groupLabel(locale, group)}</span>
            </h3>
            <p className={styles.paneSub}>{groupDescription(locale, group)}</p>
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
                hostHelperLoading={!state.clientsLoaded}
                onChange={(val) => state.updateDraft(f.path, val)}
                onPickFolder={state.pickFolder}
                onPickFile={state.pickFile}
                idPrefix="vb"
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  const restartFieldLabels = state.restartNoticePaths.map((p) => fieldLabel(locale, p));
  const restartHasKube = state.restartNoticePaths.includes("shared.clients.kube_clusters");

  return (
    <div className={styles.layout}>
      <aside className={styles.rail} aria-label={tUi(locale, "cfgRailAria")}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className={styles.searchInput}
            placeholder={tUi(locale, "cfgSearchPlaceholder")}
            aria-label={tUi(locale, "cfgSearchAria")}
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
              aria-label={tUi(locale, "cfgSearchClear")}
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

        <nav aria-label={tUi(locale, "cfgRailNavAria")} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className={styles.railSection}>
            <div className={styles.railHeading}>{tUi(locale, "cfgRailSecSecretsPc")}</div>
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatSecrets")}</span>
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatHostClients")}</span>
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatPageKey")}</span>
            </button>
          </div>

          <div className={styles.railSection}>
            <div className={styles.railHeading}>{tUi(locale, "cfgRailSecShared")}</div>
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatLevels")}</span>
              {isDirtyCategory(["level1", "level2"]) ? (
                <span className={styles.railDirty} aria-label={tUi(locale, "cfgFieldDirty")} />
              ) : null}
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatEnvironments")}</span>
              {isDirtyCategory(["corporate_network", "collaudo", "produzione"]) ? (
                <span className={styles.railDirty} aria-label={tUi(locale, "cfgFieldDirty")} />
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatNetworkClients")}</span>
              {isDirtyCategory(["clients"]) ? (
                <span className={styles.railDirty} aria-label={tUi(locale, "cfgFieldDirty")} />
              ) : null}
            </button>
          </div>

          <div className={styles.railSection}>
            <div className={styles.railHeading}>{tUi(locale, "cfgRailSecPersonalStart")}</div>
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatPersonal")}</span>
              {isDirtyCategory(["personal"]) ? (
                <span className={styles.railDirty} aria-label={tUi(locale, "cfgFieldDirty")} />
              ) : null}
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
              <span className={styles.railLabel}>{tUi(locale, "cfgCatGuided")}</span>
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
              <span>{tUi(locale, "cfgExport")}</span>
            </button>
            <button
              type="button"
              className={`btn ${styles.railFootBtn}`}
              onClick={() => setImpOpen(true)}
            >
              <Upload size={13} aria-hidden="true" />
              <span>{tUi(locale, "cfgImport")}</span>
            </button>
          </div>
        </div>
      </aside>

      <div className={styles.detail}>
        <div className="sr-only" role="status" aria-live="polite">
          {searchResults ? tUi(locale, "cfgSearchLiveCount", { count: searchResults.total, query }) : ""}
        </div>

        {!searchResults && state.setup.open ? (
          <div className={styles.alertStrip} role="status">
            <AlertTriangle size={17} style={{ color: "var(--warn)", flexShrink: 0 }} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <strong>{tUi(locale, "cfgGuidedBannerLead")}</strong>{" "}
              {state.setup.missing.length > 0
                ? tUi(locale, "cfgGuidedBannerMissing", { items: state.setup.missing.join(" · ") })
                : null}
            </div>
            <button
              type="button"
              className="btn primary"
              style={{ height: 32, fontSize: 12.5 }}
              onClick={state.openGuidedSetup}
            >
              {tUi(locale, "cfgGuidedResumeBtn")}
            </button>
          </div>
        ) : null}

        {restartFieldLabels.length > 0 ? (
          <div className={styles.alertStrip} role="status" data-testid="restart-banner">
            <AlertTriangle size={17} style={{ color: "var(--warn)", flexShrink: 0 }} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <strong>{tUi(locale, "cfgRestartBannerTitle")}</strong>{" "}
              {tUi(locale, "cfgRestartBannerBody", { fields: restartFieldLabels.join(", ") })}
              {restartHasKube ? tUi(locale, "cfgRestartBannerKubeNote") : null}
            </div>
            <button
              type="button"
              className="btn icon"
              aria-label={tUi(locale, "cfgRestartBannerDismiss")}
              onClick={state.dismissRestartNotice}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {searchResults ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgSearchResultsTitle", { query })}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgSearchResultsSub", { count: searchResults.total })}</p>
              </div>
              <button type="button" className="btn quiet" onClick={() => setQuery("")}>
                {tUi(locale, "cfgSearchBack")}
              </button>
            </div>

            {searchResults.total === 0 ? (
              <div className={styles.emptySearch}>{tUi(locale, "cfgSearchEmpty", { query })}</div>
            ) : (
              <>
                {searchResults.secrets.length > 0 ? renderSecretsMatrix(searchResults.secrets) : null}

                {searchResults.fields.length > 0 ? (
                  <section className={styles.surfaceCard}>
                    <h3 className={styles.subTitle}>
                      {tUi(locale, "cfgSearchFieldsHeading", { count: searchResults.fields.length })}
                    </h3>
                    <div className={styles.twoColFields}>
                      {searchResults.fields.map((f) => (
                        <div key={f.path} className={f.kind !== "text" && f.kind !== "language" ? styles.fullWidth : ""}>
                          <div className={styles.muted} style={{ marginBottom: 4 }}>
                            {f.part === "shared" ? tUi(locale, "cfgScopeShared") : tUi(locale, "cfgScopePersonal")} ›{" "}
                            {groupLabel(locale, f.group)}
                          </div>
                          <StructuredField
                            field={f}
                            value={state.draft[f.path] ?? ""}
                            dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                            error={state.fieldErrors[f.path]}
                            hostHelperPresent={state.hostHelperPresent}
                            hostHelperLoading={!state.clientsLoaded}
                            onChange={(val) => state.updateDraft(f.path, val)}
                            onPickFolder={state.pickFolder}
                            onPickFile={state.pickFile}
                            idPrefix="vbs"
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                {searchResults.clients.length > 0 ? (
                  <section className={styles.surfaceCard}>
                    <h3 className={styles.subTitle}>
                      {tUi(locale, "cfgSearchClientsHeading", { count: searchResults.clients.length })}
                    </h3>
                    <div className={styles.clientsGrid}>
                      {searchResults.clients.map((c) => (
                        <div key={c.name} className={styles.clientCard} onClick={() => selectCategory("host-clients")}>
                          <div style={{ flex: 1 }}>
                            <strong>{c.label}</strong>{" "}
                            <span className={`${styles.pill} ${c.installed ? styles.pillOk : ""}`}>
                              {c.installed ? tUi(locale, "cfgClientsConfigured") : tUi(locale, "cfgClientsNotConfigured")}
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
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatSecrets")}</h2>
                <p className={styles.paneSub}>
                  {tUi(locale, "cfgPaneSecretsSubPrefix")}
                  <code>{tUi(locale, "cfgPaneSecretsPlaceholderToken")}</code>.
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
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatLevels")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgPaneLevelsSub")}</p>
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
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgPaneEnvsTitle")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgPaneEnvsSub")}</p>
              </div>
            </div>
            <div className={styles.cardsGrid}>
              {renderGroupCard("corporate_network", true)}
              {renderGroupCard("collaudo")}
              {renderGroupCard("produzione")}
            </div>
          </>
        ) : null}

        {!searchResults && category === "network-clients" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgPaneNetClientsTitle")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgPaneNetClientsSub")}</p>
              </div>
            </div>
            {renderGroupCard("clients")}
          </>
        ) : null}

        {!searchResults && category === "personal" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatPersonal")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgPanePersonalSub")}</p>
              </div>
            </div>
            <div className={styles.cardsGrid}>
              <section className={styles.surfaceCard}>
                <div className={styles.cardHead}>
                  <div>
                    <h3 className={styles.subTitle}>{tUi(locale, "cfgCardProfileTitle")}</h3>
                    <p className={styles.paneSub}>{tUi(locale, "cfgCardProfileSub")}</p>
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
                            hostHelperLoading={!state.clientsLoaded}
                            onChange={(val) => state.updateDraft(f.path, val)}
                            onPickFolder={state.pickFolder}
                            onPickFile={state.pickFile}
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
                    <h3 className={styles.subTitle}>{tUi(locale, "cfgCardFoldersTitle")}</h3>
                    <p className={styles.paneSub}>{tUi(locale, "cfgCardFoldersSub")}</p>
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
                          hostHelperLoading={!state.clientsLoaded}
                          onChange={(val) => state.updateDraft(f.path, val)}
                          onPickFolder={state.pickFolder}
                          onPickFile={state.pickFile}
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
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatHostClients")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgClientsPaneSub")}</p>
              </div>
              <button
                type="button"
                className="btn quiet"
                disabled={state.clientBusy}
                onClick={() => void state.refreshClients()}
              >
                <RefreshCw size={14} className={state.clientBusy ? "spin" : ""} aria-hidden="true" />
                <span>{tUi(locale, "cfgClientsRefresh")}</span>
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
                    <label
                      key={c.name}
                      className={`${styles.clientCard} ${c.installed ? styles.clientCardInstalled : ""}`}
                    >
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
                            {c.installed ? tUi(locale, "cfgClientsConfigured") : tUi(locale, "cfgClientsNotConfigured")}
                          </span>
                          {!c.canAdd ? (
                            <span className={`${styles.pill} ${styles.pillWarn}`}>
                              {tUi(locale, "cfgClientsRemoveOnly")}
                            </span>
                          ) : null}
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
                    {tUi(locale, "cfgClientsConfigureBtn")}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("remove")}
                  >
                    {tUi(locale, "cfgClientsRemoveBtn")}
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
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatGuided")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgGuidedPaneSub")}</p>
              </div>
            </div>
            <section className={styles.surfaceCard}>
              <div>
                <strong>
                  {state.setup.completedAt
                    ? tUi(locale, "cfgGuidedCompletedAt", { at: state.setup.completedAt })
                    : tUi(locale, "cfgGuidedNotCompleted")}
                </strong>
                <p className={styles.paneSub}>{tUi(locale, "cfgGuidedRestartNote")}</p>
              </div>
              {state.setup.missing.length > 0 ? (
                <div className={styles.warnBox}>
                  <AlertTriangle size={16} className={styles.warn} aria-hidden="true" />
                  <span>{tUi(locale, "cfgGuidedBannerMissing", { items: state.setup.missing.join(" · ") })}</span>
                </div>
              ) : null}
              <div className={styles.paneActions}>
                {state.setup.open ? (
                  <button type="button" className="btn primary" onClick={state.openGuidedSetup}>
                    {tUi(locale, "cfgGuidedResume")}
                  </button>
                ) : null}
                <button type="button" className="btn" onClick={state.openGuidedSetup}>
                  {tUi(locale, "cfgGuidedRestart")}
                </button>
              </div>
            </section>
          </>
        ) : null}

        {!searchResults && category === "page-key" ? (
          <>
            <div className={styles.paneHeader}>
              <div>
                <h2 className={styles.paneTitle}>{tUi(locale, "cfgCatPageKey")}</h2>
                <p className={styles.paneSub}>{tUi(locale, "cfgPageKeySub")}</p>
              </div>
            </div>
            <section className={styles.surfaceCard}>
              <p className={styles.paneSub} style={{ margin: 0 }}>
                {tUi(locale, "cfgPageKeyNoteBefore")}
                <strong>{tUi(locale, "cfgPageKeyNoteStrong")}</strong>
                {tUi(locale, "cfgPageKeyNoteAfter")}
              </p>
              <div>
                <button type="button" className="btn danger" onClick={() => void state.regeneratePageKey()}>
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>{tUi(locale, "cfgPageKeyBtn")}</span>
                </button>
              </div>
              {state.pageKeyRegeneratedAt ? (
                <div className={styles.ok} style={{ fontSize: 13, fontWeight: 600 }}>
                  {tUi(locale, "cfgPageKeyRegenerated", { at: state.pageKeyRegeneratedAt })}
                </div>
              ) : null}
            </section>
          </>
        ) : null}

        {state.dirtyPaths.length > 0 ? (
          <div className={styles.saveBar} role="region" aria-label={tUi(locale, "cfgSaveBarAria")}>
            <span className={styles.saveBarText}>
              <Save size={16} aria-hidden="true" />
              <span>
                {state.dirtyPaths.length === 1
                  ? tUi(locale, "cfgSaveBarOne")
                  : tUi(locale, "cfgSaveBarMany", { count: state.dirtyPaths.length })}
              </span>
            </span>
            <div className={styles.paneActions}>
              <button
                type="button"
                className="btn quiet"
                disabled={state.saving}
                onClick={() => state.discardDraft()}
              >
                {tUi(locale, "cfgSaveBarDiscard")}
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={state.saving}
                onClick={() => void state.saveConfig()}
              >
                {tUi(locale, "cfgSaveBarSave")}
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
                      {editTarget.slot.set
                        ? tUi(locale, "cfgSecretEditDlgEdit")
                        : tUi(locale, "cfgSecretEditDlgSet")}{" "}
                      <code className={styles.monoName}>{editTarget.secret.name}</code>
                    </Dialog.Title>
                    <p id="sec-edit-desc" className={styles.secPurpose}>
                      {editTarget.secret.purpose} ·{" "}
                      <strong>
                        {editTarget.slot.environment ?? tUi(locale, "cfgSecretEditDlgNetworkScope")}
                      </strong>
                    </p>
                  </div>
                  <Dialog.Close asChild>
                    <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className={styles.dlgBody}>
                  {editTarget.slot.set ? (
                    <div className={styles.dlgMetaStrip}>
                      <span>{tUi(locale, "cfgSecretEditDlgMetaSet", { at: editTarget.slot.setAt ?? "—" })}</span>
                      <span>·</span>
                      <span>
                        {tUi(locale, "cfgSecretEditDlgMetaUsed", {
                          at: editTarget.slot.lastUsed ?? tUi(locale, "cfgSecretNeverUsed"),
                        })}
                      </span>
                      {editTarget.slot.lastRejected ? (
                        <>
                          <span>·</span>
                          <span className={styles.bad} style={{ fontWeight: 600 }}>
                            {tUi(locale, "cfgSecretEditDlgMetaRejected", { at: editTarget.slot.lastRejected })}
                          </span>
                        </>
                      ) : null}
                    </div>
                  ) : null}

                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <label htmlFor="secret-dlg-input" style={{ fontSize: 13, fontWeight: 600 }}>
                      {editTarget.slot.set
                        ? tUi(locale, "cfgSecretEditDlgNewLabel")
                        : tUi(locale, "cfgSecretEditDlgValueLabel")}
                    </label>
                    <div className={styles.passwordWrap}>
                      <input
                        id="secret-dlg-input"
                        type={dialogShowVal ? "text" : "password"}
                        className={styles.passwordInput}
                        placeholder={tUi(locale, "cfgSecretEditDlgPlaceholder")}
                        autoComplete="new-password"
                        autoFocus
                        value={dialogValue}
                        onChange={(e) => {
                          setDialogValue(e.target.value);
                          setDialogErr(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveSecretDialog();
                        }}
                      />
                      <button
                        type="button"
                        className={styles.passwordEye}
                        aria-label={
                          dialogShowVal
                            ? tUi(locale, "cfgSecretEditDlgHideText")
                            : tUi(locale, "cfgSecretEditDlgShowText")
                        }
                        title={
                          dialogShowVal
                            ? tUi(locale, "cfgSecretEditDlgHideText")
                            : tUi(locale, "cfgSecretEditDlgShowText")
                        }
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
                        <span>{tUi(locale, "cfgSecretDeleteValue")}</span>
                      </button>
                    ) : null}
                  </div>
                  <div className={styles.paneActions}>
                    <Dialog.Close asChild>
                      <button type="button" className="btn">
                        {tUi(locale, "cancel")}
                      </button>
                    </Dialog.Close>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={dialogBusy}
                      onClick={() => void saveSecretDialog()}
                    >
                      {tUi(locale, "cfgSecretEditDlgSave")}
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
      <SharedExportDialog open={expOpen} onOpenChange={setExpOpen} onConfirmExport={() => void state.exportShared()} />
    </div>
  );
}
