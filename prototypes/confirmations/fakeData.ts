import type { Theme } from "../../web/src/state/types";
import type { PrototypeConfirmationItem } from "./types";

export const CONFIRMATION_WAIT_SECONDS = 120;

/**
 * Smoothly shifts from green (100% left) -> amber (~45% left) -> red (<20% left)
 * while maintaining >= 3:1 graphical contrast in both light and dark themes.
 */
export function countdownColor(share: number, theme: Theme): string {
  const clamped = Math.max(0, Math.min(1, share));
  const hue =
    clamped >= 0.5
      ? Math.round(38 + ((clamped - 0.5) / 0.5) * (145 - 38))
      : Math.round(3 + (clamped / 0.5) * (38 - 3));
  const sat = theme === "dark" ? 78 : 80;
  const light = theme === "dark" ? 58 : clamped < 0.25 ? 42 : clamped < 0.55 ? 39 : 31;
  return `hsl(${hue} ${sat}% ${light}%)`;
}

export type UrgencyLevel = "calm" | "warn" | "urgent";

export function urgencyLevel(share: number): UrgencyLevel {
  if (share <= 0.25) return "urgent";
  if (share <= 0.55) return "warn";
  return "calm";
}

export function urgencyLabel(level: UrgencyLevel): string {
  switch (level) {
    case "calm":
      return "Tempo ampio";
    case "warn":
      return "In scadenza";
    case "urgent":
      return "Sta per scadere";
  }
}

export function formatMmSs(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function formatClockTime(epochSeconds: number): string {
  return new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(epochSeconds * 1000));
}

export function formatShortTime(epochSeconds: number): string {
  return new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(epochSeconds * 1000));
}

export function outcomeWord(closed: PrototypeConfirmationItem["closed"]): string {
  switch (closed) {
    case "confirmed":
      return "Consentita";
    case "refused":
      return "Rifiutata";
    case "expired":
      return "Scaduta";
    case "withdrawn":
      return "Ritirata";
    default:
      return "";
  }
}

export function outcomeShortWord(closed: PrototypeConfirmationItem["closed"]): string {
  switch (closed) {
    case "confirmed":
      return "Sì";
    case "refused":
      return "No";
    case "expired":
      return "Scaduta";
    case "withdrawn":
      return "Ritirata";
    default:
      return "";
  }
}

export function formatRawHttp(item: PrototypeConfirmationItem): string {
  const req = item.request;
  if (!req) return item.technical;
  const method = req.method ?? "POST";
  let path = req.url ?? "";
  let host = "";
  try {
    const u = new URL(req.url ?? "");
    path = `${u.pathname}${u.search}`;
    host = u.host;
  } catch {
    // Keep raw url fallback
  }
  const lines = [`${method} ${path} HTTP/1.1`];
  if (host) lines.push(`Host: ${host}`);
  for (const [k, v] of req.headers ?? []) {
    lines.push(`${k}: ${v}`);
  }
  if (req.body) {
    lines.push("", req.body);
    if (req.body_cut) lines.push("… (corpo troncato a 64 KB)");
  }
  return lines.join("\n");
}

export function buildInitialPending(now: number): PrototypeConfirmationItem[] {
  return [
    {
      id: 42,
      rev: 1,
      asked_at: now - 92,
      expires_at: now + 28,
      environment: "produzione",
      actionKind: "write",
      sentence: {
        code: "confirm_produzione_write",
        params: { host: "wf-ordini-green.esempio.it" },
      },
      technical: "POST https://wf-ordini-green.esempio.it/cbe/wf/v2/orders/reprocess",
      request: {
        method: "POST",
        url: "https://wf-ordini-green.esempio.it/cbe/wf/v2/orders/reprocess",
        rule: "produzione",
        guard: {
          code: "guard_detail_produzione",
          params: { host: "wf-ordini-green.esempio.it" },
        },
        caller: "copilot-mcp/1.4 (tim-desk-agent)",
        headers: [
          ["Content-Type", "application/json"],
          ["Authorization", "Bearer ***"],
          ["X-Transaction-Id", "tx-9f81c2e4-4a12"],
          ["User-Agent", "copilot-mcp/1.4 (tim-desk-agent)"],
        ],
        body: JSON.stringify(
          {
            transactionId: "tx-9f81c2e4-4a12",
            lineNumber: "0698765432",
            action: "RETRY_DELIVERY",
            dryRun: false,
            reason: "Timeout provider downstream",
          },
          null,
          2,
        ),
        body_cut: false,
      },
      closed: null,
      closed_at: null,
      result: null,
    },
    {
      id: 43,
      rev: 1,
      asked_at: now - 22,
      expires_at: now + 98,
      environment: "collaudo",
      actionKind: "write",
      sentence: {
        code: "confirm_es_collaudo_write",
        params: {},
      },
      technical: "POST https://kibana-evo.esempio.it/api/console/proxy?method=PUT&path=%2F_ingest%2Fpipeline%2Fwf-debug",
      request: {
        method: "POST",
        url: "https://kibana-evo.esempio.it/api/console/proxy?method=PUT&path=%2F_ingest%2Fpipeline%2Fwf-debug",
        rule: "kibana",
        guard: {
          code: "guard_detail_es_write",
          params: { method: "PUT", path: "/_ingest/pipeline/wf-debug" },
        },
        caller: "desk-chat-mcp/0.9",
        headers: [
          ["Content-Type", "application/json"],
          ["kbn-xsrf", "true"],
          ["User-Agent", "desk-chat-mcp/0.9"],
        ],
        body: JSON.stringify(
          {
            description: "Temporary debug processor on collaudo",
            processors: [{ set: { field: "debug.tag", value: "trace-4a12" } }],
          },
          null,
          2,
        ),
        body_cut: false,
      },
      closed: null,
      closed_at: null,
      result: null,
    },
  ];
}

export function buildUrgentPending(now: number): PrototypeConfirmationItem[] {
  const base = buildInitialPending(now);
  return [
    { ...base[0], asked_at: now - 105, expires_at: now + 15 },
    { ...base[1], asked_at: now - 68, expires_at: now + 52 },
  ];
}

export function buildInitialDecided(now: number): PrototypeConfirmationItem[] {
  return [
    {
      id: 41,
      rev: 3,
      asked_at: now - 310,
      expires_at: now - 190,
      environment: "produzione",
      actionKind: "write",
      sentence: {
        code: "confirm_produzione_write",
        params: { host: "wf-attivazioni-green.esempio.it" },
      },
      technical: "PATCH https://wf-attivazioni-green.esempio.it/cbe/wf/v1/tickets/883421/note",
      request: {
        method: "PATCH",
        url: "https://wf-attivazioni-green.esempio.it/cbe/wf/v1/tickets/883421/note",
        rule: "produzione",
        guard: {
          code: "guard_detail_produzione",
          params: { host: "wf-attivazioni-green.esempio.it" },
        },
        caller: "copilot-mcp/1.4 (tim-desk-agent)",
        headers: [
          ["Content-Type", "application/json"],
          ["Authorization", "Bearer ***"],
        ],
        body: JSON.stringify({ note: "Analisi completata, pronto per rilascio" }, null, 2),
      },
      closed: "confirmed",
      closed_at: now - 296,
      result: {
        verdict: "confirmed",
        status: 200,
        reason: null,
      },
    },
    {
      id: 40,
      rev: 3,
      asked_at: now - 780,
      expires_at: now - 660,
      environment: "produzione",
      actionKind: "write",
      sentence: {
        code: "confirm_kibana_produzione_write",
        params: {},
      },
      technical: "POST https://kibana-green.esempio.it/api/saved_objects/index-pattern/wf-logs",
      request: {
        method: "POST",
        url: "https://kibana-green.esempio.it/api/saved_objects/index-pattern/wf-logs",
        rule: "produzione",
        guard: {
          code: "guard_detail_kibana_produzione_write",
          params: { method: "POST", path: "/api/saved_objects/index-pattern/wf-logs" },
        },
        caller: "copilot-mcp/1.4 (tim-desk-agent)",
        headers: [
          ["Content-Type", "application/json"],
          ["kbn-xsrf", "true"],
        ],
        body: JSON.stringify({ attributes: { title: "wf-logs-*" } }, null, 2),
      },
      closed: "refused",
      closed_at: now - 762,
      result: {
        verdict: "refused",
        status: 403,
        reason: "produzione Kibana write: the user answered No",
      },
    },
    {
      id: 39,
      rev: 3,
      asked_at: now - 1680,
      expires_at: now - 1560,
      environment: "produzione",
      actionKind: "write",
      sentence: {
        code: "confirm_produzione_write",
        params: { host: "wf-clienti-green.esempio.it" },
      },
      technical: "POST https://wf-clienti-green.esempio.it/cbe/wf/v2/cache/invalidate",
      request: {
        method: "POST",
        url: "https://wf-clienti-green.esempio.it/cbe/wf/v2/cache/invalidate",
        rule: "produzione",
        guard: {
          code: "guard_detail_produzione",
          params: { host: "wf-clienti-green.esempio.it" },
        },
        caller: "copilot-mcp/1.4 (tim-desk-agent)",
        headers: [["Content-Type", "application/json"]],
        body: JSON.stringify({ key: "customer:0698765432" }, null, 2),
      },
      closed: "expired",
      closed_at: now - 1560,
      result: {
        verdict: "expired",
        status: 403,
        reason: "produzione (wf-clienti-green.esempio.it): no answer from the user within 2 minutes",
      },
    },
    {
      id: 38,
      rev: 3,
      asked_at: now - 2520,
      expires_at: now - 2400,
      environment: "collaudo",
      actionKind: "write",
      sentence: {
        code: "confirm_kibana_collaudo_write",
        params: {},
      },
      technical: "DELETE https://kibana-evo.esempio.it/api/saved_objects/search/temp-debug",
      request: {
        method: "DELETE",
        url: "https://kibana-evo.esempio.it/api/saved_objects/search/temp-debug",
        rule: "kibana",
        guard: {
          code: "guard_detail_kibana_write",
          params: { method: "DELETE", path: "/api/saved_objects/search/temp-debug" },
        },
        caller: "desk-chat-mcp/0.9",
        headers: [["kbn-xsrf", "true"]],
        body: "",
      },
      closed: "withdrawn",
      closed_at: now - 2495,
      result: {
        verdict: "withdrawn",
        status: 403,
        reason: "Kibana write: the request was withdrawn before an answer",
      },
    },
    {
      id: 37,
      rev: 3,
      asked_at: now - 3600,
      expires_at: now - 3480,
      environment: "produzione",
      actionKind: "write",
      sentence: {
        code: "confirm_produzione_write",
        params: { host: "wf-ordini-green.esempio.it" },
      },
      technical: "PUT https://wf-ordini-green.esempio.it/cbe/wf/v2/orders/90112/flag",
      request: {
        method: "PUT",
        url: "https://wf-ordini-green.esempio.it/cbe/wf/v2/orders/90112/flag",
        rule: "produzione",
        guard: {
          code: "guard_detail_produzione",
          params: { host: "wf-ordini-green.esempio.it" },
        },
        caller: "copilot-mcp/1.4 (tim-desk-agent)",
        headers: [["Content-Type", "application/json"]],
        body: JSON.stringify({ flag: "MANUAL_CHECK" }, null, 2),
      },
      closed: "confirmed",
      closed_at: now - 3572,
      result: {
        verdict: "confirmed",
        status: 502,
        reason: "wf-ordini-green.esempio.it unreachable (proxy timeout)",
      },
    },
  ];
}
