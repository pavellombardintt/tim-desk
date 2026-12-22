/**
 * Variant A — "Tabella + Ispettore" (Master-Detail Table + Resizable Right Inspector).
 * Full-width DevTools-Network-inspired table with a single sticky filter bar and an on-demand
 * resizable right-hand detail inspector.
 */

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronDown,
  Clock,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Route,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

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
  OriginChip,
  OriginIcon,
  RichText,
} from "./shared";
import styles from "./VariantA.module.css";

interface VariantAProps {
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

const TIME_PRESETS: Array<{ id: TimePreset; label: string }> = [
  { id: "all", label: "Tutta la sessione" },
  { id: "5m", label: "Ultimi 5 min" },
  { id: "15m", label: "Ultimi 15 min" },
  { id: "1h", label: "Ultima ora" },
];

export function VariantA({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantAProps) {
  const [newestFirst, setNewestFirst] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(focusRowId);
  const [inspectorWidth, setInspectorWidth] = useState(410);
  const [dragging, setDragging] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusRowId !== null) {
      setSelectedId(focusRowId);
    }
  }, [focusRowId]);

  // '/' shortcut focuses search when not typing
  useEffect(() => {
    const onKey = (ev: globalThis.KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (ev.key === "/" && !inInput) {
        ev.preventDefault();
        searchRef.current?.focus();
      } else if (ev.key === "Escape" && selectedId !== null && !inInput) {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  // Resizable inspector drag
  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const next = Math.max(330, Math.min(620, Math.round(window.innerWidth - ev.clientX - 24)));
      setInspectorWidth(next);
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

  const kindCounts = useMemo(() => {
    const counts: Record<ActivityKind, number> = { desk: 0, "agent lane": 0, call: 0, "user lane": 0 };
    for (const r of rows) counts[r.kind]++;
    return counts;
  }, [rows]);

  const anomalyCount = useMemo(
    () => rows.filter((r) => filters.kinds[r.kind] && isAnomaly(r)).length,
    [rows, filters.kinds],
  );

  const visible = useMemo(() => {
    const list = filterEntries(rows, filters, latestAt);
    return newestFirst ? [...list].reverse() : list;
  }, [rows, filters, latestAt, newestFirst]);

  const selectedEntry = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const hasActiveNarrowFilters =
    Boolean(filters.query.trim()) ||
    filters.onlyAnomalies ||
    filters.timePreset !== "all" ||
    Boolean(filters.fromTime) ||
    Boolean(filters.toTime);

  const timeLabel = useMemo(() => {
    if (filters.fromTime || filters.toTime) {
      return `${filters.fromTime || "inizio"} – ${filters.toTime || "ora"}`;
    }
    return TIME_PRESETS.find((p) => p.id === filters.timePreset)?.label ?? "Intervallo";
  }, [filters.timePreset, filters.fromTime, filters.toTime]);

  const toggleKind = (kind: ActivityKind) => {
    onFiltersChange({
      ...filters,
      kinds: { ...filters.kinds, [kind]: !filters.kinds[kind] },
    });
  };

  const resetNarrowFilters = () => {
    onFiltersChange({
      ...filters,
      query: "",
      onlyAnomalies: false,
      timePreset: "all",
      fromTime: "",
      toTime: "",
    });
  };

  const onRowKeyDown = (ev: KeyboardEvent<HTMLTableRowElement>, idx: number) => {
    if (ev.key === "ArrowDown" && idx < visible.length - 1) {
      ev.preventDefault();
      setSelectedId(visible[idx + 1].id);
    } else if (ev.key === "ArrowUp" && idx > 0) {
      ev.preventDefault();
      setSelectedId(visible[idx - 1].id);
    } else if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      const row = visible[idx];
      setSelectedId((curr) => (curr === row.id ? null : row.id));
    }
  };

  const onStartResize = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  return (
    <div className={styles.wrap}>
      {/* Single unified sticky toolbar */}
      <div className={styles.toolbar} role="region" aria-label="Filtri del Registro">
        <div className={styles.kindsGroup} role="group" aria-label="Origini nel Registro">
          {KIND_ORDER.map((kind) => {
            const active = filters.kinds[kind];
            const isUserLane = kind === "user lane";
            return (
              <button
                key={kind}
                type="button"
                className={`${styles.kindPill} ${active ? styles.kindPillOn : ""} ${
                  isUserLane && !active ? styles.kindPillMuted : ""
                }`}
                aria-pressed={active}
                title={KIND_META[kind].hint}
                onClick={() => toggleKind(kind)}
              >
                <OriginIcon kind={kind} size={13} />
                <span>{KIND_META[kind].label}</span>
                <span className={styles.pillCount}>{kindCounts[kind]}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.controlsRow}>
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              className={styles.searchInput}
              placeholder="Cerca host, percorso, regola, transaction… (/)"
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
            className={`${styles.filterBtn} ${filters.onlyAnomalies ? styles.filterBtnAlert : ""}`}
            aria-pressed={filters.onlyAnomalies}
            onClick={() => onFiltersChange({ ...filters, onlyAnomalies: !filters.onlyAnomalies })}
          >
            <AlertTriangle size={14} aria-hidden="true" />
            <span>Solo anomalie</span>
            <span className={styles.pillCount}>{anomalyCount}</span>
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={`${styles.filterBtn} ${
                  filters.timePreset !== "all" || filters.fromTime || filters.toTime
                    ? styles.filterBtnActive
                    : ""
                }`}
              >
                <Clock size={14} aria-hidden="true" />
                <span>{timeLabel}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.popover} align="end" sideOffset={6}>
                <div className={styles.popoverTitle}>Finestra temporale</div>
                <div className={styles.presetGrid}>
                  {TIME_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`${styles.presetBtn} ${
                        filters.timePreset === p.id && !filters.fromTime && !filters.toTime
                          ? styles.presetBtnOn
                          : ""
                      }`}
                      onClick={() =>
                        onFiltersChange({ ...filters, timePreset: p.id, fromTime: "", toTime: "" })
                      }
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className={styles.customRange}>
                  <label className={styles.timeField}>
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
                  <label className={styles.timeField}>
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
                </div>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <button
            type="button"
            className={styles.filterBtn}
            onClick={() => setNewestFirst((v) => !v)}
            title="Cambia ordine temporale"
          >
            <ArrowDownUp size={14} aria-hidden="true" />
            <span>{newestFirst ? "Recenti in alto" : "Cronologico"}</span>
          </button>

          <button
            type="button"
            className={`${styles.filterBtn} ${paused ? styles.filterBtnActive : ""}`}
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

          {hasActiveNarrowFilters ? (
            <button
              type="button"
              className={styles.resetBtn}
              onClick={resetNarrowFilters}
              title="Azzera filtri di ricerca e intervallo"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Azzera</span>
            </button>
          ) : null}

          <span className={styles.countMeta}>
            {visible.length} di {rows.length} righe
          </span>
        </div>
      </div>

      {/* Main Master-Detail split */}
      <div
        className={`${styles.workspace} ${selectedEntry ? styles.workspaceWithInspector : ""}`}
        style={selectedEntry ? { gridTemplateColumns: `minmax(0, 1fr) 8px ${inspectorWidth}px` } : undefined}
      >
        <div className={styles.tableCard}>
          {visible.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Nessuna riga da mostrare</p>
              <p className={styles.emptySub}>
                {rows.length === 0
                  ? "Il Registro mostrerà qui gli eventi del Desk e le richieste delle corsie."
                  : "Nessuna riga corrisponde ai filtri attivi. Prova ad allargare l'intervallo o riattivare un'origine."}
              </p>
              {hasActiveNarrowFilters ? (
                <button type="button" className="btn" onClick={resetNarrowFilters}>
                  Azzera filtri
                </button>
              ) : null}
            </div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colTime}>Ora</th>
                  <th className={styles.colKind}>Origine</th>
                  <th className={styles.colMain}>Evento / Richiesta</th>
                  <th className={styles.colOutcome}>Esito</th>
                  <th className={styles.colDur}>Durata</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((entry, idx) => {
                  const isSel = selectedId === entry.id;
                  const isFocusedFromCf = focusRowId === entry.id;
                  const anomalous = isAnomaly(entry);
                  const urlParts = parseUrlParts(entry.url);

                  return (
                    <tr
                      key={entry.id}
                      tabIndex={0}
                      aria-selected={isSel}
                      onClick={() => setSelectedId((curr) => (curr === entry.id ? null : entry.id))}
                      onKeyDown={(e) => onRowKeyDown(e, idx)}
                      className={`${styles.row} ${isSel ? styles.rowSelected : ""} ${
                        anomalous ? styles.rowAnomaly : ""
                      } ${isFocusedFromCf ? styles.rowHighlighted : ""}`}
                    >
                      <td className={styles.cellTime} title={formatFullDateTime(entry.at)}>
                        {formatTime(entry.at)}
                      </td>
                      <td className={styles.cellKind}>
                        <OriginChip kind={entry.kind} compact />
                      </td>
                      <td className={styles.cellMain}>
                        {entry.kind === "agent lane" || entry.kind === "call" ? (
                          <div className={styles.reqLine}>
                            {entry.method ? <MethodTag method={entry.method} /> : null}
                            <span className={styles.reqHost} title={entry.url}>
                              <RichText text={urlParts.host} query={filters.query} />
                            </span>
                            <span className={styles.reqPath} title={entry.url}>
                              <RichText text={urlParts.path} query={filters.query} />
                            </span>
                            <EnvTag env={entry.environment} />
                            {entry.callId ? (
                              <button
                                type="button"
                                className={styles.inlineLink}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onJump(`Chiamate · Cronologia #${entry.callId}`);
                                }}
                              >
                                cronologia
                              </button>
                            ) : null}
                          </div>
                        ) : entry.kind === "user lane" ? (
                          <div className={styles.reqLine}>
                            <span className={styles.clientTag}>{entry.client}</span>
                            <span className={styles.reqHost}>
                              <RichText text={entry.target ?? ""} query={filters.query} />
                            </span>
                            <span className={styles.bytesInline}>
                              {formatBytes(entry.bytesOut)} ↑ · {formatBytes(entry.bytesIn)} ↓
                            </span>
                          </div>
                        ) : (
                          <div className={styles.deskLine}>
                            <RichText text={entry.summary} query={filters.query} />
                          </div>
                        )}
                        {entry.reason ? (
                          <div className={styles.reasonInline}>
                            <RichText text={entry.reason} query={filters.query} />
                          </div>
                        ) : null}
                      </td>
                      <td className={styles.cellOutcome}>
                        <EntryOutcomeBadge entry={entry} />
                      </td>
                      <td className={styles.cellDur}>{formatSeconds(entry.duration)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Resizable handle + Right Inspector */}
        {selectedEntry ? (
          <>
            <div
              className={styles.resizeHandle}
              role="separator"
              aria-orientation="vertical"
              aria-label="Ridimensiona pannello dettagli"
              tabIndex={0}
              onPointerDown={onStartResize}
              onDoubleClick={() => setInspectorWidth(410)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setInspectorWidth((w) => Math.min(620, w + 24));
                if (e.key === "ArrowRight") setInspectorWidth((w) => Math.max(330, w - 24));
              }}
            />
            <aside className={styles.inspector} aria-label="Dettagli riga del Registro">
              <div className={styles.inspectorHeader}>
                <div className={styles.inspectorTitleGroup}>
                  <OriginChip kind={selectedEntry.kind} />
                  <span className={styles.inspectorTime}>{formatFullDateTime(selectedEntry.at)}</span>
                </div>
                <button
                  type="button"
                  className="btn icon"
                  onClick={() => setSelectedId(null)}
                  aria-label="Chiudi dettagli"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className={styles.inspectorBody}>
                <div className={styles.inspectorOutcomeRow}>
                  <EntryOutcomeBadge entry={selectedEntry} />
                  <EnvTag env={selectedEntry.environment} />
                  {selectedEntry.duration !== undefined ? (
                    <span className={styles.inspectorDur}>{formatSeconds(selectedEntry.duration)}</span>
                  ) : null}
                </div>

                {selectedEntry.url ? (
                  <div className={styles.urlBox}>
                    <div className={styles.urlBoxHead}>
                      {selectedEntry.method ? <MethodTag method={selectedEntry.method} /> : null}
                      <span className={styles.urlBoxLabel}>URL</span>
                      <CopyButton value={selectedEntry.url} label="Copia URL" />
                    </div>
                    <code className={styles.urlText}>
                      <RichText text={selectedEntry.url} query={filters.query} />
                    </code>
                  </div>
                ) : (
                  <p className={styles.deskDetailSummary}>
                    <RichText text={selectedEntry.summary} query={filters.query} />
                  </p>
                )}

                {selectedEntry.reason ? (
                  <div className={styles.reasonCard}>
                    <AlertTriangle size={15} aria-hidden="true" />
                    <div>
                      <div className={styles.reasonCardTitle}>Motivo</div>
                      <div className={styles.reasonCardBody}>
                        <RichText text={selectedEntry.reason} query={filters.query} />
                      </div>
                    </div>
                  </div>
                ) : null}

                {selectedEntry.detail ? (
                  <p className={styles.noteBox}>{selectedEntry.detail}</p>
                ) : null}

                <dl className={styles.kvList}>
                  <div className={styles.kvRow}>
                    <dt>ID riga</dt>
                    <dd className="mono">#{selectedEntry.id}</dd>
                  </div>
                  {selectedEntry.rule ? (
                    <div className={styles.kvRow}>
                      <dt>Regola guardia</dt>
                      <dd>{RULE_LABEL[selectedEntry.rule] ?? selectedEntry.rule}</dd>
                    </div>
                  ) : null}
                  {selectedEntry.callName ? (
                    <div className={styles.kvRow}>
                      <dt>Chiamata</dt>
                      <dd>{selectedEntry.callName}</dd>
                    </div>
                  ) : null}
                  {selectedEntry.postmanEnvironment ? (
                    <div className={styles.kvRow}>
                      <dt>Variabili d&apos;ambiente</dt>
                      <dd>{selectedEntry.postmanEnvironment}</dd>
                    </div>
                  ) : null}
                  {selectedEntry.transaction ? (
                    <div className={styles.kvRow}>
                      <dt>Transaction</dt>
                      <dd className={styles.kvWithCopy}>
                        <span className="mono">{selectedEntry.transaction}</span>
                        <CopyButton value={selectedEntry.transaction} label="Copia transaction" compact />
                      </dd>
                    </div>
                  ) : null}
                  {selectedEntry.client ? (
                    <div className={styles.kvRow}>
                      <dt>Client</dt>
                      <dd>{selectedEntry.client}</dd>
                    </div>
                  ) : null}
                  {selectedEntry.target ? (
                    <div className={styles.kvRow}>
                      <dt>Destinazione</dt>
                      <dd className="mono">{selectedEntry.target}</dd>
                    </div>
                  ) : null}
                  {selectedEntry.bytesOut !== undefined ? (
                    <div className={styles.kvRow}>
                      <dt>Traffico</dt>
                      <dd className="mono">
                        {formatBytes(selectedEntry.bytesOut)} inviati · {formatBytes(selectedEntry.bytesIn)} ricevuti
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {/* Direct cross-section jump actions */}
                <div className={styles.inspectorActions}>
                  {selectedEntry.callId ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onJump(`Chiamate · Cronologia #${selectedEntry.callId}`)}
                    >
                      <Send size={14} aria-hidden="true" />
                      <span>Apri in Cronologia</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </button>
                  ) : null}
                  {selectedEntry.transaction ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onJump(`Transaction · ${selectedEntry.transaction}`)}
                    >
                      <Route size={14} aria-hidden="true" />
                      <span>Apri percorso</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </button>
                  ) : null}
                  {selectedEntry.confirmationId ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onJump(`Conferme · #${selectedEntry.confirmationId}`)}
                    >
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>Vedi in Conferme</span>
                    </button>
                  ) : null}
                  <CopyButton value={entryToPlainLine(selectedEntry)} label="Copia riga" />
                </div>
              </div>

              <div className={styles.inspectorFoot}>
                <Lock size={13} aria-hidden="true" />
                <span>Corpi e valori dei segreti non entrano mai nel Registro.</span>
              </div>
            </aside>
          </>
        ) : null}
      </div>
    </div>
  );
}
