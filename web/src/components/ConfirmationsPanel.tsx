import * as Dialog from "@radix-ui/react-dialog";
import { Check, CheckCircle2, ShieldCheck, X, XCircle } from "lucide-react";

import { CATALOG, formatDateTime, formatMessage, t, type Locale, type MessageCode } from "../i18n";
import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import type { ConfirmationItem } from "../state/types";
import { formatMmSs } from "./ConfirmationsNotice";
import styles from "./ConfirmationsPanel.module.css";

interface ConfirmationsPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusId?: number | null;
}

const CONFIRMATION_WAIT_SECONDS = 120;

function formatRule(locale: Locale, rule: string | undefined): string {
  if (!rule) return "";
  const code = `guard_rule.${rule}`;
  if (code in CATALOG[locale]) {
    return t(locale, code as MessageCode as "guard_rule.produzione");
  }
  return rule;
}

function outcomeLabel(locale: Locale, closed: ConfirmationItem["closed"]): string {
  switch (closed) {
    case "confirmed":
      return tUi(locale, "confirmationsOutcomeConfirmed");
    case "refused":
      return tUi(locale, "confirmationsOutcomeRefused");
    case "expired":
      return tUi(locale, "confirmationsOutcomeExpired");
    case "withdrawn":
      return tUi(locale, "confirmationsOutcomeWithdrawn");
    default:
      return "";
  }
}

export function ConfirmationsPanel({ open, onOpenChange, focusId = null }: ConfirmationsPanelProps) {
  const { locale, pendingConfirmations, decidedConfirmations, answerConfirmation, answeringId, serverNow } =
    useDesk();
  const title = t(locale, "section.confirmations");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.sheet} data-testid="confirmations-panel">
          <div className={styles.head}>
            <ShieldCheck size={18} aria-hidden="true" />
            <div className={styles.headTitleWrap}>
              <Dialog.Title className={styles.headTitle}>{title}</Dialog.Title>
              <Dialog.Description className={styles.headSub}>
                {pendingConfirmations.length > 0
                  ? tUi(locale, "confirmationsWaiting", { count: pendingConfirmations.length })
                  : tUi(locale, "confirmationsNone")}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label={tUi(locale, "close")}>
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.body}>
            {pendingConfirmations.length === 0 ? (
              <p className={styles.empty}>{tUi(locale, "confirmationsNone")}</p>
            ) : (
              <div className={styles.pendingList}>
                {pendingConfirmations.map((item) => {
                  const sentence = formatMessage(locale, item.sentence);
                  const remaining = Math.max(0, item.expires_at - serverNow);
                  const total = Math.max(1, item.expires_at - item.asked_at || CONFIRMATION_WAIT_SECONDS);
                  const pct = Math.max(0, Math.min(100, Math.round((100 * remaining) / total)));
                  const busy = answeringId === item.id;
                  const req = item.request;
                  return (
                    <article
                      key={item.id}
                      className={`${styles.card} ${focusId === item.id ? styles.cardFocused : ""}`}
                      aria-label={sentence}
                    >
                      <p className={styles.sentence}>{sentence}</p>
                      <p className={styles.tech}>{item.technical}</p>

                      <div
                        className={styles.countdownBar}
                        role="progressbar"
                        aria-label={tUi(locale, "confirmationsExpiresIn", { time: formatMmSs(remaining) })}
                        aria-valuemin={0}
                        aria-valuemax={Math.round(total)}
                        aria-valuenow={Math.round(remaining)}
                      >
                        <span className={styles.countdownFill} style={{ width: `${pct}%` }} />
                      </div>
                      <p className={styles.countdownMeta}>
                        {tUi(locale, "confirmationsExpiresIn", { time: formatMmSs(remaining) })} ·{" "}
                        {tUi(locale, "confirmationsNoAnswerMeansNo")}
                      </p>

                      <div className={styles.actions}>
                        <button
                          type="button"
                          className="btn primary"
                          disabled={busy}
                          onClick={() => void answerConfirmation(item.id, true)}
                        >
                          <Check size={16} aria-hidden="true" />
                          {tUi(locale, "yes")}
                        </button>
                        <button
                          type="button"
                          className="btn danger"
                          disabled={busy}
                          onClick={() => void answerConfirmation(item.id, false)}
                        >
                          <X size={16} aria-hidden="true" />
                          {tUi(locale, "no")}
                        </button>
                      </div>

                      {req ? (
                        <details className={styles.details}>
                          <summary>{tUi(locale, "details")}</summary>
                          <dl className={styles.kv}>
                            {req.method || req.url ? (
                              <>
                                <dt>{tUi(locale, "confirmationsRequest")}</dt>
                                <dd className="mono">{`${req.method ?? ""} ${req.url ?? ""}`.trim()}</dd>
                              </>
                            ) : null}
                            {req.rule ? (
                              <>
                                <dt>{tUi(locale, "confirmationsRule")}</dt>
                                <dd>{formatRule(locale, req.rule)}</dd>
                              </>
                            ) : null}
                            {req.caller ? (
                              <>
                                <dt>{tUi(locale, "confirmationsCaller")}</dt>
                                <dd className="mono">{req.caller}</dd>
                              </>
                            ) : null}
                            {req.body ? (
                              <>
                                <dt>{tUi(locale, "confirmationsBody")}</dt>
                                <dd>
                                  <pre>{req.body}</pre>
                                </dd>
                              </>
                            ) : null}
                          </dl>
                        </details>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}

            {decidedConfirmations.length > 0 ? (
              <>
                <h3 className={styles.sectionHeading}>{tUi(locale, "confirmationsDecided")}</h3>
                <ul className={styles.decidedList}>
                  {decidedConfirmations.map((item) => {
                    const ok = item.closed === "confirmed";
                    return (
                      <li
                        key={item.id}
                        className={`${styles.decidedItem} ${ok ? styles.decidedOk : styles.decidedBad}`}
                      >
                        {ok ? (
                          <CheckCircle2 size={16} className={styles.decidedIcon} aria-hidden="true" />
                        ) : (
                          <XCircle size={16} className={styles.decidedIcon} aria-hidden="true" />
                        )}
                        <span>{formatMessage(locale, item.sentence)}</span>
                        <span>
                          <span className={styles.decidedOutcome}>{outcomeLabel(locale, item.closed)}</span>
                          {item.closed_at ? (
                            <span className={styles.decidedTime}>
                              {formatDateTime(locale, item.closed_at)}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
