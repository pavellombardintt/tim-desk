import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Folder,
  FolderOpen,
  Globe,
  HelpCircle,
  Network,
  Plus,
  Server,
  Shield,
  X,
} from "lucide-react";
import { useState } from "react";

import type { ConfigFieldDef } from "./types";
import styles from "./StructuredField.module.css";

const DOMAIN_RE = /^\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const HOST_RE = /^(\.?[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*)(\/\S*)?$/;
const CIDR_RE = /^(\d{1,3}\.){3}\d{1,3}(\/(\d|[12]\d|3[0-2]))?$/;
const CLUSTER_PART_RE = /^[a-z0-9][a-z0-9-]*$/;
const CLUSTER_FULL_RE = /^[a-z0-9][a-z0-9-]*=[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
const HOSTNAME_SIMPLE_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;

const SAMPLE_PICKED_FOLDERS: Record<string, string[]> = {
  "personal.postman_folders": [
    "C:\\Users\\palombar\\Postman\\dcc-collections",
    "C:\\Users\\palombar\\Postman\\crm-evo",
    "C:\\Users\\palombar\\Postman\\shared-team",
  ],
  "personal.chat_folders": [
    "C:\\Users\\palombar\\Projects\\wf-bff-crm",
    "C:\\Users\\palombar\\Projects\\wf-gateway",
    "C:\\Users\\palombar\\Projects\\tim-desk",
  ],
};

const SAMPLE_PICKED_BROWSERS = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Mozilla Firefox\\firefox.exe",
];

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

function validateCidr(raw: string): string | null {
  if (!CIDR_RE.test(raw)) return `"${raw}" non è una rete CIDR valida (es. 10.81.0.0/16).`;
  const octets = raw.split("/")[0]?.split(".").map(Number) ?? [];
  if (octets.some((n) => n < 0 || n > 255)) return `"${raw}" ha ottetti IP fuori da 0–255.`;
  return null;
}

function validateSingleTextLive(field: ConfigFieldDef, raw: string): { level: "ok" | "warn" | "error" | "idle"; msg?: string } {
  const v = raw.trim();
  if (!v) {
    if (field.mandatory) return { level: "warn", msg: "Campo obbligatorio per collegare il Desk." };
    return { level: "idle" };
  }
  if (field.path === "shared.level1.gateway" || field.path === "shared.level2.server" || field.path === "shared.clients.gitlab") {
    const bare = v.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (!HOSTNAME_SIMPLE_RE.test(bare)) {
      return { level: "error", msg: "Inserisci un nome host valido senza spazi (es. vpn1.tim.it)." };
    }
    if (/^https?:\/\//i.test(v)) {
      return { level: "warn", msg: `Suggerito senza schema: ${bare}` };
    }
    return { level: "ok" };
  }
  if (field.path === "shared.pac_url") {
    if (!/^https?:\/\/\S+$/i.test(v)) {
      return { level: "error", msg: "L'URL del PAC deve iniziare con http:// o https://." };
    }
    return { level: "ok" };
  }
  if (field.path.endsWith(".kibana")) {
    const bare = v.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] ?? "";
    if (!HOSTNAME_SIMPLE_RE.test(bare)) {
      return { level: "error", msg: "Inserisci un host Kibana valido (es. kibana-evo.tim.it:5601)." };
    }
    return { level: "ok" };
  }
  if (field.path === "personal.matricola") {
    if (/\s/.test(v)) return { level: "error", msg: "La matricola non può contenere spazi." };
    return { level: "ok" };
  }
  if (field.path === "shared.level1.group" || field.path === "shared.level1.user_domain") {
    if (/\s/.test(v)) return { level: "warn", msg: "Contiene spazi: verifica che corrisponda a FortiClient." };
    return { level: "ok" };
  }
  return { level: "ok" };
}

interface StructuredFieldProps {
  field: ConfigFieldDef;
  value: string;
  dirty?: boolean;
  error?: string;
  hostHelperPresent?: boolean;
  onChange: (value: string) => void;
  idPrefix?: string;
}

export function StructuredField({
  field,
  value,
  dirty,
  error,
  hostHelperPresent = true,
  onChange,
  idPrefix = "sf",
}: StructuredFieldProps) {
  const [hintOpen, setHintOpen] = useState(false);
  const [draftInput, setDraftInput] = useState("");
  const [draftPath, setDraftPath] = useState("");
  const [clusterName, setClusterName] = useState("");
  const [clusterProject, setClusterProject] = useState("");
  const [clusterLocation, setClusterLocation] = useState("");
  const [clusterId, setClusterId] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [pickIndex, setPickIndex] = useState(0);
  const [browserMode, setBrowserMode] = useState<"default" | "custom">(() => (value.trim() ? "custom" : "default"));

  const inputId = `${idPrefix}-${field.path}`;
  const items = splitLines(value);
  const isMissingMandatory = Boolean(field.mandatory && items.length === 0 && !value.trim());

  const removeIndex = (idx: number) => {
    const next = items.filter((_, i) => i !== idx);
    onChange(next.join("\n"));
    setLocalErr(null);
  };

  const renderHeader = () => (
    <div className={styles.labelRow}>
      <label htmlFor={inputId}>{field.label}</label>
      {field.mandatory ? (
        <span className={styles.reqBadge}>{isMissingMandatory ? "Mancante" : "Obbligatorio"}</span>
      ) : null}
      {dirty ? <span className={styles.dirtyDot} title="Modificato" aria-label="Modificato" /> : null}
      {field.hint ? (
        <button
          type="button"
          className={styles.hintToggle}
          aria-expanded={hintOpen}
          onClick={() => setHintOpen((o) => !o)}
        >
          <HelpCircle size={13} aria-hidden="true" />
          <span>{hintOpen ? "Nascondi" : "Regole"}</span>
        </button>
      ) : null}
    </div>
  );

  const renderHintAndError = (liveWarning?: string) => (
    <>
      {hintOpen && field.hint ? <div className={styles.hintBox}>{field.hint}</div> : null}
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
          <option value="">Automatica (lingua del browser)</option>
          <option value="it">Italiano</option>
          <option value="en">English</option>
        </select>
        {renderHintAndError()}
      </div>
    );
  }

  // 2. Browser: Default vs Custom executable (via Windows file picker through host-helper.ps1)
  if (field.path === "personal.browser") {
    const isCustom = browserMode === "custom" || value.trim().length > 0;
    const simulatePickExe = () => {
      const next = SAMPLE_PICKED_BROWSERS[pickIndex % SAMPLE_PICKED_BROWSERS.length]!;
      setPickIndex((n) => n + 1);
      setBrowserMode("custom");
      onChange(next);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={styles.subControl}>
          <div className={styles.segmented} role="radiogroup" aria-label="Browser della pagina">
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
              Predefinito di Windows
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isCustom}
              className={`${styles.segBtn} ${isCustom ? styles.segBtnActive : ""}`}
              onClick={() => setBrowserMode("custom")}
            >
              Personalizzato (.exe)
            </button>
          </div>

          {isCustom ? (
            <>
              <div className={styles.browseRow}>
                <input
                  id={inputId}
                  type="text"
                  className={`${styles.input} ${styles.inputMono}`}
                  placeholder="Seleziona o incolla il percorso di un eseguibile (.exe)"
                  value={value}
                  spellCheck={false}
                  onChange={(e) => onChange(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!hostHelperPresent}
                  title={
                    hostHelperPresent
                      ? "Apre la finestra di Windows per scegliere il file .exe (via host-helper.ps1)"
                      : "Richiede l'aiutante sull'host attivo: puoi comunque scrivere il percorso a mano"
                  }
                  onClick={simulatePickExe}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Sfoglia .exe…</span>
                </button>
              </div>
              {!hostHelperPresent ? (
                <div className={styles.helperOffHint}>
                  Aiutante sull&apos;host offline: Sfoglia non disponibile, inserisci il percorso a mano.
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 3. Domains & CIDR Networks -> clean aligned list rows (no pill cloud)
  if (field.kind === "domains" || field.kind === "networks") {
    const isNet = field.kind === "networks";
    const addTokens = () => {
      const tokens = draftInput
        .split(/[\s,;\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (tokens.length === 0) return;

      const accepted: string[] = [];
      for (const raw of tokens) {
        if (isNet) {
          const err = validateCidr(raw);
          if (err) {
            setLocalErr(err);
            return;
          }
          accepted.push(raw);
        } else {
          const norm = normalizeDomainToken(raw);
          if (!DOMAIN_RE.test(norm)) {
            setLocalErr(`"${raw}" non è un dominio valido (es. gitlab.tim.it o .tim.it).`);
            return;
          }
          accepted.push(norm);
        }
      }
      const next = Array.from(new Set([...items, ...accepted]));
      onChange(next.join("\n"));
      setDraftInput("");
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
          {items.length > 0 ? (
            <div className={styles.compactGrid}>
              {items.map((item, idx) => {
                const invalid = isNet ? validateCidr(item) !== null : !DOMAIN_RE.test(normalizeDomainToken(item));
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
                      aria-label={`Rimuovi ${item}`}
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
              {isNet ? "Nessuna rete CIDR configurata." : "Nessun dominio configurato."}
            </div>
          )}

          <div className={styles.addRow}>
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder={isNet ? "Es. 10.81.0.0/16 (Invio per aggiungere)" : "Es. .tim.it o gitlab.tim.it (Invio)"}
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
              <span>Aggiungi</span>
            </button>
          </div>
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 5. Environment Guard Hosts (host pattern + optional path prefix)
  if (field.kind === "hosts") {
    const addHostRule = () => {
      const h = draftInput.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
      if (!h) return;
      const pRaw = draftPath.trim();
      const p = pRaw ? (pRaw.startsWith("/") ? pRaw : `/${pRaw}`) : "";
      const combined = `${h}${p}`;
      if (!HOST_RE.test(combined)) {
        setLocalErr(`"${combined}" non è valido: usa un nome, * in una parte (wf-*-evo.tim.it) o .dominio.`);
        return;
      }
      const next = Array.from(new Set([...items, combined]));
      onChange(next.join("\n"));
      setDraftInput("");
      setDraftPath("");
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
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
                      aria-label={`Rimuovi regola ${rule}`}
                      onClick={() => removeIndex(idx)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyHint}>Nessun host ammesso in questo ambiente.</div>
          )}

          <div className={styles.addRowTwo}>
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder="Host o pattern (es. wf-*-evo.tim.it)"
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
              placeholder="Percorso opz. (es. /cbe/wf/)"
              aria-label="Prefisso di percorso opzionale"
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
              <span>Aggiungi</span>
            </button>
          </div>
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 6. Kubernetes clusters -> 4-field structured builder (no need to memorize nome=progetto/location/cluster!)
  if (field.kind === "clusters") {
    const addCluster = () => {
      const n = clusterName.trim().toLowerCase();
      const prj = clusterProject.trim().toLowerCase();
      const loc = clusterLocation.trim().toLowerCase();
      const cl = clusterId.trim().toLowerCase();
      if (!n || !prj || !loc || !cl) {
        setLocalErr("Compila tutti e 4 i campi: nome, progetto, location e cluster.");
        return;
      }
      for (const [label, val] of [
        ["Nome", n],
        ["Progetto", prj],
        ["Location", loc],
        ["Cluster", cl],
      ] as const) {
        if (!CLUSTER_PART_RE.test(val)) {
          setLocalErr(`${label} "${val}": usa solo lettere minuscole, cifre e trattini.`);
          return;
        }
      }
      const encoded = `${n}=${prj}/${loc}/${cl}`;
      const next = Array.from(new Set([...items, encoded]));
      onChange(next.join("\n"));
      setClusterName("");
      setClusterProject("");
      setClusterLocation("");
      setClusterId("");
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
          {items.length > 0 ? (
            <div className={styles.itemList}>
              {items.map((line, idx) => {
                const match = line.match(/^([^=]+)=([^/]+)\/([^/]+)\/(.+)$/);
                const invalid = !CLUSTER_FULL_RE.test(line);
                return (
                  <div key={`${line}-${idx}`} className={`${styles.itemRow} ${invalid ? styles.itemRowInvalid : ""}`}>
                    <Server size={14} className={styles.itemIcon} aria-hidden="true" />
                    <div className={styles.itemMain}>
                      {match ? (
                        <>
                          <span className={styles.ctxBadge}>tim-desk-{match[1]}</span>
                          <span className={styles.clusterMeta}>
                            {match[2]} / {match[3]} / <strong>{match[4]}</strong>
                          </span>
                        </>
                      ) : (
                        <span className={styles.monoText}>{line}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={styles.chipRemove}
                      aria-label={`Rimuovi cluster ${line}`}
                      onClick={() => removeIndex(idx)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyHint}>Nessun cluster Kubernetes configurato.</div>
          )}

          <div className={styles.clusterBuilder}>
            <input
              id={inputId}
              type="text"
              className={styles.miniInput}
              placeholder="Nome (es. collaudo)"
              aria-label="Nome breve contesto"
              value={clusterName}
              spellCheck={false}
              onChange={(e) => {
                setClusterName(e.target.value);
                setLocalErr(null);
              }}
            />
            <input
              type="text"
              className={styles.miniInput}
              placeholder="Progetto GCP"
              aria-label="Progetto GCP"
              value={clusterProject}
              spellCheck={false}
              onChange={(e) => {
                setClusterProject(e.target.value);
                setLocalErr(null);
              }}
            />
            <input
              type="text"
              className={styles.miniInput}
              placeholder="Location (es. europe-west4)"
              aria-label="Location del cluster"
              value={clusterLocation}
              spellCheck={false}
              onChange={(e) => {
                setClusterLocation(e.target.value);
                setLocalErr(null);
              }}
            />
            <input
              type="text"
              className={styles.miniInput}
              placeholder="Nome cluster GKE"
              aria-label="Nome cluster GKE"
              value={clusterId}
              spellCheck={false}
              onChange={(e) => {
                setClusterId(e.target.value);
                setLocalErr(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCluster();
                }
              }}
            />
            <button type="button" className={`btn ${styles.addBtn}`} onClick={addCluster}>
              <Plus size={13} aria-hidden="true" />
              <span>Aggiungi</span>
            </button>
          </div>
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 7. Certificate pins & Local folders (folders have native Windows "Sfoglia…" via host-helper.ps1)
  if (field.kind === "list") {
    const isPin = field.path === "shared.level2.pins";
    const isFolder = field.path === "personal.postman_folders" || field.path === "personal.chat_folders";
    const addListItem = () => {
      const v = draftInput.trim();
      if (!v) return;
      if (isPin && !/^pin-sha256:[A-Za-z0-9+/=_-]{8,}$/i.test(v)) {
        setLocalErr("Il pin dovrebbe avere la forma pin-sha256:… (come mostrato da openconnect / configurazione guidata).");
        return;
      }
      const next = Array.from(new Set([...items, v]));
      onChange(next.join("\n"));
      setDraftInput("");
      setLocalErr(null);
    };

    const simulatePickFolder = () => {
      const pool = SAMPLE_PICKED_FOLDERS[field.path] ?? ["C:\\Users\\palombar\\NuovaCartella"];
      const picked = pool.find((p) => !items.includes(p)) ?? pool[pickIndex % pool.length]!;
      setPickIndex((n) => n + 1);
      const next = Array.from(new Set([...items, picked]));
      onChange(next.join("\n"));
      setLocalErr(null);
    };

    return (
      <div className={styles.field}>
        {renderHeader()}
        <div className={`${styles.structuredBox} ${localErr || error ? styles.structuredBoxInvalid : ""}`}>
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
                    aria-label={`Rimuovi ${item}`}
                    onClick={() => removeIndex(idx)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.emptyHint}>
              {isPin ? "Nessun pin salvato (obbligatorio per il 2° livello)." : "Nessuna cartella configurata."}
            </div>
          )}

          <div className={styles.addRow}>
            {isFolder ? (
              <button
                type="button"
                className={`btn primary ${styles.addBtn}`}
                disabled={!hostHelperPresent}
                title={
                  hostHelperPresent
                    ? "Apre la finestra di Windows per scegliere una cartella (via host-helper.ps1)"
                    : "Aiutante sull'host offline: inserisci il percorso a mano nel campo accanto"
                }
                onClick={simulatePickFolder}
              >
                <FolderOpen size={13} aria-hidden="true" />
                <span>Sfoglia…</span>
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
                    ? "Oppure incolla un percorso cartella e premi Invio"
                    : field.placeholder ?? "Valore…"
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
              <span>Aggiungi</span>
            </button>
          </div>
          {isFolder && !hostHelperPresent ? (
            <div className={styles.helperOffHint}>
              Aiutante sull&apos;host offline: Sfoglia non disponibile, incolla il percorso a mano.
            </div>
          ) : null}
        </div>
        {renderHintAndError()}
      </div>
    );
  }

  // 8. Single-line text fields with live format validation feedback
  const live = validateSingleTextLive(field, value);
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
          <span className={`${styles.stateIcon} ${styles.okColor}`} title="Formato valido">
            <CheckCircle2 size={15} aria-hidden="true" />
          </span>
        ) : null}
      </div>
      {renderHintAndError(effectiveWarn)}
    </div>
  );
}
