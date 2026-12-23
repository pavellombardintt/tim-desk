import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  FileCode2,
  KeyRound,
  Maximize2,
  Search,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getRecordBodies, getRecordFields } from "./fakeData";
import { formatElapsedCompact, formatMsTime, highlightJson, prettyJson, statusTone } from "./jsonHighlight";
import styles from "./RecordInspector.module.css";
import shared from "./shared.module.css";
import type { TransactionRecordBodies, TransactionRow } from "./types";

interface RecordInspectorProps {
  row: TransactionRow;
  exchangeName: string;
  isFirstBad: boolean;
  onClose?: () => void;
  onExpand?: () => void;
  onNotify: (msg: string) => void;
  compact?: boolean;
}

type BodySubTab = "body_res" | "body_req" | "headers_res" | "headers_req";

const PRIMARY_KEYS = new Set([
  "@timestamp",
  "Evento.log_type",
  "Evento.apiProxyName",
  "Evento.service_operation",
  "Evento.external_service",
  "Evento.external_operation",
  "Evento.external_attempt",
  "Evento.http_method",
  "Evento.http_status_code",
  "Evento.error_code",
  "Evento.error_description",
  "Evento.elapsed_time",
  "Evento.log_level",
  "Evento.message",
  "Evento.url",
  "kubernetes.container.name",
  "kubernetes.container.image",
]);

function extractVersion(image: unknown): string | null {
  if (typeof image !== "string") return null;
  const idx = image.lastIndexOf(":");
  if (idx === -1) return null;
  return image.slice(idx + 1);
}

export function RecordInspector({
  row,
  exchangeName,
  isFirstBad,
  onClose,
  onExpand,
  onNotify,
  compact = false,
}: RecordInspectorProps) {
  const defaultRecordIndex = row.records.length > 1 ? 1 : 0; // response first when paired
  const [activeRecIdx, setActiveRecIdx] = useState(defaultRecordIndex);
  const [mainTab, setMainTab] = useState<"fields" | "bodies">("fields");
  const [fieldFilter, setFieldFilter] = useState("");
  const [bodiesByKey, setBodiesByKey] = useState<Record<string, TransactionRecordBodies>>({});
  const [bodyTab, setBodyTab] = useState<BodySubTab>("body_res");
  const [copiedBlock, setCopiedBlock] = useState(false);

  const rowSig = row.records.join(",");
  useEffect(() => {
    setActiveRecIdx(row.records.length > 1 ? 1 : 0);
    setMainTab("fields");
    setFieldFilter("");
    setBodyTab("body_res");
  }, [rowSig, row.records.length]);

  const activeKey = row.records[activeRecIdx] ?? row.records[0];
  const record = useMemo(() => getRecordFields(activeKey), [activeKey]);
  const loadedBodies = bodiesByKey[activeKey] ?? null;

  const deployedVersion = extractVersion(record.fields["kubernetes.container.image"]) ?? row.deployedVersion ?? null;
  const tone = statusTone(row.status, row.bad);

  const filteredFields = useMemo(() => {
    const q = fieldFilter.trim().toLowerCase();
    const entries = Object.entries(record.fields).filter(([, v]) => v !== null && v !== "");
    if (!q) return entries;
    return entries.filter(([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q));
  }, [record.fields, fieldFilter]);

  const primaryFields = useMemo(() => filteredFields.filter(([k]) => PRIMARY_KEYS.has(k)), [filteredFields]);
  const otherFields = useMemo(() => filteredFields.filter(([k]) => !PRIMARY_KEYS.has(k)), [filteredFields]);

  const handleLoadBodies = () => {
    const fetched = getRecordBodies(activeKey);
    setBodiesByKey((prev) => ({ ...prev, [activeKey]: fetched }));
    if (fetched.body_res) setBodyTab("body_res");
    else if (fetched.body_req) setBodyTab("body_req");
    else if (fetched.headers_res) setBodyTab("headers_res");
    else setBodyTab("headers_req");
    setMainTab("bodies");
  };

  const handleHideBodies = () => {
    setBodiesByKey((prev) => {
      const next = { ...prev };
      delete next[activeKey];
      return next;
    });
    setMainTab("fields");
  };

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedBlock(true);
    onNotify(`${label} copiato`);
    window.setTimeout(() => setCopiedBlock(false), 1800);
  };

  const hasAnyBodyOrHeader =
    loadedBodies &&
    Boolean(loadedBodies.body_req || loadedBodies.body_res || loadedBodies.headers_req || loadedBodies.headers_res);

  const activeBodyContent = useMemo(() => {
    if (!loadedBodies) return null;
    if (bodyTab === "body_res") return loadedBodies.body_res;
    if (bodyTab === "body_req") return loadedBodies.body_req;
    if (bodyTab === "headers_res") return loadedBodies.headers_res;
    return loadedBodies.headers_req;
  }, [loadedBodies, bodyTab]);

  return (
    <div className={`${styles.inspector} ${compact ? styles.compact : ""}`}>
      <div className={styles.head}>
        <div className={styles.headTop}>
          <div className={styles.headTitleWrap}>
            <div className={styles.headMeta}>
              <span className={styles.exchangeTag}>{exchangeName}</span>
              <span className="mono">{formatMsTime(row.at)}</span>
              {row.elapsed !== null ? <span className={styles.elapsedTag}>{formatElapsedCompact(row.elapsed)}</span> : null}
              {isFirstBad ? (
                <span className={shared.firstBadBadge}>
                  <AlertCircle size={11} aria-hidden="true" />
                  1° errore
                </span>
              ) : null}
            </div>
            <h3 className={styles.headTitle} title={row.what}>
              {row.what}
            </h3>
            <div className={styles.headSub}>
              <span>{row.who}</span>
              {row.status !== null ? (
                <span
                  className={`${shared.statusBadge} ${
                    tone === "ok"
                      ? shared.statusOk
                      : tone === "warn"
                        ? shared.statusWarn
                        : tone === "bad"
                          ? shared.statusBad
                          : shared.statusNeutral
                  }`}
                >
                  {row.status}
                </span>
              ) : null}
              {row.error_code ? (
                <code
                  className={
                    row.error_code === "OK" || row.error_code.endsWith("_OK") ? styles.okCode : styles.errCode
                  }
                >
                  {row.error_code}
                </code>
              ) : null}
              {row.attempt ? <span className={shared.attemptBadge}>tentativo {row.attempt}</span> : null}
              {deployedVersion ? (
                <span className={shared.versionTag} title="Versione deployata rilevata dal record">
                  <Tag size={11} aria-hidden="true" />
                  versione deployata: {deployedVersion}
                </span>
              ) : null}
            </div>
          </div>

          <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
            {onExpand ? (
              <button
                type="button"
                className="btn icon"
                aria-label="Espandi ispettore a schermo ampio"
                title="Espandi ispettore (utile per JSON grandi)"
                onClick={onExpand}
              >
                <Maximize2 size={15} aria-hidden="true" />
              </button>
            ) : null}
            {onClose ? (
              <button type="button" className="btn icon" aria-label="Chiudi ispettore" onClick={onClose}>
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Paired records switcher (e.g., request + response) */}
        <div className={styles.recordBar}>
          {row.records.length > 1 ? (
            <div className={shared.segmented} role="tablist" aria-label="Record della riga">
              {row.records.map((k, idx) => {
                const isReq = idx === 0;
                const active = activeRecIdx === idx;
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`${shared.segBtn} ${active ? shared.segBtnActive : ""}`}
                    onClick={() => setActiveRecIdx(idx)}
                  >
                    {isReq ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownLeft size={13} aria-hidden="true" />}
                    {isReq ? "Richiesta" : "Risposta"}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className={styles.singleRecPill}>{record.logType || "record"}</span>
          )}

          <code className={styles.recordKey} title={record.key}>
            {record.key}
          </code>
        </div>
      </div>

      {/* Mode tabs: Campi vs Corpi e header (on-demand) */}
      <div className={styles.modeTabs}>
        <button
          type="button"
          className={`${styles.modeTab} ${mainTab === "fields" ? styles.modeTabActive : ""}`}
          onClick={() => setMainTab("fields")}
        >
          Campi ({Object.keys(record.fields).length})
        </button>
        <button
          type="button"
          className={`${styles.modeTab} ${mainTab === "bodies" ? styles.modeTabActive : ""}`}
          onClick={() => {
            if (!loadedBodies) {
              handleLoadBodies();
            } else {
              setMainTab("bodies");
            }
          }}
        >
          <FileCode2 size={14} aria-hidden="true" />
          Corpi e header
          {loadedBodies ? <span className={styles.loadedDot} title="Caricati" /> : null}
        </button>
        <span className={shared.topGrow} />
        {!loadedBodies ? (
          <button type="button" className={`${shared.btnSm} ${shared.btnSmPrimary}`} onClick={handleLoadBodies}>
            Mostra i corpi
          </button>
        ) : (
          <button type="button" className={shared.btnSm} onClick={handleHideBodies}>
            Nascondi i corpi
          </button>
        )}
      </div>

      {/* Tab body */}
      <div className={styles.body}>
        {mainTab === "fields" ? (
          <>
            <div className={styles.filterBox}>
              <Search size={14} className={styles.filterIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.filterInput}
                value={fieldFilter}
                onChange={(e) => setFieldFilter(e.target.value)}
                placeholder="Filtra campi (es. error, image, url…)"
                aria-label="Filtra campi del record"
              />
            </div>

            {primaryFields.length > 0 ? (
              <div className={styles.fieldGroup}>
                <div className={styles.groupLabel}>Principali</div>
                <dl className={styles.kvGrid}>
                  {primaryFields.map(([k, v]) => (
                    <div key={k} className={styles.kvRow}>
                      <dt className={styles.kvKey}>{k}</dt>
                      <dd className={styles.kvVal}>
                        <code>{String(v)}</code>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}

            {otherFields.length > 0 ? (
              <div className={styles.fieldGroup}>
                <div className={styles.groupLabel}>Altri campi</div>
                <dl className={styles.kvGrid}>
                  {otherFields.map(([k, v]) => (
                    <div key={k} className={styles.kvRow}>
                      <dt className={styles.kvKey}>{k}</dt>
                      <dd className={styles.kvVal}>
                        <code>{String(v)}</code>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}

            {filteredFields.length === 0 ? (
              <p className={styles.emptyMsg}>Nessun campo corrisponde a &ldquo;{fieldFilter}&rdquo;.</p>
            ) : null}
          </>
        ) : !loadedBodies ? (
          <div className={styles.lazyPrompt}>
            <FileCode2 size={22} aria-hidden="true" />
            <p>Corpi e header vengono caricati solo su richiesta per mantenere il percorso leggero.</p>
            <button type="button" className={`${shared.btnSm} ${shared.btnSmPrimary}`} onClick={handleLoadBodies}>
              Mostra i corpi
            </button>
          </div>
        ) : !hasAnyBodyOrHeader ? (
          <div className={styles.lazyPrompt}>
            <AlertTriangle size={20} aria-hidden="true" />
            <p>Questo record non ha corpi né header.</p>
          </div>
        ) : (
          <div className={styles.bodiesWrap}>
            <div className={styles.subTabBar}>
              {(
                [
                  ["body_res", "Corpo risposta", Boolean(loadedBodies.body_res)],
                  ["body_req", "Corpo richiesta", Boolean(loadedBodies.body_req)],
                  ["headers_res", "Header risposta", Boolean(loadedBodies.headers_res)],
                  ["headers_req", "Header richiesta", Boolean(loadedBodies.headers_req)],
                ] as const
              ).map(([id, label, present]) => (
                <button
                  key={id}
                  type="button"
                  disabled={!present}
                  className={`${styles.subTab} ${bodyTab === id ? styles.subTabActive : ""}`}
                  onClick={() => setBodyTab(id)}
                >
                  {label}
                </button>
              ))}
              <span className={shared.topGrow} />
              {activeBodyContent ? (
                <button
                  type="button"
                  className={shared.btnSm}
                  onClick={() =>
                    copyText(
                      typeof activeBodyContent === "string"
                        ? prettyJson(activeBodyContent)
                        : JSON.stringify(activeBodyContent, null, 2),
                      "Contenuto",
                    )
                  }
                >
                  {copiedBlock ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  {copiedBlock ? "Copiato" : "Copia"}
                </button>
              ) : null}
            </div>

            {bodyTab === "headers_req" || bodyTab === "headers_res" ? (
              activeBodyContent && typeof activeBodyContent === "object" ? (
                <>
                  <div className={styles.maskNote}>
                    <KeyRound size={12} aria-hidden="true" />
                    Header sensibili (Authorization, Cookie, API key) mascherati automaticamente.
                  </div>
                  <dl className={styles.kvGrid}>
                    {Object.entries(activeBodyContent).map(([hk, hv]) => (
                      <div key={hk} className={styles.kvRow}>
                        <dt className={styles.kvKey}>{hk}</dt>
                        <dd className={styles.kvVal}>
                          <code>{hv}</code>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : (
                <p className={styles.emptyMsg}>Nessun header presente per questo lato.</p>
              )
            ) : typeof activeBodyContent === "string" && activeBodyContent ? (
              <pre className={shared.jsonPre}>{highlightJson(activeBodyContent)}</pre>
            ) : (
              <p className={styles.emptyMsg}>Nessun corpo presente per questo lato.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
