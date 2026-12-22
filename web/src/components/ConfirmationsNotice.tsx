import { ChevronRight, ShieldCheck } from "lucide-react";

import { formatMessage } from "../i18n";
import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import styles from "./ConfirmationsNotice.module.css";

interface ConfirmationsNoticeProps {
  onOpen: () => void;
}

export function formatMmSs(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function ConfirmationsNotice({ onOpen }: ConfirmationsNoticeProps) {
  const { locale, pendingConfirmations, serverNow } = useDesk();
  if (pendingConfirmations.length === 0) return null;

  const first = pendingConfirmations[0];
  const remaining = Math.max(0, first.expires_at - serverNow);

  return (
    <div className={styles.notice} role="status" data-testid="confirmations-notice">
      <ShieldCheck size={20} className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <b>{tUi(locale, "confirmationsNoticePrefix")}</b> {formatMessage(locale, first.sentence)}
        <div className={styles.meta}>
          {tUi(locale, "confirmationsExpiresIn", { time: formatMmSs(remaining) })}
        </div>
      </div>
      <button type="button" className="btn" onClick={onOpen}>
        {tUi(locale, "open")}
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
