import type { ReactNode } from "react";

import type { PrototypeConfirmationItem } from "./types";
import styles from "./CodeHighlight.module.css";

const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;

export function JsonCode({ text }: { text: string }) {
  let formatted = text;
  try {
    formatted = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    // Keep original text when payload is not strict JSON (e.g. truncated body).
  }

  const nodes: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const match of formatted.matchAll(JSON_TOKEN)) {
    const start = match.index ?? 0;
    if (start > last) {
      nodes.push(formatted.slice(last, start));
    }
    const token = match[0];
    const strPart = match[1];
    const colonPart = match[2];
    const kwPart = match[3];

    if (strPart !== undefined && colonPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.key}>
          {strPart}
        </span>,
        <span key={idx++} className={styles.punct}>
          {colonPart}
        </span>,
      );
    } else if (strPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.str}>
          {strPart}
        </span>,
      );
    } else if (kwPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.kw}>
          {kwPart}
        </span>,
      );
    } else if (/^[{}\[\],:]$/.test(token)) {
      nodes.push(
        <span key={idx++} className={styles.punct}>
          {token}
        </span>,
      );
    } else {
      nodes.push(
        <span key={idx++} className={styles.num}>
          {token}
        </span>,
      );
    }
    last = start + token.length;
  }
  if (last < formatted.length) {
    nodes.push(formatted.slice(last));
  }

  return <pre className={styles.block}>{nodes}</pre>;
}

export function HttpCode({ item }: { item: PrototypeConfirmationItem }) {
  const req = item.request;
  if (!req) return <pre className={styles.block}>{item.technical}</pre>;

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

  const allHeaders: [string, string][] = [];
  if (host) allHeaders.push(["Host", host]);
  for (const h of req.headers ?? []) allHeaders.push(h);

  const isJsonBody = (() => {
    const body = req.body?.trim();
    if (!body) return false;
    return body.startsWith("{") || body.startsWith("[");
  })();

  return (
    <pre className={styles.block}>
      <span className={styles.method}>{method}</span>{" "}
      <span className={styles.path}>{path}</span>{" "}
      <span className={styles.punct}>HTTP/1.1</span>
      {"\n"}
      {allHeaders.map(([k, v], i) => (
        <span key={`${k}-${i}`}>
          <span className={styles.key}>{k}</span>
          <span className={styles.punct}>: </span>
          <span className={v.includes("***") ? styles.masked : styles.hdrVal}>{v}</span>
          {"\n"}
        </span>
      ))}
      {req.body ? (
        <>
          {"\n"}
          {isJsonBody ? <JsonInline text={req.body} /> : req.body}
          {req.body_cut ? (
            <>
              {"\n"}
              <span className={styles.punct}>… (corpo troncato a 64 KB)</span>
            </>
          ) : null}
        </>
      ) : null}
    </pre>
  );
}

function JsonInline({ text }: { text: string }) {
  let formatted = text;
  try {
    formatted = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    // Keep original text when truncated or non-strict.
  }

  const nodes: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const match of formatted.matchAll(JSON_TOKEN)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(formatted.slice(last, start));
    const token = match[0];
    const strPart = match[1];
    const colonPart = match[2];
    const kwPart = match[3];
    if (strPart !== undefined && colonPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.key}>
          {strPart}
        </span>,
        <span key={idx++} className={styles.punct}>
          {colonPart}
        </span>,
      );
    } else if (strPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.str}>
          {strPart}
        </span>,
      );
    } else if (kwPart !== undefined) {
      nodes.push(
        <span key={idx++} className={styles.kw}>
          {kwPart}
        </span>,
      );
    } else if (/^[{}\[\],:]$/.test(token)) {
      nodes.push(
        <span key={idx++} className={styles.punct}>
          {token}
        </span>,
      );
    } else {
      nodes.push(
        <span key={idx++} className={styles.num}>
          {token}
        </span>,
      );
    }
    last = start + token.length;
  }
  if (last < formatted.length) nodes.push(formatted.slice(last));
  return <>{nodes}</>;
}
