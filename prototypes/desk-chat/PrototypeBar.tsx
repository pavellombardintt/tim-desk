import { ChevronLeft, ChevronRight, Moon, RotateCcw, Sun } from "lucide-react";
import { useEffect } from "react";

import type { Theme } from "../../web/src/state/types";
import { SCENARIO_META } from "./mockData";
import type { ScenarioId, SurfaceMode, VariantKey } from "./types";
import styles from "./PrototypeBar.module.css";

export const VARIANT_META: Record<VariantKey, string> = {
  a: "A · Conversazione essenziale",
  b: "B · Quaderno di diagnosi",
  c: "C · Schede di indagine",
  d: "D · Sintesi (A + Prove)",
};

const VARIANT_ORDER: VariantKey[] = ["a", "b", "c", "d"];
const SURFACES: Array<{ id: SurfaceMode; label: string }> = [
  { id: "section", label: "Sezione" },
  { id: "right", label: "Destra" },
  { id: "bottom", label: "Basso" },
  { id: "closed", label: "Bolla" },
];

interface PrototypeBarProps {
  variant: VariantKey;
  surface: SurfaceMode;
  scenario: ScenarioId;
  theme: Theme;
  onVariantChange: (v: VariantKey) => void;
  onSurfaceChange: (s: SurfaceMode) => void;
  onScenarioChange: (sc: ScenarioId) => void;
  onThemeToggle: () => void;
  onReset: () => void;
}

export function PrototypeBar({
  variant,
  surface,
  scenario,
  theme,
  onVariantChange,
  onSurfaceChange,
  onScenarioChange,
  onThemeToggle,
  onReset,
}: PrototypeBarProps) {
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        // Don't hijack resize separator keyboard arrows.
        if (target?.getAttribute("role") === "separator") return;
        ev.preventDefault();
        const idx = VARIANT_ORDER.indexOf(variant);
        const next =
          ev.key === "ArrowRight"
            ? VARIANT_ORDER[(idx + 1) % VARIANT_ORDER.length]
            : VARIANT_ORDER[(idx - 1 + VARIANT_ORDER.length) % VARIANT_ORDER.length];
        onVariantChange(next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [variant, onVariantChange]);

  if (!import.meta.env.DEV) return null;

  const idx = VARIANT_ORDER.indexOf(variant);
  const prev = () =>
    onVariantChange(VARIANT_ORDER[(idx - 1 + VARIANT_ORDER.length) % VARIANT_ORDER.length]);
  const next = () => onVariantChange(VARIANT_ORDER[(idx + 1) % VARIANT_ORDER.length]);

  return (
    <div className={styles.bar} role="region" aria-label="Controlli prototipo Desk chat">
      <div className={styles.group}>
        <button
          type="button"
          className={styles.arrowBtn}
          aria-label="Variante precedente"
          onClick={prev}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        <span className={styles.variantLabel}>{VARIANT_META[variant]}</span>
        <button
          type="button"
          className={styles.arrowBtn}
          aria-label="Variante successiva"
          onClick={next}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      <span className={styles.sep} aria-hidden="true" />

      <div className={styles.group} role="group" aria-label="Posizione chat">
        {SURFACES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`${styles.segBtn} ${surface === s.id ? styles.segBtnActive : ""}`}
            onClick={() => onSurfaceChange(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <span className={styles.sep} aria-hidden="true" />

      <select
        className={styles.select}
        aria-label="Scenario dati fittizi"
        value={scenario}
        onChange={(e) => onScenarioChange(e.target.value as ScenarioId)}
      >
        {(Object.keys(SCENARIO_META) as ScenarioId[]).map((id) => (
          <option key={id} value={id}>
            {SCENARIO_META[id].short}
          </option>
        ))}
      </select>

      <button type="button" className={styles.iconBtn} onClick={onThemeToggle}>
        {theme === "light" ? <Moon size={13} aria-hidden="true" /> : <Sun size={13} aria-hidden="true" />}
        <span>{theme === "light" ? "Scuro" : "Chiaro"}</span>
      </button>

      <button
        type="button"
        className={styles.iconBtn}
        onClick={onReset}
        title="Ripristina scenario"
      >
        <RotateCcw size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
