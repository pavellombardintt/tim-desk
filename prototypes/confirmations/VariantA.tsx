import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FlaskConical,
  ShieldCheck,
  Timer,
  Undo2,
  X,
  XCircle,
} from "lucide-react";

import { CATALOG, formatMessage, t, type MessageCode } from "../../web/src/i18n";
import {
  CONFIRMATION_WAIT_SECONDS,
  countdownColor,
  formatClockTime,
  formatMmSs,
  formatShortTime,
  outcomeWord,
  urgencyLevel,
} from "./fakeData";
import type { ConfirmationsVariantProps, PrototypeConfirmationItem } from "./types";
import styles from "./VariantA.module.css";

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

export function VariantA({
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

          <div className={styles.body}>
            {focusNotice ? (
              <div className={styles.focusNotice} role="status">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{focusNotice}</span>
              </div>
            ) : null}

            {pending.length === 0 ? (
              <div className={styles.emptyBox}>
                <ShieldCheck size={22} className={styles.emptyIcon} aria-hidden="true" />
                <div>
                  <p className={styles.emptyTitle}>Nessuna richiesta in attesa</p>
                  <p className={styles.emptySub}>
                    Le scritture su collaudo o produzione aspettano qui la tua risposta.
                  </p>
                </div>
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
                          aria-live="off"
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
                            {req.body ? <span className={styles.detailHint}>JSON + {req.headers?.length ?? 0} header</span> : null}
                          </summary>

                          <div className={styles.detailsBody}>
                            <div className={styles.metaChips}>
                              {req.rule ? (
                                <span className={styles.metaChip}>
                                  <b>Guardia:</b> {formatRule(req.rule)}
                                  {req.guard ? ` · ${formatMessage("it", req.guard)}` : ""}
                                </span>
                              ) : null}
                              {req.caller ? (
                                <span className={`${styles.metaChip} mono`}>
                                  <b>Chiamante:</b> {req.caller}
                                </span>
                              ) : null}
                            </div>

                            {req.headers && req.headers.length > 0 ? (
                              <div className={styles.block}>
                                <div className={styles.blockLabel}>Header</div>
                                <dl className={styles.kv}>
                                  {req.headers.map(([k, v]) => (
                                    <div key={k} className={styles.kvRow}>
                                      <dt className="mono">{k}</dt>
                                      <dd className="mono">{v}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            ) : null}

                            {req.body ? (
                              <div className={styles.block}>
                                <div className={styles.blockHead}>
                                  <span className={styles.blockLabel}>Corpo</span>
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
                            ) : null}
                          </div>
                        </details>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}

            {decided.length > 0 ? (
              <section className={styles.decidedSection} aria-labelledby="va-decided-heading">
                <div className={styles.sectionHeader}>
                  <h3 id="va-decided-heading" className={styles.sectionHeading}>
                    Decisioni recenti
                  </h3>
                  <button
                    type="button"
                    className={styles.sectionLink}
                    onClick={() => onOpenActivity(decided[0].id)}
                  >
                    Apri nel Registro
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>

                <div className={styles.decidedList}>
                  {decided.map((item) => {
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
                                <span className={`${styles.httpChip} ${statusOk ? styles.httpOk : styles.httpErr} mono`}>
                                  {status}
                                </span>
                              ) : null}
                              <span className="mono">{item.closed_at ? formatShortTime(item.closed_at) : ""}</span>
                            </span>
                          </div>
                        </summary>

                        <div className={styles.decidedDetails}>
                          <dl className={styles.decidedKv}>
                            <dt>Chiesta → chiusa</dt>
                            <dd className="mono">
                              {formatClockTime(item.asked_at)} → {item.closed_at ? formatClockTime(item.closed_at) : "—"}
                            </dd>
                            <dt>Esito agente</dt>
                            <dd>
                              <code className={styles.inlineCode}>{item.result?.verdict ?? "—"}</code>
                              {status ? ` · HTTP ${status}` : ""}
                              {item.result?.reason ? ` · ${formatMessage("it", item.result.reason)}` : ""}
                            </dd>
                            <dt>Richiesta</dt>
                            <dd className="mono">{item.technical}</dd>
                          </dl>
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
              </section>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
