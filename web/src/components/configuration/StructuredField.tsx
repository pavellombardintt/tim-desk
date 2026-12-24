import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Folder,
  FolderOpen,
  Globe,
  HelpCircle,
  Monitor,
  Moon,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Sun,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";

import type { Locale } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import { fieldLabel } from "./fields";
import type { ConfigFieldDef } from "./types";
import styles from "./StructuredField.module.css";

const DOMAIN_RE = /^\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const HOST_RE = /^(\.?[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*)(\/\S*)?$/;
const CIDR_RE = /^(\d{1,3}\.){3}\d{1,3}(\/(\d|[12]\d|3[0-2]))?$/;
const CLUSTER_PART_RE = /^[a-z0-9][a-z0-9-]*$/;
const CLUSTER_FULL_RE = /^[a-z0-9][a-z0-9-]*=[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
const HOSTNAME_SIMPLE_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;

function splitLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

function normalizeDomainToken(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  return cleaned.split(/[/:?#]/)[0] ?? "";
}

function validateCidr(raw: string, locale: Locale): string | null {
  if (!CIDR_RE.test(raw)) return tUi(locale, "cfgValInvalidCidr", { value: raw });
  const octets = raw.split("/")[0]?.split(".").map(Number) ?? [];
  if (octets.some((n) => n < 0 || n > 255)) return tUi(locale, "cfgValInvalidOctets", { value: raw });
  return null;
}

function validateSingleTextLive(
  field: ConfigFieldDef,
  raw: string,
  locale: Locale,
): { level: "ok" | "warn" | "error" | "idle"; msg?: string } {
  const v = raw.trim();
  if (!v) {
    if (field.mandatory) return { level: "warn", msg: tUi(locale, "cfgValMandatory") };
    return { level: "idle" };
  }
  if (
    field.path === "shared.level1.gateway" ||
    field.path === "shared.level2.server" ||
    field.path === "shared.clients.gitlab"
  ) {
    const bare = v.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (!HOSTNAME_SIMPLE_RE.test(bare)) {
      return { level: "error", msg: tUi(locale, "cfgValInvalidHostSimple") };
    }
    if (/^https?:\/\//i.test(v)) {
      return { level: "warn", msg: tUi(locale, "cfgValSuggestNoScheme", { bare }) };
    }
    return { level: "ok" };
  }
  if (field.path === "shared.pac_url") {
    if (!/^https?:\/\/\S+$/i.test(v)) {
      return { level: "error", msg: tUi(locale, "cfgValInvalidPac") };
    }
    return { level: "ok" };
  }
  if (field.path.endsWith(".kibana")) {
    const bare = v.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] ?? "";
    if (!HOSTNAME_SIMPLE_RE.test(bare)) {
      return { level: "error", msg: tUi(locale, "cfgValInvalidKibana") };
    }
    return { level: "ok" };
  }
  if (field.path === "personal.matricola") {
    if (/\s/.test(v)) return { level: "error", msg: tUi(locale, "cfgValMatricolaSpaces") };
    return { level: "ok" };
  }
  if (field.path === "shared.level1.group" || field.path === "shared.level1.user_domain") {
    if (/\s/.test(v)) return { level: "warn", msg: tUi(locale, "cfgValSpacesWarn") };
    return { level: "ok" };
  }
  return { level: "ok" };
}

function normalizeFolderKey(raw: string): string {
  return raw.trim().replace(/[\\/]+$/, "").toLowerCase();
}

interface StructuredFieldProps {
  field: ConfigFieldDef;
  value: string;
  dirty?: boolean;
  error?: string;
  hostHelperPresent?: boolean;
  hostHelperLoading?: boolean;
  onChange: (value: string) => void;
  onPickFolder?: () => Promise<string | null>;
  onPickFile?: () => Promise<string | null>;
  idPrefix?: string;
}

export function StructuredField({
  field,
  value,
  dirty,
  error,
  hostHelperPresent = true,
  hostHelperLoading = false,
  onChange,
  onPickFolder,
  onPickFile,
  idPrefix = "sf",
}: StructuredFieldProps) {
  const { locale } = useDesk();
  const [hintOpen, setHintOpen] = useState(false);
  const [draftInput, setDraftInput] = useState("");
  const [draftPath, setDraftPath] = useState("");
  const [clusterDlgOpen, setClusterDlgOpen] = useState(false);
  const [editingClusterIdx, setEditingClusterIdx] = useState<number | null>(null);
  const [gcloudPaste, setGcloudPaste] = useState("");
  const [clusterName, setClusterName] = useState("");
  const [clusterProject, setClusterProject] = useState("");
  const [clusterLocation, setClusterLocation] = useState("");
  const [clusterId, setClusterId] = useState("");
  const [clusterDlgErr, setClusterDlgErr] = useState<string | null>(null);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [browserMode, setBrowserMode] = useState<"default" | "custom">(() => (value.trim() ? "custom" : "default"));

  const inputId = `${idPrefix}-${field.path}`;
  const labelText = fieldLabel(locale, field.path);
  const hintText = field.hintKey ? tUi(locale, field.hintKey) : undefined;
  const items = splitLines(value);
  const isMissingMandatory = Boolean(field.mandatory && items.length === 0 && !value.trim());

  const removeIndex = (idx: number) => {
    const next = items.filter((_, i) => i !== idx);
    onChange(next.join("\n"));
    setLocalErr(null);
  };

  const renderHeader = () => (
    <div className={styles.labelRow}>
      <label htmlFor={inputId}>{labelText}</label>
      {field.mandatory ? (
        <span className={styles.reqBadge}>
          {isMissingMandatory ? tUi(locale, "cfgFieldMissing") : tUi(locale, "cfgFieldMandatory")}
        </span>
      ) : null}
      {dirty ? (
        <span
          className={styles.dirtyDot}
          title={tUi(locale, "cfgFieldDirty")}
          aria-label={tUi(locale, "cfgFieldDirty")}
        />
      ) : null}
      {hintText ? (
        <button
          type="button"
          className={styles.hintToggle}
          aria-expanded={hintOpen}
          onClick={() => setHintOpen((o) => !o)}
        >
          <HelpCircle size={13} aria-hidden="true" />
          <span>{hintOpen ? tUi(locale, "cfgFieldHideHint") : tUi(locale, "cfgFieldShowHint")}</span>
        </button>
      ) : null}
    </div>
  );

  const renderHintAndError = (liveWarning?: string) => (
    <>
      {hintOpen && hintText ? <div className={styles.hintBox}>{hintText}</div> : null}
      {localErr || error ? (
        <div className={styles.errorMsg} role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{localErr ?? error}</span>
        </div>
      ) : liveWarning ? (
        <div className={styles.warnMsg}>
          <AlertTriangle size={13} aria-hidden="true" />
          <span>{liveWarning}</span>
        </div>
      ) : null}
    </>
  );

  // 1. Language select
  if (field.kind === "language") {
    return (
      <div className={styles.field}>
        {renderHeader()}
        <select
          id={inputId}
          className={styles.select}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{tUi(locale, "cfgLangAuto")}</option>
          <option value="it">{tUi(locale, "languageItalian")}</option>
          <option value="en">{tUi(locale, "languageEnglish")}</option>
        </select>
        {renderHintAndError()}
      </div>
    );
  }

  // 1b. Theme 3-way segmented control (Sistema / Chiaro / Scuro)
  if (field.kind === "theme") {
    const themeOptions = [
      { value: "", label: tUi(locale, "cfgThemeSystem"), Icon: Monitor },
      { value: "light", label: tUi(locale, "cfgThemeLight"), Icon: Sun },
      { value: "dark", label: tUi(locale, "cfgThemeDark"), Icon: Moon },
    ] as const;

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div
          id={inputId}
          className={`${styles.segmented} ${styles.segmentedThree}`}
          role="radiogroup"
          aria-label={tUi(locale, "cfgThemeAria")}
        >
          {themeOptions.map(({ value: optVal, label, Icon }) => {
            const active = value === optVal;
            return (
              <button
                key={optVal || "system"}
                type="button"
                role="radio"
                aria-checked={active}
                className={`${styles.segBtn} ${active ? styles.segBtnActive : ""}`}
                onClick={() => onChange(optVal)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 2. Browser: Default vs Custom executable (via Windows file picker through the host helper)
  if (field.path === "personal.browser") {
    const isCustom = browserMode === "custom" || value.trim().length > 0;
    const handlePickExe = async () => {
      if (!onPickFile || picking) return;
      setPicking(true);
      try {
        const picked = await onPickFile();
        if (picked) {
          setBrowserMode("custom");
          onChange(picked);
        }
      } finally {
        setPicking(false);
      }
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={styles.subControl}>
          <div className={styles.segmented} role="radiogroup" aria-label={tUi(locale, "cfgBrowserAria")}>
            <button
              type="button"
              role="radio"
              aria-checked={!isCustom}
              className={`${styles.segBtn} ${!isCustom ? styles.segBtnActive : ""}`}
              onClick={() => {
                setBrowserMode("default");
                onChange("");
              }}
            >
              {tUi(locale, "cfgBrowserDefault")}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isCustom}
              className={`${styles.segBtn} ${isCustom ? styles.segBtnActive : ""}`}
              onClick={() => setBrowserMode("custom")}
            >
              {tUi(locale, "cfgBrowserCustom")}
            </button>
          </div>

          {isCustom ? (
            <>
              <div className={styles.browseRow}>
                <input
                  id={inputId}
                  type="text"
                  className={`${styles.input} ${styles.inputMono}`}
                  placeholder={tUi(locale, "cfgBrowserPlaceholder")}
                  value={value}
                  spellCheck={false}
                  onChange={(e) => onChange(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!hostHelperPresent || picking}
                  title={
                    hostHelperPresent
                      ? tUi(locale, "cfgBrowserBrowseTitle")
                      : tUi(locale, "cfgBrowserBrowseOfflineTitle")
                  }
                  onClick={() => void handlePickExe()}
                >
                  {picking ? (
                    <RefreshCw size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <FolderOpen size={14} aria-hidden="true" />
                  )}
                  <span>{picking ? tUi(locale, "cfgBrowsing") : tUi(locale, "cfgBrowserBrowseBtn")}</span>
                </button>
              </div>
              {!hostHelperPresent && !hostHelperLoading ? (
                <div className={styles.helperOffHint}>{tUi(locale, "cfgHelperOffBrowser")}</div>
              ) : null}
            </>
          ) : null}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 3. Domains & CIDR Networks -> add bar on top + clean aligned list rows (no pill cloud)
  if (field.kind === "domains" || field.kind === "networks") {
    const isNet = field.kind === "networks";
    const addTokens = () => {
      const tokens = draftInput
        .split(/[\s,;\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (tokens.length === 0) return;

      const existingKeys = new Set(
        items.map((x) => (isNet ? x.trim().toLowerCase() : normalizeDomainToken(x))),
      );
      const batchKeys = new Set<string>();
      const accepted: string[] = [];
      for (const raw of tokens) {
        if (isNet) {
          const err = validateCidr(raw, locale);
          if (err) {
            setLocalErr(err);
            return;
          }
          const key = raw.toLowerCase();
          if (existingKeys.has(key) || batchKeys.has(key)) {
            setLocalErr(tUi(locale, "cfgValDuplicate", { value: raw }));
            return;
          }
          batchKeys.add(key);
          accepted.push(raw);
        } else {
          const norm = normalizeDomainToken(raw);
          if (!DOMAIN_RE.test(norm)) {
            setLocalErr(tUi(locale, "cfgValInvalidDomain", { value: raw }));
            return;
          }
          if (existingKeys.has(norm) || batchKeys.has(norm)) {
            setLocalErr(tUi(locale, "cfgValDuplicate", { value: norm }));
            return;
          }
          batchKeys.add(norm);
          accepted.push(norm);
        }
      }
      onChange([...items, ...accepted].join("\n"));
      setDraftInput("");
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
          <div className={styles.addRow}>
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder={isNet ? tUi(locale, "cfgNetworksPlaceholder") : tUi(locale, "cfgDomainsPlaceholder")}
              value={draftInput}
              spellCheck={false}
              onChange={(e) => {
                setDraftInput(e.target.value);
                setLocalErr(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTokens();
                }
              }}
            />
            <button type="button" className={`btn ${styles.addBtn}`} onClick={addTokens}>
              <Plus size={13} aria-hidden="true" />
              <span>{tUi(locale, "cfgAddBtn")}</span>
            </button>
          </div>

          {items.length > 0 ? (
            <div className={styles.compactGrid}>
              {items.map((item, idx) => {
                const invalid = isNet
                  ? validateCidr(item, locale) !== null
                  : !DOMAIN_RE.test(normalizeDomainToken(item));
                return (
                  <div key={`${item}-${idx}`} className={`${styles.itemRow} ${invalid ? styles.itemRowInvalid : ""}`}>
                    {isNet ? (
                      <Network size={14} className={styles.itemIcon} aria-hidden="true" />
                    ) : (
                      <Globe size={14} className={styles.itemIcon} aria-hidden="true" />
                    )}
                    <div className={styles.itemMain}>
                      <span className={styles.monoText} title={item}>
                        {item}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.chipRemove}
                      aria-label={tUi(locale, "cfgRemoveItemAria", { item })}
                      onClick={() => removeIndex(idx)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyHint}>
              {isNet ? tUi(locale, "cfgNetworksEmpty") : tUi(locale, "cfgDomainsEmpty")}
            </div>
          )}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 5. Environment Guard Hosts (host pattern + optional path prefix) — add bar on top
  if (field.kind === "hosts") {
    const addHostRule = () => {
      const h = draftInput.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
      if (!h) return;
      const pRaw = draftPath.trim();
      const p = pRaw ? (pRaw.startsWith("/") ? pRaw : `/${pRaw}`) : "";
      const combined = `${h}${p}`;
      if (!HOST_RE.test(combined)) {
        setLocalErr(tUi(locale, "cfgValInvalidHostRule", { value: combined }));
        return;
      }
      if (items.some((existing) => existing.toLowerCase() === combined.toLowerCase())) {
        setLocalErr(tUi(locale, "cfgValDuplicate", { value: combined }));
        return;
      }
      onChange([...items, combined].join("\n"));
      setDraftInput("");
      setDraftPath("");
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
          <div className={styles.addRowTwo}>
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder={tUi(locale, "cfgHostsHostPlaceholder")}
              value={draftInput}
              spellCheck={false}
              onChange={(e) => {
                setDraftInput(e.target.value);
                setLocalErr(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addHostRule();
                }
              }}
            />
            <input
              type="text"
              className={styles.miniInput}
              placeholder={tUi(locale, "cfgHostsPathPlaceholder")}
              aria-label={tUi(locale, "cfgHostsPathAria")}
              value={draftPath}
              spellCheck={false}
              onChange={(e) => {
                setDraftPath(e.target.value);
                setLocalErr(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addHostRule();
                }
              }}
            />
            <button type="button" className={`btn ${styles.addBtn}`} onClick={addHostRule}>
              <Plus size={13} aria-hidden="true" />
              <span>{tUi(locale, "cfgAddBtn")}</span>
            </button>
          </div>

          {items.length > 0 ? (
            <div className={styles.itemList}>
              {items.map((rule, idx) => {
                const slash = rule.indexOf("/");
                const hostPart = slash === -1 ? rule : rule.slice(0, slash);
                const pathPart = slash === -1 ? "" : rule.slice(slash);
                const invalid = !HOST_RE.test(rule);
                return (
                  <div key={`${rule}-${idx}`} className={`${styles.itemRow} ${invalid ? styles.itemRowInvalid : ""}`}>
                    <Globe size={14} className={styles.itemIcon} aria-hidden="true" />
                    <div className={styles.itemMain}>
                      <span className={styles.monoText}>{hostPart}</span>
                      {pathPart ? <span className={styles.pathBadge}>{pathPart}</span> : null}
                    </div>
                    <button
                      type="button"
                      className={styles.chipRemove}
                      aria-label={tUi(locale, "cfgRemoveRuleAria", { rule })}
                      onClick={() => removeIndex(idx)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyHint}>{tUi(locale, "cfgHostsEmpty")}</div>
          )}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 6. Kubernetes clusters -> 4-column table + Add/Edit Radix Dialog with gcloud command paste parser
  if (field.kind === "clusters") {
    const parseClusterLine = (line: string) => {
      const m = line.match(/^([^=]+)=([^/]+)\/([^/]+)\/(.+)$/);
      if (!m) return null;
      return { name: m[1]!, project: m[2]!, location: m[3]!, cluster: m[4]! };
    };

    const openClusterModal = (idx: number | null) => {
      setEditingClusterIdx(idx);
      setGcloudPaste("");
      setClusterDlgErr(null);
      if (idx !== null) {
        const parsed = parseClusterLine(items[idx] ?? "");
        setClusterName(parsed?.name ?? "");
        setClusterProject(parsed?.project ?? "");
        setClusterLocation(parsed?.location ?? "");
        setClusterId(parsed?.cluster ?? "");
      } else {
        setClusterName("");
        setClusterProject("");
        setClusterLocation("");
        setClusterId("");
      }
      setClusterDlgOpen(true);
    };

    const applyGcloudCommand = (cmd: string) => {
      setGcloudPaste(cmd);
      setClusterDlgErr(null);
      const clMatch = cmd.match(/get-credentials\s+([a-z0-9][a-z0-9-]*)/i);
      const locMatch = cmd.match(/--(?:region|zone|location)(?:=|\s+)([a-z0-9][a-z0-9-]*)/i);
      const prjMatch = cmd.match(/--project(?:=|\s+)([a-z0-9][a-z0-9-]*)/i);
      if (clMatch?.[1]) setClusterId(clMatch[1].toLowerCase());
      if (locMatch?.[1]) setClusterLocation(locMatch[1].toLowerCase());
      if (prjMatch?.[1]) setClusterProject(prjMatch[1].toLowerCase());
      if (!clusterName && clMatch?.[1]) {
        if (/evo|coll/i.test(clMatch[1])) setClusterName("collaudo");
        else if (/prod|green/i.test(clMatch[1])) setClusterName("produzione");
      }
    };

    const saveClusterModal = () => {
      const n = clusterName.trim().toLowerCase();
      const prj = clusterProject.trim().toLowerCase();
      const loc = clusterLocation.trim().toLowerCase();
      const cl = clusterId.trim().toLowerCase();
      if (!n || !prj || !loc || !cl) {
        setClusterDlgErr(tUi(locale, "cfgClusterDlgErrAllFour"));
        return;
      }
      for (const [label, val] of [
        [tUi(locale, "cfgClusterDlgNameLabel"), n],
        [tUi(locale, "cfgClusterDlgProjectLabel"), prj],
        [tUi(locale, "cfgClustersColLocation"), loc],
        [tUi(locale, "cfgClustersColCluster"), cl],
      ] as const) {
        if (!CLUSTER_PART_RE.test(val)) {
          setClusterDlgErr(tUi(locale, "cfgClusterDlgErrPart", { label, value: val }));
          return;
        }
      }
      const encoded = `${n}=${prj}/${loc}/${cl}`;
      const others = items.filter((_, i) => i !== editingClusterIdx);
      if (others.some((line) => line.toLowerCase() === encoded.toLowerCase())) {
        setClusterDlgErr(tUi(locale, "cfgClusterDlgErrDup"));
        return;
      }
      if (others.some((line) => parseClusterLine(line)?.name.toLowerCase() === n)) {
        setClusterDlgErr(tUi(locale, "cfgClusterDlgErrDupName", { name: n }));
        return;
      }
      const next = [...items];
      if (editingClusterIdx !== null) {
        next[editingClusterIdx] = encoded;
      } else {
        next.push(encoded);
      }
      onChange(next.join("\n"));
      setClusterDlgOpen(false);
    };

    const placeholderName = locale === "it" ? "<nome>" : "<name>";

    return (
      <div className={styles.field}>
        {renderHeader()}

        <div className={`${styles.clusterTableWrap} ${error ? styles.structuredBoxInvalid : ""}`}>
          <div className={styles.clusterToolbar}>
            <span className={styles.emptyHint}>
              {tUi(locale, "cfgClustersFootBefore")}
              <strong>{tUi(locale, "cfgClustersFootStrong")}</strong>.
            </span>
            <button
              type="button"
              className={`btn primary ${styles.addBtn}`}
              onClick={() => openClusterModal(null)}
            >
              <Plus size={13} aria-hidden="true" />
              <span>{tUi(locale, "cfgClustersAddBtn")}</span>
            </button>
          </div>

          {items.length > 0 ? (
            <table className={styles.clusterTable}>
              <thead>
                <tr>
                  <th scope="col">{tUi(locale, "cfgClustersColCtx")}</th>
                  <th scope="col">{tUi(locale, "cfgClustersColProject")}</th>
                  <th scope="col">{tUi(locale, "cfgClustersColLocation")}</th>
                  <th scope="col">{tUi(locale, "cfgClustersColCluster")}</th>
                  <th scope="col" style={{ textAlign: "right" }}>
                    {tUi(locale, "cfgClustersColActions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((line, idx) => {
                  const parsed = parseClusterLine(line);
                  const invalid = !CLUSTER_FULL_RE.test(line);
                  return (
                    <tr key={`${line}-${idx}`}>
                      <td>
                        {parsed ? (
                          <span className={styles.ctxBadge}>tim-desk-{parsed.name}</span>
                        ) : (
                          <span className={`${styles.monoText} ${invalid ? styles.badColor : ""}`}>{line}</span>
                        )}
                      </td>
                      <td className={styles.monoText}>{parsed?.project ?? "—"}</td>
                      <td className={styles.monoText}>{parsed?.location ?? "—"}</td>
                      <td>
                        <strong className={styles.monoText}>{parsed?.cluster ?? "—"}</strong>
                      </td>
                      <td>
                        <div className={styles.clusterRowActions}>
                          <button
                            type="button"
                            className="btn icon"
                            style={{ width: 30, height: 30 }}
                            aria-label={tUi(locale, "cfgClustersEditAria", { name: parsed?.name ?? line })}
                            title={tUi(locale, "cfgClustersEditTitle")}
                            onClick={() => openClusterModal(idx)}
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn icon"
                            style={{ width: 30, height: 30 }}
                            aria-label={tUi(locale, "cfgClustersRemoveAria", { name: parsed?.name ?? line })}
                            title={tUi(locale, "cfgClustersRemoveTitle")}
                            onClick={() => removeIndex(idx)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className={styles.emptyHint} style={{ padding: "16px 14px" }}>
              {tUi(locale, "cfgClustersEmptyBefore")}
              <code>{`tim-desk-${placeholderName}`}</code>.
            </div>
          )}
        </div>

        <Dialog.Root open={clusterDlgOpen} onOpenChange={setClusterDlgOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className={styles.clusterDlgOverlay} />
            <Dialog.Content className={styles.clusterDlg} aria-describedby="gke-dlg-desc">
              <div className={styles.clusterDlgHead}>
                <Dialog.Title className={styles.clusterDlgTitle}>
                  <Server size={17} aria-hidden="true" />
                  <span>
                    {editingClusterIdx !== null
                      ? tUi(locale, "cfgClusterDlgEditTitle")
                      : tUi(locale, "cfgClusterDlgAddTitle")}
                  </span>
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </Dialog.Close>
              </div>

              <div className={styles.clusterDlgBody}>
                <p id="gke-dlg-desc" className={styles.emptyHint} style={{ margin: 0, padding: 0 }}>
                  {tUi(locale, "cfgClusterDlgDescBefore")}
                  <code>{`tim-desk-${placeholderName}`}</code>
                  {tUi(locale, "cfgClusterDlgDescAfter")}
                </p>

                <div className={styles.gcloudPasteBox}>
                  <label htmlFor="gke-paste-cmd" className={styles.gcloudPasteLabel}>
                    <Terminal size={13} aria-hidden="true" />
                    <span>{tUi(locale, "cfgClusterDlgPasteLabel")}</span>
                  </label>
                  <input
                    id="gke-paste-cmd"
                    type="text"
                    className={styles.miniInput}
                    placeholder={tUi(locale, "cfgClusterDlgPastePlaceholder")}
                    value={gcloudPaste}
                    spellCheck={false}
                    onChange={(e) => applyGcloudCommand(e.target.value)}
                  />
                </div>

                <div className={styles.clusterGrid2}>
                  <div className={styles.field}>
                    <label htmlFor="gke-name" className={styles.labelRow}>
                      {tUi(locale, "cfgClusterDlgNameLabel")}
                    </label>
                    <input
                      id="gke-name"
                      type="text"
                      className={`${styles.input} ${styles.inputMono}`}
                      placeholder="collaudo"
                      value={clusterName}
                      spellCheck={false}
                      onChange={(e) => {
                        setClusterName(e.target.value);
                        setClusterDlgErr(null);
                      }}
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="gke-project" className={styles.labelRow}>
                      {tUi(locale, "cfgClusterDlgProjectLabel")}
                    </label>
                    <input
                      id="gke-project"
                      type="text"
                      className={`${styles.input} ${styles.inputMono}`}
                      placeholder="tim-wf-evo"
                      value={clusterProject}
                      spellCheck={false}
                      onChange={(e) => {
                        setClusterProject(e.target.value);
                        setClusterDlgErr(null);
                      }}
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="gke-location" className={styles.labelRow}>
                      {tUi(locale, "cfgClusterDlgLocationLabel")}
                    </label>
                    <input
                      id="gke-location"
                      type="text"
                      className={`${styles.input} ${styles.inputMono}`}
                      placeholder="europe-west4"
                      value={clusterLocation}
                      spellCheck={false}
                      onChange={(e) => {
                        setClusterLocation(e.target.value);
                        setClusterDlgErr(null);
                      }}
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="gke-cluster" className={styles.labelRow}>
                      {tUi(locale, "cfgClusterDlgClusterLabel")}
                    </label>
                    <input
                      id="gke-cluster"
                      type="text"
                      className={`${styles.input} ${styles.inputMono}`}
                      placeholder="gke-wf-evo"
                      value={clusterId}
                      spellCheck={false}
                      onChange={(e) => {
                        setClusterId(e.target.value);
                        setClusterDlgErr(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveClusterModal();
                      }}
                    />
                  </div>
                </div>

                {clusterDlgErr ? (
                  <div className={styles.errorMsg} role="alert">
                    <AlertCircle size={14} aria-hidden="true" />
                    <span>{clusterDlgErr}</span>
                  </div>
                ) : null}
              </div>

              <div className={styles.clusterDlgFoot}>
                <div className={styles.previewPill}>
                  <span>{tUi(locale, "cfgClusterDlgPreview")}</span>
                  <span className={styles.ctxBadge}>
                    tim-desk-{clusterName.trim().toLowerCase() || placeholderName}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Dialog.Close asChild>
                    <button type="button" className="btn">
                      {tUi(locale, "cancel")}
                    </button>
                  </Dialog.Close>
                  <button type="button" className="btn primary" onClick={saveClusterModal}>
                    {editingClusterIdx !== null
                      ? tUi(locale, "cfgClusterDlgSave")
                      : tUi(locale, "cfgClustersAddBtn")}
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {renderHintAndError()}
      </div>
    );
  }

  // 7. Certificate pins & Local folders — add bar on top + duplicate check + spinner on Sfoglia…
  if (field.kind === "list") {
    const isPin = field.path === "shared.level2.pins";
    const isFolder = field.path === "personal.postman_folders" || field.path === "personal.chat_folders";
    const isDuplicateListValue = (candidate: string) =>
      isFolder
        ? items.some((existing) => normalizeFolderKey(existing) === normalizeFolderKey(candidate))
        : items.some((existing) => existing === candidate);

    const addListItem = () => {
      const v = draftInput.trim();
      if (!v) return;
      if (isPin && !/^pin-sha256:[A-Za-z0-9+/=_-]{8,}$/i.test(v)) {
        setLocalErr(tUi(locale, "cfgValInvalidPin"));
        return;
      }
      if (isDuplicateListValue(v)) {
        setLocalErr(tUi(locale, "cfgValDuplicate", { value: v }));
        return;
      }
      onChange([...items, v].join("\n"));
      setDraftInput("");
      setLocalErr(null);
    };

    const handlePickFolder = async () => {
      if (!onPickFolder || picking) return;
      setPicking(true);
      try {
        const picked = await onPickFolder();
        if (picked) {
          if (isDuplicateListValue(picked)) {
            setLocalErr(tUi(locale, "cfgValDuplicate", { value: picked }));
            return;
          }
          onChange([...items, picked].join("\n"));
          setLocalErr(null);
        }
      } finally {
        setPicking(false);
      }
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
          <div className={styles.addRow}>
            {isFolder ? (
              <button
                type="button"
                className={`btn primary ${styles.addBtn}`}
                disabled={!hostHelperPresent || picking}
                title={
                  hostHelperPresent
                    ? tUi(locale, "cfgBrowseFolderTitle")
                    : tUi(locale, "cfgBrowseFolderOfflineTitle")
                }
                onClick={() => void handlePickFolder()}
              >
                {picking ? (
                  <RefreshCw size={13} className="spin" aria-hidden="true" />
                ) : (
                  <FolderOpen size={13} aria-hidden="true" />
                )}
                <span>{picking ? tUi(locale, "cfgBrowsing") : tUi(locale, "cfgBrowseBtn")}</span>
              </button>
            ) : null}
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder={
                isPin
                  ? "pin-sha256:…"
                  : isFolder
                    ? tUi(locale, "cfgFolderPlaceholder")
                    : field.placeholder ?? tUi(locale, "cfgValuePlaceholder")
              }
              value={draftInput}
              spellCheck={false}
              onChange={(e) => {
                setDraftInput(e.target.value);
                setLocalErr(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addListItem();
                }
              }}
            />
            <button type="button" className={`btn ${styles.addBtn}`} onClick={addListItem}>
              <Plus size={13} aria-hidden="true" />
              <span>{tUi(locale, "cfgAddBtn")}</span>
            </button>
          </div>
          {isFolder && !hostHelperPresent && !hostHelperLoading ? (
            <div className={styles.helperOffHint}>{tUi(locale, "cfgHelperOffFolder")}</div>
          ) : null}

          {items.length > 0 ? (
            <div className={styles.itemList}>
              {items.map((item, idx) => (
                <div key={`${item}-${idx}`} className={styles.itemRow}>
                  {isPin ? (
                    <Shield size={14} className={styles.itemIcon} aria-hidden="true" />
                  ) : (
                    <Folder size={14} className={styles.itemIcon} aria-hidden="true" />
                  )}
                  <div className={styles.itemMain}>
                    <span className={styles.monoText} title={item}>
                      {item}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    aria-label={tUi(locale, "cfgRemoveItemAria", { item })}
                    onClick={() => removeIndex(idx)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.emptyHint}>
              {isPin ? tUi(locale, "cfgPinsEmpty") : tUi(locale, "cfgFoldersEmpty")}
            </div>
          )}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 8. Single-line text fields with live format validation feedback
  const live = validateSingleTextLive(field, value, locale);
  const effectiveError = error ?? (live.level === "error" ? live.msg : undefined);
  const effectiveWarn = !effectiveError && live.level === "warn" ? live.msg : undefined;

  return (
    <div className={styles.field}>
      {renderHeader()}
      <div className={styles.inputWrap}>
        <input
          id={inputId}
          type="text"
          className={`${styles.input} ${styles.inputMono} ${styles.inputWithState} ${
            effectiveError ? styles.inputInvalid : effectiveWarn ? styles.inputWarn : ""
          }`}
          value={value}
          placeholder={field.placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={effectiveError ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {effectiveError ? (
          <span className={`${styles.stateIcon} ${styles.badColor}`} title={effectiveError}>
            <AlertCircle size={15} aria-hidden="true" />
          </span>
        ) : effectiveWarn ? (
          <span className={`${styles.stateIcon} ${styles.warnColor}`} title={effectiveWarn}>
            <AlertTriangle size={15} aria-hidden="true" />
          </span>
        ) : live.level === "ok" ? (
          <span className={`${styles.stateIcon} ${styles.okColor}`} title={tUi(locale, "cfgValidFormatTitle")}>
            <CheckCircle2 size={15} aria-hidden="true" />
          </span>
        ) : null}
      </div>
      {renderHintAndError(effectiveWarn)}
    </div>
  );
}
