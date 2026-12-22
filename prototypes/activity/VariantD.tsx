/**
 * Variant D — "C senza grafico + Ispettore a destra"
 * Keeps Variant C's collapsible left facet rail and comfortable density (no density toggle),
 * removes the histogram completely in favour of removable active-filter chips, and opens a
 * resizable right-hand Inspector pane with ↑/↓ keyboard stepping.
 */

import {
  AlertTriangle,
  ExternalLink,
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
import { useEffect, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";

import {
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
import styles from "./VariantD.module.css";

interface VariantDProps {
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

const OUTCOME_CHIP: Record<string, string> = {
  ok: "Esito: Consentiti / OK",
  blocked: "Esito: Bloccati / Rifiutati",
  error: "Esito: Errori / Rete giù",
};

const ENV_CHIP: Record<string, string> = {
  collaudo: "Ambiente: Collaudo",
  produzione: "Ambiente: Produzione",
  rete: "Ambiente: Rete e Desk",
};

const PRESET_CHIP: Record<string, string> = {
  "5m": "Ultimi 5 min",
  "15m": "Ultimi 15 min",
  "1h": "Ultima ora",
};

export function VariantD({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantDProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(focusRowId);
  const [inspectorW, setInspectorW] = useState(390);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (focusRowId !== null) setSelectedId(focusRowId);
  }, [focusRowId]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      setInspectorW(Math.max(320, Math.min(580, Math.round(window.innerWidth - ev.clientX - 20))));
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
  const visible = useMemo(
    () => [...filterEntries(rows, filters, latestAt)].reverse(),
    [rows, filters, latestAt],
  );
  const selectedEntry = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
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

  const activeChips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.outcomeGroup && filters.outcomeGroup !== "all") {
    activeChips.push({
      key: "outcome",
      label: OUTCOME_CHIP[filters.outcomeGroup] ?? filters.outcomeGroup,
      clear: () => onFiltersChange({ ...filters, outcomeGroup: "all" }),
    });
  }
  if (filters.envFilter && filters.envFilter !== "all") {
    activeChips.push({
      key: "env",
      label: ENV_CHIP[filters.envFilter] ?? filters.envFilter,
      clear: () => onFiltersChange({ ...filters, envFilter: "all" }),
    });
  }
  if (filters.fromTime || filters.toTime) {
    activeChips.push({
      key: "range",
      label: `Orario: ${filters.fromTime || "inizio"} – ${filters.toTime || "ora"}`,
      clear: () => onFiltersChange({ ...filters, timePreset: "all", fromTime: "", toTime: "" }),
    });
  } else if (filters.timePreset !== "all") {
    activeChips.push({
      key: "preset",
      label: PRESET_CHIP[filters.timePreset] ?? filters.timePreset,
      clear: () => onFiltersChange({ ...filters, timePreset: "all" }),
    });
  }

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
          onFiltersChange={onFiltersChange}
          onResetAll={resetAll}
        />
      ) : null}

      <div className={styles.mainCol}>
        {/* Crisp top toolbar — always comfortable density, no density switch */}
        <div className={styles.topToolbar}>
          <button
            type="button"
            className={styles.barBtn}
            onClick={() => setRailOpen((v) => !v)}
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

        {/* Active filter chips + count bar (replaces histogram) */}
        <div className={styles.statusStrip}>
          <span className={styles.countText}>
            <strong>{visible.length}</strong> di {rows.length} righe
          </span>
          {activeChips.map((chip) => (
            <span key={chip.key} className={styles.activeChip}>
              <span>{chip.label}</span>
              <button
                type="button"
                className={styles.chipX}
                onClick={chip.clear}
                aria-label={`Rimuovi filtro ${chip.label}`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ))}
          {selectedEntry ? (
            <span className={styles.kbdHint}>Usa ↑ / ↓ per scorrere le righe</span>
          ) : (
            <span className={styles.kbdHint}>Clicca una riga per aprire i dettagli a destra</span>
          )}
        </div>

        {/* Master list + Resizable right Inspector */}
        <div
          className={`${styles.split} ${selectedEntry ? styles.splitOpen : ""}`}
          style={
            selectedEntry ? { gridTemplateColumns: `minmax(0, 1fr) 8px ${inspectorW}px` } : undefined
          }
        >
          <div className={styles.listCard}>
            <div className={styles.listHead} aria-hidden="true">
              <span>Ora</span>
              <span>Origine</span>
              <span>Evento / Richiesta</span>
              <span>Esito</span>
              <span className={styles.headDur}>Durata</span>
            </div>

            {visible.length === 0 ? (
              <div className={styles.empty}>
                <p className={styles.emptyTitle}>Nessuna riga corrisponde ai filtri</p>
                <p className={styles.emptySub}>Allarga le faccette a sinistra o azzera la ricerca.</p>
                <button type="button" className="btn" onClick={resetAll}>
                  Azzera filtri
                </button>
              </div>
            ) : (
              <div className={styles.listRows} role="listbox" aria-label="Righe del Registro">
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
                        <span className={styles.rowLine1}>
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
                        {entry.reason ? (
                          <span className={styles.rowReason}>
                            <RichText text={entry.reason} query={filters.query} />
                          </span>
                        ) : null}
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

          {selectedEntry ? (
            <>
              <div
                className={styles.resizeHandle}
                role="separator"
                aria-orientation="vertical"
                aria-label="Ridimensiona pannello dettagli"
                tabIndex={0}
                onPointerDown={onStartResize}
                onDoubleClick={() => setInspectorW(390)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") setInspectorW((w) => Math.min(580, w + 24));
                  if (e.key === "ArrowRight") setInspectorW((w) => Math.max(320, w - 24));
                }}
              />
              <aside className={styles.inspector} aria-label="Dettagli riga selezionata">
                <div className={styles.inspHead}>
                  <div className={styles.inspTitle}>
                    <OriginChip kind={selectedEntry.kind} />
                    <span className={styles.inspTime}>{formatFullDateTime(selectedEntry.at)}</span>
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

                <div className={styles.inspBody}>
                  <div className={styles.inspOutcome}>
                    <EntryOutcomeBadge entry={selectedEntry} />
                    <EnvTag env={selectedEntry.environment} />
                    {selectedEntry.duration !== undefined ? (
                      <span className={styles.inspDur}>{formatSeconds(selectedEntry.duration)}</span>
                    ) : null}
                  </div>

                  {selectedEntry.url ? (
                    <div className={styles.urlBox}>
                      <div className={styles.urlHead}>
                        {selectedEntry.method ? <MethodTag method={selectedEntry.method} /> : null}
                        <span className={styles.urlLabel}>URL</span>
                        <CopyButton value={selectedEntry.url} label="Copia URL" />
                      </div>
                      <code className={styles.urlText}>
                        <RichText text={selectedEntry.url} query={filters.query} />
                      </code>
                    </div>
                  ) : (
                    <p className={styles.deskSummary}>
                      <RichText text={selectedEntry.summary} query={filters.query} />
                    </p>
                  )}

                  {selectedEntry.reason ? (
                    <div className={styles.reasonBox}>
                      <AlertTriangle size={15} aria-hidden="true" />
                      <div>
                        <div className={styles.reasonTitle}>Motivo</div>
                        <div className={styles.reasonText}>
                          <RichText text={selectedEntry.reason} query={filters.query} />
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedEntry.detail ? <p className={styles.noteBox}>{selectedEntry.detail}</p> : null}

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
                        <dd className={styles.kvCopy}>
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
                          {formatBytes(selectedEntry.bytesOut)} ↑ · {formatBytes(selectedEntry.bytesIn)} ↓
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className={styles.inspActions}>
                    {selectedEntry.callId ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => onJump(`Chiamate · Cronologia #${selectedEntry.callId}`)}
                      >
                        <Send size={13} aria-hidden="true" />
                        <span>Cronologia</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </button>
                    ) : null}
                    {selectedEntry.transaction ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => onJump(`Transaction · ${selectedEntry.transaction}`)}
                      >
                        <Route size={13} aria-hidden="true" />
                        <span>Percorso</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </button>
                    ) : null}
                    {selectedEntry.confirmationId ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => onJump(`Conferme · #${selectedEntry.confirmationId}`)}
                      >
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span>Conferme</span>
                      </button>
                    ) : null}
                    <CopyButton value={entryToPlainLine(selectedEntry)} label="Copia riga" />
                  </div>
                </div>

                <div className={styles.inspFoot}>
                  <Lock size={13} aria-hidden="true" />
                  <span>Corpi e valori dei segreti non entrano mai nel Registro.</span>
                </div>
              </aside>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
