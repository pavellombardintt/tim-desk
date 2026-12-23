import type { ReactNode } from "react";

import { windowLabel } from "./fakeData";
import type { ExchangeKind, TransactionPathData, TransactionRow } from "./types";

const KIND_LABEL: Record<ExchangeKind, string> = {
  gateway: "Gateway",
  bff: "BFF",
  provider: "Provider",
};

export function kindLabel(kind: ExchangeKind): string {
  return KIND_LABEL[kind];
}

export function formatMsTime(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function formatShortTime(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

const MONTHS_IT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

export function formatDateTimeCompact(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  const day = String(d.getDate()).padStart(2, "0");
  const mon = MONTHS_IT[d.getMonth()] ?? "";
  return `${day} ${mon} · ${formatShortTime(epochSeconds)}`;
}

export function formatElapsed(ms: number | null): string {
  if (ms === null) return "";
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2).replace(".", ",")} s`;
  }
  return `${ms} ms`;
}

export function formatElapsedCompact(ms: number | null): string {
  if (ms === null) return "—";
  return `${ms} ms`;
}

export function statusTone(status: number | null, bad: boolean): "ok" | "warn" | "bad" | "neutral" {
  if (status === null) return bad ? "bad" : "neutral";
  if (status >= 500) return "bad";
  if (status >= 400) return "warn";
  if (status >= 200 && status < 300) return "ok";
  return "neutral";
}

export function prettyJson(raw: string | null): string {
  if (raw === null || raw === "") return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const JSON_TOKEN =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

export function highlightJson(raw: string): ReactNode[] {
  const text = prettyJson(raw);
  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  JSON_TOKEN.lastIndex = 0;

  while ((match = JSON_TOKEN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      out.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = "tok-num";
    if (token.startsWith('"')) {
      cls = match[2] ? "tok-key" : "tok-str";
    } else if (token === "true" || token === "false") {
      cls = "tok-bool";
    } else if (token === "null") {
      cls = "tok-null";
    }
    out.push(
      <span key={idx++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    out.push(text.slice(lastIndex));
  }
  return out;
}

export function findFirstBadRow(data: TransactionPathData | null): {
  exchangeName: string;
  exchangeKind: ExchangeKind;
  row: TransactionRow;
  rowKey: string;
} | null {
  if (!data || !data.first_bad) return null;
  for (const ex of data.exchanges) {
    for (const row of ex.rows) {
      if (row.records.includes(data.first_bad)) {
        return {
          exchangeName: ex.name,
          exchangeKind: ex.kind,
          row,
          rowKey: row.records.join(","),
        };
      }
    }
  }
  return null;
}

export function buildTransactionSummary(data: TransactionPathData): string {
  const lines = [`Transaction ${data.id} · ${data.environment} · ${windowLabel(data.window.name)}`];
  for (const x of data.exchanges) {
    lines.push(`${kindLabel(x.kind)} ${x.name}`);
    for (const r of x.rows) {
      const attempt = r.attempt ? ` (tentativo ${r.attempt})` : "";
      const st = r.status !== null ? `  ${r.status}` : "";
      const code = r.error_code ? `  ${r.error_code}` : "";
      const el = r.elapsed !== null ? `  ${r.elapsed} ms` : "";
      const first = data.first_bad && r.records.includes(data.first_bad) ? "  <- primo record andato male" : "";
      lines.push(`  ${formatMsTime(r.at)}  ${r.who}  ${r.what}${attempt}${st}${code}${el}${first}`);
    }
  }
  for (const m of data.messages) {
    lines.push(m.text);
  }
  return lines.join("\n");
}
