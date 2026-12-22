/**
 * Variant C — "Console + Filtri laterali" (Left Facet Rail + Interactive Histogram + High-Density Console).
 * Power-user forensic console designed for scanning up to 10,000 Activity rows with structured facets,
 * clickable time-distribution histogram, density switch, and bulk copy of filtered lines.
 */

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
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
  KIND_ORDER,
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
  type ActivityKind,
  type EnvironmentTag,
  type TimePreset,
} from "./data";
import {
  CopyButton,
  EntryOutcomeBadge,
  EnvTag,
  MethodTag,
  OriginChip,
  OriginIcon,
  RichText,
} from "./shared";
import styles from "./VariantC.module.css";

interface VariantCProps {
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

interface HistogramBin {
  index: number;
  startAt: number;
  endAt: number;
  normal: number;
  anomalies: number;
  total: number;
}

function buildHistogram(rows: ActivityEntry[], binCount = 14): HistogramBin[] {
  if (rows.length === 0) return [];
  const minAt = rows.reduce((m, r) => Math.min(m, r.at), rows[0].at);
  const maxAt = rows.reduce((m, r) => Math.max(m, r.at), rows[0].at);
  const span = Math.max(60, maxAt - minAt);
  const step = span / binCount;

  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => ({
    index: i,
    startAt: minAt + i * step,
    endAt: minAt + (i + 1) * step,
    normal: 0,
    anomalies: 0,
    total: 0,
  }));

  for (const r of rows) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((r.at - minAt) / step)));
    bins[idx].total++;
    if (isAnomaly(r)) bins[idx].anomalies++;
    else bins[idx].normal++;
  }
  return bins;
}

export function VariantC({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantCProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [compact, setCompact] = useState(true);
  const [selectedBin, setSelectedBin] = useState<number | null>(null);
  const [openRowId, setOpenRowId] = useState<number | null>(focusRowId);

  useEffect(() => {
    if (focusRowId !== null) setOpenRowId(focusRowId);
  }, [focusRowId]);

  const latestAt = useMemo(() => rows.reduce((m, r) => Math.max(m, r.at), 0), [rows]);

  // Base list respecting all filters EXCEPT bin selection, for the histogram
  const preBinVisible = useMemo(() => filterEntries(rows, filters, latestAt), [rows, filters, latestAt]);
  const bins = useMemo(() => buildHistogram(preBinVisible, 14), [preBinVisible]);
  const maxBin = useMemo(() => bins.reduce((m, b) => Math.max(m, b.total), 1), [bins]);

  const visible = useMemo(() => {
    const base =
      selectedBin !== null && bins[selectedBin]
        ? preBinVisible.filter(
            (r) => r.at >= bins[selectedBin].startAt && r.at <= bins[selectedBin].endAt + 0.001,
          )
        : preBinVisible;
    return [...base].reverse();
  }, [preBinVisible, bins, selectedBin]);

  // Facet counts computed on rows matching active kinds
  const kindCounts = useMemo(() => {
    const out: Record<ActivityKind, number> = { desk: 0, "agent lane": 0, call: 0, "user lane": 0 };
    for (const r of rows) out[r.kind]++;
    return out;
  }, [rows]);

  const rowsInActiveKinds = useMemo(
    () => rows.filter((r) => filters.kinds[r.kind]),
    [rows, filters.kinds],
  );

  const outcomeCounts = useMemo(
    () => ({
      all: rowsInActiveKinds.length,
      ok: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "ok")).length,
      blocked: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "blocked")).length,
      error: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "error")).length,
    }),
    [rowsInActiveKinds],
  );

  const envCounts = useMemo(() => {
    const out: Record<"all" | EnvironmentTag, number> = {
      all: rowsInActiveKinds.length,
      collaudo: 0,
      produzione: 0,
      rete: 0,
    };
    for (const r of rowsInActiveKinds) {
      if (r.environment) out[r.environment]++;
    }
    return out;
  }, [rowsInActiveKinds]);

  const hasFilters =
    Boolean(filters.query.trim()) ||
    (filters.outcomeGroup && filters.outcomeGroup !== "all") ||
    (filters.envFilter && filters.envFilter !== "all") ||
    filters.timePreset !== "all" ||
    Boolean(filters.fromTime) ||
    Boolean(filters.toTime) ||
    selectedBin !== null;

  const resetAll = () => {
    setSelectedBin(null);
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

  const toggleKind = (kind: ActivityKind) => {
    setSelectedBin(null);
    onFiltersChange({
      ...filters,
      kinds: { ...filters.kinds, [kind]: !filters.kinds[kind] },
    });
  };

  const exportText = useMemo(() => visible.map(entryToPlainLine).join("\n"), [visible]);

  return (
    <div className={`${styles.layout} ${!railOpen ? styles.layoutNoRail : ""}`}>
      {/* Left Facet Sidebar */}
      {railOpen ? (
        <aside className={styles.rail} aria-label="Faccette del Registro">
          <div className={styles.railHead}>
            <span className={styles.railTitle}>Filtri</span>
            {hasFilters ? (
              <button type="button" className={styles.railReset} onClick={resetAll}>
                <RotateCcw size={12} aria-hidden="true" />
                <span>Azzera</span>
              </button>
            ) : null}
          </div>

          {/* Facet 1: Origine */}
          <fieldset className={styles.facetGroup}>
            <legend className={styles.facetLegend}>Origine</legend>
            {KIND_ORDER.map((kind) => {
              const checked = filters.kinds[kind];
              return (
                <label key={kind} className={styles.checkRow}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleKind(kind)}
                  />
                  <OriginIcon kind={kind} size={13} />
                  <span className={styles.checkLabel}>
                    {KIND_META[kind].label}
                    {kind === "user lane" && !checked ? (
                      <span className={styles.checkSub}>spenta di default</span>
                    ) : null}
                  </span>
                  <span className={styles.facetCount}>{kindCounts[kind]}</span>
                </label>
              );
            })}
          </fieldset>

          {/* Facet 2: Esito / Guardia */}
          <fieldset className={styles.facetGroup}>
            <legend className={styles.facetLegend}>Esito e guardia</legend>
            {(
              [
                { id: "all", label: "Tutti gli esiti", icon: null },
                { id: "ok", label: "Consentiti / OK", icon: <CheckCircle2 size={13} aria-hidden="true" /> },
                { id: "blocked", label: "Bloccati / Rifiutati", icon: <ShieldBan size={13} aria-hidden="true" /> },
                { id: "error", label: "Errori / Rete giù", icon: <AlertTriangle size={13} aria-hidden="true" /> },
              ] as const
            ).map((opt) => {
              const active = (filters.outcomeGroup ?? "all") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  className={`${styles.facetBtn} ${active ? styles.facetBtnOn : ""}`}
                  onClick={() => {
                    setSelectedBin(null);
                    onFiltersChange({ ...filters, outcomeGroup: opt.id });
                  }}
                >
                  {opt.icon}
                  <span className={styles.facetBtnLabel}>{opt.label}</span>
                  <span className={styles.facetCount}>{outcomeCounts[opt.id]}</span>
                </button>
              );
            })}
          </fieldset>

          {/* Facet 3: Ambiente */}
          <fieldset className={styles.facetGroup}>
            <legend className={styles.facetLegend}>Ambiente</legend>
            {(
              [
                { id: "all", label: "Tutti" },
                { id: "collaudo", label: "Collaudo" },
                { id: "produzione", label: "Produzione" },
                { id: "rete", label: "Rete e Desk" },
              ] as const
            ).map((opt) => {
              const active = (filters.envFilter ?? "all") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  className={`${styles.facetBtn} ${active ? styles.facetBtnOn : ""}`}
                  onClick={() => {
                    setSelectedBin(null);
                    onFiltersChange({ ...filters, envFilter: opt.id });
                  }}
                >
                  <span className={styles.facetBtnLabel}>{opt.label}</span>
                  <span className={styles.facetCount}>{envCounts[opt.id]}</span>
                </button>
              );
            })}
          </fieldset>

          {/* Facet 4: Finestra temporale */}
          <fieldset className={styles.facetGroup}>
            <legend className={styles.facetLegend}>Finestra temporale</legend>
            <div className={styles.presetRow}>
              {(
                [
                  { id: "all", label: "Tutta" },
                  { id: "5m", label: "5 m" },
                  { id: "15m", label: "15 m" },
                  { id: "1h", label: "1 h" },
                ] as Array<{ id: TimePreset; label: string }>
              ).map((p) => {
                const active = filters.timePreset === p.id && !filters.fromTime && !filters.toTime;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.presetChip} ${active ? styles.presetChipOn : ""}`}
                    onClick={() => {
                      setSelectedBin(null);
                      onFiltersChange({ ...filters, timePreset: p.id, fromTime: "", toTime: "" });
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className={styles.timeInputs}>
              <label className={styles.timeLabel}>
                <span>Dalle</span>
                <input
                  type="time"
                  step={1}
                  value={filters.fromTime}
                  onChange={(e) => {
                    setSelectedBin(null);
                    onFiltersChange({ ...filters, timePreset: "custom", fromTime: e.target.value });
                  }}
                />
              </label>
              <label className={styles.timeLabel}>
                <span>Alle</span>
                <input
                  type="time"
                  step={1}
                  value={filters.toTime}
                  onChange={(e) => {
                    setSelectedBin(null);
                    onFiltersChange({ ...filters, timePreset: "custom", toTime: e.target.value });
                  }}
                />
              </label>
            </div>
          </fieldset>
        </aside>
      ) : null}

      {/* Main Console Column */}
      <div className={styles.consoleCol}>
        {/* Console top bar */}
        <div className={styles.consoleBar}>
          <button
            type="button"
            className={styles.barBtn}
            onClick={() => setRailOpen((v) => !v)}
            title={railOpen ? "Nascondi barra filtri" : "Mostra barra filtri"}
          >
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
                setSelectedBin(null);
                onFiltersChange({ ...filters, query: e.target.value });
              }}
              aria-label="Cerca nella console del Registro"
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
            className={styles.barBtn}
            aria-pressed={compact}
            onClick={() => setCompact((v) => !v)}
          >
            <span>{compact ? "Densità: compatta" : "Densità: comoda"}</span>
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

        {/* Interactive Mini Histogram */}
        {bins.length > 0 ? (
          <section className={styles.histCard} aria-label="Distribuzione temporale delle righe">
            <div className={styles.histHead}>
              <span className={styles.histTitle}>
                <BarChart3 size={14} aria-hidden="true" />
                <span>Distribuzione nel tempo</span>
              </span>
              <span className={styles.histMeta}>
                {selectedBin !== null && bins[selectedBin] ? (
                  <>
                    Fascia selezionata:{" "}
                    <strong className="mono">
                      {formatTime(bins[selectedBin].startAt)} – {formatTime(bins[selectedBin].endAt)}
                    </strong>{" "}
                    ({visible.length} righe)
                    <button
                      type="button"
                      className={styles.clearBinBtn}
                      onClick={() => setSelectedBin(null)}
                    >
                      Mostra tutto
                    </button>
                  </>
                ) : (
                  <>
                    <strong>{visible.length}</strong> di {rows.length} righe · clicca una barra per isolare la fascia
                  </>
                )}
              </span>
            </div>

            <div className={styles.histBars} role="group" aria-label="Barre temporali cliccabili">
              {bins.map((b) => {
                const isSelected = selectedBin === b.index;
                const normalPct = (b.normal / maxBin) * 100;
                const anomPct = (b.anomalies / maxBin) * 100;
                const label = `${formatTime(b.startAt)}–${formatTime(b.endAt)}: ${b.total} righe (${b.anomalies} anomalie)`;
                return (
                  <button
                    key={b.index}
                    type="button"
                    className={`${styles.binBtn} ${isSelected ? styles.binBtnSelected : ""} ${
                      selectedBin !== null && !isSelected ? styles.binBtnDim : ""
                    }`}
                    aria-pressed={isSelected}
                    aria-label={label}
                    title={label}
                    onClick={() => setSelectedBin((curr) => (curr === b.index ? null : b.index))}
                  >
                    <span className={styles.binTrack}>
                      {b.anomalies > 0 ? (
                        <span className={styles.binBad} style={{ height: `${Math.max(10, anomPct)}%` }} />
                      ) : null}
                      {b.normal > 0 ? (
                        <span className={styles.binOk} style={{ height: `${Math.max(10, normalPct)}%` }} />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className={styles.histAxis}>
              <span>{formatTime(bins[0].startAt)}</span>
              <span className={styles.histLegend}>
                <span className={styles.legDotOk} /> Normali
                <span className={styles.legDotBad} /> Anomalie / blocchi
              </span>
              <span>{formatTime(bins[bins.length - 1].endAt)}</span>
            </div>
          </section>
        ) : null}

        {/* High-density Console Lines */}
        <div className={styles.consoleSurface}>
          {visible.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Nessuna riga corrisponde alle faccette</p>
              <p className={styles.emptySub}>
                Azzera la fascia oraria o allarga i filtri nella colonna di sinistra.
              </p>
              {hasFilters ? (
                <button type="button" className="btn" onClick={resetAll}>
                  Azzera filtri
                </button>
              ) : null}
            </div>
          ) : (
            <div className={styles.lines} role="list">
              {visible.map((entry) => {
                const open = openRowId === entry.id;
                const anomalous = isAnomaly(entry);
                const isFocused = focusRowId === entry.id;
                const urlParts = parseUrlParts(entry.url);

                return (
                  <div
                    key={entry.id}
                    role="listitem"
                    className={`${styles.lineWrap} ${anomalous ? styles.lineAnomaly : ""} ${
                      isFocused ? styles.lineFocused : ""
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenRowId((curr) => (curr === entry.id ? null : entry.id))}
                      className={`${styles.lineBtn} ${compact ? styles.lineCompact : ""}`}
                    >
                      <span className={styles.chev} aria-hidden="true">
                        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </span>
                      <span className={styles.lineTime} title={formatFullDateTime(entry.at)}>
                        {formatTime(entry.at)}
                      </span>
                      <span className={styles.lineOrigin}>
                        <OriginChip kind={entry.kind} compact />
                      </span>
                      <span className={styles.lineContent}>
                        {entry.kind === "agent lane" || entry.kind === "call" ? (
                          <>
                            {entry.method ? <MethodTag method={entry.method} /> : null}
                            <span className={styles.monoHost}>
                              <RichText text={urlParts.host} query={filters.query} />
                            </span>
                            <span className={styles.monoPath}>
                              <RichText text={urlParts.path} query={filters.query} />
                            </span>
                            <EnvTag env={entry.environment} />
                          </>
                        ) : entry.kind === "user lane" ? (
                          <>
                            <span className={styles.monoClient}>{entry.client}</span>
                            <span className={styles.monoHost}>
                              <RichText text={entry.target ?? ""} query={filters.query} />
                            </span>
                            <span className={styles.monoPath}>
                              {formatBytes(entry.bytesOut)} ↑ / {formatBytes(entry.bytesIn)} ↓
                            </span>
                          </>
                        ) : (
                          <span className={styles.deskMsg}>
                            <RichText text={entry.summary} query={filters.query} />
                          </span>
                        )}
                      </span>
                      <span className={styles.lineOutcome}>
                        <EntryOutcomeBadge entry={entry} />
                      </span>
                      <span className={styles.lineDur}>{formatSeconds(entry.duration)}</span>
                    </button>

                    {open ? (
                      <div className={styles.detailStrip}>
                        <div className={styles.detailGrid}>
                          <div>
                            <span className={styles.k}>timestamp</span>
                            <span className={styles.v}>{formatFullDateTime(entry.at)}</span>
                          </div>
                          <div>
                            <span className={styles.k}>origine</span>
                            <span className={styles.v}>{KIND_META[entry.kind].label}</span>
                          </div>
                          {entry.url ? (
                            <div className={styles.spanFull}>
                              <span className={styles.k}>url</span>
                              <span className={styles.v}>
                                <RichText text={entry.url} query={filters.query} />
                              </span>
                            </div>
                          ) : null}
                          {entry.rule ? (
                            <div>
                              <span className={styles.k}>regola</span>
                              <span className={styles.v}>{RULE_LABEL[entry.rule] ?? entry.rule}</span>
                            </div>
                          ) : null}
                          {entry.reason ? (
                            <div className={styles.spanFull}>
                              <span className={styles.k}>motivo</span>
                              <span className={`${styles.v} ${styles.vBad}`}>
                                <RichText text={entry.reason} query={filters.query} />
                              </span>
                            </div>
                          ) : null}
                          {entry.detail ? (
                            <div className={styles.spanFull}>
                              <span className={styles.k}>dettaglio</span>
                              <span className={styles.v}>{entry.detail}</span>
                            </div>
                          ) : null}
                          {entry.postmanEnvironment ? (
                            <div>
                              <span className={styles.k}>variabili d&apos;ambiente</span>
                              <span className={styles.v}>{entry.postmanEnvironment}</span>
                            </div>
                          ) : null}
                          {entry.transaction ? (
                            <div>
                              <span className={styles.k}>transaction</span>
                              <span className={styles.v}>{entry.transaction}</span>
                            </div>
                          ) : null}
                        </div>

                        <div className={styles.detailActions}>
                          {entry.callId ? (
                            <button
                              type="button"
                              className={styles.detailJump}
                              onClick={() => onJump(`Chiamate · Cronologia #${entry.callId}`)}
                            >
                              <Send size={12} aria-hidden="true" />
                              <span>Cronologia</span>
                              <ExternalLink size={11} aria-hidden="true" />
                            </button>
                          ) : null}
                          {entry.transaction ? (
                            <button
                              type="button"
                              className={styles.detailJump}
                              onClick={() => onJump(`Transaction · ${entry.transaction}`)}
                            >
                              <Route size={12} aria-hidden="true" />
                              <span>Percorso</span>
                              <ExternalLink size={11} aria-hidden="true" />
                            </button>
                          ) : null}
                          {entry.confirmationId ? (
                            <button
                              type="button"
                              className={styles.detailJump}
                              onClick={() => onJump(`Conferme · #${entry.confirmationId}`)}
                            >
                              <ShieldCheck size={12} aria-hidden="true" />
                              <span>Conferma #{entry.confirmationId}</span>
                            </button>
                          ) : null}
                          <CopyButton value={entryToPlainLine(entry)} label="Copia riga" />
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
