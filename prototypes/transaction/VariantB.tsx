/**
 * Variant B — "Cascata temporale" (Distributed Trace Waterfall)
 * Full-width Jaeger/Tempo-inspired timing waterfall with a relative millisecond ruler,
 * real offset+duration Gantt bars (exposing retry backoffs & bottlenecks), quick path
 * filters (Tutti / Solo errori / Esterne), collapsible top drawer for Trova, and clean
 * inline tabbed RecordInspector expansion under the selected span.
 */

import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Filter,
  FlaskConical,
  Globe2,
  Layers,
  Link2,
  Search,
  Server,
  Tag,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { EmptyAndErrorState } from "./EmptyAndErrorState";
import { TIME_WINDOWS } from "./fakeData";
import {
  findFirstBadRow,
  formatElapsed,
  formatElapsedCompact,
  formatMsTime,
  formatShortTime,
  kindLabel,
  statusTone,
} from "./jsonHighlight";
import { RecordInspector } from "./RecordInspector";
import { SectionTopBar } from "./SectionTopBar";
import shared from "./shared.module.css";
import { TrovaPanel } from "./TrovaPanel";
import type { ExchangeKind, TransactionActions, TransactionPrototypeState, TransactionRow } from "./types";
import styles from "./VariantB.module.css";

interface VariantBProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  pendingConfirmations: number;
}

type PathFilterMode = "all" | "errors" | "external";

interface WaterfallItem {
  id: string;
  exchangeName: string;
  exchangeKind: ExchangeKind;
  deployedVersion?: string;
  row: TransactionRow;
  depth: number;
  isFirstBad: boolean;
  offsetMs: number;
  durationMs: number;
}

function KindIcon({ kind }: { kind: ExchangeKind }) {
  if (kind === "gateway") return <Globe2 size={13} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={13} aria-hidden="true" />;
  return <Server size={13} aria-hidden="true" />;
}

export function VariantB({ state, actions, pendingConfirmations }: VariantBProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [trovaOpen, setTrovaOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<PathFilterMode>("all");
  const [searchText, setSearchText] = useState("");
  const [collapsedExchanges, setCollapsedExchanges] = useState<Record<string, boolean>>({});

  const firstBad = useMemo(() => findFirstBadRow(state.data), [state.data]);

  const { items, totalSpanMs } = useMemo(() => {
    if (!state.data || state.data.exchanges.length === 0) {
      return { items: [] as WaterfallItem[], totalSpanMs: 1 };
    }
    const flat: {
      exchangeName: string;
      exchangeKind: ExchangeKind;
      deployedVersion?: string;
      row: TransactionRow;
      depth: number;
      idx: number;
    }[] = [];
    let minStart = Infinity;
    let maxEnd = 0;

    state.data.exchanges.forEach((ex, exIdx) => {
      ex.rows.forEach((row, rIdx) => {
        const startMs = row.at * 1000;
        const dur = row.elapsed ?? 0;
        if (startMs < minStart) minStart = startMs;
        if (startMs + dur > maxEnd) maxEnd = startMs + dur;
        const depth = ex.kind === "gateway" ? 0 : ex.kind === "bff" ? (rIdx === 0 ? 1 : 2) : 2;
        flat.push({
          exchangeName: ex.name,
          exchangeKind: ex.kind,
          deployedVersion: rIdx === 0 ? ex.deployedVersion : undefined,
          row,
          depth,
          idx: exIdx * 100 + rIdx,
        });
      });
    });

    const span = Math.max(10, Math.round(maxEnd - minStart));
    const mapped: WaterfallItem[] = flat.map((f) => ({
      id: `${f.row.records.join(",")}-${f.idx}`,
      exchangeName: f.exchangeName,
      exchangeKind: f.exchangeKind,
      deployedVersion: f.deployedVersion,
      row: f.row,
      depth: f.depth,
      isFirstBad: Boolean(state.data!.first_bad && f.row.records.includes(state.data!.first_bad)),
      offsetMs: Math.max(0, Math.round(f.row.at * 1000 - minStart)),
      durationMs: f.row.elapsed ?? 0,
    }));

    return { items: mapped, totalSpanMs: span };
  }, [state.data]);

  useEffect(() => {
    setExpandedId(null);
    setFilterMode("all");
    setSearchText("");
    setCollapsedExchanges({});
  }, [state.data?.id, state.scenario]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (collapsedExchanges[item.exchangeName] && item.depth === 2) return false;
      if (filterMode === "errors" && !item.row.bad && item.row.level !== "WARN") return false;
      if (filterMode === "external" && item.depth < 2 && item.exchangeKind !== "provider") return false;
      if (q) {
        const hay = `${item.exchangeName} ${item.row.who} ${item.row.what} ${item.row.error_code ?? ""} ${item.row.status ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterMode, searchText, collapsedExchanges]);

  const badCount = useMemo(() => items.filter((i) => i.row.bad).length, [items]);
  const availableWindows = TIME_WINDOWS.filter((w) => w.id !== "around" || state.activeAt !== null);
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0 && !state.error);

  const jumpToFirstBad = () => {
    const match = items.find((i) => i.isFirstBad);
    if (!match) return;
    setFilterMode("all");
    setSearchText("");
    setCollapsedExchanges({});
    setExpandedId(match.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`wf-row-${match.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(totalSpanMs * f));

  return (
    <div className={styles.page}>
      <SectionTopBar state={state} actions={actions} pendingConfirmations={pendingConfirmations} />

      {/* Search & environment strip */}
      <div className={styles.toolbar}>
        <form
          className={styles.idForm}
          onSubmit={(e) => {
            e.preventDefault();
            actions.onExamine(state.typedId, state.environment, null);
          }}
        >
          <div className={styles.idWrap}>
            <input
              type="text"
              className={`${shared.input} ${styles.idInput} mono`}
              value={state.typedId}
              onChange={(e) => actions.onTypedIdChange(e.target.value)}
              placeholder="Transaction ID"
              aria-label="Transaction ID"
              spellCheck={false}
              autoComplete="off"
            />
            {state.activeId ? (
              <button
                type="button"
                className={styles.copyIconBtn}
                onClick={actions.onCopyId}
                title="Copia transaction id"
                aria-label="Copia transaction id"
              >
                {state.copiedId ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              </button>
            ) : null}
          </div>
          <button type="submit" className={`${shared.btnSm} ${shared.btnSmPrimary} ${styles.tallBtn}`}>
            Esamina
          </button>
        </form>

        <div className={shared.segmented} role="group" aria-label="Ambiente">
          <button
            type="button"
            className={`${shared.segBtn} ${state.environment === "collaudo" ? shared.segBtnActive : ""}`}
            aria-pressed={state.environment === "collaudo"}
            onClick={() => actions.onEnvironmentChange("collaudo")}
          >
            <FlaskConical size={13} aria-hidden="true" />
            Collaudo
          </button>
          <button
            type="button"
            className={`${shared.segBtn} ${state.environment === "produzione" ? shared.segBtnProdActive : ""}`}
            aria-pressed={state.environment === "produzione"}
            onClick={() => actions.onEnvironmentChange("produzione")}
          >
            <AlertTriangle size={13} aria-hidden="true" />
            Produzione
          </button>
        </div>

        <select
          className={shared.select}
          aria-label="Finestra temporale"
          value={state.window}
          onChange={(e) => actions.onWindowChange(e.target.value as typeof state.window)}
        >
          {availableWindows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>

        <span className={shared.topGrow} />

        <button
          type="button"
          className={`${shared.btnSm} ${trovaOpen ? shared.btnSmPrimary : ""}`}
          aria-expanded={trovaOpen}
          onClick={() => setTrovaOpen((v) => !v)}
        >
          <Search size={14} aria-hidden="true" />
          Trova la transaction
          {trovaOpen ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        </button>
      </div>

      {/* Collapsible top drawer for Trova */}
      {trovaOpen ? (
        <section className={styles.trovaDrawer} aria-label="Trova la transaction">
          <TrovaPanel
            environment={state.environment}
            activeId={state.activeId}
            mode="drawer"
            onPick={(c) => {
              actions.onPickCandidate(c);
              setTrovaOpen(false);
            }}
          />
        </section>
      ) : null}

      {/* Content */}
      <div className={styles.canvas}>
        {!hasPath ? (
          <EmptyAndErrorState state={state} actions={actions} onOpenTrova={() => setTrovaOpen(true)} />
        ) : (
          <>
            {/* Compact summary strip: total duration, spans, errors, linked calls, jump-to-first-bad */}
            <div className={styles.kpiStrip}>
              <div className={styles.kpiGroup}>
                <span className={styles.kpiItem}>
                  Durata totale <b>{formatElapsed(totalSpanMs)}</b>
                </span>
                <span className={styles.kpiDot} aria-hidden="true" />
                <span className={styles.kpiItem}>
                  Record <b>{state.data!.total}</b>
                </span>
                <span className={styles.kpiDot} aria-hidden="true" />
                <span className={styles.kpiItem}>
                  Servizi <b>{state.data!.exchanges.length}</b>
                </span>
                {badCount > 0 ? (
                  <>
                    <span className={styles.kpiDot} aria-hidden="true" />
                    <span className={`${styles.kpiItem} ${styles.kpiBad}`}>
                      <AlertCircle size={14} aria-hidden="true" />
                      <b>{badCount}</b> {badCount === 1 ? "anomalia" : "anomalie"}
                    </span>
                  </>
                ) : null}
              </div>

              <div className={styles.kpiActions}>
                {state.linkedCalls.map((c) => (
                  <a key={c.id} href="#/calls" className={shared.linkedCallPill}>
                    <Link2 size={12} aria-hidden="true" />
                    Chiamata {formatShortTime(c.at)} ({c.status ?? "err"})
                  </a>
                ))}

                {firstBad ? (
                  <button type="button" className={`${shared.btnSm} ${styles.jumpBadBtn}`} onClick={jumpToFirstBad}>
                    <AlertCircle size={13} aria-hidden="true" />
                    Salta al 1° errore
                  </button>
                ) : null}
              </div>
            </div>

            {state.data!.messages.map((m, idx) => (
              <div key={idx} className={shared.noticeWarn} role="status">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{m.text}</span>
              </div>
            ))}

            {state.data!.cut ? (
              <div className={shared.noticeWarn} role="status">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  Mostrati solo i primi{" "}
                  {state.data!.exchanges.flatMap((x) => x.rows).flatMap((r) => r.records).length} record di{" "}
                  {state.data!.total}.
                </span>
              </div>
            ) : null}

            {/* Path filter bar */}
            <div className={styles.filterBar}>
              <div className={shared.segmented} role="group" aria-label="Filtra righe del percorso">
                {(
                  [
                    ["all", `Tutti (${items.length})`],
                    ["errors", `Solo errori (${badCount})`],
                    ["external", "Chiamate esterne"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`${shared.segBtn} ${filterMode === mode ? shared.segBtnActive : ""}`}
                    onClick={() => setFilterMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className={styles.pathSearchWrap}>
                <Filter size={13} className={styles.pathSearchIcon} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.pathSearchInput}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Filtra nel percorso (BFF, operazione, errore…)"
                  aria-label="Filtra nel percorso"
                />
              </div>
            </div>

            {/* Waterfall table */}
            <div className={styles.waterfall} role="table" aria-label="Cascata temporale del percorso">
              <div className={styles.wfHead} role="row">
                <div className={styles.wfColService} role="columnheader">
                  Servizio e operazione
                </div>
                <div className={styles.wfColStatus} role="columnheader">
                  Esito
                </div>
                <div className={styles.wfColTimeline} role="columnheader">
                  <div className={styles.ruler}>
                    {ticks.map((ms, idx) => (
                      <span
                        key={idx}
                        className={styles.rulerTick}
                        style={{ left: `${idx * 25}%` }}
                      >
                        {ms === 0 ? "0 ms" : `${ms} ms`}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {filteredItems.map((item) => {
                const isOpen = expandedId === item.id;
                const tone = statusTone(item.row.status, item.row.bad);
                const leftPct = Math.min(97, (item.offsetMs / totalSpanMs) * 100);
                const widthPct =
                  item.durationMs > 0
                    ? Math.max(1.2, Math.min(100 - leftPct, (item.durationMs / totalSpanMs) * 100))
                    : 0;
                const isBffHeader = item.exchangeKind === "bff" && item.depth === 1;
                const isCollapsed = Boolean(collapsedExchanges[item.exchangeName]);

                return (
                  <div key={item.id} id={`wf-row-${item.id}`} className={styles.wfGroup}>
                    <div
                      role="row"
                      className={`${styles.wfRow} ${item.row.bad ? styles.wfRowBad : ""} ${
                        item.isFirstBad ? styles.wfRowFirst : ""
                      } ${isOpen ? styles.wfRowOpen : ""}`}
                    >
                      <div
                        className={styles.wfColService}
                        role="cell"
                        style={{ paddingLeft: `${12 + item.depth * 20}px` }}
                      >
                        {isBffHeader ? (
                          <button
                            type="button"
                            className={styles.treeToggle}
                            aria-label={isCollapsed ? `Espandi ${item.exchangeName}` : `Comprimi ${item.exchangeName}`}
                            onClick={() =>
                              setCollapsedExchanges((prev) => ({
                                ...prev,
                                [item.exchangeName]: !prev[item.exchangeName],
                              }))
                            }
                          >
                            {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                          </button>
                        ) : (
                          <span className={styles.treeSpacer} aria-hidden="true" />
                        )}

                        <button
                          type="button"
                          className={styles.spanBtn}
                          aria-expanded={isOpen}
                          onClick={() => setExpandedId(isOpen ? null : item.id)}
                        >
                          <span
                            className={`${styles.kindDot} ${
                              item.exchangeKind === "gateway"
                                ? styles.dotGw
                                : item.exchangeKind === "bff"
                                  ? styles.dotBff
                                  : styles.dotProv
                            }`}
                            title={kindLabel(item.exchangeKind)}
                          >
                            <KindIcon kind={item.exchangeKind} />
                          </span>

                          <span className={styles.spanLabels}>
                            <span className={styles.spanTop}>
                              <span className={styles.spanWho}>{item.row.who}</span>
                              {item.deployedVersion ? (
                                <span className={shared.versionTag}>
                                  <Tag size={10} aria-hidden="true" />
                                  {item.deployedVersion}
                                </span>
                              ) : null}
                              {item.row.attempt ? (
                                <span className={shared.attemptBadge}>tent. {item.row.attempt}</span>
                              ) : null}
                              {item.isFirstBad ? (
                                <span className={shared.firstBadBadge}>
                                  <AlertCircle size={10} aria-hidden="true" />
                                  1° errore
                                </span>
                              ) : null}
                            </span>
                            <span className={styles.spanWhat} title={item.row.what}>
                              {item.row.what}
                            </span>
                          </span>
                        </button>
                      </div>

                      <div className={styles.wfColStatus} role="cell" onClick={() => setExpandedId(isOpen ? null : item.id)}>
                        {item.row.status !== null ? (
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
                            {tone === "ok" ? (
                              <CheckCircle2 size={11} aria-hidden="true" />
                            ) : (
                              <XCircle size={11} aria-hidden="true" />
                            )}
                            {item.row.status}
                          </span>
                        ) : item.row.level ? (
                          <span
                            className={`${shared.statusBadge} ${
                              item.row.level === "ERROR" ? shared.statusBad : shared.statusWarn
                            }`}
                          >
                            {item.row.level}
                          </span>
                        ) : (
                          <span className={styles.mutedMono}>…</span>
                        )}
                        {item.row.error_code ? (
                          <code className={styles.wfErrCode} title={item.row.error_code}>
                            {item.row.error_code}
                          </code>
                        ) : null}
                      </div>

                      <div
                        className={styles.wfColTimeline}
                        role="cell"
                        onClick={() => setExpandedId(isOpen ? null : item.id)}
                      >
                        <div className={styles.trackArea}>
                          {/* Vertical quarter gridlines */}
                          <span className={styles.gridLine} style={{ left: "25%" }} aria-hidden="true" />
                          <span className={styles.gridLine} style={{ left: "50%" }} aria-hidden="true" />
                          <span className={styles.gridLine} style={{ left: "75%" }} aria-hidden="true" />

                          {item.durationMs > 0 ? (
                            <div
                              className={`${styles.ganttBar} ${
                                item.row.bad
                                  ? styles.barBad
                                  : item.exchangeKind === "gateway"
                                    ? styles.barGw
                                    : item.depth === 1
                                      ? styles.barBff
                                      : styles.barExt
                              }`}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              title={`${formatMsTime(item.row.at)} · +${item.offsetMs} ms · durata ${item.durationMs} ms`}
                            />
                          ) : (
                            <span
                              className={`${styles.eventDiamond} ${item.row.bad ? styles.diamondBad : styles.diamondWarn}`}
                              style={{ left: `${leftPct}%` }}
                              title={`Evento puntuale a +${item.offsetMs} ms (${formatMsTime(item.row.at)})`}
                            />
                          )}

                          <span className={styles.barLabel}>
                            +{item.offsetMs} ms
                            {item.row.elapsed !== null ? ` · ${formatElapsedCompact(item.row.elapsed)}` : ""}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Inline tabbed inspector right under the clicked span */}
                    {isOpen ? (
                      <div className={styles.inlineInspector}>
                        <RecordInspector
                          row={item.row}
                          exchangeName={item.exchangeName}
                          isFirstBad={item.isFirstBad}
                          onClose={() => setExpandedId(null)}
                          onNotify={actions.onNotify}
                          compact
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {filteredItems.length === 0 ? (
                <div className={styles.wfEmpty}>Nessuna riga corrisponde ai filtri attivi.</div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
