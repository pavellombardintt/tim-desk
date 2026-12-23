/**
 * Variant D — "Sintesi E2E" (C + A + B synthesis, refined)
 * Includes 3 switchable Hop-Map layouts so the user can compare them side by side
 * across short (2 hops), parallel (3 BFFs), and deep (6 hops) chains:
 *   1. left-tree     : Full-height Inspector on right; branching L->R tree inside left column
 *   2. compact-top   : Slim 2-col top band (compact tree left + diagnosis/summary right, zero dead space)
 *   3. vertical-tree : Full-height Inspector on right; indented vertical tree in left col (zero horizontal scroll)
 */

import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Filter,
  FlaskConical,
  Globe2,
  Layers,
  Link2,
  Maximize2,
  MessageSquare,
  PanelLeftClose,
  RefreshCw,
  Search,
  Server,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { EmptyAndErrorState } from "./EmptyAndErrorState";
import { getRecordFields, TIME_WINDOWS } from "./fakeData";
import { HopMapTree } from "./HopMapTree";
import { buildHopTree, treeMetrics } from "./hopTree";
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
import styles from "./VariantD.module.css";

interface VariantDProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  pendingConfirmations: number;
}

function KindIcon({ kind, size = 14 }: { kind: ExchangeKind; size?: number }) {
  if (kind === "gateway") return <Globe2 size={size} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={size} aria-hidden="true" />;
  return <Server size={size} aria-hidden="true" />;
}

type TrovaShape = "drawer" | "dialog" | "rail";
type ActionsPlacement = "toolbar" | "topbar";

export function VariantD({ state, actions, pendingConfirmations }: VariantDProps) {
  const [trovaOpen, setTrovaOpen] = useState(() => !state.activeId);
  const [trovaShape, setTrovaShape] = useState<TrovaShape>("drawer");
  const [actionsPlacement, setActionsPlacement] = useState<ActionsPlacement>("toolbar");
  const [mapCollapsed, setMapCollapsed] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [mapScroll, setMapScroll] = useState<{ canLeft: boolean; canRight: boolean; scrollBy: (d: number) => void }>({
    canLeft: false,
    canRight: false,
    scrollBy: () => {},
  });

  const [focusedService, setFocusedService] = useState<string | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [pathFilter, setPathFilter] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandedModalOpen, setExpandedModalOpen] = useState(false);
  const [inspectorW, setInspectorW] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);

  const handleMapScrollState = useCallback(
    (next: { canLeft: boolean; canRight: boolean; scrollBy: (d: number) => void }) => {
      setMapScroll((prev) =>
        prev.canLeft === next.canLeft && prev.canRight === next.canRight ? prev : next,
      );
    },
    [],
  );

  const firstBad = useMemo(() => findFirstBadRow(state.data), [state.data]);
  const hopRoots = useMemo(() => buildHopTree(state.data), [state.data]);
  const metrics = useMemo(() => treeMetrics(hopRoots), [hopRoots]);

  useEffect(() => {
    if (!state.activeId && !state.error) {
      setTrovaOpen(true);
    }
  }, [state.activeId, state.error]);

  const allRows = useMemo(() => {
    if (!state.data) return [];
    const list: { key: string; row: TransactionRow; exchangeName: string; isFirstBad: boolean }[] = [];
    for (const ex of state.data.exchanges) {
      for (const row of ex.rows) {
        const key = row.records.join(",");
        list.push({
          key,
          row,
          exchangeName: ex.name,
          isFirstBad: Boolean(state.data.first_bad && row.records.includes(state.data.first_bad)),
        });
      }
    }
    return list;
  }, [state.data]);

  useEffect(() => {
    setFocusedService(null);
    setOnlyErrors(false);
    setPathFilter("");
    setExpandedModalOpen(false);
    setMapModalOpen(false);
    setSelectedKey(null);
  }, [state.data?.id, state.scenario]);

  const selectedEntry = useMemo(
    () => allRows.find((item) => item.key === selectedKey) ?? null,
    [allRows, selectedKey],
  );

  const badCount = useMemo(() => allRows.filter((item) => item.row.bad).length, [allRows]);

  const maxElapsed = useMemo(() => {
    let m = 1;
    for (const item of allRows) {
      if (item.row.elapsed && item.row.elapsed > m) m = item.row.elapsed;
    }
    return m;
  }, [allRows]);

  const firstBadDetailNote = useMemo(() => {
    if (!firstBad || !state.data?.first_bad) return null;
    const rec = getRecordFields(state.data.first_bad);
    const desc = rec.fields["Evento.error_description"] ?? rec.fields["Evento.message"];
    return typeof desc === "string" && desc.trim() ? desc.trim() : null;
  }, [firstBad, state.data?.first_bad]);

  const e2eVerdict = useMemo(() => {
    if (!state.data || state.data.exchanges.length === 0) return null;
    const gwRow = state.data.exchanges.find((x) => x.kind === "gateway")?.rows[0] ?? allRows[0]?.row;
    const finalStatus = gwRow?.status ?? null;
    const totalMs = gwRow?.elapsed ?? null;

    if (state.incoming) {
      return {
        tone: "warn" as const,
        text: "Transaction in corso: alcuni log potrebbero non essere ancora arrivati su Kibana.",
      };
    }
    if (state.data.messages.some((m) => m.kind === "gateway_refused")) {
      return {
        tone: "bad" as const,
        text: `Bloccata dal gateway (${gwRow?.error_code ?? finalStatus}): nessun BFF è stato raggiunto.`,
      };
    }
    if (state.data.missing.length > 0) {
      return {
        tone: "bad" as const,
        text: `Risposta finale HTTP ${finalStatus ?? "errore"}, ma ${state.data.missing.join(", ")} non ha lasciato righe in Kibana.`,
      };
    }
    if (finalStatus !== null && finalStatus >= 200 && finalStatus < 300 && badCount > 0) {
      return {
        tone: "warn" as const,
        text: `Risposta finale ${finalStatus} OK (${formatElapsed(totalMs)}), ma con ${badCount} ${
          badCount === 1 ? "errore interno" : "errori interni"
        } (primo errore in ${firstBad?.exchangeName ?? "un servizio"}).`,
      };
    }
    if (finalStatus !== null && finalStatus >= 400) {
      return {
        tone: "bad" as const,
        text: `Fallita con HTTP ${finalStatus}${totalMs ? ` in ${formatElapsed(totalMs)}` : ""} · primo errore in ${
          firstBad?.exchangeName ?? "gateway"
        }.`,
      };
    }
    return {
      tone: "ok" as const,
      text: `Percorso regolare${finalStatus ? ` (HTTP ${finalStatus})` : ""}${
        totalMs ? ` in ${formatElapsed(totalMs)}` : ""
      }.`,
    };
  }, [state.data, state.incoming, allRows, badCount, firstBad]);

  const visibleExchanges = useMemo(() => {
    if (!state.data) return [];
    const q = pathFilter.trim().toLowerCase();
    return state.data.exchanges
      .filter((ex) => !focusedService || ex.name === focusedService)
      .map((ex) => ({
        ...ex,
        rows: ex.rows.filter((r) => {
          if (onlyErrors && !r.bad && r.level !== "WARN") return false;
          if (q) {
            const hay = `${ex.name} ${r.who} ${r.what} ${r.error_code ?? ""} ${r.status ?? ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }),
      }))
      .filter((ex) => ex.rows.length > 0);
  }, [state.data, focusedService, onlyErrors, pathFilter]);

  const visibleRowKeys = useMemo(
    () => visibleExchanges.flatMap((ex) => ex.rows.map((r) => r.records.join(","))),
    [visibleExchanges],
  );

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const box = splitRef.current?.getBoundingClientRect();
      if (!box) return;
      const next = Math.round(box.right - ev.clientX);
      setInspectorW(Math.max(380, Math.min(Math.round(box.width * 0.65), next)));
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

  const startResize = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  const handleRowKeyDown = (ev: KeyboardEvent<HTMLButtonElement>, currentKey: string) => {
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const idx = visibleRowKeys.indexOf(currentKey);
    if (idx === -1) return;
    const nextIdx = ev.key === "ArrowDown" ? Math.min(visibleRowKeys.length - 1, idx + 1) : Math.max(0, idx - 1);
    const nextKey = visibleRowKeys[nextIdx];
    setSelectedKey(nextKey);
    document.getElementById(`txd-row-${nextKey}`)?.focus();
  };

  const jumpToRow = (rowKey: string) => {
    setFocusedService(null);
    setOnlyErrors(false);
    setPathFilter("");
    setSelectedKey(rowKey);
    setMapModalOpen(false);
    window.requestAnimationFrame(() => {
      document.getElementById(`txd-row-${rowKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const availableWindows = TIME_WINDOWS.filter((w) => w.id !== "around" || state.activeAt !== null);
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0 && !state.error);

  const firstBadCard = firstBad ? (
    <div className={styles.firstBadCard} role="region" aria-label="Primo record andato male">
      <AlertCircle size={17} className={styles.firstBadIcon} aria-hidden="true" />
      <div className={styles.firstBadBody}>
        <div className={styles.firstBadTop}>
          <span className={styles.firstBadEyebrow}>Primo record andato male</span>
          <span className={styles.firstBadWhere}>
            <b>{firstBad.row.who}</b> · <code className="mono">{firstBad.row.what}</code>
            {firstBad.row.attempt ? ` (tent. ${firstBad.row.attempt})` : ""}
            {firstBad.row.status !== null ? ` · HTTP ${firstBad.row.status}` : ""}
          </span>
        </div>
        {firstBadDetailNote ? <div className={styles.firstBadDesc}>{firstBadDetailNote}</div> : null}
      </div>
      <div className={styles.firstBadActions}>
        <button type="button" className={`${shared.btnSm} ${styles.inspectBtn}`} onClick={() => jumpToRow(firstBad.rowKey)}>
          Ispeziona
        </button>
        <button type="button" className={shared.btnSm} onClick={actions.onOpenChat}>
          <MessageSquare size={13} aria-hidden="true" />
          Chat
        </button>
      </div>
    </div>
  ) : null;

  const hopMapCard = (
    <section className={styles.hopBox} aria-label="Mappa dei salti end-to-end">
      <div className={styles.hopHeader}>
        <button
          type="button"
          className={styles.collapseToggle}
          aria-expanded={!mapCollapsed}
          onClick={() => setMapCollapsed((c) => !c)}
          title={mapCollapsed ? "Mostra mappa dei salti" : "Comprimi mappa dei salti"}
        >
          {mapCollapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          {e2eVerdict ? (
            <span
              className={`${styles.verdict} ${
                e2eVerdict.tone === "ok"
                  ? styles.verdictOk
                  : e2eVerdict.tone === "warn"
                    ? styles.verdictWarn
                    : styles.verdictBad
              }`}
            >
              {e2eVerdict.tone === "ok" ? (
                <CheckCircle2 size={15} aria-hidden="true" />
              ) : e2eVerdict.tone === "warn" ? (
                <AlertTriangle size={15} aria-hidden="true" />
              ) : (
                <XCircle size={15} aria-hidden="true" />
              )}
              <span>{e2eVerdict.text}</span>
            </span>
          ) : null}
        </button>

        <div className={styles.hopHeaderRight}>
          {focusedService ? (
            <button type="button" className={shared.btnSm} onClick={() => setFocusedService(null)}>
              Tutti i servizi
            </button>
          ) : null}

          {!mapCollapsed && (mapScroll.canLeft || mapScroll.canRight) ? (
            <div className={styles.scrollNavGroup} aria-label="Scorri mappa dei salti">
              <button
                type="button"
                className={styles.scrollNavBtn}
                disabled={!mapScroll.canLeft}
                aria-label="Scorri mappa a sinistra"
                title="Scorri mappa a sinistra"
                onClick={() => mapScroll.scrollBy(-260)}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.scrollNavBtn}
                disabled={!mapScroll.canRight}
                aria-label="Scorri mappa a destra"
                title="Scorri mappa a destra"
                onClick={() => mapScroll.scrollBy(260)}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {!mapCollapsed ? (
            <button
              type="button"
              className="btn icon"
              style={{ width: 28, height: 28 }}
              aria-label="Espandi mappa a schermo intero"
              title={`Espandi mappa (${metrics.nodeCount} nodi, profondità ${metrics.maxDepth})`}
              onClick={() => setMapModalOpen(true)}
            >
              <Maximize2 size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {!mapCollapsed ? (
        <HopMapTree
          roots={hopRoots}
          mode="left-tree"
          focusedService={focusedService}
          onFocusService={setFocusedService}
          onJumpToRow={jumpToRow}
          onScrollStateChange={handleMapScrollState}
        />
      ) : null}
    </section>
  );

  const noticesBlock = (
    <>
      {state.data?.messages.map((m, idx) => (
        <div key={idx} className={shared.noticeWarn} role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{m.text}</span>
        </div>
      ))}
      {state.data?.cut ? (
        <div className={shared.noticeWarn} role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            Percorso troncato: questa transaction ha {state.data.total.toLocaleString("it-IT")} record su Kibana,
            vengono mostrati solo i primi 1.000.
          </span>
        </div>
      ) : null}
    </>
  );

  return (
    <div className={styles.page}>
      <SectionTopBar
        state={state}
        actions={actions}
        pendingConfirmations={pendingConfirmations}
        showTransactionActions={actionsPlacement === "topbar"}
      />

      {/* Temporary prototype comparison strip */}
      <div className={styles.protoCompareStrip} role="region" aria-label="Alternative in confronto">
        <span className={styles.protoCompareLabel}>Confronto:</span>
        <span className={styles.protoCompareSub}>Trova</span>
        <div className={styles.modeSwitch} role="group" aria-label="Forma di Trova la transaction">
          {(
            [
              ["drawer", "1. Cassetto"],
              ["dialog", "2. Modale"],
              ["rail", "3. Rail sx (360 px)"],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className={`${styles.modeBtn} ${trovaShape === id ? styles.modeBtnActive : ""}`}
              onClick={() => {
                setTrovaShape(id);
                setTrovaOpen(true);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <span className={styles.toolbarSep} aria-hidden="true" />

        <span className={styles.protoCompareSub}>Aggiorna / Copia</span>
        <div className={styles.modeSwitch} role="group" aria-label="Posizione Aggiorna e Copia riepilogo">
          {(
            [
              ["toolbar", "In toolbar"],
              ["topbar", "In barra alta"],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className={`${styles.modeBtn} ${actionsPlacement === id ? styles.modeBtnActive : ""}`}
              onClick={() => setActionsPlacement(id)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.toolbar}>
        <button
          type="button"
          className={`${shared.btnSm} ${styles.tallBtn} ${trovaOpen ? shared.btnSmPrimary : ""}`}
          aria-expanded={trovaOpen}
          onClick={() => setTrovaOpen((v) => !v)}
        >
          {trovaOpen && trovaShape === "rail" ? (
            <PanelLeftClose size={14} aria-hidden="true" />
          ) : (
            <Search size={14} aria-hidden="true" />
          )}
          {trovaOpen && trovaShape !== "dialog" ? "Chiudi Trova" : "Trova la transaction"}
        </button>

        <span className={styles.toolbarSep} aria-hidden="true" />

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
              placeholder="Transaction ID (es. A15028900548E30FA87722AF)"
              aria-label="Transaction ID"
              spellCheck={false}
              autoComplete="off"
            />
            {state.activeId ? (
              <button
                type="button"
                className={styles.copyIdBtn}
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

        {actionsPlacement === "toolbar" ? (
          <>
            <span className={shared.topGrow} />
            <button
              type="button"
              className={`${shared.btnSm} ${styles.tallBtn}`}
              disabled={!state.activeId || state.busy}
              onClick={actions.onRefresh}
              title="Ricarica percorso da Kibana"
            >
              <RefreshCw size={13} className={state.busy ? "spin" : ""} aria-hidden="true" />
              Aggiorna
            </button>
            <button
              type="button"
              className={`${shared.btnSm} ${styles.tallBtn}`}
              disabled={!hasPath}
              onClick={actions.onCopySummary}
              title="Copia riepilogo testuale senza corpi (pronto per un ticket)"
            >
              {state.copiedSummary ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {state.copiedSummary ? "Copiato" : "Copia riepilogo"}
            </button>
          </>
        ) : null}
      </div>

      {/* OPTION 1: Collapsible horizontal drawer right below the toolbar */}
      {trovaOpen && trovaShape === "drawer" ? (
        <section className={styles.trovaDrawer} aria-label="Trova la transaction">
          <div className={styles.trovaDrawerHead}>
            <h2 className={styles.railTitle}>Trova la transaction</h2>
            <button
              type="button"
              className="btn icon"
              style={{ width: 28, height: 28 }}
              aria-label="Chiudi Trova la transaction"
              onClick={() => setTrovaOpen(false)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <TrovaPanel
            environment={state.environment}
            activeId={state.activeId}
            mode="drawer"
            onEnvironmentChange={actions.onEnvironmentChange}
            onPick={(c) => {
              actions.onPickCandidate(c);
              setTrovaOpen(false);
            }}
          />
        </section>
      ) : null}

      <div className={`${styles.bodyGrid} ${trovaOpen && trovaShape === "rail" ? styles.bodyGridWithTrova : ""}`}>
        {trovaOpen && trovaShape === "rail" ? (
          <aside className={styles.trovaRail} aria-label="Trova la transaction">
            <div className={styles.railHead}>
              <div>
                <h2 className={styles.railTitle}>Trova la transaction</h2>
                <p className={styles.railSub}>Resta aperto per scorrere più chiamate</p>
              </div>
              <button
                type="button"
                className="btn icon"
                aria-label="Chiudi Trova la transaction"
                onClick={() => setTrovaOpen(false)}
              >
                <PanelLeftClose size={16} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.railBody}>
              <TrovaPanel
                environment={state.environment}
                activeId={state.activeId}
                mode="rail"
                onEnvironmentChange={actions.onEnvironmentChange}
                onPick={(c) => actions.onPickCandidate(c)}
              />
            </div>
          </aside>
        ) : null}

        <div className={styles.mainArea}>
          {!hasPath ? (
            <div className={styles.emptyWrap}>
              <EmptyAndErrorState state={state} actions={actions} onOpenTrova={() => setTrovaOpen(true)} />
            </div>
          ) : (
            <div
              ref={splitRef}
              className={`${styles.split} ${selectedEntry ? styles.splitWithInspector : ""}`}
              style={inspectorW !== null ? ({ "--insp-w": `${inspectorW}px` } as React.CSSProperties) : undefined}
            >
              <div className={styles.pathCol}>
                {hopMapCard}
                {firstBadCard}
                {noticesBlock}

                  <div className={styles.pathControls}>
                    <div className={shared.segmented} role="group" aria-label="Filtra righe del percorso">
                      <button
                        type="button"
                        className={`${shared.segBtn} ${!onlyErrors ? shared.segBtnActive : ""}`}
                        onClick={() => setOnlyErrors(false)}
                      >
                        Tutti ({allRows.length})
                      </button>
                      <button
                        type="button"
                        className={`${shared.segBtn} ${onlyErrors ? shared.segBtnProdActive : ""}`}
                        disabled={badCount === 0}
                        onClick={() => setOnlyErrors(true)}
                      >
                        Solo errori ({badCount})
                      </button>
                    </div>

                    {allRows.length >= 7 ? (
                      <div className={styles.pathSearchWrap}>
                        <Filter size={13} className={styles.pathSearchIcon} aria-hidden="true" />
                        <input
                          type="search"
                          className={styles.pathSearchInput}
                          value={pathFilter}
                          onChange={(e) => setPathFilter(e.target.value)}
                          placeholder="Filtra nel percorso…"
                          aria-label="Filtra nel percorso"
                        />
                      </div>
                    ) : null}

                    <span className={shared.topGrow} />

                    {state.linkedCalls.map((c) => (
                      <a key={c.id} href="#/calls" className={shared.linkedCallPill}>
                        <Link2 size={12} aria-hidden="true" />
                        <span>
                          Chiamata <span className="mono">{formatShortTime(c.at)}</span> · <b>{c.method}</b>{" "}
                          {c.status ?? "err"}
                        </span>
                      </a>
                    ))}
                  </div>

                  <div className={styles.exchanges}>
                    {visibleExchanges.map((ex, exIdx) => {
                      const hasBad = ex.rows.some((r) => r.bad);
                      return (
                        <section
                          key={`${ex.kind}-${ex.name}`}
                          className={`${styles.exCard} ${hasBad ? styles.exCardBad : ""}`}
                          aria-label={`${kindLabel(ex.kind)} ${ex.name}`}
                        >
                          <header className={styles.exHead}>
                            <span className={styles.stepNum} aria-hidden="true">
                              {exIdx + 1}
                            </span>
                            <span
                              className={`${shared.kindBadge} ${
                                ex.kind === "gateway"
                                  ? shared.kindGateway
                                  : ex.kind === "bff"
                                    ? shared.kindBff
                                    : shared.kindProvider
                              }`}
                            >
                              <KindIcon kind={ex.kind} size={12} />
                              {kindLabel(ex.kind)}
                            </span>
                            <h2 className={styles.exName}>{ex.name}</h2>
                            {ex.deployedVersion ? (
                              <span className={shared.versionTag} title="Versione deployata">
                                <Tag size={11} aria-hidden="true" />
                                {ex.deployedVersion}
                              </span>
                            ) : null}
                            <span className={shared.topGrow} />
                            <span className={styles.rowCount}>
                              {ex.rows.length} {ex.rows.length === 1 ? "riga" : "righe"}
                            </span>
                          </header>

                          <div className={styles.rows} role="listbox" aria-label={`Righe di ${ex.name}`}>
                            {ex.rows.map((row, idx) => {
                              const key = row.records.join(",");
                              const isChild = ex.kind === "bff" && idx > 0 && !onlyErrors && !pathFilter;
                              const isSelected = selectedKey === key;
                              const isFirst = Boolean(
                                state.data!.first_bad && row.records.includes(state.data!.first_bad),
                              );
                              const tone = statusTone(row.status, row.bad);
                              const barPct = row.elapsed ? Math.max(4, Math.round((row.elapsed / maxElapsed) * 100)) : 0;

                              return (
                                <button
                                  key={key + idx}
                                  id={`txd-row-${key}`}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  className={`${styles.rowBtn} ${isChild ? styles.rowChild : ""} ${
                                    row.bad ? styles.rowBad : ""
                                  } ${isFirst ? styles.rowFirst : ""} ${isSelected ? styles.rowSelected : ""}`}
                                  onClick={() => setSelectedKey(key)}
                                  onKeyDown={(e) => handleRowKeyDown(e, key)}
                                >
                                  <span className={styles.rowTime}>{formatMsTime(row.at)}</span>

                                  <span className={styles.rowMain}>
                                    <span className={styles.rowWhoLine}>
                                      {isChild ? <span className={styles.treeMark} aria-hidden="true" /> : null}
                                      <span className={styles.rowWho}>{row.who}</span>
                                      {isFirst ? (
                                        <span className={shared.firstBadBadge}>
                                          <AlertCircle size={10} aria-hidden="true" />
                                          1° errore
                                        </span>
                                      ) : null}
                                      {row.attempt ? (
                                        <span className={shared.attemptBadge}>tentativo {row.attempt}</span>
                                      ) : null}
                                    </span>
                                    <span className={styles.rowWhat} title={row.what}>
                                      {row.what}
                                    </span>
                                  </span>

                                  <span className={styles.rowRight}>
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
                                        {tone === "ok" ? (
                                          <CheckCircle2 size={11} aria-hidden="true" />
                                        ) : (
                                          <XCircle size={11} aria-hidden="true" />
                                        )}
                                        {row.status}
                                      </span>
                                    ) : row.level && row.level !== "INFO" ? (
                                      <span
                                        className={`${shared.statusBadge} ${
                                          row.level === "ERROR" ? shared.statusBad : shared.statusWarn
                                        }`}
                                      >
                                        {row.level}
                                      </span>
                                    ) : null}

                                    {row.error_code ? (
                                      <code
                                        className={
                                          row.error_code === "OK" || row.error_code.endsWith("_OK")
                                            ? styles.rowOkCode
                                            : styles.rowCode
                                        }
                                        title={row.error_code}
                                      >
                                        {row.error_code}
                                      </code>
                                    ) : null}

                                    {row.elapsed !== null ? (
                                      <span className={styles.latencyCell}>
                                        <span className={styles.latencyText}>{formatElapsedCompact(row.elapsed)}</span>
                                        <span className={styles.latencyTrack} aria-hidden="true">
                                          <span
                                            className={`${styles.latencyFill} ${row.bad ? styles.latencyFillBad : ""}`}
                                            style={{ width: `${barPct}%` }}
                                          />
                                        </span>
                                      </span>
                                    ) : null}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}

                    {visibleExchanges.length === 0 ? (
                      <div className={styles.noMatch}>Nessuna riga corrisponde ai filtri attivi.</div>
                    ) : null}
                  </div>
                </div>

                {selectedEntry ? (
                  <>
                    <div
                      className={`${styles.resizer} ${dragging ? styles.resizerActive : ""}`}
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Ridimensiona ispettore"
                      onPointerDown={startResize}
                    />
                    <aside className={styles.inspectorCol} aria-label="Ispettore record">
                      <RecordInspector
                        row={selectedEntry.row}
                        exchangeName={selectedEntry.exchangeName}
                        isFirstBad={selectedEntry.isFirstBad}
                        onExpand={() => setExpandedModalOpen(true)}
                        onClose={() => setSelectedKey(null)}
                        onNotify={actions.onNotify}
                      />
                    </aside>
                  </>
                ) : null}
              </div>
          )}
        </div>
      </div>

      {/* OPTION 2: Centered Radix Dialog for Trova la transaction */}
      <Dialog.Root open={trovaOpen && trovaShape === "dialog"} onOpenChange={setTrovaOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.modalOverlay} />
          <Dialog.Content className={styles.trovaModalContent} aria-label="Trova la transaction">
            <div className={styles.mapModalHead}>
              <div>
                <Dialog.Title className={styles.mapModalTitle}>Trova la transaction</Dialog.Title>
                <Dialog.Description className={styles.mapModalDesc}>
                  Cerca nei record del gateway per numero di linea, testo dell&rsquo;URL o proxy intorno a un&rsquo;ora.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="btn icon" aria-label="Chiudi">
                  <X size={16} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <div className={styles.mapModalBody}>
              <TrovaPanel
                environment={state.environment}
                activeId={state.activeId}
                mode="dialog"
                onEnvironmentChange={actions.onEnvironmentChange}
                onPick={(c) => {
                  actions.onPickCandidate(c);
                  setTrovaOpen(false);
                }}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={mapModalOpen} onOpenChange={setMapModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.modalOverlay} />
          <Dialog.Content className={styles.mapModalContent} aria-label="Mappa dei salti espansa">
            <div className={styles.mapModalHead}>
              <div>
                <Dialog.Title className={styles.mapModalTitle}>Mappa dei salti end-to-end</Dialog.Title>
                <Dialog.Description className={styles.mapModalDesc}>
                  {e2eVerdict?.text} Clicca un nodo per filtrare il percorso o un provider per aprire il record.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="btn icon" aria-label="Chiudi mappa espansa">
                  <X size={16} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <div className={styles.mapModalBody}>
              <HopMapTree
                roots={hopRoots}
                mode="left-tree"
                expanded
                focusedService={focusedService}
                onFocusService={(svc) => {
                  setFocusedService(svc);
                  setMapModalOpen(false);
                }}
                onJumpToRow={jumpToRow}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={expandedModalOpen && selectedEntry !== null} onOpenChange={setExpandedModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.modalOverlay} />
          <Dialog.Content className={styles.modalContent} aria-label="Ispettore record espanso">
            <Dialog.Title className="sr-only">Ispettore record espanso</Dialog.Title>
            <Dialog.Description className="sr-only">
              Vista ampia dei campi, header mascherati e corpi JSON del record selezionato.
            </Dialog.Description>
            {selectedEntry ? (
              <RecordInspector
                row={selectedEntry.row}
                exchangeName={selectedEntry.exchangeName}
                isFirstBad={selectedEntry.isFirstBad}
                onClose={() => setExpandedModalOpen(false)}
                onNotify={actions.onNotify}
              />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
