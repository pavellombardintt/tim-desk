import { AlertTriangle, Check, ChevronDown, ChevronRight, Copy, Search, Terminal, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { formatClock } from "./scenarios";
import type { LogLine } from "./types";
import styles from "./ProgramLog.module.css";

interface ProgramLogProps {
  lines: LogLine[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClear?: () => void;
  mode: "accordion" | "drawer" | "sidepanel";
}

export function ProgramLog({ lines, open, onOpenChange, onClear, mode }: ProgramLogProps) {
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLDivElement | null>(null);

  const issueCount = useMemo(
    () => lines.filter((l) => l.level === "warn" || l.level === "error").length,
    [lines],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines.filter((l) => {
      if (onlyIssues && l.level === "info") return false;
      if (!q) return true;
      return l.text.toLowerCase().includes(q) || l.source.toLowerCase().includes(q);
    });
  }, [lines, onlyIssues, query]);

  useEffect(() => {
    if (!open || !preRef.current) return;
    preRef.current.scrollTop = preRef.current.scrollHeight;
  }, [open, visible.length]);

  const copyAll = () => {
    const raw = visible
      .map((l) => `${formatClock(l.at)} [${l.source}] ${l.level.toUpperCase()} ${l.text}`)
      .join("\n");
    void navigator.clipboard?.writeText(raw);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (mode === "sidepanel" && !open) {
    return (
      <button
        type="button"
        className={styles.sideRailToggle}
        onClick={() => onOpenChange(true)}
        aria-expanded="false"
      >
        <Terminal size={16} aria-hidden="true" />
        <span className={styles.sideRailTitle}>Log dei programmi</span>
        <span className={styles.countChip}>{lines.length}</span>
        {issueCount > 0 ? (
          <span className={styles.issueChip}>
            <AlertTriangle size={12} aria-hidden="true" />
            {issueCount}
          </span>
        ) : null}
        <ChevronRight size={15} className={styles.railArrow} aria-hidden="true" />
      </button>
    );
  }

  return (
    <section
      className={`${styles.box} ${styles[mode]}`}
      aria-label="Log dei programmi"
    >
      <div className={styles.header}>
        {mode === "sidepanel" ? (
          <div className={styles.titleRow}>
            <Terminal size={16} aria-hidden="true" />
            <h2 className={styles.title}>Log dei programmi</h2>
            <span className={styles.meta}>strongSwan · openconnect · gcloud</span>
            <span className={styles.countChip}>{lines.length} righe</span>
            {issueCount > 0 ? (
              <span className={styles.issueChip}>
                <AlertTriangle size={12} aria-hidden="true" />
                {issueCount} avvisi
              </span>
            ) : null}
            <span className={styles.grow} />
            <button
              type="button"
              className="btn icon"
              aria-label="Chiudi Log dei programmi"
              onClick={() => onOpenChange(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.summaryBtn}
            aria-expanded={open}
            onClick={() => onOpenChange(!open)}
          >
            {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
            <Terminal size={15} aria-hidden="true" />
            <span className={styles.title}>Log dei programmi</span>
            <span className={styles.meta}>strongSwan · openconnect · gcloud</span>
            <span className={styles.countChip}>{lines.length} righe</span>
            {issueCount > 0 ? (
              <span className={styles.issueChip}>
                <AlertTriangle size={12} aria-hidden="true" />
                {issueCount}
              </span>
            ) : null}
          </button>
        )}
      </div>

      {open ? (
        <div className={styles.body}>
          <div className={styles.toolbar}>
            <label className={styles.searchWrap}>
              <Search size={13} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Filtra righe o programma…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filtra nel Log dei programmi"
              />
            </label>

            <div className={styles.filterGroup} role="group" aria-label="Livello righe">
              <button
                type="button"
                className={`${styles.filterBtn} ${!onlyIssues ? styles.filterActive : ""}`}
                onClick={() => setOnlyIssues(false)}
              >
                Tutte
              </button>
              <button
                type="button"
                className={`${styles.filterBtn} ${onlyIssues ? styles.filterActive : ""}`}
                onClick={() => setOnlyIssues(true)}
              >
                Avvisi ed errori ({issueCount})
              </button>
            </div>

            <button
              type="button"
              className={styles.copyBtn}
              onClick={copyAll}
              disabled={visible.length === 0}
            >
              {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {copied ? "Copiato" : "Copia"}
            </button>

            {onClear ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={onClear}
                disabled={lines.length === 0}
              >
                <Trash2 size={13} aria-hidden="true" />
                Pulisci
              </button>
            ) : null}
          </div>

          <div className={styles.terminal} ref={preRef} role="log" aria-live="polite">
            {visible.length === 0 ? (
              <div className={styles.empty}>
                {lines.length === 0
                  ? "Ancora nessuna riga: arrivano appena premi Connetti."
                  : "Nessuna riga corrisponde al filtro."}
              </div>
            ) : (
              visible.map((line) => (
                <div key={line.id} className={styles.line} data-level={line.level}>
                  <span className={styles.time}>{formatClock(line.at)}</span>
                  <span className={styles.source} data-src={line.source}>
                    {line.source}
                  </span>
                  <span className={styles.text}>{line.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
