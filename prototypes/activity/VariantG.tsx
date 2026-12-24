/**
 * Variant G — "Sintesi scelta (C + D + E)" (Winning Activity UI for 1:1 porting in #43).
 * - Base from Variant C: collapsible left facet rail (Origine with Corsia utente off by default,
 *   mutually exclusive Esito e guardia, Ambiente, Finestra temporale) and always comfortable density
 *   (no density toggle).
 * - Top area from Variant D: no histogram and no duplicated KPI strip — compact results count +
 *   removable active-filter chips above clean column headers (Ora · Origine · Evento / Richiesta · Esito · Durata).
 * - Event expansion from Variant E: polished inline structured card directly beneath the clicked row
 *   (bordered URL strip + Copy URL, error/refusal reason banner, readable metadata grid, cross-section
 *   jump pills, Copy row, privacy note) with zero collision with Chat or Confirmations panels (960–2560 px).
 */

import {
  AlertTriangle,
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
import styles from "./VariantG.module.css";

interface VariantGProps {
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

export function VariantG({
  rows,
  filters,
  onFiltersChange,
  paused,
  onTogglePaused,
  pendingLiveCount,
  onFlushLive,
  focusRowId,
  onJump,
}: VariantGProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [openRowId, setOpenRowId] = useState<number | null>(focusRowId);

  useEffect(() => {
    if (focusRowId !== null) setOpenRowId(focusRowId);
  }, [focusRowId]);

  const latestAt = useMemo(() => rows.reduce((m, r) => Math.max(m, r.at), 0), [rows]);
  const visible = useMemo(
    () => [...filterEntries(rows, filters, latestAt)].reverse(),
    [rows, filters, latestAt],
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
        {/* Top toolbar — always comfortable density, no histogram or density toggle */}
        <div className={styles.topToolbar}>
          <button
            type="button"
            className={styles.barBtn}
            onClick={() => setRailOpen((v) => !v)}
          >
            {railOpen ? (
              <PanelLeftClose size={15} aria-hidden="true" />
            ) : (
              <PanelLeftOpen size={15} aria-hidden="true" />
            )}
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

        {/* Clean results count + removable active-filter chips (Variant D header) */}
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
        </div>

        {/* Structured table with column headers + polished inline card expansion (Variant E) */}
        <div className={styles.listCard}>
          <div className={styles.listHead} aria-hidden="true">
            <span />
            <span>Ora</span>
            <span>Origine</span>
            <span>Evento / Richiesta</span>
            <span>Esito</span>
            <span className={styles.headDur}>Durata</span>
          </div>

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

                    {/* Polished inline structured card */}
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
                              <span className={styles.metaVal}>
                                {RULE_LABEL[entry.rule] ?? entry.rule}
                              </span>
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
                                <CopyButton
                                  value={entry.transaction}
                                  label="Copia transaction"
                                  compact
                                />
                              </span>
                            </div>
                          ) : null}
                          {entry.bytesOut !== undefined ? (
                            <div className={styles.metaCell}>
                              <span className={styles.metaKey}>Traffico</span>
                              <span className={styles.metaVal}>
                                {formatBytes(entry.bytesOut)} inviati ·{" "}
                                {formatBytes(entry.bytesIn)} ricevuti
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
