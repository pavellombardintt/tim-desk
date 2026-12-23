import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  List,
  Maximize2,
  Search,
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

type InspectorTab = "fields" | "request" | "response";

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
  "container.image.name",
  "kubernetes.pod.name",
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
  const hasPair = row.records.length > 1;
  const reqKey = row.records[0];
  const resKey = hasPair ? row.records[1] : row.records[0];

  const [activeTab, setActiveTab] = useState<InspectorTab>("fields");
  const [fieldsSide, setFieldsSide] = useState<"res" | "req">("res");
  const [fieldFilter, setFieldFilter] = useState("");
  const [otherFieldsOpen, setOtherFieldsOpen] = useState(false);
  const [headersOpen, setHeadersOpen] = useState(true);
  const [loadedBodies, setLoadedBodies] = useState<{
    req: TransactionRecordBodies | null;
    res: TransactionRecordBodies | null;
  }>({ req: null, res: null });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const rowSig = row.records.join(",");
  useEffect(() => {
    setActiveTab("fields");
    setFieldsSide("res");
    setFieldFilter("");
    setOtherFieldsOpen(false);
    setHeadersOpen(true);
    setLoadedBodies({ req: null, res: null });
  }, [rowSig]);

  const activeFieldKey = hasPair && fieldsSide === "req" ? reqKey : resKey;
  const record = useMemo(() => getRecordFields(activeFieldKey), [activeFieldKey]);

  const deployedVersion =
    extractVersion(record.fields["container.image.name"]) ??
    extractVersion(record.fields["kubernetes.container.image"]) ??
    row.deployedVersion ??
    null;
  const tone = statusTone(row.status, row.bad);

  const errorNote = useMemo(() => {
    const d = record.fields["Evento.error_description"] ?? record.fields["Evento.message"];
    return typeof d === "string" && d.trim() ? d.trim() : null;
  }, [record.fields]);

  const filteredFields = useMemo(() => {
    const q = fieldFilter.trim().toLowerCase();
    const entries = Object.entries(record.fields).filter(([, v]) => v !== null && v !== "");
    if (!q) return entries;
    return entries.filter(([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q));
  }, [record.fields, fieldFilter]);

  const primaryFields = useMemo(() => filteredFields.filter(([k]) => PRIMARY_KEYS.has(k)), [filteredFields]);
  const otherFields = useMemo(() => filteredFields.filter(([k]) => !PRIMARY_KEYS.has(k)), [filteredFields]);

  // Clicking "Richiesta" or "Risposta" lazily fetches bodies & headers (no separate "Mostra i corpi" button needed).
  const selectTab = (tab: InspectorTab) => {
    setActiveTab(tab);
    if (tab === "request" && !loadedBodies.req) {
      const fromReq = getRecordBodies(reqKey);
      const fromRes = hasPair ? getRecordBodies(resKey) : null;
      setLoadedBodies((prev) => ({
        ...prev,
        req: {
          key: reqKey,
          body_req: fromReq.body_req ?? fromRes?.body_req ?? null,
          headers_req: fromReq.headers_req ?? fromRes?.headers_req ?? null,
          body_res: null,
          headers_res: null,
        },
      }));
    } else if (tab === "response" && !loadedBodies.res) {
      const fromRes = getRecordBodies(resKey);
      setLoadedBodies((prev) => ({
        ...prev,
        res: fromRes,
      }));
    }
  };

  const copyText = (id: string, text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    onNotify(`${label} copiato`);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const subtitleParts: string[] = [row.who || exchangeName, formatMsTime(row.at)];
  if (row.elapsed !== null) subtitleParts.push(formatElapsedCompact(row.elapsed));
  if (row.attempt) subtitleParts.push(`tentativo ${row.attempt}`);
  if (deployedVersion) subtitleParts.push(`v${deployedVersion}`);

  const activeBody = activeTab === "request" ? loadedBodies.req?.body_req ?? null : loadedBodies.res?.body_res ?? null;
  const activeHeaders =
    activeTab === "request" ? loadedBodies.req?.headers_req ?? null : loadedBodies.res?.headers_res ?? null;
  const headerEntries = activeHeaders ? Object.entries(activeHeaders) : [];

  return (
    <div className={`${styles.inspector} ${compact ? styles.compact : ""}`}>
      {/* Calm 2-line header */}
      <div className={styles.head}>
        <div className={styles.titleRow}>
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
          ) : row.level && row.level !== "INFO" ? (
            <span
              className={`${shared.statusBadge} ${row.level === "ERROR" ? shared.statusBad : shared.statusWarn}`}
            >
              {row.level}
            </span>
          ) : null}

          <h3 className={styles.title} title={row.what}>
            {row.what}
          </h3>

          {isFirstBad ? (
            <span className={shared.firstBadBadge}>
              <AlertCircle size={11} aria-hidden="true" />
              1° errore
            </span>
          ) : null}

          <span className={shared.topGrow} />

          <div className={styles.headActions}>
            {onExpand ? (
              <button
                type="button"
                className="btn icon"
                style={{ width: 30, height: 30 }}
                aria-label="Espandi ispettore a schermo ampio"
                title="Espandi ispettore (utile per JSON grandi)"
                onClick={onExpand}
              >
                <Maximize2 size={14} aria-hidden="true" />
              </button>
            ) : null}
            {onClose ? (
              <button
                type="button"
                className="btn icon"
                style={{ width: 30, height: 30 }}
                aria-label="Chiudi ispettore"
                onClick={onClose}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className={styles.subtitle}>
          <span>{subtitleParts.join(" · ")}</span>
          {row.error_code ? (
            <code
              className={row.error_code === "OK" || row.error_code.endsWith("_OK") ? styles.okCode : styles.errCode}
            >
              {row.error_code}
            </code>
          ) : null}
        </div>
      </div>

      {/* Single clean 3-tab bar: Campi · Richiesta · Risposta */}
      <div className={styles.tabBar} role="tablist" aria-label="Dettagli del record">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "fields"}
          className={`${styles.tab} ${activeTab === "fields" ? styles.tabActive : ""}`}
          onClick={() => selectTab("fields")}
        >
          <List size={14} aria-hidden="true" />
          Campi
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "request"}
          className={`${styles.tab} ${activeTab === "request" ? styles.tabActive : ""}`}
          onClick={() => selectTab("request")}
        >
          <ArrowUpRight size={14} aria-hidden="true" />
          Richiesta
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "response"}
          className={`${styles.tab} ${activeTab === "response" ? styles.tabActive : ""}`}
          onClick={() => selectTab("response")}
        >
          <ArrowDownLeft size={14} aria-hidden="true" />
          Risposta
        </button>
      </div>

      {/* Tab content */}
      <div className={styles.body}>
        {activeTab === "fields" ? (
          <>
            {errorNote && row.bad ? (
              <div className={styles.errorCallout}>
                <AlertCircle size={15} className={styles.errorCalloutIcon} aria-hidden="true" />
                <span>{errorNote}</span>
              </div>
            ) : null}

            <div className={styles.fieldsToolbar}>
              <div className={styles.filterBox}>
                <Search size={14} className={styles.filterIcon} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.filterInput}
                  value={fieldFilter}
                  onChange={(e) => setFieldFilter(e.target.value)}
                  placeholder="Cerca nei campi…"
                  aria-label="Cerca nei campi del record"
                />
              </div>

              {hasPair ? (
                <div className={styles.sideSwitch} role="group" aria-label="Record Kibana">
                  <button
                    type="button"
                    className={`${styles.sideBtn} ${fieldsSide === "res" ? styles.sideBtnActive : ""}`}
                    onClick={() => setFieldsSide("res")}
                  >
                    Risposta
                  </button>
                  <button
                    type="button"
                    className={`${styles.sideBtn} ${fieldsSide === "req" ? styles.sideBtnActive : ""}`}
                    onClick={() => setFieldsSide("req")}
                  >
                    Richiesta
                  </button>
                </div>
              ) : null}
            </div>

            {primaryFields.length > 0 ? (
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
            ) : null}

            {otherFields.length > 0 ? (
              <div className={styles.fieldGroup}>
                <button
                  type="button"
                  className={styles.sectionToggle}
                  aria-expanded={otherFieldsOpen || Boolean(fieldFilter.trim())}
                  onClick={() => setOtherFieldsOpen((v) => !v)}
                >
                  {otherFieldsOpen || fieldFilter.trim() ? (
                    <ChevronDown size={14} aria-hidden="true" />
                  ) : (
                    <ChevronRight size={14} aria-hidden="true" />
                  )}
                  <span className={styles.groupLabel}>
                    Altri campi tecnici ({otherFields.length})
                  </span>
                </button>
                {otherFieldsOpen || fieldFilter.trim() ? (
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
                ) : null}
              </div>
            ) : null}

            {filteredFields.length === 0 ? (
              <p className={styles.emptyMsg}>Nessun campo corrisponde a &ldquo;{fieldFilter}&rdquo;.</p>
            ) : null}

            {/* Raw Kibana key tucked cleanly at the bottom */}
            <div className={styles.recordFoot}>
              <span className={styles.recordFootLabel}>ID Kibana</span>
              <code className={styles.recordFootKey} title={record.key}>
                {record.key}
              </code>
              <button
                type="button"
                className={styles.copyMiniBtn}
                onClick={() => copyText("rec-key", record.key, "ID Kibana")}
                title="Copia ID record Kibana"
                aria-label="Copia ID record Kibana"
              >
                {copiedId === "rec-key" ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
              </button>
            </div>
          </>
        ) : (
          /* Richiesta / Risposta tab: Body first (big & readable) + Headers cleanly stacked below */
          <div className={styles.payloadView}>
            <section className={styles.payloadSection}>
              <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>
                  {activeTab === "request" ? "Corpo della richiesta" : "Corpo della risposta"}
                </span>
                {activeBody ? (
                  <button
                    type="button"
                    className={shared.btnSm}
                    onClick={() => copyText("body", prettyJson(activeBody), "Corpo JSON")}
                  >
                    {copiedId === "body" ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                    {copiedId === "body" ? "Copiato" : "Copia JSON"}
                  </button>
                ) : null}
              </div>

              {activeBody ? (
                <pre className={shared.jsonPre}>{highlightJson(activeBody)}</pre>
              ) : (
                <div className={styles.emptyBox}>
                  {activeTab === "request"
                    ? "Nessun corpo inviato (es. chiamata GET o campo non loggato)."
                    : "Nessun corpo registrato per questa risposta."}
                </div>
              )}
            </section>

            <section className={styles.payloadSection}>
              <div className={styles.sectionHead}>
                <button
                  type="button"
                  className={styles.sectionToggle}
                  aria-expanded={headersOpen}
                  onClick={() => setHeadersOpen((v) => !v)}
                >
                  {headersOpen ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                  <span className={styles.sectionTitle}>
                    {activeTab === "request" ? "Header della richiesta" : "Header della risposta"} ({headerEntries.length})
                  </span>
                </button>
                {headerEntries.length > 0 ? (
                  <span className={styles.maskBadge} title="Authorization, Cookie e API key vengono mascherati">
                    <KeyRound size={11} aria-hidden="true" />
                    sensibili mascherati
                  </span>
                ) : null}
              </div>

              {headersOpen ? (
                headerEntries.length > 0 ? (
                  <dl className={styles.kvGrid}>
                    {headerEntries.map(([hk, hv]) => (
                      <div key={hk} className={styles.kvRow}>
                        <dt className={styles.kvKey}>{hk}</dt>
                        <dd className={styles.kvVal}>
                          <code>{hv}</code>
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <div className={styles.emptyBox}>Nessun header presente su questo record.</div>
                )
              ) : null}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
