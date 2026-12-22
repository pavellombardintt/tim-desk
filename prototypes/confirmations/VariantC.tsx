import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  Code2,
  Copy,
  ShieldCheck,
  Undo2,
  X,
} from "lucide-react";
import { useState } from "react";

import { CATALOG, formatMessage, t, type MessageCode } from "../../web/src/i18n";
import {
  CONFIRMATION_WAIT_SECONDS,
  countdownColor,
  formatClockTime,
  formatMmSs,
  formatRawHttp,
  outcomeShortWord,
  urgencyLevel,
} from "./fakeData";
import type { ConfirmationsVariantProps, PrototypeConfirmationItem } from "./types";
import styles from "./VariantC.module.css";

function formatRule(rule: string | undefined): string {
  if (!rule) return "";
  const code = `guard_rule.${rule}`;
  if (code in CATALOG.it) {
    return t("it", code as MessageCode as "guard_rule.produzione");
  }
  return rule;
}

function TimelineNode({ closed }: { closed: PrototypeConfirmationItem["closed"] }) {
  if (closed === "confirmed") {
    return (
      <span className={`${styles.node} ${styles.nodeOk}`} aria-hidden="true">
        <Check size={11} strokeWidth={2.6} />
      </span>
    );
  }
  if (closed === "expired") {
    return (
      <span className={`${styles.node} ${styles.nodeWarn}`} aria-hidden="true">
        <Clock size={11} strokeWidth={2.4} />
      </span>
    );
  }
  if (closed === "withdrawn") {
    return (
      <span className={`${styles.node} ${styles.nodeMuted}`} aria-hidden="true">
        <Undo2 size={11} strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span className={`${styles.node} ${styles.nodeBad}`} aria-hidden="true">
      <X size={11} strokeWidth={2.6} />
    </span>
  );
}

export function VariantC({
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
  const [openRawIds, setOpenRawIds] = useState<Record<number, boolean>>({});
  const [openDecidedIds, setOpenDecidedIds] = useState<Record<number, boolean>>({});

  const toggleRaw = (id: number) =>
    setOpenRawIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleDecided = (id: number) =>
    setOpenDecidedIds((prev) => ({ ...prev, [id]: !prev[id] }));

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
            <ShieldCheck size={17} className={styles.headIcon} aria-hidden="true" />
            <div className={styles.headTitleWrap}>
              <Dialog.Title className={styles.headTitle}>Conferme</Dialog.Title>
              <Dialog.Description className={styles.headSub}>
                {pending.length > 0 ? `${pending.length} in attesa` : "Nessuna richiesta in attesa"}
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
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{focusNotice}</span>
              </div>
            ) : null}

            {pending.length === 0 ? (
              <p className={styles.emptyLine}>
                Nessuna conferma in attesa · senza risposta entro 2 min è sempre no.
              </p>
            ) : (
              <div className={styles.pendingStack}>
                {pending.map((item) => {
                  const sentence = formatMessage("it", item.sentence);
                  const total = Math.max(1, item.expires_at - item.asked_at || CONFIRMATION_WAIT_SECONDS);
                  const remaining = Math.max(0, item.expires_at - serverNow);
                  const share = Math.max(0, Math.min(1, remaining / total));
                  const level = urgencyLevel(share);
                  const color = countdownColor(share, theme);
                  const busy = answeringId === item.id;
                  const rawOpen = Boolean(openRawIds[item.id]);
                  const isProd = item.environment === "produzione";

                  return (
                    <article
                      key={item.id}
                      className={`${styles.rowCard} ${focusId === item.id ? styles.rowCardFocused : ""}`}
                      style={{ borderLeftColor: color }}
                      aria-label={sentence}
                    >
                      <div className={styles.rowHead}>
                        <span className={`${styles.envMini} ${isProd ? styles.envProd : styles.envTest}`}>
                          {isProd ? "PROD" : "EVO"}
                        </span>
                        <p className={styles.sentence}>{sentence}</p>
                        <span
                          className={`${styles.inlineTimer} ${
                            level === "urgent" ? styles.tBad : level === "warn" ? styles.tWarn : styles.tOk
                          } mono`}
                          title="Senza risposta entro 2 minuti viene rifiutata"
                        >
                          {level === "urgent" ? <AlertTriangle size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                          {formatMmSs(remaining)}
                        </span>
                      </div>

                      <div className={`${styles.endpoint} mono`}>
                        {item.technical.replace("https://", "")}
                      </div>

                      <div className={styles.actionRow}>
                        <button
                          type="button"
                          className={styles.btnYes}
                          disabled={busy}
                          onClick={() => onAnswer(item.id, true)}
                        >
                          <Check size={14} aria-hidden="true" />
                          Sì, consenti
                        </button>
                        <button
                          type="button"
                          className={styles.btnNo}
                          disabled={busy}
                          onClick={() => onAnswer(item.id, false)}
                        >
                          <X size={14} aria-hidden="true" />
                          No, blocca
                        </button>
                        <button
                          type="button"
                          className={`${styles.inspectBtn} ${rawOpen ? styles.inspectBtnOpen : ""}`}
                          aria-expanded={rawOpen}
                          onClick={() => toggleRaw(item.id)}
                        >
                          <Code2 size={14} aria-hidden="true" />
                          HTTP
                        </button>
                      </div>

                      {rawOpen ? (
                        <div className={styles.rawPanel}>
                          <div className={styles.rawMeta}>
                            <span>
                              <b>Guardia:</b> {formatRule(item.request?.rule)}
                            </span>
                            {item.request?.caller ? (
                              <span className="mono">{item.request.caller}</span>
                            ) : null}
                            <button
                              type="button"
                              className={styles.rawCopy}
                              onClick={() => onCopyText(formatRawHttp(item), "Richiesta HTTP copiata")}
                            >
                              <Copy size={12} aria-hidden="true" /> Copia
                            </button>
                          </div>
                          <pre className={styles.rawCode}>{formatRawHttp(item)}</pre>
                        </div>
                      ) : null}

                      <div
                        className={styles.hairlineTrack}
                        role="progressbar"
                        aria-label={`Scade fra ${formatMmSs(remaining)} (senza risposta è no)`}
                        aria-valuemin={0}
                        aria-valuemax={Math.round(total)}
                        aria-valuenow={Math.round(remaining)}
                      >
                        <span
                          className={styles.hairlineFill}
                          style={{ width: `${Math.round(share * 100)}%`, backgroundColor: color }}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {decided.length > 0 ? (
              <section className={styles.timelineSection} aria-labelledby="vc-decided-heading">
                <div className={styles.sectionBar}>
                  <h3 id="vc-decided-heading" className={styles.sectionHeading}>
                    Richieste concluse
                  </h3>
                  <button
                    type="button"
                    className={styles.tinyLink}
                    onClick={() => onOpenActivity(decided[0].id)}
                  >
                    Registro
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                </div>

                <ol className={styles.timeline}>
                  {decided.map((item) => {
                    const isExpanded = Boolean(openDecidedIds[item.id]) || focusId === item.id;
                    const status = item.result?.status;
                    const statusOk = status !== undefined && status !== null && status >= 200 && status < 300;
                    return (
                      <li
                        key={item.id}
                        className={`${styles.timelineItem} ${focusId === item.id ? styles.timelineFocused : ""}`}
                      >
                        <div className={styles.rail}>
                          <TimelineNode closed={item.closed} />
                          <span className={styles.railLine} aria-hidden="true" />
                        </div>

                        <div className={styles.timelineContent}>
                          <div className={styles.timelineTop}>
                            <span className={`${styles.ts} mono`}>
                              {item.closed_at ? formatClockTime(item.closed_at) : ""}
                            </span>
                            <span
                              className={`${styles.verdictChip} ${
                                item.closed === "confirmed"
                                  ? styles.vOk
                                  : item.closed === "expired"
                                    ? styles.vWarn
                                    : item.closed === "withdrawn"
                                      ? styles.vMuted
                                      : styles.vBad
                              }`}
                            >
                              {outcomeShortWord(item.closed)}
                              {status ? (
                                <span className={`${styles.verdictHttp} ${statusOk ? "" : styles.vHttpErr} mono`}>
                                  · {status}
                                </span>
                              ) : null}
                            </span>
                          </div>

                          <p className={styles.tSentence}>{formatMessage("it", item.sentence)}</p>
                          <p className={`${styles.tUrl} mono`}>{item.technical.replace("https://", "")}</p>

                          <div className={styles.tActions}>
                            <button
                              type="button"
                              className={styles.tinyLink}
                              aria-expanded={isExpanded}
                              onClick={() => toggleDecided(item.id)}
                            >
                              {isExpanded ? "Nascondi HTTP" : "Dettagli"}
                            </button>
                            <button
                              type="button"
                              className={styles.tinyLink}
                              onClick={() => onOpenActivity(item.id)}
                            >
                              Registro
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </button>
                          </div>

                          {isExpanded ? (
                            <div className={styles.tExpanded}>
                              <div className={styles.tOutcome}>
                                <b>Esito:</b> <code>{item.result?.verdict ?? "—"}</code>
                                {status ? ` · HTTP ${status}` : ""}
                                {item.result?.reason ? ` · ${formatMessage("it", item.result.reason)}` : ""}
                              </div>
                              <pre className={styles.rawCode}>{formatRawHttp(item)}</pre>
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
