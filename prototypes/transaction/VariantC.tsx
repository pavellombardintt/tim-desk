/**
 * Variant C — "Mappa dei salti + Trova integrato" (3-Zone Triage Workspace)
 * Left: collapsible 310 px "Trova la transaction" rail for fast multi-candidate triage.
 * Top of canvas: interactive horizontal Hop-Map (service topology chain) showing every
 * gateway/BFF/provider touched (plus missing BFFs) — clicking a node filters the steps below.
 * Detail: wide Radix slide-over drawer so big JSON bodies never cramp the path.
 */

import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  FlaskConical,
  Globe2,
  Layers,
  Link2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  Tag,
  User,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { EmptyAndErrorState } from "./EmptyAndErrorState";
import { TIME_WINDOWS } from "./fakeData";
import {
  findFirstBadRow,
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
import styles from "./VariantC.module.css";

interface VariantCProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  pendingConfirmations: number;
}

function KindIcon({ kind }: { kind: ExchangeKind }) {
  if (kind === "gateway") return <Globe2 size={15} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={15} aria-hidden="true" />;
  return <Server size={15} aria-hidden="true" />;
}

export function VariantC({ state, actions, pendingConfirmations }: VariantCProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [focusedService, setFocusedService] = useState<string | null>(null);
  const [sheetRow, setSheetRow] = useState<{
    row: TransactionRow;
    exchangeName: string;
    isFirstBad: boolean;
  } | null>(null);

  const firstBad = useMemo(() => findFirstBadRow(state.data), [state.data]);

  useEffect(() => {
    setFocusedService(null);
    setSheetRow(null);
  }, [state.data?.id, state.scenario]);

  const availableWindows = TIME_WINDOWS.filter((w) => w.id !== "around" || state.activeAt !== null);
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0 && !state.error);

  // Build topology nodes from exchanges + any missing BFFs reported by the gateway.
  const hopNodes = useMemo(() => {
    if (!state.data) return [];
    const nodes = state.data.exchanges.map((ex) => {
      const badRows = ex.rows.filter((r) => r.bad);
      const primary = ex.rows[0];
      const hasFirstBad = Boolean(
        state.data!.first_bad && ex.rows.some((r) => r.records.includes(state.data!.first_bad!)),
      );
      return {
        id: ex.name,
        kind: ex.kind as ExchangeKind | "missing",
        name: ex.name,
        deployedVersion: ex.deployedVersion,
        status: primary?.status ?? null,
        elapsed: primary?.elapsed ?? null,
        badCount: badRows.length,
        hasFirstBad,
        rowCount: ex.rows.length,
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
        rowCount: 0,
      });
    }
    return nodes;
  }, [state.data]);

  const visibleExchanges = useMemo(() => {
    if (!state.data) return [];
    if (!focusedService) return state.data.exchanges;
    return state.data.exchanges.filter((ex) => ex.name === focusedService);
  }, [state.data, focusedService]);

  return (
    <div className={styles.page}>
      <SectionTopBar
        state={state}
        actions={actions}
        pendingConfirmations={pendingConfirmations}
        extraActions={
          <button
            type="button"
            className={shared.btnSm}
            aria-expanded={railOpen}
            onClick={() => setRailOpen((v) => !v)}
          >
            {railOpen ? <PanelLeftClose size={14} aria-hidden="true" /> : <PanelLeftOpen size={14} aria-hidden="true" />}
            {railOpen ? "Nascondi Trova" : "Mostra Trova"}
          </button>
        }
      />

      <div className={`${styles.workspace} ${railOpen ? styles.workspaceWithRail : ""}`}>
        {/* Collapsible left Trova rail */}
        {railOpen ? (
          <aside className={styles.trovaRail} aria-label="Trova la transaction">
            <div className={styles.railHeader}>
              <h2 className={styles.railTitle}>Trova la transaction</h2>
              <p className={styles.railSub}>Record del gateway per proxy o linea</p>
            </div>
            <div className={styles.railBody}>
              <TrovaPanel
                environment={state.environment}
                activeId={state.activeId}
                mode="rail"
                onPick={(c) => actions.onPickCandidate(c)}
              />
            </div>
          </aside>
        ) : null}

        {/* Main investigation column */}
        <div className={styles.mainCol}>
          {/* Direct ID & environment bar */}
          <div className={styles.controlBar}>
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
                  placeholder="Incolla transaction id…"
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
          </div>

          <div className={styles.canvas}>
            {!hasPath ? (
              <EmptyAndErrorState state={state} actions={actions} onOpenTrova={() => setRailOpen(true)} />
            ) : (
              <>
                {/* Visual Hop-Map (Service Topology Chain) */}
                <section className={styles.hopSection} aria-label="Mappa dei salti del percorso">
                  <div className={styles.hopHeader}>
                    <span className={styles.hopHeading}>Mappa dei salti</span>
                    {focusedService ? (
                      <button
                        type="button"
                        className={shared.btnSm}
                        onClick={() => setFocusedService(null)}
                      >
                        Mostra tutti i servizi
                      </button>
                    ) : (
                      <span className={styles.hopHint}>Clicca un servizio per filtrare le sue righe</span>
                    )}
                  </div>

                  <div className={styles.hopChain}>
                    <div className={styles.originNode} aria-hidden="true">
                      <User size={15} />
                      <span>Bot</span>
                    </div>

                    {hopNodes.map((node) => {
                      const isMissing = node.kind === "missing";
                      const isFocused = focusedService === node.name;
                      const tone = statusTone(node.status, node.badCount > 0);
                      return (
                        <div key={node.id} className={styles.hopSegment}>
                          <ArrowRight size={15} className={styles.hopArrow} aria-hidden="true" />
                          <button
                            type="button"
                            disabled={isMissing}
                            aria-pressed={isFocused}
                            className={`${styles.hopCard} ${
                              isMissing
                                ? styles.hopMissing
                                : node.hasFirstBad
                                  ? styles.hopFirstBad
                                  : node.badCount > 0
                                    ? styles.hopBad
                                    : styles.hopOk
                            } ${isFocused ? styles.hopFocused : ""}`}
                            onClick={() => setFocusedService(isFocused ? null : node.name)}
                          >
                            <div className={styles.hopTop}>
                              <span className={styles.hopKind}>
                                {isMissing ? <AlertTriangle size={13} /> : <KindIcon kind={node.kind as ExchangeKind} />}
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
                                  {node.hasFirstBad ? (
                                    <span className={shared.firstBadBadge}>1° errore</span>
                                  ) : node.badCount > 0 ? (
                                    <span className={styles.hopErrCount}>{node.badCount} err</span>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Diagnostic summary callout for first bad record */}
                {firstBad ? (
                  <div className={styles.diagCard} role="region" aria-label="Diagnosi rapida">
                    <div className={styles.diagBody}>
                      <div className={styles.diagTitle}>
                        <AlertCircle size={17} color="var(--bad)" aria-hidden="true" />
                        <span>Primo record andato male in</span>
                        <code className="mono">{firstBad.exchangeName}</code>
                      </div>
                      <p className={styles.diagDetail}>
                        <b>{firstBad.row.who}</b> — <code className="mono">{firstBad.row.what}</code>
                        {firstBad.row.attempt ? ` (tentativo ${firstBad.row.attempt})` : ""}
                        {firstBad.row.status !== null ? ` · HTTP ${firstBad.row.status}` : ""}
                        {firstBad.row.error_code ? ` · ${firstBad.row.error_code}` : ""}
                      </p>
                    </div>
                    <div className={styles.diagActions}>
                      <button
                        type="button"
                        className={`${shared.btnSm} ${shared.btnSmPrimary}`}
                        onClick={() =>
                          setSheetRow({
                            row: firstBad.row,
                            exchangeName: firstBad.exchangeName,
                            isFirstBad: true,
                          })
                        }
                      >
                        <FileSearch size={13} aria-hidden="true" />
                        Ispeziona record e corpi
                      </button>
                      <button type="button" className={shared.btnSm} onClick={actions.onOpenChat}>
                        <MessageSquare size={13} aria-hidden="true" />
                        Chiedi in chat
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Linked calls + diagnostic notices */}
                {state.linkedCalls.length > 0 ? (
                  <div className={shared.linkedCalls}>
                    <Link2 size={14} aria-hidden="true" />
                    <span>Chiamate collegate:</span>
                    {state.linkedCalls.map((c) => (
                      <a key={c.id} href="#/calls" className={shared.linkedCallPill}>
                        <span className="mono">{formatShortTime(c.at)}</span>
                        <b>{c.method}</b> {c.status ?? "errore"} · {c.postmanEnv}
                      </a>
                    ))}
                  </div>
                ) : null}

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

                {/* Focused exchange cards */}
                <div className={styles.exchanges}>
                  {visibleExchanges.map((ex) => (
                    <section key={`${ex.kind}-${ex.name}`} className={styles.exCard}>
                      <header className={styles.exHead}>
                        <span
                          className={`${shared.kindBadge} ${
                            ex.kind === "gateway"
                              ? shared.kindGateway
                              : ex.kind === "bff"
                                ? shared.kindBff
                                : shared.kindProvider
                          }`}
                        >
                          <KindIcon kind={ex.kind} />
                          {kindLabel(ex.kind)}
                        </span>
                        <h3 className={styles.exName}>{ex.name}</h3>
                        {ex.deployedVersion ? (
                          <span className={shared.versionTag}>
                            <Tag size={11} aria-hidden="true" />
                            versione deployata: {ex.deployedVersion}
                          </span>
                        ) : null}
                      </header>

                      <div className={styles.stepList}>
                        {ex.rows.map((row, idx) => {
                          const isChild = ex.kind === "bff" && idx > 0;
                          const isFirst = Boolean(
                            state.data!.first_bad && row.records.includes(state.data!.first_bad),
                          );
                          const tone = statusTone(row.status, row.bad);
                          return (
                            <button
                              key={`${row.records.join(",")}-${idx}`}
                              type="button"
                              className={`${styles.stepRow} ${isChild ? styles.stepChild : ""} ${
                                row.bad ? styles.stepBad : ""
                              } ${isFirst ? styles.stepFirst : ""}`}
                              onClick={() => setSheetRow({ row, exchangeName: ex.name, isFirstBad: isFirst })}
                            >
                              <span className={styles.stepTime}>{formatMsTime(row.at)}</span>
                              <span className={styles.stepWho}>{row.who}</span>
                              <span className={styles.stepWhat} title={row.what}>
                                {row.what}
                              </span>
                              <span className={styles.stepBadges}>
                                {row.attempt ? <span className={shared.attemptBadge}>tent. {row.attempt}</span> : null}
                                {isFirst ? <span className={shared.firstBadBadge}>1° errore</span> : null}
                                {row.status !== null ? (
                                  <span
                                    className={`${shared.statusBadge} ${
                                      tone === "ok"
                                        ? shared.statusOk
                                        : tone === "warn"
                                          ? shared.statusWarn
                                          : shared.statusBad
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
                                {row.error_code ? <code className={styles.stepCode}>{row.error_code}</code> : null}
                                <span className={styles.stepElapsed}>{formatElapsedCompact(row.elapsed)}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Wide Slide-Over Sheet for Record & JSON Bodies */}
      <Dialog.Root open={sheetRow !== null} onOpenChange={(open) => !open && setSheetRow(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.sheetOverlay} />
          <Dialog.Content className={styles.sheetContent} aria-label="Dettaglio record">
            <Dialog.Title className="sr-only">Dettaglio del record selezionato</Dialog.Title>
            <Dialog.Description className="sr-only">
              Campi del record, header mascherati e corpi JSON su richiesta.
            </Dialog.Description>
            {sheetRow ? (
              <RecordInspector
                row={sheetRow.row}
                exchangeName={sheetRow.exchangeName}
                isFirstBad={sheetRow.isFirstBad}
                onClose={() => setSheetRow(null)}
                onNotify={actions.onNotify}
              />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
