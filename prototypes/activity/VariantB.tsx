/**
 * Variant B — "Stream cronologico" (Centered Live Timeline + Source Cards + Inline Accordions).
 * Calm chronological feed optimized for watching live at 960 px beside VS Code without a side pane
 * competing against Chat or Confirmations panels.
 */

import {
  AlertTriangle,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Route,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  KIND_META,
  KIND_ORDER,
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
  type ActivityKind,
  type TimePreset,
} from "./data";
import {
  CopyButton,
  EntryOutcomeBadge,
  EnvTag,
  MethodTag,
  OriginIcon,
  RichText,
} from "./shared";
import styles from "./VariantB.module.css";

interface VariantBProps {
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

interface TimeBucket {
  key: string;
  label: string;
  entries: ActivityEntry[];
}

function groupByTimeBucket(entries: ActivityEntry[], latestAt: number): TimeBucket[] {
  const buckets = new Map<string, TimeBucket>();
  const ordered = [...entries].reverse(); // newest first for live stream

  for (const entry of ordered) {
    const ageSec = Math.max(0, latestAt - entry.at);
    let key: string;
    let label: string;
    if (ageSec <= 5 * 60) {
      key = "recent";
      label = "Ultimi 5 minuti";
    } else if (ageSec <= 15 * 60) {
      key = "15m";
      label = "5 – 15 minuti fa";
    } else if (ageSec <= 60 * 60) {
      key = "1h";
      label = "Nell'ultima ora";
    } else {
      key = "earlier";
      label = "Avvio e prima";
    }
    const existing = buckets.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      buckets.set(key, { key, label, entries: [entry] });
    }
  }
  return Array.from(buckets.values());
}

const PRESETS: Array<{ id: TimePreset; label: string }> = [
  { id: "all", label: "Tutto" },
  { id: "5m", label: "5 min" },
  { id: "15m", label: "15 min" },
  { id: "1h", label: "1 ora" },
];

export function VariantB({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantBProps) {
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>(() =>
    focusRowId !== null ? { [focusRowId]: true } : {},
  );
  const [showCustomTime, setShowCustomTime] = useState(false);

  useEffect(() => {
    if (focusRowId !== null) {
      setExpandedIds((prev) => ({ ...prev, [focusRowId]: true }));
    }
  }, [focusRowId]);

  const latestAt = useMemo(() => rows.reduce((m, r) => Math.max(m, r.at), 0), [rows]);

  const statsByKind = useMemo(() => {
    const out: Record<ActivityKind, { total: number; anomalies: number }> = {
      desk: { total: 0, anomalies: 0 },
      "agent lane": { total: 0, anomalies: 0 },
      call: { total: 0, anomalies: 0 },
      "user lane": { total: 0, anomalies: 0 },
    };
    for (const r of rows) {
      out[r.kind].total++;
      if (isAnomaly(r)) out[r.kind].anomalies++;
    }
    return out;
  }, [rows]);

  const visible = useMemo(() => filterEntries(rows, filters, latestAt), [rows, filters, latestAt]);
  const buckets = useMemo(() => groupByTimeBucket(visible, latestAt), [visible, latestAt]);

  const totalVisibleAnomalies = useMemo(
    () => rows.filter((r) => filters.kinds[r.kind] && isAnomaly(r)).length,
    [rows, filters.kinds],
  );

  const hasNarrow =
    Boolean(filters.query.trim()) ||
    filters.onlyAnomalies ||
    filters.timePreset !== "all" ||
    Boolean(filters.fromTime) ||
    Boolean(filters.toTime);

  const toggleKind = (kind: ActivityKind) => {
    onFiltersChange({
      ...filters,
      kinds: { ...filters.kinds, [kind]: !filters.kinds[kind] },
    });
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetFilters = () => {
    setShowCustomTime(false);
    onFiltersChange({
      ...filters,
      query: "",
      onlyAnomalies: false,
      timePreset: "all",
      fromTime: "",
      toTime: "",
    });
  };

  return (
    <div className={styles.canvas}>
      {/* Top 4 interactive source/counter cards */}
      <section className={styles.cardsGrid} aria-label="Origini nel Registro">
        {KIND_ORDER.map((kind) => {
          const active = filters.kinds[kind];
          const stat = statsByKind[kind];
          const isUserLane = kind === "user lane";
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={active}
              onClick={() => toggleKind(kind)}
              className={`${styles.sourceCard} ${active ? styles.sourceCardOn : styles.sourceCardOff}`}
            >
              <div className={styles.sourceTop}>
                <span className={styles.sourceIcon}>
                  <OriginIcon kind={kind} size={15} />
                </span>
                <span className={styles.sourceName}>{KIND_META[kind].label}</span>
                <span className={styles.sourceState}>{active ? "Attiva" : "Nascosta"}</span>
              </div>
              <div className={styles.sourceBottom}>
                <span className={styles.sourceCount}>{stat.total}</span>
                {stat.anomalies > 0 ? (
                  <span className={styles.sourceAlert}>
                    <AlertTriangle size={12} aria-hidden="true" />
                    <span>{stat.anomalies}</span>
                  </span>
                ) : (
                  <span className={styles.sourceHint}>
                    {isUserLane && !active ? "spenta di default" : "nessuna anomalia"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* Slim search & time strip */}
      <div className={styles.filterStrip} role="region" aria-label="Ricerca e intervallo">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Filtra per host, testo, segreto o transaction…"
            value={filters.query}
            onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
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

        <div className={styles.segmented} role="group" aria-label="Finestra temporale">
          {PRESETS.map((p) => {
            const on = filters.timePreset === p.id && !filters.fromTime && !filters.toTime;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                className={`${styles.segBtn} ${on ? styles.segBtnOn : ""}`}
                onClick={() =>
                  onFiltersChange({ ...filters, timePreset: p.id, fromTime: "", toTime: "" })
                }
              >
                {p.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={showCustomTime || Boolean(filters.fromTime || filters.toTime)}
            className={`${styles.segBtn} ${
              showCustomTime || filters.fromTime || filters.toTime ? styles.segBtnOn : ""
            }`}
            onClick={() => setShowCustomTime((v) => !v)}
            title="Imposta orario preciso dalle / alle"
          >
            <Clock size={13} aria-hidden="true" />
            <span>Orario</span>
          </button>
        </div>

        <button
          type="button"
          aria-pressed={filters.onlyAnomalies}
          className={`${styles.actionPill} ${filters.onlyAnomalies ? styles.actionPillAlert : ""}`}
          onClick={() => onFiltersChange({ ...filters, onlyAnomalies: !filters.onlyAnomalies })}
        >
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Anomalie ({totalVisibleAnomalies})</span>
        </button>

        <button
          type="button"
          aria-pressed={paused}
          className={`${styles.actionPill} ${paused ? styles.actionPillOn : ""}`}
          onClick={paused && pendingLiveCount > 0 ? onFlushLive : onTogglePaused}
        >
          {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          <span>{paused ? "Riprendi" : "Pausa"}</span>
        </button>

        {hasNarrow ? (
          <button type="button" className={styles.resetLink} onClick={resetFilters}>
            <RotateCcw size={13} aria-hidden="true" />
            <span>Azzera</span>
          </button>
        ) : null}
      </div>

      {showCustomTime ? (
        <div className={styles.customTimeBar}>
          <label className={styles.timeInline}>
            <span>Dalle</span>
            <input
              type="time"
              step={1}
              value={filters.fromTime}
              onChange={(e) =>
                onFiltersChange({ ...filters, timePreset: "custom", fromTime: e.target.value })
              }
            />
          </label>
          <label className={styles.timeInline}>
            <span>Alle</span>
            <input
              type="time"
              step={1}
              value={filters.toTime}
              onChange={(e) =>
                onFiltersChange({ ...filters, timePreset: "custom", toTime: e.target.value })
              }
            />
          </label>
          <span className={styles.customTimeHint}>
            {visible.length} di {rows.length} righe nel periodo
          </span>
        </div>
      ) : null}

      {/* Floating new-rows banner when paused */}
      {paused && pendingLiveCount > 0 ? (
        <div className={styles.newRowsWrap}>
          <button type="button" className={styles.newRowsBtn} onClick={onFlushLive}>
            <ArrowUp size={14} aria-hidden="true" />
            <span>
              {pendingLiveCount === 1
                ? "1 nuova riga in arrivo · Mostra ora"
                : `${pendingLiveCount} nuove righe in arrivo · Mostra ora`}
            </span>
          </button>
        </div>
      ) : null}

      {/* Grouped Timeline Feed */}
      {buckets.length === 0 ? (
        <div className={styles.emptyCard}>
          <p className={styles.emptyTitle}>Nessun evento visibile</p>
          <p className={styles.emptySub}>
            {rows.length === 0
              ? "Quando il Desk o l'agente lavorano, le righe scorrono qui in tempo reale."
              : "I filtri attivi nascondono tutte le righe. Riattiva un'origine o azzera la ricerca."}
          </p>
          {hasNarrow ? (
            <button type="button" className="btn" onClick={resetFilters}>
              Azzera filtri
            </button>
          ) : null}
        </div>
      ) : (
        <div className={styles.timeline}>
          {buckets.map((bucket) => (
            <section key={bucket.key} className={styles.bucket} aria-label={bucket.label}>
              <header className={styles.bucketHead}>
                <span className={styles.bucketTitle}>{bucket.label}</span>
                <span className={styles.bucketCount}>{bucket.entries.length}</span>
              </header>

              <ol className={styles.eventList}>
                {bucket.entries.map((entry) => {
                  const open = Boolean(expandedIds[entry.id]);
                  const anomalous = isAnomaly(entry);
                  const isFocused = focusRowId === entry.id;
                  const urlParts = parseUrlParts(entry.url);

                  return (
                    <li
                      key={entry.id}
                      className={`${styles.eventItem} ${anomalous ? styles.eventAnomaly : ""} ${
                        isFocused ? styles.eventFocused : ""
                      }`}
                    >
                      <span
                        className={`${styles.node} ${
                          anomalous ? styles.nodeBad : entry.kind === "agent lane" ? styles.nodeAgent : ""
                        }`}
                        aria-hidden="true"
                      >
                        <OriginIcon kind={entry.kind} size={13} />
                      </span>

                      <div className={styles.card}>
                        <button
                          type="button"
                          className={styles.cardTrigger}
                          aria-expanded={open}
                          onClick={() => toggleExpand(entry.id)}
                        >
                          <span className={styles.time} title={formatFullDateTime(entry.at)}>
                            {formatTime(entry.at)}
                          </span>

                          <span className={styles.mainSummary}>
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
                                <span className={styles.clientName}>{entry.client}</span>
                                <span className={styles.host}>
                                  <RichText text={entry.target ?? ""} query={filters.query} />
                                </span>
                                <span className={styles.bytesSub}>
                                  {formatBytes(entry.bytesOut)} ↑ / {formatBytes(entry.bytesIn)} ↓
                                </span>
                              </>
                            ) : (
                              <span className={styles.deskText}>
                                <RichText text={entry.summary} query={filters.query} />
                              </span>
                            )}
                          </span>

                          <span className={styles.rightMeta}>
                            <EntryOutcomeBadge entry={entry} />
                            {entry.duration !== undefined ? (
                              <span className={styles.dur}>{formatSeconds(entry.duration)}</span>
                            ) : null}
                            <span className={styles.chev} aria-hidden="true">
                              {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </span>
                          </span>
                        </button>

                        {/* Immediately visible callout on blocks/errors so the user reads why without clicking */}
                        {entry.reason && !open ? (
                          <div className={styles.inlineAlert}>
                            <AlertTriangle size={13} aria-hidden="true" />
                            <span>
                              <RichText text={entry.reason} query={filters.query} />
                            </span>
                          </div>
                        ) : null}

                        {/* Inline expanded details */}
                        {open ? (
                          <div className={styles.drawer}>
                            {entry.url ? (
                              <div className={styles.drawerUrlRow}>
                                <code className={styles.drawerUrl}>
                                  <RichText text={entry.url} query={filters.query} />
                                </code>
                                <CopyButton value={entry.url} label="Copia URL" />
                              </div>
                            ) : null}

                            {entry.reason ? (
                              <div className={styles.drawerReason}>
                                <AlertTriangle size={14} aria-hidden="true" />
                                <span>
                                  <RichText text={entry.reason} query={filters.query} />
                                </span>
                              </div>
                            ) : null}

                            {entry.detail ? <p className={styles.drawerNote}>{entry.detail}</p> : null}

                            <div className={styles.metaChips}>
                              <span>
                                <strong>Origine:</strong> {KIND_META[entry.kind].label}
                              </span>
                              <span>
                                <strong>Data:</strong> {formatFullDateTime(entry.at)}
                              </span>
                              {entry.rule ? (
                                <span>
                                  <strong>Regola guardia:</strong> {RULE_LABEL[entry.rule] ?? entry.rule}
                                </span>
                              ) : null}
                              {entry.callName ? (
                                <span>
                                  <strong>Chiamata:</strong> {entry.callName}
                                </span>
                              ) : null}
                              {entry.postmanEnvironment ? (
                                <span>
                                  <strong>Variabili d&apos;ambiente:</strong> {entry.postmanEnvironment}
                                </span>
                              ) : null}
                              {entry.transaction ? (
                                <span>
                                  <strong>Transaction:</strong>{" "}
                                  <code className="mono">{entry.transaction}</code>
                                </span>
                              ) : null}
                              {entry.bytesOut !== undefined ? (
                                <span>
                                  <strong>Traffico:</strong> {formatBytes(entry.bytesOut)} inviati ·{" "}
                                  {formatBytes(entry.bytesIn)} ricevuti
                                </span>
                              ) : null}
                            </div>

                            <div className={styles.drawerActions}>
                              {entry.callId ? (
                                <button
                                  type="button"
                                  className={styles.jumpBtn}
                                  onClick={() => onJump(`Chiamate · Cronologia #${entry.callId}`)}
                                >
                                  <Send size={13} aria-hidden="true" />
                                  <span>Apri in Cronologia</span>
                                  <ExternalLink size={12} aria-hidden="true" />
                                </button>
                              ) : null}
                              {entry.transaction ? (
                                <button
                                  type="button"
                                  className={styles.jumpBtn}
                                  onClick={() => onJump(`Transaction · ${entry.transaction}`)}
                                >
                                  <Route size={13} aria-hidden="true" />
                                  <span>Apri percorso</span>
                                  <ExternalLink size={12} aria-hidden="true" />
                                </button>
                              ) : null}
                              {entry.confirmationId ? (
                                <button
                                  type="button"
                                  className={styles.jumpBtn}
                                  onClick={() => onJump(`Conferme · #${entry.confirmationId}`)}
                                >
                                  <ShieldCheck size={13} aria-hidden="true" />
                                  <span>Vedi in Conferme</span>
                                </button>
                              ) : null}
                              <CopyButton value={entryToPlainLine(entry)} label="Copia riga" />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
