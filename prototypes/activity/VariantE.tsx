/**
 * Variant E — "C con striscia KPI + Scheda inline curata"
 * Keeps Variant C's left facet rail and comfortable density (no density switch), replaces the
 * always-open histogram with a compact clickable 1-row KPI summary strip (plus an optional
 * collapsed-by-default "Andamento" toggle), and renders a polished inline card when expanding a row.
 */

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Route,
  Search,
  Send,
  ShieldBan,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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
  matchesOutcomeGroup,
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
import styles from "./VariantE.module.css";

interface VariantEProps {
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

export function VariantE({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantEProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [showChart, setShowChart] = useState(false);
  const [openRowId, setOpenRowId] = useState<number | null>(focusRowId);

  useEffect(() => {
    if (focusRowId !== null) setOpenRowId(focusRowId);
  }, [focusRowId]);

  const latestAt = useMemo(() => rows.reduce((m, r) => Math.max(m, r.at), 0), [rows]);
  const visible = useMemo(
    () => [...filterEntries(rows, filters, latestAt)].reverse(),
    [rows, filters, latestAt],
  );

  // KPI metrics over rows matching kinds + search + env + time (ignoring outcomeGroup so pills stay clickable)
  const kpiBase = useMemo(
    () => filterEntries(rows, { ...filters, outcomeGroup: "all" }, latestAt),
    [rows, filters, latestAt],
  );

  const kpi = useMemo(
    () => ({
      total: kpiBase.length,
      ok: kpiBase.filter((r) => matchesOutcomeGroup(r, "ok")).length,
      blocked: kpiBase.filter((r) => matchesOutcomeGroup(r, "blocked")).length,
      error: kpiBase.filter((r) => matchesOutcomeGroup(r, "error")).length,
    }),
    [kpiBase],
  );

  // Optional mini chart bins (only computed when toggled open)
  const chartBins = useMemo(() => {
    if (!showChart || visible.length === 0) return [];
    const minAt = visible.reduce((m, r) => Math.min(m, r.at), visible[0].at);
    const maxAt = visible.reduce((m, r) => Math.max(m, r.at), visible[0].at);
    const span = Math.max(60, maxAt - minAt);
    const count = 16;
    const step = span / count;
    const bins = Array.from({ length: count }, (_, i) => ({
      startAt: minAt + i * step,
      endAt: minAt + (i + 1) * step,
      ok: 0,
      bad: 0,
    }));
    for (const r of visible) {
      const idx = Math.min(count - 1, Math.max(0, Math.floor((r.at - minAt) / step)));
      if (isAnomaly(r)) bins[idx].bad++;
      else bins[idx].ok++;
    }
    return bins;
  }, [showChart, visible]);

  const maxBin = useMemo(
    () => chartBins.reduce((m, b) => Math.max(m, b.ok + b.bad), 1),
    [chartBins],
  );

  const exportText = useMemo(() => visible.map(entryToPlainLine).join("\n"), [visible]);

  const resetAll = () => {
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

  return (
    <div className={`${styles.layout} ${!railOpen ? styles.layoutNoRail : ""}`}>
      {railOpen ? (
        <FacetRail
          rows={rows}
          filters={filters}
          onFiltersChange={onFiltersChange}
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

          <button
            type="button"
            className={`${styles.barBtn} ${showChart ? styles.barBtnActive : ""}`}
            aria-pressed={showChart}
            onClick={() => setShowChart((v) => !v)}
            title="Mostra o nascondi il grafico dell'andamento temporale"
          >
            <BarChart3 size={14} aria-hidden="true" />
            <span>Andamento</span>
          </button>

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

        {/* Compact 1-row clickable KPI summary strip (replaces always-on histogram) */}
        <div className={styles.kpiStrip} role="group" aria-label="Riepilogo rapido esiti">
          <button
            type="button"
            aria-pressed={(filters.outcomeGroup ?? "all") === "all"}
            className={`${styles.kpiItem} ${(filters.outcomeGroup ?? "all") === "all" ? styles.kpiActive : ""}`}
            onClick={() => onFiltersChange({ ...filters, outcomeGroup: "all" })}
          >
            <span className={styles.kpiLabel}>Tutte</span>
            <strong className={styles.kpiNum}>{kpi.total}</strong>
          </button>
          <button
            type="button"
            aria-pressed={filters.outcomeGroup === "ok"}
            className={`${styles.kpiItem} ${styles.kpiOk} ${filters.outcomeGroup === "ok" ? styles.kpiActive : ""}`}
            onClick={() =>
              onFiltersChange({
                ...filters,
                outcomeGroup: filters.outcomeGroup === "ok" ? "all" : "ok",
              })
            }
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            <span className={styles.kpiLabel}>Consentiti / OK</span>
            <strong className={styles.kpiNum}>{kpi.ok}</strong>
          </button>
          <button
            type="button"
            aria-pressed={filters.outcomeGroup === "blocked"}
            className={`${styles.kpiItem} ${styles.kpiBad} ${filters.outcomeGroup === "blocked" ? styles.kpiActive : ""}`}
            onClick={() =>
              onFiltersChange({
                ...filters,
                outcomeGroup: filters.outcomeGroup === "blocked" ? "all" : "blocked",
              })
            }
          >
            <ShieldBan size={14} aria-hidden="true" />
            <span className={styles.kpiLabel}>Bloccati / Rifiutati</span>
            <strong className={styles.kpiNum}>{kpi.blocked}</strong>
          </button>
          <button
            type="button"
            aria-pressed={filters.outcomeGroup === "error"}
            className={`${styles.kpiItem} ${styles.kpiWarn} ${filters.outcomeGroup === "error" ? styles.kpiActive : ""}`}
            onClick={() =>
              onFiltersChange({
                ...filters,
                outcomeGroup: filters.outcomeGroup === "error" ? "all" : "error",
              })
            }
          >
            <AlertTriangle size={14} aria-hidden="true" />
            <span className={styles.kpiLabel}>Errori / Rete giù</span>
            <strong className={styles.kpiNum}>{kpi.error}</strong>
          </button>
        </div>

        {/* Optional collapsed-by-default timeline chart */}
        {showChart && chartBins.length > 0 ? (
          <div className={styles.optChart}>
            <div className={styles.optBars}>
              {chartBins.map((b, i) => (
                <div
                  key={i}
                  className={styles.optBin}
                  title={`${formatTime(b.startAt)}–${formatTime(b.endAt)}: ${b.ok + b.bad} righe (${b.bad} anomalie)`}
                >
                  {b.bad > 0 ? (
                    <span className={styles.optBad} style={{ height: `${Math.max(12, (b.bad / maxBin) * 100)}%` }} />
                  ) : null}
                  {b.ok > 0 ? (
                    <span className={styles.optOk} style={{ height: `${Math.max(12, (b.ok / maxBin) * 100)}%` }} />
                  ) : null}
                </div>
              ))}
            </div>
            <div className={styles.optAxis}>
              <span>{formatTime(chartBins[0].startAt)}</span>
              <span>{formatTime(chartBins[chartBins.length - 1].endAt)}</span>
            </div>
          </div>
        ) : null}

        {/* Comfortable rows with polished inline structured card expansion */}
        <div className={styles.listCard}>
          {visible.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Nessuna riga corrisponde ai filtri</p>
              <p className={styles.emptySub}>Modifica le faccette a sinistra o azzera la ricerca.</p>
              <button type="button" className="btn" onClick={resetAll}>
                Azzera filtri
              </button>
            </div>
          ) : (
            <div className={styles.rows} role="list">
              {visible.map((entry) => {
                const open = openRowId === entry.id;
                const anomalous = isAnomaly(entry);
                const isFocused = focusRowId === entry.id;
                const urlParts = parseUrlParts(entry.url);

                return (
                  <div
                    key={entry.id}
                    role="listitem"
                    className={`${styles.rowWrap} ${anomalous ? styles.rowAnomaly : ""} ${
                      isFocused ? styles.rowFocused : ""
                    } ${open ? styles.rowOpen : ""}`}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenRowId((curr) => (curr === entry.id ? null : entry.id))}
                      className={styles.rowBtn}
                    >
                      <span className={styles.chev} aria-hidden="true">
                        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </span>
                      <span className={styles.rowTime} title={formatFullDateTime(entry.at)}>
                        {formatTime(entry.at)}
                      </span>
                      <span className={styles.rowOrigin}>
                        <OriginChip kind={entry.kind} compact />
                      </span>
                      <span className={styles.rowContent}>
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

                    {/* Polished inline structured card (no raw monospace dump) */}
                    {open ? (
                      <div className={styles.inlineCard}>
                        {entry.url ? (
                          <div className={styles.urlStrip}>
                            {entry.method ? <MethodTag method={entry.method} /> : null}
                            <code className={styles.urlCode}>
                              <RichText text={entry.url} query={filters.query} />
                            </code>
                            <CopyButton value={entry.url} label="Copia URL" />
                          </div>
                        ) : null}

                        {entry.reason ? (
                          <div className={styles.reasonBanner}>
                            <AlertTriangle size={15} aria-hidden="true" />
                            <div>
                              <strong>Motivo: </strong>
                              <RichText text={entry.reason} query={filters.query} />
                            </div>
                          </div>
                        ) : null}

                        {entry.detail ? <p className={styles.detailNote}>{entry.detail}</p> : null}

                        <div className={styles.metaGrid}>
                          <div className={styles.metaCell}>
                            <span className={styles.metaKey}>Data e ora</span>
                            <span className={styles.metaVal}>{formatFullDateTime(entry.at)}</span>
                          </div>
                          <div className={styles.metaCell}>
                            <span className={styles.metaKey}>Origine</span>
                            <span className={styles.metaVal}>{KIND_META[entry.kind].label}</span>
                          </div>
                          {entry.rule ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Regola guardia</span>
                              <span className={styles.metaVal}>{RULE_LABEL[entry.rule] ?? entry.rule}</span>
                            </div>
                          ) : null}
                          {entry.callName ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Chiamata</span>
                              <span className={styles.metaVal}>{entry.callName}</span>
                            </div>
                          ) : null}
                          {entry.postmanEnvironment ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Variabili d&apos;ambiente</span>
                              <span className={styles.metaVal}>{entry.postmanEnvironment}</span>
                            </div>
                          ) : null}
                          {entry.transaction ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Transaction</span>
                              <span className={styles.metaValRow}>
                                <code className="mono">{entry.transaction}</code>
                                <CopyButton value={entry.transaction} label="Copia transaction" compact />
                              </span>
                            </div>
                          ) : null}
                          {entry.bytesOut !== undefined ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Traffico</span>
                              <span className={styles.metaVal}>
                                {formatBytes(entry.bytesOut)} inviati · {formatBytes(entry.bytesIn)} ricevuti
                              </span>
                            </div>
                          ) : null}
                        </div>

                        <div className={styles.cardFoot}>
                          <div className={styles.cardActions}>
                            {entry.callId ? (
                              <button
                                type="button"
                                className={styles.jumpPill}
                                onClick={() => onJump(`Chiamate · Cronologia #${entry.callId}`)}
                              >
                                <Send size={13} aria-hidden="true" />
                                <span>Apri in Cronologia</span>
                                <ExternalLink size={11} aria-hidden="true" />
                              </button>
                            ) : null}
                            {entry.transaction ? (
                              <button
                                type="button"
                                className={styles.jumpPill}
                                onClick={() => onJump(`Transaction · ${entry.transaction}`)}
                              >
                                <Route size={13} aria-hidden="true" />
                                <span>Apri percorso</span>
                                <ExternalLink size={11} aria-hidden="true" />
                              </button>
                            ) : null}
                            {entry.confirmationId ? (
                              <button
                                type="button"
                                className={styles.jumpPill}
                                onClick={() => onJump(`Conferme · #${entry.confirmationId}`)}
                              >
                                <ShieldCheck size={13} aria-hidden="true" />
                                <span>Vedi in Conferme</span>
                              </button>
                            ) : null}
                            <CopyButton value={entryToPlainLine(entry)} label="Copia riga" />
                          </div>
                          <span className={styles.privacyHint}>
                            <Lock size={12} aria-hidden="true" />
                            <span>Corpi e segreti non entrano nel Registro</span>
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
