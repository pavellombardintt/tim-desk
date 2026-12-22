import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileJson,
  FlaskConical,
  ListFilter,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

import { CATALOG, formatMessage, t, type MessageCode } from "../../web/src/i18n";
import {
  CONFIRMATION_WAIT_SECONDS,
  countdownColor,
  formatClockTime,
  formatMmSs,
  formatShortTime,
  outcomeWord,
  urgencyLabel,
  urgencyLevel,
} from "./fakeData";
import type { ConfirmationsVariantProps, PrototypeConfirmationItem } from "./types";
import styles from "./VariantB.module.css";

type MainTab = "pending" | "decided";
type DetailTab = "summary" | "body" | "headers";
type DecidedFilter = "all" | "confirmed" | "blocked";

const SEGMENTS = 12;

function formatRule(rule: string | undefined): string {
  if (!rule) return "";
  const code = `guard_rule.${rule}`;
  if (code in CATALOG.it) {
    return t("it", code as MessageCode as "guard_rule.produzione");
  }
  return rule;
}

function extractHostPath(url: string | undefined): { host: string; path: string } {
  if (!url) return { host: "—", path: "—" };
  try {
    const u = new URL(url);
    return { host: u.host, path: `${u.pathname}${u.search}` };
  } catch {
    return { host: url, path: "" };
  }
}

function OutcomeBadge({ closed }: { closed: PrototypeConfirmationItem["closed"] }) {
  if (closed === "confirmed") {
    return (
      <span className={`${styles.pill} ${styles.pillOk}`}>
        <CheckCircle2 size={12} aria-hidden="true" />
        {outcomeWord(closed)}
      </span>
    );
  }
  if (closed === "expired") {
    return (
      <span className={`${styles.pill} ${styles.pillWarn}`}>
        <Clock size={12} aria-hidden="true" />
        {outcomeWord(closed)}
      </span>
    );
  }
  if (closed === "withdrawn") {
    return (
      <span className={`${styles.pill} ${styles.pillMuted}`}>
        <Undo2 size={12} aria-hidden="true" />
        {outcomeWord(closed)}
      </span>
    );
  }
  return (
    <span className={`${styles.pill} ${styles.pillBad}`}>
      <XCircle size={12} aria-hidden="true" />
      {outcomeWord(closed)}
    </span>
  );
}

export function VariantB({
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
  const [tab, setTab] = useState<MainTab>(pending.length > 0 ? "pending" : "decided");
  const [selectedId, setSelectedId] = useState<number | null>(pending[0]?.id ?? null);
  const [detailTab, setDetailTab] = useState<DetailTab>("summary");
  const [filter, setFilter] = useState<DecidedFilter>("all");

  // Keep focused tab & selected pending item coherent as items arrive or close.
  useEffect(() => {
    if (focusId !== null) {
      if (pending.some((p) => p.id === focusId)) {
        setTab("pending");
        setSelectedId(focusId);
        return;
      }
      if (decided.some((d) => d.id === focusId)) {
        setTab("decided");
        return;
      }
    }
    if (pending.length === 0) {
      setSelectedId(null);
    } else if (!pending.some((p) => p.id === selectedId)) {
      setSelectedId(pending[0].id);
    }
  }, [focusId, pending, decided, selectedId]);

  const active = pending.find((p) => p.id === selectedId) ?? pending[0] ?? null;
  const activeTotal = active
    ? Math.max(1, active.expires_at - active.asked_at || CONFIRMATION_WAIT_SECONDS)
    : CONFIRMATION_WAIT_SECONDS;
  const activeRemaining = active ? Math.max(0, active.expires_at - serverNow) : 0;
  const activeShare = Math.max(0, Math.min(1, activeRemaining / activeTotal));
  const activeUrgency = urgencyLevel(activeShare);
  const activeBarColor = countdownColor(activeShare, theme);
  const filledSegments = Math.ceil(activeShare * SEGMENTS);

  const filteredDecided = decided.filter((item) => {
    if (filter === "confirmed") return item.closed === "confirmed";
    if (filter === "blocked") return item.closed !== "confirmed";
    return true;
  });

  const activeHostPath = extractHostPath(active?.request?.url);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Dialog.Portal>
        {open ? (
          <div className={styles.overlay} aria-hidden="true" onClick={() => onOpenChange(false)} />
        ) : null}
        <Dialog.Content
          className={styles.sheet}
          data-testid="confirmations-panel"
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest("[data-prototype-switcher]")) {
              e.preventDefault();
            }
          }}
        >
          <div className={styles.head}>
            <ShieldCheck size={18} className={styles.headIcon} aria-hidden="true" />
            <div className={styles.headTitleWrap}>
              <Dialog.Title className={styles.headTitle}>Conferme</Dialog.Title>
              <Dialog.Description className={styles.headSub}>
                Controllo puntuale delle richieste trattenute dalla guardia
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
              aria-selected={tab === "decided"}
              className={`${styles.mainTab} ${tab === "decided" ? styles.mainTabActive : ""}`}
              onClick={() => setTab("decided")}
            >
              <span>Esiti recenti</span>
              <span className={styles.tabCount}>{decided.length}</span>
            </button>
          </div>

          {tab === "pending" ? (
            <>
              <div className={styles.body}>
                {focusNotice ? (
                  <div className={styles.focusNotice} role="status">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{focusNotice}</span>
                  </div>
                ) : null}

                {!active ? (
                  <div className={styles.emptyState}>
                    <ShieldCheck size={28} className={styles.emptyIcon} aria-hidden="true" />
                    <p className={styles.emptyTitle}>Nessuna conferma in attesa</p>
                    <p className={styles.emptySub}>
                      Quando l'agente tenta una scrittura, la richiesta si ferma qui per 2 minuti.
                    </p>
                    {decided.length > 0 ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setTab("decided")}
                      >
                        Vedi esiti recenti ({decided.length})
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {pending.length > 1 ? (
                      <div className={styles.queueStrip} aria-label="Coda delle conferme in attesa">
                        {pending.map((item, idx) => {
                          const rem = Math.max(0, item.expires_at - serverNow);
                          const tot = Math.max(1, item.expires_at - item.asked_at || CONFIRMATION_WAIT_SECONDS);
                          const sh = Math.max(0, Math.min(1, rem / tot));
                          const hp = extractHostPath(item.request?.url);
                          const isSelected = item.id === active.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              className={`${styles.queueChip} ${isSelected ? styles.queueChipActive : ""}`}
                              onClick={() => setSelectedId(item.id)}
                            >
                              <span
                                className={styles.queueDot}
                                style={{ backgroundColor: countdownColor(sh, theme) }}
                                aria-hidden="true"
                              />
                              <span className={styles.queueIdx}>#{idx + 1}</span>
                              <span className={styles.queueHost}>{hp.host}</span>
                              <span className={`${styles.queueTime} mono`}>{formatMmSs(rem)}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    <section className={styles.focusCard} aria-label={formatMessage("it", active.sentence)}>
                      <div className={styles.urgencyHeader}>
                        <div className={styles.urgencyLeft}>
                          <span
                            className={`${styles.envTag} ${
                              active.environment === "produzione" ? styles.envProd : styles.envTest
                            }`}
                          >
                            {active.environment === "produzione" ? (
                              <AlertOctagon size={13} aria-hidden="true" />
                            ) : (
                              <FlaskConical size={13} aria-hidden="true" />
                            )}
                            {active.environment === "produzione" ? "Produzione" : "Collaudo"}
                          </span>
                          <span className={styles.urgencyText}>
                            {urgencyLabel(activeUrgency)} · scade alle{" "}
                            <span className="mono">{formatClockTime(active.expires_at)}</span>
                          </span>
                        </div>
                        <span
                          className={`${styles.bigTimer} ${
                            activeUrgency === "urgent"
                              ? styles.timerBad
                              : activeUrgency === "warn"
                                ? styles.timerWarn
                                : styles.timerOk
                          } mono`}
                        >
                          {formatMmSs(activeRemaining)}
                        </span>
                      </div>

                      <div
                        className={styles.segmentedBar}
                        role="progressbar"
                        aria-label={`Tempo rimanente: ${formatMmSs(activeRemaining)} (${urgencyLabel(activeUrgency)})`}
                        aria-valuemin={0}
                        aria-valuemax={Math.round(activeTotal)}
                        aria-valuenow={Math.round(activeRemaining)}
                      >
                        {Array.from({ length: SEGMENTS }).map((_, i) => (
                          <span
                            key={i}
                            className={styles.segment}
                            style={{
                              backgroundColor: i < filledSegments ? activeBarColor : undefined,
                            }}
                          />
                        ))}
                      </div>

                      <h2 className={styles.sentence}>{formatMessage("it", active.sentence)}</h2>
                      <p className={`${styles.techLine} mono`}>
                        <span className={styles.methodChip}>{active.request?.method ?? "POST"}</span>
                        <span>{activeHostPath.host}</span>
                        <span className={styles.techPath}>{activeHostPath.path}</span>
                      </p>

                      <div className={styles.inspector}>
                        <div className={styles.inspectorTabs} role="tablist" aria-label="Dettagli della richiesta">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={detailTab === "summary"}
                            className={`${styles.inspectorTab} ${detailTab === "summary" ? styles.inspectorTabActive : ""}`}
                            onClick={() => setDetailTab("summary")}
                          >
                            <SlidersHorizontal size={13} aria-hidden="true" />
                            Riepilogo
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={detailTab === "body"}
                            className={`${styles.inspectorTab} ${detailTab === "body" ? styles.inspectorTabActive : ""}`}
                            onClick={() => setDetailTab("body")}
                          >
                            <FileJson size={13} aria-hidden="true" />
                            Corpo
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={detailTab === "headers"}
                            className={`${styles.inspectorTab} ${detailTab === "headers" ? styles.inspectorTabActive : ""}`}
                            onClick={() => setDetailTab("headers")}
                          >
                            <ListFilter size={13} aria-hidden="true" />
                            Header ({active.request?.headers?.length ?? 0})
                          </button>
                        </div>

                        <div className={styles.inspectorBody}>
                          {detailTab === "summary" ? (
                            <div className={styles.summaryGrid}>
                              <div className={styles.infoBox}>
                                <span className={styles.infoLabel}>Regola della guardia</span>
                                <span className={styles.infoValue}>
                                  <b>{formatRule(active.request?.rule)}</b>
                                  {active.request?.guard
                                    ? ` · ${formatMessage("it", active.request.guard)}`
                                    : ""}
                                </span>
                              </div>
                              <div className={styles.infoBox}>
                                <span className={styles.infoLabel}>Chiamante</span>
                                <span className={`${styles.infoValue} mono`}>
                                  {active.request?.caller ?? "senza User-Agent"}
                                </span>
                              </div>
                              <div className={`${styles.infoBox} ${styles.infoBoxFull}`}>
                                <span className={styles.infoLabel}>URL completo</span>
                                <span className={`${styles.infoValue} mono`}>{active.request?.url ?? active.technical}</span>
                              </div>
                            </div>
                          ) : null}

                          {detailTab === "body" ? (
                            active.request?.body ? (
                              <div className={styles.codeWrap}>
                                <div className={styles.codeToolbar}>
                                  <span className={styles.codeTitle}>Payload inviato dall'agente</span>
                                  <button
                                    type="button"
                                    className={styles.copySmall}
                                    onClick={() => onCopyText(active.request?.body ?? "", "Corpo copiato")}
                                  >
                                    <Copy size={12} aria-hidden="true" /> Copia
                                  </button>
                                </div>
                                <pre className={styles.codeBlock}>{active.request.body}</pre>
                              </div>
                            ) : (
                              <p className={styles.noData}>Questa richiesta non contiene un corpo.</p>
                            )
                          ) : null}

                          {detailTab === "headers" ? (
                            active.request?.headers && active.request.headers.length > 0 ? (
                              <table className={styles.headersTable}>
                                <tbody>
                                  {active.request.headers.map(([k, v]) => (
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
                        </div>
                      </div>
                    </section>
                  </>
                )}
              </div>

              {active ? (
                <footer className={styles.stickyFooter}>
                  <p className={styles.footerNote}>
                    Senza risposta entro 2 min la richiesta viene rifiutata automaticamente.
                  </p>
                  <div className={styles.footerActions}>
                    <button
                      type="button"
                      className={styles.btnDeny}
                      disabled={answeringId === active.id}
                      onClick={() => onAnswer(active.id, false)}
                    >
                      <Ban size={16} aria-hidden="true" />
                      Nega
                    </button>
                    <button
                      type="button"
                      className={styles.btnApproveOnce}
                      disabled={answeringId === active.id}
                      onClick={() => onAnswer(active.id, true)}
                    >
                      <Check size={16} aria-hidden="true" />
                      Consenti una volta
                    </button>
                  </div>
                </footer>
              ) : null}
            </>
          ) : (
            <div className={styles.body}>
              {focusNotice ? (
                <div className={styles.focusNotice} role="status">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{focusNotice}</span>
                </div>
              ) : null}

              <div className={styles.decidedToolbar}>
                <div className={styles.filterGroup} role="group" aria-label="Filtra esiti">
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
                  className={styles.activityLink}
                  onClick={() => onOpenActivity(decided[0]?.id ?? 0)}
                >
                  Apri Registro
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>

              <div className={styles.decidedCards}>
                {filteredDecided.map((item) => {
                  const status = item.result?.status;
                  const statusOk = status !== undefined && status !== null && status >= 200 && status < 300;
                  const isFocused = focusId === item.id;
                  return (
                    <article
                      key={item.id}
                      className={`${styles.decidedCard} ${isFocused ? styles.decidedCardFocused : ""}`}
                    >
                      <div className={styles.decidedCardTop}>
                        <OutcomeBadge closed={item.closed} />
                        {status ? (
                          <span className={`${styles.statusTag} ${statusOk ? styles.statusOk : styles.statusErr} mono`}>
                            HTTP {status}
                          </span>
                        ) : null}
                        <span className={`${styles.decidedClock} mono`}>
                          {item.closed_at ? formatShortTime(item.closed_at) : ""}
                        </span>
                      </div>

                      <p className={styles.decidedSentence}>{formatMessage("it", item.sentence)}</p>
                      <p className={`${styles.decidedUrl} mono`}>{item.technical}</p>

                      {item.result?.reason ? (
                        <p className={styles.decidedReason}>{formatMessage("it", item.result.reason)}</p>
                      ) : null}

                      <div className={styles.decidedCardFoot}>
                        <span className={styles.decidedTiming}>
                          Chiesta {formatClockTime(item.asked_at)}
                        </span>
                        <button
                          type="button"
                          className={styles.activityLink}
                          onClick={() => onOpenActivity(item.id)}
                        >
                          Vedi nel Registro
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
