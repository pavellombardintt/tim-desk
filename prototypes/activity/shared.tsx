/**
 * Small shared presentational primitives for the Activity ("Registro") prototype variants.
 * No layout chrome here: each variant owns its own layout, hierarchy and primary affordance.
 */

import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ClockAlert,
  Copy,
  Laptop,
  MonitorCog,
  Send,
  ShieldBan,
  ShieldCheck,
  WifiOff,
  XCircle,
} from "lucide-react";
import { Fragment, useState } from "react";

import {
  KIND_META,
  VERDICT_META,
  type ActivityEntry,
  type ActivityKind,
  type GuardVerdict,
} from "./data";
import styles from "./shared.module.css";

export function OriginIcon({ kind, size = 14 }: { kind: ActivityKind; size?: number }) {
  switch (kind) {
    case "desk":
      return <MonitorCog size={size} aria-hidden="true" />;
    case "agent lane":
      return <Bot size={size} aria-hidden="true" />;
    case "call":
      return <Send size={size} aria-hidden="true" />;
    case "user lane":
      return <Laptop size={size} aria-hidden="true" />;
  }
}

export function OriginChip({ kind, compact = false }: { kind: ActivityKind; compact?: boolean }) {
  const cls =
    kind === "desk"
      ? styles.originDesk
      : kind === "agent lane"
        ? styles.originAgent
        : kind === "call"
          ? styles.originCall
          : styles.originUser;
  return (
    <span className={`${styles.originChip} ${cls}`}>
      <OriginIcon kind={kind} size={13} />
      <span>{compact ? KIND_META[kind].shortLabel : KIND_META[kind].label}</span>
    </span>
  );
}

export function MethodTag({ method }: { method: string }) {
  const upper = method.toUpperCase();
  const cls =
    upper === "GET" || upper === "HEAD"
      ? styles.mGet
      : upper === "POST"
        ? styles.mPost
        : upper === "PUT" || upper === "PATCH"
          ? styles.mPut
          : upper === "DELETE"
            ? styles.mDelete
            : styles.mOther;
  return <span className={`${styles.method} ${cls}`}>{upper}</span>;
}

export function VerdictIcon({ verdict, size = 13 }: { verdict: GuardVerdict; size?: number }) {
  switch (verdict) {
    case "allow":
      return <CheckCircle2 size={size} aria-hidden="true" />;
    case "confirmed":
      return <ShieldCheck size={size} aria-hidden="true" />;
    case "deny":
      return <ShieldBan size={size} aria-hidden="true" />;
    case "refused":
      return <XCircle size={size} aria-hidden="true" />;
    case "expired":
      return <ClockAlert size={size} aria-hidden="true" />;
    case "offline":
      return <WifiOff size={size} aria-hidden="true" />;
  }
}

export function EntryOutcomeBadge({ entry }: { entry: ActivityEntry }) {
  if (entry.kind === "agent lane" && entry.verdict) {
    const meta = VERDICT_META[entry.verdict];
    const toneCls =
      meta.tone === "ok"
        ? styles.toneOk
        : meta.tone === "accent"
          ? styles.toneAccent
          : meta.tone === "warn"
            ? styles.toneWarn
            : styles.toneBad;
    return (
      <span className={`${styles.badge} ${toneCls}`}>
        <VerdictIcon verdict={entry.verdict} />
        <span>{meta.label}</span>
        {entry.status != null ? <span className={styles.statusNum}>{entry.status}</span> : null}
      </span>
    );
  }

  if (entry.kind === "call") {
    const isErr = entry.status == null || entry.status >= 400;
    return (
      <span className={`${styles.badge} ${isErr ? styles.toneBad : styles.toneOk}`}>
        {isErr ? <XCircle size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}
        <span className={styles.statusNum}>{entry.status ?? "Errore"}</span>
      </span>
    );
  }

  if (entry.kind === "user lane") {
    const isErr = entry.severity === "error" || entry.severity === "warn";
    return (
      <span className={`${styles.badge} ${isErr ? styles.toneBad : styles.toneNeutral}`}>
        {isErr ? <AlertTriangle size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}
        <span>{entry.outcome ?? "Chiusa"}</span>
      </span>
    );
  }

  // desk event
  if (entry.severity === "error") {
    return (
      <span className={`${styles.badge} ${styles.toneBad}`}>
        <XCircle size={13} aria-hidden="true" />
        <span>Errore</span>
      </span>
    );
  }
  if (entry.severity === "warn") {
    return (
      <span className={`${styles.badge} ${styles.toneWarn}`}>
        <AlertTriangle size={13} aria-hidden="true" />
        <span>Avviso</span>
      </span>
    );
  }
  if (entry.severity === "ok") {
    return (
      <span className={`${styles.badge} ${styles.toneOk}`}>
        <CheckCircle2 size={13} aria-hidden="true" />
        <span>Attivo</span>
      </span>
    );
  }
  return (
    <span className={`${styles.badge} ${styles.toneNeutral}`}>
      <span>Evento</span>
    </span>
  );
}

export function EnvTag({ env }: { env?: "collaudo" | "produzione" | "rete" }) {
  if (!env || env === "rete") return null;
  return (
    <span className={`${styles.envTag} ${env === "produzione" ? styles.envProd : styles.envEvo}`}>
      {env === "produzione" ? "produzione" : "collaudo"}
    </span>
  );
}

/** Highlights search matches and styles {{secret:...}} placeholders cleanly. */
export function RichText({ text, query }: { text: string; query: string }) {
  const placeholderRe = /(\{\{secret:[^}]+\}\})/g;
  const parts = text.split(placeholderRe);
  const q = query.trim();

  const renderQueryHighlight = (segment: string, keyPrefix: string) => {
    if (!q) return segment;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(${escaped})`, "gi");
    const chunks = segment.split(re);
    return chunks.map((chunk, i) =>
      i % 2 === 1 ? (
        <mark key={`${keyPrefix}-${i}`} className={styles.mark}>
          {chunk}
        </mark>
      ) : (
        <Fragment key={`${keyPrefix}-${i}`}>{chunk}</Fragment>
      ),
    );
  };

  return (
    <>
      {parts.map((part, idx) =>
        part.startsWith("{{secret:") && part.endsWith("}}") ? (
          <code key={idx} className={styles.secretChip} title="Segnaposto mascherato dal Desk">
            {renderQueryHighlight(part, `s-${idx}`)}
          </code>
        ) : (
          <Fragment key={idx}>{renderQueryHighlight(part, `t-${idx}`)}</Fragment>
        ),
      )}
    </>
  );
}

export function CopyButton({
  value,
  label = "Copia",
  compact = false,
  onCopied,
}: {
  value: string;
  label?: string;
  compact?: boolean;
  onCopied?: () => void;
}) {
  const [done, setDone] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setDone(true);
    onCopied?.();
    window.setTimeout(() => setDone(false), 1600);
  };

  return (
    <button
      type="button"
      className={`${styles.copyBtn} ${compact ? styles.copyCompact : ""}`}
      onClick={handleCopy}
      title={done ? "Copiato" : label}
      aria-label={done ? "Copiato" : label}
    >
      {done ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      {!compact ? <span>{done ? "Copiato" : label}</span> : null}
    </button>
  );
}
