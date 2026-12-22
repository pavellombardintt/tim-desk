import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Copy,
  FileJson,
  FlaskConical,
  ListFilter,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Undo2,
  X,
  XCircle,
} from "lucide-react";
import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { CATALOG, formatMessage, t, type MessageCode } from "../../web/src/i18n";
import {
  CONFIRMATION_WAIT_SECONDS,
  countdownColor,
  formatClockTime,
  formatMmSs,
  formatRawHttp,
  formatShortTime,
  outcomeWord,
  urgencyLevel,
} from "./fakeData";
import type { ConfirmationsVariantProps, PrototypeConfirmationItem } from "./types";
import styles from "./VariantD.module.css";

type MainTab = "pending" | "closed";
type DetailTab = "summary" | "body" | "headers" | "http";
type ClosedFilter = "all" | "confirmed" | "blocked";

const PANEL_MIN_W = 400;
const PANEL_DEFAULT_W = 510;
const PANEL_MAX_CAP = 920;

function maxPanelWidth(): number {
  if (typeof window === "undefined") return PANEL_MAX_CAP;
  return Math.max(PANEL_MIN_W, Math.min(PANEL_MAX_CAP, window.innerWidth - 120));
}

function formatRule(rule: string | undefined): string {
  if (!rule) return "";
  const code = `guard_rule.${rule}`;
  if (code in CATALOG.it) {
    return t("it", code as MessageCode as "guard_rule.produzione");
  }
  return rule;
}

function OutcomeIcon({ closed }: { closed: PrototypeConfirmationItem["closed"] }) {
  switch (closed) {
    case "confirmed":
      return <CheckCircle2 size={16} className={styles.icOk} aria-hidden="true" />;
    case "refused":
      return <XCircle size={16} className={styles.icBad} aria-hidden="true" />;
    case "expired":
      return <Clock size={16} className={styles.icWarn} aria-hidden="true" />;
    case "withdrawn":
      return <Undo2 size={16} className={styles.icMuted} aria-hidden="true" />;
    default:
      return null;
  }
}

interface RequestInspectorProps {
  item: PrototypeConfirmationItem;
  onCopyText: (text: string, label: string) => void;
}

function RequestInspector({ item, onCopyText }: RequestInspectorProps) {
  const [detailTab, setDetailTab] = useState<DetailTab>("summary");
  const req = item.request;
  if (!req) return null;

  return (
    <div className={styles.inspector}>
      <div className={styles.inspectorTabs} role="tablist" aria-label="Dettagli della richiesta">
        <button
          type="button"
          role="tab"
          aria-selected={detailTab === "summary"}
          className={`${styles.inspectorTab} ${detailTab === "summary" ? styles.inspectorTabActive : ""}`}
          onClick={() => setDetailTab("summary")}
        >
          <SlidersHorizontal size={12} aria-hidden="true" />
          Riepilogo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={detailTab === "body"}
          className={`${styles.inspectorTab} ${detailTab === "body" ? styles.inspectorTabActive : ""}`}
          onClick={() => setDetailTab("body")}
        >
          <FileJson size={12} aria-hidden="true" />
          Corpo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={detailTab === "headers"}
          className={`${styles.inspectorTab} ${detailTab === "headers" ? styles.inspectorTabActive : ""}`}
          onClick={() => setDetailTab("headers")}
        >
          <ListFilter size={12} aria-hidden="true" />
          Header ({req.headers?.length ?? 0})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={detailTab === "http"}
          className={`${styles.inspectorTab} ${detailTab === "http" ? styles.inspectorTabActive : ""}`}
          onClick={() => setDetailTab("http")}
        >
          <Code2 size={12} aria-hidden="true" />
          HTTP
        </button>
      </div>

      <div className={styles.inspectorBody}>
        {detailTab === "summary" ? (
          <div className={styles.summaryGrid}>
            <div className={styles.infoBox}>
              <span className={styles.infoLabel}>Guardia</span>
              <span className={styles.infoValue}>
                <b>{formatRule(req.rule)}</b>
                {req.guard ? ` · ${formatMessage("it", req.guard)}` : ""}
              </span>
            </div>
            <div className={styles.infoBox}>
              <span className={styles.infoLabel}>Chiamante</span>
              <span className={`${styles.infoValue} mono`}>{req.caller ?? "senza User-Agent"}</span>
            </div>
            <div className={`${styles.infoBox} ${styles.infoBoxFull}`}>
              <span className={styles.infoLabel}>URL completo</span>
              <span className={`${styles.infoValue} mono`}>{req.url ?? item.technical}</span>
            </div>
          </div>
        ) : null}

        {detailTab === "body" ? (
          req.body ? (
            <div className={styles.codeWrap}>
              <div className={styles.codeBar}>
                <span className={styles.codeLabel}>Payload inviato</span>
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={() => onCopyText(req.body ?? "", "Corpo copiato")}
                >
                  <Copy size={12} aria-hidden="true" /> Copia
                </button>
              </div>
              <pre className={styles.codeBlock}>{req.body}</pre>
            </div>
          ) : (
            <p className={styles.noData}>Questa richiesta non ha un corpo.</p>
          )
        ) : null}

        {detailTab === "headers" ? (
          req.headers && req.headers.length > 0 ? (
            <table className={styles.headersTable}>
              <tbody>
                {req.headers.map(([k, v]) => (
                  <tr key={k}>
                    <th className="mono">{k}</th>
                    <td className="mono">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={styles.noData}>Nessun header inoltrato.</p>
          )
        ) : null}

        {detailTab === "http" ? (
          <div className={styles.codeWrap}>
            <div className={styles.codeBar}>
              <span className={styles.codeLabel}>Richiesta HTTP completa</span>
              <button
                type="button"
                className={styles.inlineLink}
                onClick={() => onCopyText(formatRawHttp(item), "Richiesta HTTP copiata")}
              >
                <Copy size={12} aria-hidden="true" /> Copia
              </button>
            </div>
            <pre className={styles.codeBlock}>{formatRawHttp(item)}</pre>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function VariantD({
  open,
  onOpenChange,
  pending,
  decided,
  serverNow,
  theme,
  answeringId,
  focusId,
  focusNotice,
  onAnswer,
  onOpenActivity,
  onCopyText,
}: ConfirmationsVariantProps) {
  const [tab, setTab] = useState<MainTab>(pending.length > 0 ? "pending" : "closed");
  const [filter, setFilter] = useState<ClosedFilter>("all");
  const [width, setWidth] = useState(PANEL_DEFAULT_W);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const next = Math.round(window.innerWidth - ev.clientX);
      setWidth(Math.max(PANEL_MIN_W, Math.min(maxPanelWidth(), next)));
    };
    const onUp = () => {
      setDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging]);

  const startDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
  };

  const onKeyResize = (ev: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: 24, ArrowRight: -24 } as Record<string, number>)[ev.key];
    if (!step) return;
    ev.preventDefault();
    ev.stopPropagation();
    setWidth((w) => Math.max(PANEL_MIN_W, Math.min(maxPanelWidth(), w + step)));
  };

  useEffect(() => {
    if (focusId !== null) {
      if (pending.some((p) => p.id === focusId)) {
        setTab("pending");
      } else if (decided.some((d) => d.id === focusId)) {
        setTab("closed");
      }
    }
  }, [focusId, pending, decided]);

  const filteredDecided = decided.filter((item) => {
    if (filter === "confirmed") return item.closed === "confirmed";
    if (filter === "blocked") return item.closed !== "confirmed";
    return true;
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Dialog.Portal>
        {open ? (
          <div className={styles.overlay} aria-hidden="true" onClick={() => onOpenChange(false)} />
        ) : null}
        <Dialog.Content
          className={styles.sheet}
          style={{ "--panel-w": `${width}px` } as CSSProperties}
          data-testid="confirmations-panel"
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest("[data-prototype-switcher]")) {
              e.preventDefault();
            }
          }}
        >
          <div
            className={`${styles.resize} ${dragging ? styles.dragging : ""}`}
            role="separator"
            aria-orientation="vertical"
            aria-label="Larghezza del pannello conferme (trascina, doppio clic per ripristinare, o ← →)"
            aria-valuemin={PANEL_MIN_W}
            aria-valuemax={maxPanelWidth()}
            aria-valuenow={width}
            tabIndex={0}
            title="Trascina per allargare o stringere (doppio clic per ripristinare)"
            onPointerDown={startDrag}
            onDoubleClick={() => setWidth(PANEL_DEFAULT_W)}
            onKeyDown={onKeyResize}
          />
          <div className={styles.head}>
            <ShieldCheck size={18} className={styles.headIcon} aria-hidden="true" />
            <div className={styles.headTitleWrap}>
              <Dialog.Title className={styles.headTitle}>Conferme</Dialog.Title>
              <Dialog.Description className={styles.headSub}>
                {pending.length > 0
                  ? `${pending.length} in attesa · senza risposta entro 2 min è no`
                  : "Nessuna in attesa · le scritture dell'agente arrivano qui"}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.mainTabs} role="tablist" aria-label="Viste delle conferme">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "pending"}
              className={`${styles.mainTab} ${tab === "pending" ? styles.mainTabActive : ""}`}
              onClick={() => setTab("pending")}
            >
              <span>In attesa</span>
              <span className={`${styles.tabCount} ${pending.length > 0 ? styles.tabCountAlert : ""}`}>
                {pending.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "closed"}
              className={`${styles.mainTab} ${tab === "closed" ? styles.mainTabActive : ""}`}
              onClick={() => setTab("closed")}
            >
              <span>Concluse</span>
              <span className={styles.tabCount}>{decided.length}</span>
            </button>
          </div>

          <div className={styles.body}>
            {focusNotice ? (
              <div className={styles.focusNotice} role="status">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{focusNotice}</span>
              </div>
            ) : null}

            {tab === "pending" ? (
              pending.length === 0 ? (
                <div className={styles.emptyBox}>
                  <ShieldCheck size={24} className={styles.emptyIcon} aria-hidden="true" />
                  <p className={styles.emptyTitle}>Nessuna richiesta in attesa</p>
                  <p className={styles.emptySub}>
                    Le scritture dell'agente su collaudo o produzione si fermano qui per 2 minuti.
                  </p>
                  {decided.length > 0 ? (
                    <button type="button" className="btn" onClick={() => setTab("closed")}>
                      Vedi concluse ({decided.length})
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className={styles.pendingList}>
                  {pending.map((item) => {
                    const sentence = formatMessage("it", item.sentence);
                    const total = Math.max(1, item.expires_at - item.asked_at || CONFIRMATION_WAIT_SECONDS);
                    const remaining = Math.max(0, item.expires_at - serverNow);
                    const share = Math.max(0, Math.min(1, remaining / total));
                    const level = urgencyLevel(share);
                    const barColor = countdownColor(share, theme);
                    const busy = answeringId === item.id;
                    const req = item.request;
                    const isProd = item.environment === "produzione";

                    return (
                      <article
                        key={item.id}
                        className={`${styles.card} ${isProd ? styles.cardProd : styles.cardTest} ${
                          focusId === item.id ? styles.cardFocused : ""
                        }`}
                        aria-label={sentence}
                      >
                        <div className={styles.cardTop}>
                          <span className={`${styles.envPill} ${isProd ? styles.envProd : styles.envTest}`}>
                            {isProd ? (
                              <AlertOctagon size={13} aria-hidden="true" />
                            ) : (
                              <FlaskConical size={13} aria-hidden="true" />
                            )}
                            {isProd ? "Produzione · scrittura" : "Collaudo · scrittura"}
                          </span>

                          <span
                            className={`${styles.timerPill} ${
                              level === "urgent"
                                ? styles.timerUrgent
                                : level === "warn"
                                  ? styles.timerWarn
                                  : styles.timerCalm
                            }`}
                          >
                            {level === "urgent" ? (
                              <AlertTriangle size={13} aria-hidden="true" />
                            ) : level === "warn" ? (
                              <Timer size={13} aria-hidden="true" />
                            ) : (
                              <Clock size={13} aria-hidden="true" />
                            )}
                            <span className="mono">{formatMmSs(remaining)}</span>
                          </span>
                        </div>

                        <p className={styles.sentence}>{sentence}</p>

                        <div className={styles.urlStrip}>
                          <span className={styles.methodTag}>{req?.method ?? "POST"}</span>
                          <code className={styles.urlText}>{req?.url ?? item.technical}</code>
                          <button
                            type="button"
                            className={styles.copyBtn}
                            aria-label="Copia richiesta"
                            onClick={() => onCopyText(item.technical, "Richiesta copiata")}
                          >
                            <Copy size={13} aria-hidden="true" />
                          </button>
                        </div>

                        <div
                          className={styles.countdownTrack}
                          role="progressbar"
                          aria-label={`Scade fra ${formatMmSs(remaining)}`}
                          aria-valuemin={0}
                          aria-valuemax={Math.round(total)}
                          aria-valuenow={Math.round(remaining)}
                        >
                          <span
                            className={styles.countdownFill}
                            style={{ width: `${Math.round(share * 100)}%`, backgroundColor: barColor }}
                          />
                        </div>

                        <div className={styles.splitActions}>
                          <button
                            type="button"
                            className={styles.btnRefuse}
                            disabled={busy}
                            onClick={() => onAnswer(item.id, false)}
                          >
                            <XCircle size={16} aria-hidden="true" />
                            Rifiuta
                          </button>
                          <button
                            type="button"
                            className={styles.btnAllow}
                            disabled={busy}
                            onClick={() => onAnswer(item.id, true)}
                          >
                            <Check size={16} aria-hidden="true" />
                            Consenti
                          </button>
                        </div>

                        {req ? (
                          <details className={styles.details}>
                            <summary className={styles.detailsSummary}>
                              <ChevronDown size={14} className={styles.chev} aria-hidden="true" />
                              <span>Dettagli tecnici</span>
                              <span className={styles.detailHint}>Riepilogo · Corpo · Header · HTTP</span>
                            </summary>
                            <div className={styles.detailsBody}>
                              <RequestInspector item={item} onCopyText={onCopyText} />
                            </div>
                          </details>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              <>
                <div className={styles.closedToolbar}>
                  <div className={styles.filterGroup} role="group" aria-label="Filtra conferme concluse">
                    <button
                      type="button"
                      className={`${styles.filterPill} ${filter === "all" ? styles.filterPillActive : ""}`}
                      onClick={() => setFilter("all")}
                    >
                      Tutte ({decided.length})
                    </button>
                    <button
                      type="button"
                      className={`${styles.filterPill} ${filter === "confirmed" ? styles.filterPillActive : ""}`}
                      onClick={() => setFilter("confirmed")}
                    >
                      Consentite
                    </button>
                    <button
                      type="button"
                      className={`${styles.filterPill} ${filter === "blocked" ? styles.filterPillActive : ""}`}
                      onClick={() => setFilter("blocked")}
                    >
                      Non consentite
                    </button>
                  </div>

                  <button
                    type="button"
                    className={styles.inlineLink}
                    onClick={() => onOpenActivity(decided[0]?.id ?? 0)}
                  >
                    Apri nel Registro
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>

                <div className={styles.decidedList}>
                  {filteredDecided.map((item) => {
                    const status = item.result?.status;
                    const statusOk = status !== undefined && status !== null && status >= 200 && status < 300;
                    const isFocused = focusId === item.id;
                    return (
                      <details
                        key={item.id}
                        className={`${styles.decidedRow} ${isFocused ? styles.decidedFocused : ""}`}
                        open={isFocused}
                      >
                        <summary className={styles.decidedSummary}>
                          <OutcomeIcon closed={item.closed} />
                          <div className={styles.decidedMain}>
                            <span className={styles.decidedSentence}>
                              {formatMessage("it", item.sentence)}
                            </span>
                            <span className={`${styles.decidedTech} mono`}>
                              {item.request?.method ?? ""} {item.technical.replace(/^[A-Z]+\s+https?:\/\//, "")}
                            </span>
                          </div>
                          <div className={styles.decidedRight}>
                            <span
                              className={`${styles.outcomeBadge} ${
                                item.closed === "confirmed"
                                  ? styles.outcomeOk
                                  : item.closed === "expired"
                                    ? styles.outcomeWarn
                                    : item.closed === "withdrawn"
                                      ? styles.outcomeMuted
                                      : styles.outcomeBad
                              }`}
                            >
                              {outcomeWord(item.closed)}
                            </span>
                            <span className={styles.decidedMeta}>
                              {status ? (
                                <span
                                  className={`${styles.httpChip} ${statusOk ? styles.httpOk : styles.httpErr} mono`}
                                >
                                  {status}
                                </span>
                              ) : null}
                              <span className="mono">{item.closed_at ? formatShortTime(item.closed_at) : ""}</span>
                            </span>
                          </div>
                        </summary>

                        <div className={styles.decidedDetails}>
                          <div className={styles.outcomeSummary}>
                            <span>
                              <b>Chiesta → chiusa:</b>{" "}
                              <span className="mono">
                                {formatClockTime(item.asked_at)} →{" "}
                                {item.closed_at ? formatClockTime(item.closed_at) : "—"}
                              </span>
                            </span>
                            <span>
                              <b>Esito agente:</b>{" "}
                              <code className={styles.inlineCode}>{item.result?.verdict ?? "—"}</code>
                              {status ? ` · HTTP ${status}` : ""}
                              {item.result?.reason ? ` · ${formatMessage("it", item.result.reason)}` : ""}
                            </span>
                          </div>

                          <RequestInspector item={item} onCopyText={onCopyText} />

                          <div className={styles.decidedFoot}>
                            <button
                              type="button"
                              className={styles.inlineLink}
                              onClick={() => onOpenActivity(item.id)}
                            >
                              Vedi nel Registro
                              <ArrowUpRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
