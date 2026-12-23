/**
 * Variant D — "Sintesi E2E" (C + A + B synthesis)
 * Designed for maximum end-to-end clarity for every colleague:
 * - Collapsible "Trova la transaction" left rail: closed by default when a transaction is loaded,
 *   auto-opened when no transaction is under review yet.
 * - Top plain-Italian E2E verdict + interactive "Mappa dei salti" (including outbound provider chips
 *   on BFF nodes and dashed nodes for missing BFFs).
 * - Clear "Primo record andato male" banner with plain description, "Ispeziona" & "Chiedi in chat".
 * - Master-detail split below: grouped exchange cards with "Solo errori" filter + keyboard ↑/↓
 *   on the left; resizable sticky RecordInspector on the right (with full-width Expand modal for large JSON).
 */

import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CornerDownRight,
  Filter,
  FlaskConical,
  Globe2,
  Layers,
  Link2,
  MessageSquare,
  PanelLeftClose,
  Search,
  Server,
  Tag,
  User,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { EmptyAndErrorState } from "./EmptyAndErrorState";
import { getRecordFields, TIME_WINDOWS } from "./fakeData";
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

interface OutboundSummary {
  target: string;
  count: number;
  worstStatus: number | null;
  hasBad: boolean;
  hasFirstBad: boolean;
  firstRowKey: string;
}

function KindIcon({ kind, size = 14 }: { kind: ExchangeKind; size?: number }) {
  if (kind === "gateway") return <Globe2 size={size} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={size} aria-hidden="true" />;
  return <Server size={size} aria-hidden="true" />;
}

export function VariantD({ state, actions, pendingConfirmations }: VariantDProps) {
  const [trovaOpen, setTrovaOpen] = useState(() => !state.activeId);
  const [focusedService, setFocusedService] = useState<string | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [pathFilter, setPathFilter] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandedModalOpen, setExpandedModalOpen] = useState(false);
  const [inspectorW, setInspectorW] = useState(430);
  const [dragging, setDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);

  const firstBad = useMemo(() => findFirstBadRow(state.data), [state.data]);

  // Auto-open Trova when the page has no transaction under review; auto-close when one loads.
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

  // Reset filters & auto-select first bad row (or first row) on transaction/scenario change.
  useEffect(() => {
    setFocusedService(null);
    setOnlyErrors(false);
    setPathFilter("");
    setExpandedModalOpen(false);
    if (!state.data || state.data.exchanges.length === 0) {
      setSelectedKey(null);
      return;
    }
    if (firstBad) {
      setSelectedKey(firstBad.rowKey);
    } else if (allRows[0]) {
      setSelectedKey(allRows[0].key);
    }
  }, [state.data?.id, state.scenario, firstBad?.rowKey]);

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

  // Plain-Italian first-bad error description from its Kibana fields (helps non-senior readers immediately).
  const firstBadDetailNote = useMemo(() => {
    if (!firstBad || !state.data?.first_bad) return null;
    const rec = getRecordFields(state.data.first_bad);
    const desc = rec.fields["Evento.error_description"] ?? rec.fields["Evento.message"];
    return typeof desc === "string" && desc.trim() ? desc.trim() : null;
  }, [firstBad, state.data?.first_bad]);

  // Plain-Italian E2E verdict sentence above the Hop-Map.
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
        } durante il percorso (primo errore in ${firstBad?.exchangeName ?? "un servizio"}).`,
      };
    }
    if (finalStatus !== null && finalStatus >= 400) {
      return {
        tone: "bad" as const,
        text: `Chiamata fallita con HTTP ${finalStatus}${totalMs ? ` in ${formatElapsed(totalMs)}` : ""} · primo errore in ${
          firstBad?.exchangeName ?? "gateway"
        }.`,
      };
    }
    return {
      tone: "ok" as const,
      text: `Percorso completato senza errori${finalStatus ? ` (HTTP ${finalStatus})` : ""}${
        totalMs ? ` in ${formatElapsed(totalMs)}` : ""
      }.`,
    };
  }, [state.data, state.incoming, allRows, badCount, firstBad]);

  // Hop-Map nodes, enriched with compact outbound external provider chips on BFFs.
  const hopNodes = useMemo(() => {
    if (!state.data) return [];
    const bffNames = new Set(state.data.exchanges.filter((e) => e.kind === "bff").map((e) => e.name.toLowerCase()));

    const nodes = state.data.exchanges.map((ex) => {
      const badRows = ex.rows.filter((r) => r.bad);
      const primary = ex.rows[0];
      const hasFirstBad = Boolean(
        state.data!.first_bad && ex.rows.some((r) => r.records.includes(state.data!.first_bad!)),
      );

      // Summarize external calls inside a BFF (excluding calls that already appear as their own BFF node).
      const outMap = new Map<string, OutboundSummary>();
      if (ex.kind === "bff") {
        for (const r of ex.rows.slice(1)) {
          const arrowIdx = r.who.indexOf("→");
          if (arrowIdx === -1) continue;
          const target = r.who.slice(arrowIdx + 1).trim();
          const normalized = target.toLowerCase().replace(/httpclient$|client$/, "");
          if ([...bffNames].some((b) => b.replace(/-/g, "") === normalized.replace(/-/g, ""))) {
            continue; // Already represented as a separate BFF node downstream!
          }
          const rowKey = r.records.join(",");
          const isRowFirst = Boolean(state.data!.first_bad && r.records.includes(state.data!.first_bad!));
          const existing = outMap.get(target);
          if (!existing) {
            outMap.set(target, {
              target,
              count: 1,
              worstStatus: r.status,
              hasBad: r.bad,
              hasFirstBad: isRowFirst,
              firstRowKey: rowKey,
            });
          } else {
            existing.count += 1;
            if (r.bad) existing.hasBad = true;
            if (isRowFirst) {
              existing.hasFirstBad = true;
              existing.firstRowKey = rowKey;
            }
            if (r.status !== null && (existing.worstStatus === null || r.status > existing.worstStatus)) {
              existing.worstStatus = r.status;
            }
          }
        }
      }

      return {
        id: ex.name,
        kind: ex.kind as ExchangeKind | "missing",
        name: ex.name,
        deployedVersion: ex.deployedVersion,
        status: primary?.status ?? null,
        elapsed: primary?.elapsed ?? null,
        badCount: badRows.length,
        hasFirstBad,
        outbounds: [...outMap.values()],
      };
    });

    for (const missingBff of state.data.missing) {
      nodes.push({
        id: `missing:${missingBff}`,
        kind: "missing",
        name: missingBff,
        deployedVersion: undefined,
        status: null,
        elapsed: null,
        badCount: 1,
        hasFirstBad: false,
        outbounds: [],
      });
    }
    return nodes;
  }, [state.data]);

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

  // Resize inspector drag handler
  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const box = splitRef.current?.getBoundingClientRect();
      if (!box) return;
      const next = Math.round(box.right - ev.clientX);
      setInspectorW(Math.max(360, Math.min(720, next)));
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
    window.requestAnimationFrame(() => {
      document.getElementById(`txd-row-${rowKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const availableWindows = TIME_WINDOWS.filter((w) => w.id !== "around" || state.activeAt !== null);
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0 && !state.error);

  return (
    <div className={styles.page}>
      <SectionTopBar state={state} actions={actions} pendingConfirmations={pendingConfirmations} />

      {/* Single clean search & controls toolbar */}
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

        <span className={shared.topGrow} />

        <button
          type="button"
          className={`${shared.btnSm} ${trovaOpen ? shared.btnSmPrimary : ""}`}
          aria-expanded={trovaOpen}
          onClick={() => setTrovaOpen((v) => !v)}
        >
          {trovaOpen ? <PanelLeftClose size={14} aria-hidden="true" /> : <Search size={14} aria-hidden="true" />}
          {trovaOpen ? "Chiudi Trova" : "Trova la transaction"}
        </button>
      </div>

      {/* Main body: optional collapsible Trova rail + main E2E area */}
      <div className={`${styles.bodyGrid} ${trovaOpen ? styles.bodyGridWithTrova : ""}`}>
        {trovaOpen ? (
          <aside className={styles.trovaRail} aria-label="Trova la transaction">
            <div className={styles.railHead}>
              <div>
                <h2 className={styles.railTitle}>Trova la transaction</h2>
                <p className={styles.railSub}>Cerca nei record del gateway per linea o proxy</p>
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
                onPick={(c) => {
                  actions.onPickCandidate(c);
                }}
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
            <>
              {/* Top E2E summary zone: plain-Italian verdict + Hop-Map + First Bad Callout */}
              <div className={styles.overviewZone}>
                <section className={styles.hopBox} aria-label="Mappa dei salti end-to-end">
                  <div className={styles.hopTopBar}>
                    {e2eVerdict ? (
                      <div
                        className={`${styles.verdict} ${
                          e2eVerdict.tone === "ok"
                            ? styles.verdictOk
                            : e2eVerdict.tone === "warn"
                              ? styles.verdictWarn
                              : styles.verdictBad
                        }`}
                      >
                        {e2eVerdict.tone === "ok" ? (
                          <CheckCircle2 size={16} aria-hidden="true" />
                        ) : e2eVerdict.tone === "warn" ? (
                          <AlertTriangle size={16} aria-hidden="true" />
                        ) : (
                          <XCircle size={16} aria-hidden="true" />
                        )}
                        <span>{e2eVerdict.text}</span>
                      </div>
                    ) : null}

                    {focusedService ? (
                      <button type="button" className={shared.btnSm} onClick={() => setFocusedService(null)}>
                        Mostra tutti i servizi
                      </button>
                    ) : (
                      <span className={styles.hopHint}>Clicca un nodo per filtrare il percorso</span>
                    )}
                  </div>

                  <div className={styles.hopChain}>
                    <div className={styles.originNode} aria-hidden="true">
                      <User size={14} />
                      <span>Bot</span>
                    </div>

                    {hopNodes.map((node) => {
                      const isMissing = node.kind === "missing";
                      const isFocused = focusedService === node.name;
                      const tone = statusTone(node.status, node.badCount > 0);

                      return (
                        <div key={node.id} className={styles.hopSegment}>
                          <ArrowRight size={15} className={styles.hopArrow} aria-hidden="true" />
                          <div
                            className={`${styles.hopCardWrap} ${
                              isMissing
                                ? styles.hopMissing
                                : node.hasFirstBad
                                  ? styles.hopFirstBad
                                  : node.badCount > 0
                                    ? styles.hopWarn
                                    : styles.hopOk
                            } ${isFocused ? styles.hopFocused : ""}`}
                          >
                            <button
                              type="button"
                              disabled={isMissing}
                              aria-pressed={isFocused}
                              className={styles.hopCardMain}
                              onClick={() => setFocusedService(isFocused ? null : node.name)}
                            >
                              <div className={styles.hopCardHead}>
                                <span className={styles.hopKind}>
                                  {isMissing ? (
                                    <AlertTriangle size={12} aria-hidden="true" />
                                  ) : (
                                    <KindIcon kind={node.kind as ExchangeKind} size={13} />
                                  )}
                                  {isMissing ? "Nessun log" : kindLabel(node.kind as ExchangeKind)}
                                </span>
                                {node.status !== null ? (
                                  <span
                                    className={`${shared.statusBadge} ${
                                      tone === "ok"
                                        ? shared.statusOk
                                        : tone === "warn"
                                          ? shared.statusWarn
                                          : shared.statusBad
                                    }`}
                                  >
                                    {node.status}
                                  </span>
                                ) : null}
                              </div>

                              <div className={styles.hopName} title={node.name}>
                                {node.name}
                              </div>

                              <div className={styles.hopFoot}>
                                {isMissing ? (
                                  <span className={styles.hopMissingText}>Nessuna riga in Kibana</span>
                                ) : (
                                  <>
                                    {node.elapsed !== null ? <span className="mono">{node.elapsed} ms</span> : null}
                                    {node.deployedVersion ? (
                                      <span className={styles.hopVer}>v{node.deployedVersion}</span>
                                    ) : null}
                                    {node.hasFirstBad && node.outbounds.every((o) => !o.hasFirstBad) ? (
                                      <span className={shared.firstBadBadge}>1° errore</span>
                                    ) : null}
                                  </>
                                )}
                              </div>
                            </button>

                            {/* Outbound external providers called by this BFF — visible right on the map! */}
                            {node.outbounds.length > 0 ? (
                              <div className={styles.outboundList}>
                                {node.outbounds.map((out) => {
                                  const outTone = statusTone(out.worstStatus, out.hasBad);
                                  return (
                                    <button
                                      key={out.target}
                                      type="button"
                                      className={`${styles.outChip} ${
                                        out.hasFirstBad
                                          ? styles.outChipFirst
                                          : out.hasBad
                                            ? styles.outChipBad
                                            : styles.outChipOk
                                      }`}
                                      title={`Apri la chiamata a ${out.target}`}
                                      onClick={() => jumpToRow(out.firstRowKey)}
                                    >
                                      <CornerDownRight size={11} aria-hidden="true" />
                                      <span className={styles.outName}>{out.target}</span>
                                      {out.worstStatus !== null ? (
                                        <span
                                          className={
                                            outTone === "ok"
                                              ? styles.outStatusOk
                                              : outTone === "warn"
                                                ? styles.outStatusWarn
                                                : styles.outStatusBad
                                          }
                                        >
                                          {out.worstStatus}
                                        </span>
                                      ) : null}
                                      {out.count > 1 ? <span className={styles.outCount}>×{out.count}</span> : null}
                                      {out.hasFirstBad ? <span className={styles.outFirstTag}>1° err</span> : null}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Plain-language First Bad callout */}
                {firstBad ? (
                  <div className={styles.firstBadCard} role="region" aria-label="Primo record andato male">
                    <AlertCircle size={18} className={styles.firstBadIcon} aria-hidden="true" />
                    <div className={styles.firstBadBody}>
                      <div className={styles.firstBadTop}>
                        <span className={styles.firstBadEyebrow}>Primo record andato male</span>
                        <span className={styles.firstBadWhere}>
                          <b>{firstBad.row.who}</b> · <code className="mono">{firstBad.row.what}</code>
                          {firstBad.row.attempt ? ` (tentativo ${firstBad.row.attempt})` : ""}
                          {firstBad.row.status !== null ? ` · HTTP ${firstBad.row.status}` : ""}
                          {firstBad.row.error_code ? ` · ${firstBad.row.error_code}` : ""}
                        </span>
                      </div>
                      {firstBadDetailNote ? <div className={styles.firstBadDesc}>{firstBadDetailNote}</div> : null}
                    </div>
                    <div className={styles.firstBadActions}>
                      <button
                        type="button"
                        className={`${shared.btnSm} ${styles.inspectBtn}`}
                        onClick={() => jumpToRow(firstBad.rowKey)}
                      >
                        Ispeziona
                      </button>
                      <button type="button" className={shared.btnSm} onClick={actions.onOpenChat}>
                        <MessageSquare size={13} aria-hidden="true" />
                        Chiedi in chat
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Diagnostic notices & truncated warning */}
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
              </div>

              {/* Bottom Master-Detail split: Path (left) + Sticky Resizable Inspector (right) */}
              <div
                ref={splitRef}
                className={`${styles.split} ${selectedEntry ? styles.splitWithInspector : ""}`}
                style={{ "--insp-w": `${inspectorW}px` } as React.CSSProperties}
              >
                <div className={styles.pathCol}>
                  {/* Path sub-toolbar: Solo errori toggle + linked calls + search on long paths */}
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

                  {/* Exchange cards */}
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

                {/* Sticky resizable right Inspector */}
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
            </>
          )}
        </div>
      </div>

      {/* Full-width Expanded Inspector Dialog (for large JSON payloads) */}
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
