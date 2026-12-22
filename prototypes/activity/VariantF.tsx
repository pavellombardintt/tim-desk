/**
 * Variant F — "C con mini-sparkline + Pannello in basso"
 * Keeps Variant C's left facet rail and comfortable density (no density switch), replaces the big
 * histogram card with an ultra-slim 28 px interactive time-activity scrubber inline with the count,
 * and opens a docked resizable bottom detail panel with 2 tabs (Riepilogo + Dati JSON) so rows stay
 * full-width horizontally while supporting ↑/↓ keyboard stepping.
 */

import {
  AlertTriangle,
  Code2,
  ExternalLink,
  FileText,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Route,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";

import {
  KIND_META,
  RULE_LABEL,
  entryToPlainLine,
  filterEntries,
  formatBytes,
  formatFullDateTime,
  formatSeconds,
  formatTime,
  isAnomaly,
  parseUrlParts,
  type ActivityEntry,
  type ActivityFilters,
} from "./data";
import { FacetRail } from "./FacetRail";
import {
  CopyButton,
  EntryOutcomeBadge,
  EnvTag,
  MethodTag,
  OriginChip,
  RichText,
} from "./shared";
import styles from "./VariantF.module.css";

interface VariantFProps {
  rows: ActivityEntry[];
  filters: ActivityFilters;
  onFiltersChange: (next: ActivityFilters) => void;
  paused: boolean;
  onTogglePaused: () => void;
  pendingLiveCount: number;
  onFlushLive: () => void;
  focusRowId: number | null;
  onJump: (target: string) => void;
}

interface ScrubberSlice {
  index: number;
  startAt: number;
  endAt: number;
  total: number;
  anomalies: number;
}

function buildSlices(rows: ActivityEntry[], count = 20): ScrubberSlice[] {
  if (rows.length === 0) return [];
  const minAt = rows.reduce((m, r) => Math.min(m, r.at), rows[0].at);
  const maxAt = rows.reduce((m, r) => Math.max(m, r.at), rows[0].at);
  const span = Math.max(60, maxAt - minAt);
  const step = span / count;
  const out: ScrubberSlice[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    startAt: minAt + i * step,
    endAt: minAt + (i + 1) * step,
    total: 0,
    anomalies: 0,
  }));
  for (const r of rows) {
    const idx = Math.min(count - 1, Math.max(0, Math.floor((r.at - minAt) / step)));
    out[idx].total++;
    if (isAnomaly(r)) out[idx].anomalies++;
  }
  return out;
}

function buildRawRecord(entry: ActivityEntry): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: entry.id,
    at: formatFullDateTime(entry.at),
    kind: entry.kind,
    message: entry.summary,
  };
  if (entry.method) base.method = entry.method;
  if (entry.url) base.url = entry.url;
  if (entry.verdict) base.verdict = entry.verdict;
  if (entry.status !== undefined) base.status = entry.status;
  if (entry.rule) base.rule = entry.rule;
  if (entry.reason) base.reason = entry.reason;
  if (entry.duration !== undefined) base.duration_s = entry.duration;
  if (entry.client) base.client = entry.client;
  if (entry.target) base.target = entry.target;
  if (entry.outcome) base.outcome = entry.outcome;
  if (entry.bytesOut !== undefined) base.bytes_out = entry.bytesOut;
  if (entry.bytesIn !== undefined) base.bytes_in = entry.bytesIn;
  if (entry.callId !== undefined) base.call = entry.callId;
  if (entry.postmanEnvironment) base.postman_environment = entry.postmanEnvironment;
  if (entry.destination) base.destination = entry.destination;
  if (entry.transaction) base.transaction = entry.transaction;
  return base;
}

/** Zero-dependency WCAG AA syntax highlighter for structured Activity JSON records. */
function JsonHighlight({ data }: { data: Record<string, unknown> }) {
  const text = JSON.stringify(data, null, 2);
  const tokenRe = /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?)/g;
  const nodes: Array<{ text: string; cls?: string }> = [];
  let last = 0;
  for (const m of text.matchAll(tokenRe)) {
    const idx = m.index ?? 0;
    if (idx > last) nodes.push({ text: text.slice(last, idx) });
    const raw = m[0];
    let cls = styles.jNum;
    if (raw.startsWith('"')) {
      cls = raw.endsWith(":") ? styles.jKey : styles.jStr;
    } else if (raw === "true" || raw === "false" || raw === "null") {
      cls = styles.jLit;
    }
    nodes.push({ text: raw, cls });
    last = idx + raw.length;
  }
  if (last < text.length) nodes.push({ text: text.slice(last) });

  return (
    <pre className={styles.jsonPre}>
      {nodes.map((n, i) =>
        n.cls ? (
          <span key={i} className={n.cls}>
            {n.text}
          </span>
        ) : (
          <Fragment key={i}>{n.text}</Fragment>
        ),
      )}
    </pre>
  );
}

export function VariantF({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantFProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(focusRowId);
  const [drawerTab, setDrawerTab] = useState<"summary" | "json">("summary");
  const [drawerH, setDrawerH] = useState(250);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (focusRowId !== null) setSelectedId(focusRowId);
  }, [focusRowId]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const next = Math.max(180, Math.min(440, Math.round(window.innerHeight - ev.clientY - 58)));
      setDrawerH(next);
    };
    const onUp = () => {
      setDragging(false);
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging]);

  const latestAt = useMemo(() => rows.reduce((m, r) => Math.max(m, r.at), 0), [rows]);
  const preSlice = useMemo(() => filterEntries(rows, filters, latestAt), [rows, filters, latestAt]);
  const slices = useMemo(() => buildSlices(preSlice, 20), [preSlice]);
  const maxSlice = useMemo(() => slices.reduce((m, s) => Math.max(m, s.total), 1), [slices]);

  const visible = useMemo(() => {
    const base =
      selectedSlice !== null && slices[selectedSlice]
        ? preSlice.filter(
            (r) => r.at >= slices[selectedSlice].startAt && r.at <= slices[selectedSlice].endAt + 0.001,
          )
        : preSlice;
    return [...base].reverse();
  }, [preSlice, slices, selectedSlice]);

  const selectedEntry = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const exportText = useMemo(() => visible.map(entryToPlainLine).join("\n"), [visible]);

  const resetAll = () => {
    setSelectedSlice(null);
    onFiltersChange({
      ...filters,
      query: "",
      onlyAnomalies: false,
      outcomeGroup: "all",
      envFilter: "all",
      timePreset: "all",
      fromTime: "",
      toTime: "",
    });
  };

  const onRowKeyDown = (ev: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (ev.key === "ArrowDown" && idx < visible.length - 1) {
      ev.preventDefault();
      setSelectedId(visible[idx + 1].id);
    } else if (ev.key === "ArrowUp" && idx > 0) {
      ev.preventDefault();
      setSelectedId(visible[idx - 1].id);
    }
  };

  const onStartResize = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  return (
    <div className={`${styles.layout} ${!railOpen ? styles.layoutNoRail : ""}`}>
      {railOpen ? (
        <FacetRail
          rows={rows}
          filters={filters}
          onFiltersChange={(next) => {
            setSelectedSlice(null);
            onFiltersChange(next);
          }}
          hasExtraFilter={selectedSlice !== null}
          onResetAll={resetAll}
        />
      ) : null}

      <div className={styles.mainCol}>
        {/* Top toolbar — comfortable density always, no density switch */}
        <div className={styles.topToolbar}>
          <button type="button" className={styles.barBtn} onClick={() => setRailOpen((v) => !v)}>
            {railOpen ? <PanelLeftClose size={15} aria-hidden="true" /> : <PanelLeftOpen size={15} aria-hidden="true" />}
            <span>{railOpen ? "Nascondi filtri" : "Filtri"}</span>
          </button>

          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Cerca testo, URL, regola guardia, client, transaction…"
              value={filters.query}
              onChange={(e) => {
                setSelectedSlice(null);
                onFiltersChange({ ...filters, query: e.target.value });
              }}
              aria-label="Cerca nel Registro"
            />
            {filters.query ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => onFiltersChange({ ...filters, query: "" })}
                aria-label="Svuota ricerca"
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            className={`${styles.barBtn} ${paused ? styles.barBtnActive : ""}`}
            aria-pressed={paused}
            onClick={paused && pendingLiveCount > 0 ? onFlushLive : onTogglePaused}
          >
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            <span>
              {paused
                ? pendingLiveCount > 0
                  ? `Riprendi (+${pendingLiveCount})`
                  : "Riprendi"
                : "Pausa"}
            </span>
          </button>

          <CopyButton value={exportText} label={`Copia (${visible.length})`} />
        </div>

        {/* Ultra-slim 28 px inline time scrubber */}
        {slices.length > 0 ? (
          <div className={styles.scrubberRow}>
            <span className={styles.scrubCount}>
              <strong>{visible.length}</strong> / {rows.length}
            </span>
            <span className={styles.scrubTime}>{formatTime(slices[0].startAt)}</span>
            <div className={styles.scrubTrack} role="group" aria-label="Mini-striscia temporale cliccabile">
              {slices.map((s) => {
                const isSel = selectedSlice === s.index;
                const heightPct = s.total > 0 ? Math.max(22, (s.total / maxSlice) * 100) : 10;
                const label = `${formatTime(s.startAt)}–${formatTime(s.endAt)}: ${s.total} righe (${s.anomalies} anomalie)`;
                return (
                  <button
                    key={s.index}
                    type="button"
                    aria-pressed={isSel}
                    aria-label={label}
                    title={label}
                    className={`${styles.scrubTick} ${isSel ? styles.scrubTickSel : ""} ${
                      selectedSlice !== null && !isSel ? styles.scrubTickDim : ""
                    }`}
                    onClick={() => setSelectedSlice((curr) => (curr === s.index ? null : s.index))}
                  >
                    <span
                      className={`${styles.scrubBar} ${
                        s.anomalies > 0 ? styles.scrubBarBad : s.total > 0 ? styles.scrubBarOk : styles.scrubBarEmpty
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            <span className={styles.scrubTime}>{formatTime(slices[slices.length - 1].endAt)}</span>
            {selectedSlice !== null ? (
              <button
                type="button"
                className={styles.scrubClear}
                onClick={() => setSelectedSlice(null)}
              >
                Tutto
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Full-width comfortable rows */}
        <div
          className={styles.listCard}
          style={selectedEntry ? { marginBottom: `${drawerH + 16}px` } : undefined}
        >
          <div className={styles.listHead} aria-hidden="true">
            <span>Ora</span>
            <span>Origine</span>
            <span>Evento / Richiesta</span>
            <span>Esito</span>
            <span className={styles.headDur}>Durata</span>
          </div>

          {visible.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Nessuna riga in questa selezione</p>
              <button type="button" className="btn" onClick={resetAll}>
                Azzera filtri
              </button>
            </div>
          ) : (
            <div className={styles.rows} role="listbox" aria-label="Righe del Registro">
              {visible.map((entry, idx) => {
                const isSel = selectedId === entry.id;
                const anomalous = isAnomaly(entry);
                const isFocused = focusRowId === entry.id;
                const urlParts = parseUrlParts(entry.url);

                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    onClick={() => setSelectedId((curr) => (curr === entry.id ? null : entry.id))}
                    onKeyDown={(e) => onRowKeyDown(e, idx)}
                    className={`${styles.rowBtn} ${isSel ? styles.rowSelected : ""} ${
                      anomalous ? styles.rowAnomaly : ""
                    } ${isFocused ? styles.rowFocused : ""}`}
                  >
                    <span className={styles.rowTime} title={formatFullDateTime(entry.at)}>
                      {formatTime(entry.at)}
                    </span>
                    <span className={styles.rowOrigin}>
                      <OriginChip kind={entry.kind} compact />
                    </span>
                    <span className={styles.rowMain}>
                      {entry.kind === "agent lane" || entry.kind === "call" ? (
                        <>
                          {entry.method ? <MethodTag method={entry.method} /> : null}
                          <span className={styles.host}>
                            <RichText text={urlParts.host} query={filters.query} />
                          </span>
                          <span className={styles.path}>
                            <RichText text={urlParts.path} query={filters.query} />
                          </span>
                          <EnvTag env={entry.environment} />
                        </>
                      ) : entry.kind === "user lane" ? (
                        <>
                          <span className={styles.client}>{entry.client}</span>
                          <span className={styles.host}>
                            <RichText text={entry.target ?? ""} query={filters.query} />
                          </span>
                          <span className={styles.path}>
                            {formatBytes(entry.bytesOut)} ↑ · {formatBytes(entry.bytesIn)} ↓
                          </span>
                        </>
                      ) : (
                        <span className={styles.deskMsg}>
                          <RichText text={entry.summary} query={filters.query} />
                        </span>
                      )}
                    </span>
                    <span className={styles.rowOutcome}>
                      <EntryOutcomeBadge entry={entry} />
                    </span>
                    <span className={styles.rowDur}>{formatSeconds(entry.duration)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Docked resizable bottom detail drawer with 2 tabs (Riepilogo / Dati JSON) */}
        {selectedEntry ? (
          <section
            className={styles.bottomDrawer}
            style={{ height: `${drawerH}px` }}
            aria-label="Dettagli riga selezionata"
          >
            <div
              className={styles.drawerResize}
              role="separator"
              aria-orientation="horizontal"
              aria-label="Ridimensiona pannello dettagli inferiore"
              tabIndex={0}
              onPointerDown={onStartResize}
              onDoubleClick={() => setDrawerH(250)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") setDrawerH((h) => Math.min(440, h + 24));
                if (e.key === "ArrowDown") setDrawerH((h) => Math.max(180, h - 24));
              }}
            />

            <div className={styles.drawerBar}>
              <div className={styles.drawerTabs} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === "summary"}
                  className={`${styles.tabBtn} ${drawerTab === "summary" ? styles.tabBtnOn : ""}`}
                  onClick={() => setDrawerTab("summary")}
                >
                  <FileText size={13} aria-hidden="true" />
                  <span>Riepilogo</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === "json"}
                  className={`${styles.tabBtn} ${drawerTab === "json" ? styles.tabBtnOn : ""}`}
                  onClick={() => setDrawerTab("json")}
                >
                  <Code2 size={13} aria-hidden="true" />
                  <span>Dati strutturati</span>
                </button>
              </div>

              <div className={styles.drawerMeta}>
                <OriginChip kind={selectedEntry.kind} compact />
                <EntryOutcomeBadge entry={selectedEntry} />
                <span className={styles.drawerTime}>{formatFullDateTime(selectedEntry.at)}</span>
              </div>

              <div className={styles.drawerRight}>
                <CopyButton
                  value={
                    drawerTab === "json"
                      ? JSON.stringify(buildRawRecord(selectedEntry), null, 2)
                      : entryToPlainLine(selectedEntry)
                  }
                  label={drawerTab === "json" ? "Copia JSON" : "Copia riga"}
                />
                <button
                  type="button"
                  className="btn icon"
                  onClick={() => setSelectedId(null)}
                  aria-label="Chiudi pannello dettagli"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className={styles.drawerBody}>
              {drawerTab === "summary" ? (
                <div className={styles.summaryLayout}>
                  <div className={styles.summaryLeft}>
                    {selectedEntry.url ? (
                      <div className={styles.urlStrip}>
                        {selectedEntry.method ? <MethodTag method={selectedEntry.method} /> : null}
                        <code className={styles.urlCode}>
                          <RichText text={selectedEntry.url} query={filters.query} />
                        </code>
                        <CopyButton value={selectedEntry.url} label="Copia URL" />
                      </div>
                    ) : (
                      <p className={styles.deskSummary}>
                        <RichText text={selectedEntry.summary} query={filters.query} />
                      </p>
                    )}

                    {selectedEntry.reason ? (
                      <div className={styles.reasonBanner}>
                        <AlertTriangle size={14} aria-hidden="true" />
                        <span>
                          <strong>Motivo: </strong>
                          <RichText text={selectedEntry.reason} query={filters.query} />
                        </span>
                      </div>
                    ) : null}

                    {selectedEntry.detail ? <p className={styles.noteText}>{selectedEntry.detail}</p> : null}

                    <div className={styles.actionRow}>
                      {selectedEntry.callId ? (
                        <button
                          type="button"
                          className={styles.jumpPill}
                          onClick={() => onJump(`Chiamate · Cronologia #${selectedEntry.callId}`)}
                        >
                          <Send size={13} aria-hidden="true" />
                          <span>Apri in Cronologia</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </button>
                      ) : null}
                      {selectedEntry.transaction ? (
                        <button
                          type="button"
                          className={styles.jumpPill}
                          onClick={() => onJump(`Transaction · ${selectedEntry.transaction}`)}
                        >
                          <Route size={13} aria-hidden="true" />
                          <span>Apri percorso</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </button>
                      ) : null}
                      {selectedEntry.confirmationId ? (
                        <button
                          type="button"
                          className={styles.jumpPill}
                          onClick={() => onJump(`Conferme · #${selectedEntry.confirmationId}`)}
                        >
                          <ShieldCheck size={13} aria-hidden="true" />
                          <span>Vedi in Conferme</span>
                        </button>
                      ) : null}
                      <span className={styles.privacyHint}>
                        <Lock size={12} aria-hidden="true" />
                        <span>Corpi e segreti esclusi</span>
                      </span>
                    </div>
                  </div>

                  <dl className={styles.summaryKv}>
                    <div>
                      <dt>Origine</dt>
                      <dd>{KIND_META[selectedEntry.kind].label}</dd>
                    </div>
                    {selectedEntry.rule ? (
                      <div>
                        <dt>Regola guardia</dt>
                        <dd>{RULE_LABEL[selectedEntry.rule] ?? selectedEntry.rule}</dd>
                      </div>
                    ) : null}
                    {selectedEntry.duration !== undefined ? (
                      <div>
                        <dt>Durata</dt>
                        <dd className="mono">{formatSeconds(selectedEntry.duration)}</dd>
                      </div>
                    ) : null}
                    {selectedEntry.postmanEnvironment ? (
                      <div>
                        <dt>Variabili d&apos;ambiente</dt>
                        <dd>{selectedEntry.postmanEnvironment}</dd>
                      </div>
                    ) : null}
                    {selectedEntry.transaction ? (
                      <div>
                        <dt>Transaction</dt>
                        <dd className="mono">{selectedEntry.transaction}</dd>
                      </div>
                    ) : null}
                    {selectedEntry.bytesOut !== undefined ? (
                      <div>
                        <dt>Traffico</dt>
                        <dd className="mono">
                          {formatBytes(selectedEntry.bytesOut)} ↑ · {formatBytes(selectedEntry.bytesIn)} ↓
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : (
                <JsonHighlight data={buildRawRecord(selectedEntry)} />
              )}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
