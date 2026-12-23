/**
 * Variant A — "Percorso + Ispettore" (Master-Detail Split Workbench)
 * Left: grouped exchange cards with nesting rails, latency bars, and first-error banner.
 * Right: resizable sticky RecordInspector pane (zero path jumping when clicking rows).
 * Trova la transaction opens in a focused Radix Dialog.
 */

import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Globe2,
  Layers,
  Link2,
  Search,
  Server,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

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
import styles from "./VariantA.module.css";

interface VariantAProps {
  state: TransactionPrototypeState;
  actions: TransactionActions;
  pendingConfirmations: number;
}

function KindIcon({ kind }: { kind: ExchangeKind }) {
  if (kind === "gateway") return <Globe2 size={14} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={14} aria-hidden="true" />;
  return <Server size={14} aria-hidden="true" />;
}

export function VariantA({ state, actions, pendingConfirmations }: VariantAProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [trovaOpen, setTrovaOpen] = useState(false);
  const [inspectorW, setInspectorW] = useState(460);
  const [dragging, setDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);

  const firstBad = useMemo(() => findFirstBadRow(state.data), [state.data]);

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

  // Auto-select first bad row (or first row) when path changes so the inspector immediately proves its value.
  useEffect(() => {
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

  const maxElapsed = useMemo(() => {
    let m = 1;
    for (const item of allRows) {
      if (item.row.elapsed && item.row.elapsed > m) m = item.row.elapsed;
    }
    return m;
  }, [allRows]);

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

  const availableWindows = TIME_WINDOWS.filter((w) => w.id !== "around" || state.activeAt !== null);
  const hasPath = Boolean(state.data && state.data.exchanges.length > 0 && !state.error);

  return (
    <div className={styles.page}>
      <SectionTopBar state={state} actions={actions} pendingConfirmations={pendingConfirmations} />

      {/* Unified compact search & filter bar */}
      <div className={styles.toolbar}>
        <form
          className={styles.idForm}
          onSubmit={(e) => {
            e.preventDefault();
            actions.onExamine(state.typedId, state.environment, null);
          }}
        >
          <div className={styles.idInputWrap}>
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
          <button type="submit" className={`${shared.btnSm} ${shared.btnSmPrimary} ${styles.examineBtn}`}>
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

        <button type="button" className={shared.btnSm} onClick={() => setTrovaOpen(true)}>
          <Search size={14} aria-hidden="true" />
          Trova la transaction…
        </button>
      </div>

      {/* Main split workspace */}
      {!hasPath ? (
        <div className={styles.emptyWrap}>
          <EmptyAndErrorState state={state} actions={actions} onOpenTrova={() => setTrovaOpen(true)} />
        </div>
      ) : (
        <div
          ref={splitRef}
          className={`${styles.split} ${selectedEntry ? styles.splitWithInspector : ""}`}
          style={{ "--insp-w": `${inspectorW}px` } as React.CSSProperties}
        >
          {/* Left: Path stream */}
          <div className={styles.pathPane}>
            {/* Linked calls */}
            {state.linkedCalls.length > 0 ? (
              <div className={shared.linkedCalls}>
                <Link2 size={14} aria-hidden="true" />
                <span>Chiamate di questa transaction:</span>
                {state.linkedCalls.map((c) => (
                  <a key={c.id} href={`#/calls`} className={shared.linkedCallPill}>
                    <span className="mono">{formatShortTime(c.at)}</span>
                    <b>{c.method}</b>
                    <span>{c.status ?? "errore"}</span>
                    <span className={styles.dimText}>· {c.postmanEnv}</span>
                  </a>
                ))}
              </div>
            ) : null}

            {/* First bad hero diagnostic strip */}
            {firstBad ? (
              <div className={styles.firstBadBanner} role="region" aria-label="Primo record andato male">
                <AlertCircle size={18} className={styles.firstBadIcon} aria-hidden="true" />
                <div className={styles.firstBadText}>
                  <div className={styles.firstBadLabel}>Primo record andato male</div>
                  <div className={styles.firstBadDetail}>
                    <b>{firstBad.row.who}</b> · <code className="mono">{firstBad.row.what}</code>
                    {firstBad.row.attempt ? ` (tentativo ${firstBad.row.attempt})` : ""}
                    {firstBad.row.status !== null ? ` · HTTP ${firstBad.row.status}` : ""}
                    {firstBad.row.error_code ? ` · ${firstBad.row.error_code}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className={`${shared.btnSm} ${styles.firstBadJump}`}
                  onClick={() => setSelectedKey(firstBad.rowKey)}
                >
                  Ispeziona
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {/* Backend diagnostic notices (gateway refusal, missing BFF, truncated) */}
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

            {/* Exchange cards */}
            <div className={styles.exchanges}>
              {state.data!.exchanges.map((ex) => {
                const hasBad = ex.rows.some((r) => r.bad);
                return (
                  <section
                    key={`${ex.kind}-${ex.name}`}
                    className={`${styles.exchangeCard} ${hasBad ? styles.exchangeBad : ""}`}
                    aria-label={`${kindLabel(ex.kind)} ${ex.name}`}
                  >
                    <header className={styles.exchangeHead}>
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
                      <h2 className={styles.exchangeName}>{ex.name}</h2>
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
                        const isChild = ex.kind === "bff" && idx > 0;
                        const isSelected = selectedKey === key;
                        const isFirst = Boolean(state.data!.first_bad && row.records.includes(state.data!.first_bad));
                        const tone = statusTone(row.status, row.bad);
                        const barPct = row.elapsed ? Math.max(4, Math.round((row.elapsed / maxElapsed) * 100)) : 0;

                        return (
                          <button
                            key={key + idx}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`${styles.rowBtn} ${isChild ? styles.rowChild : ""} ${
                              row.bad ? styles.rowBad : ""
                            } ${isFirst ? styles.rowFirst : ""} ${isSelected ? styles.rowSelected : ""}`}
                            onClick={() => setSelectedKey(key)}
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

                              {row.error_code ? <code className={styles.rowCode}>{row.error_code}</code> : null}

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
            </div>
          </div>

          {/* Resize handle + Sticky right RecordInspector */}
          {selectedEntry ? (
            <>
              <div
                className={`${styles.resizer} ${dragging ? styles.resizerActive : ""}`}
                role="separator"
                aria-orientation="vertical"
                aria-label="Ridimensiona ispettore"
                onPointerDown={startResize}
              />
              <aside className={styles.inspectorPane} aria-label="Ispettore record">
                <RecordInspector
                  row={selectedEntry.row}
                  exchangeName={selectedEntry.exchangeName}
                  isFirstBad={selectedEntry.isFirstBad}
                  onClose={() => setSelectedKey(null)}
                  onNotify={actions.onNotify}
                />
              </aside>
            </>
          ) : null}
        </div>
      )}

      {/* Trova la transaction Radix Dialog */}
      <Dialog.Root open={trovaOpen} onOpenChange={setTrovaOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.dialogOverlay} />
          <Dialog.Content className={styles.dialogContent}>
            <div className={styles.dialogHead}>
              <div>
                <Dialog.Title className={styles.dialogTitle}>Trova la transaction</Dialog.Title>
                <Dialog.Description className={styles.dialogDesc}>
                  Cerca nei record del gateway per proxy o testo dell&rsquo;URL (es. numero di linea) intorno a un&rsquo;ora.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="btn icon" aria-label="Chiudi">
                  <X size={16} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <TrovaPanel
              environment={state.environment}
              activeId={state.activeId}
              mode="dialog"
              onPick={(c) => {
                actions.onPickCandidate(c);
                setTrovaOpen(false);
              }}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
