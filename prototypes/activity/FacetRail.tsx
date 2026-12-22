/**
 * Shared left facet sidebar for Variant C's refinements (D, E, F).
 * Handles Origine, Esito e guardia, Ambiente, and Finestra temporale with live counts.
 */

import { AlertTriangle, CheckCircle2, RotateCcw, ShieldBan } from "lucide-react";
import { useMemo } from "react";

import {
  KIND_META,
  KIND_ORDER,
  matchesOutcomeGroup,
  type ActivityEntry,
  type ActivityFilters,
  type ActivityKind,
  type EnvironmentTag,
  type TimePreset,
} from "./data";
import { OriginIcon } from "./shared";
import styles from "./FacetRail.module.css";

interface FacetRailProps {
  rows: ActivityEntry[];
  filters: ActivityFilters;
  onFiltersChange: (next: ActivityFilters) => void;
  hasExtraFilter?: boolean;
  onResetAll: () => void;
}

export function FacetRail({
  rows,
  filters,
  onFiltersChange,
  hasExtraFilter = false,
  onResetAll,
}: FacetRailProps) {
  const kindCounts = useMemo(() => {
    const out: Record<ActivityKind, number> = { desk: 0, "agent lane": 0, call: 0, "user lane": 0 };
    for (const r of rows) out[r.kind]++;
    return out;
  }, [rows]);

  const rowsInActiveKinds = useMemo(
    () => rows.filter((r) => filters.kinds[r.kind]),
    [rows, filters.kinds],
  );

  const outcomeCounts = useMemo(
    () => ({
      all: rowsInActiveKinds.length,
      ok: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "ok")).length,
      blocked: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "blocked")).length,
      error: rowsInActiveKinds.filter((r) => matchesOutcomeGroup(r, "error")).length,
    }),
    [rowsInActiveKinds],
  );

  const envCounts = useMemo(() => {
    const out: Record<"all" | EnvironmentTag, number> = {
      all: rowsInActiveKinds.length,
      collaudo: 0,
      produzione: 0,
      rete: 0,
    };
    for (const r of rowsInActiveKinds) {
      if (r.environment) out[r.environment]++;
    }
    return out;
  }, [rowsInActiveKinds]);

  const hasFilters =
    hasExtraFilter ||
    Boolean(filters.query.trim()) ||
    (filters.outcomeGroup && filters.outcomeGroup !== "all") ||
    (filters.envFilter && filters.envFilter !== "all") ||
    filters.timePreset !== "all" ||
    Boolean(filters.fromTime) ||
    Boolean(filters.toTime);

  const toggleKind = (kind: ActivityKind) => {
    onFiltersChange({
      ...filters,
      kinds: { ...filters.kinds, [kind]: !filters.kinds[kind] },
    });
  };

  return (
    <aside className={styles.rail} aria-label="Faccette del Registro">
      <div className={styles.railHead}>
        <span className={styles.railTitle}>Filtri</span>
        {hasFilters ? (
          <button type="button" className={styles.railReset} onClick={onResetAll}>
            <RotateCcw size={12} aria-hidden="true" />
            <span>Azzera</span>
          </button>
        ) : null}
      </div>

      {/* Origine */}
      <fieldset className={styles.facetGroup}>
        <legend className={styles.facetLegend}>Origine</legend>
        {KIND_ORDER.map((kind) => {
          const checked = filters.kinds[kind];
          return (
            <label key={kind} className={styles.checkRow}>
              <input type="checkbox" checked={checked} onChange={() => toggleKind(kind)} />
              <OriginIcon kind={kind} size={13} />
              <span className={styles.checkLabel}>
                {KIND_META[kind].label}
                {kind === "user lane" && !checked ? (
                  <span className={styles.checkSub}>spenta di default</span>
                ) : null}
              </span>
              <span className={styles.facetCount}>{kindCounts[kind]}</span>
            </label>
          );
        })}
      </fieldset>

      {/* Esito e guardia */}
      <fieldset className={styles.facetGroup}>
        <legend className={styles.facetLegend}>Esito e guardia</legend>
        {(
          [
            { id: "all", label: "Tutti gli esiti", icon: null },
            { id: "ok", label: "Consentiti / OK", icon: <CheckCircle2 size={13} aria-hidden="true" /> },
            { id: "blocked", label: "Bloccati / Rifiutati", icon: <ShieldBan size={13} aria-hidden="true" /> },
            { id: "error", label: "Errori / Rete giù", icon: <AlertTriangle size={13} aria-hidden="true" /> },
          ] as const
        ).map((opt) => {
          const active = (filters.outcomeGroup ?? "all") === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              className={`${styles.facetBtn} ${active ? styles.facetBtnOn : ""}`}
              onClick={() => onFiltersChange({ ...filters, outcomeGroup: opt.id })}
            >
              {opt.icon}
              <span className={styles.facetBtnLabel}>{opt.label}</span>
              <span className={styles.facetCount}>{outcomeCounts[opt.id]}</span>
            </button>
          );
        })}
      </fieldset>

      {/* Ambiente */}
      <fieldset className={styles.facetGroup}>
        <legend className={styles.facetLegend}>Ambiente</legend>
        {(
          [
            { id: "all", label: "Tutti" },
            { id: "collaudo", label: "Collaudo" },
            { id: "produzione", label: "Produzione" },
            { id: "rete", label: "Rete e Desk" },
          ] as const
        ).map((opt) => {
          const active = (filters.envFilter ?? "all") === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              className={`${styles.facetBtn} ${active ? styles.facetBtnOn : ""}`}
              onClick={() => onFiltersChange({ ...filters, envFilter: opt.id })}
            >
              <span className={styles.facetBtnLabel}>{opt.label}</span>
              <span className={styles.facetCount}>{envCounts[opt.id]}</span>
            </button>
          );
        })}
      </fieldset>

      {/* Finestra temporale */}
      <fieldset className={styles.facetGroup}>
        <legend className={styles.facetLegend}>Finestra temporale</legend>
        <div className={styles.presetRow}>
          {(
            [
              { id: "all", label: "Tutta" },
              { id: "5m", label: "5 m" },
              { id: "15m", label: "15 m" },
              { id: "1h", label: "1 h" },
            ] as Array<{ id: TimePreset; label: string }>
          ).map((p) => {
            const active = filters.timePreset === p.id && !filters.fromTime && !filters.toTime;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                className={`${styles.presetChip} ${active ? styles.presetChipOn : ""}`}
                onClick={() =>
                  onFiltersChange({ ...filters, timePreset: p.id, fromTime: "", toTime: "" })
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className={styles.timeInputs}>
          <label className={styles.timeLabel}>
            <span>Dalle</span>
            <input
              type="time"
              step={1}
              value={filters.fromTime}
              onChange={(e) =>
                onFiltersChange({ ...filters, timePreset: "custom", fromTime: e.target.value })
              }
            />
          </label>
          <label className={styles.timeLabel}>
            <span>Alle</span>
            <input
              type="time"
              step={1}
              value={filters.toTime}
              onChange={(e) =>
                onFiltersChange({ ...filters, timePreset: "custom", toTime: e.target.value })
              }
            />
          </label>
        </div>
      </fieldset>
    </aside>
  );
}
