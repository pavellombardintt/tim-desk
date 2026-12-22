import { ChevronLeft, ChevronRight, Moon, RotateCcw, Sun } from "lucide-react";
import { useEffect } from "react";

import type { Theme } from "../../web/src/state/types";
import styles from "./PrototypeSwitcher.module.css";
import type { VariantKey } from "./types";

export const VARIANTS: { key: VariantKey; code: string; name: string }[] = [
  { key: "a", code: "A", name: "Schede operative" },
  { key: "b", code: "B", name: "Focus + Coda" },
  { key: "c", code: "C", name: "Compatto + HTTP" },
  { key: "d", code: "D", name: "Sintesi A+B+C" },
];

export type ScenarioPreset = "default" | "urgent" | "empty" | "closed-link";

interface PrototypeSwitcherProps {
  current: VariantKey;
  onSelect: (variant: VariantKey) => void;
  theme: Theme;
  onToggleTheme: () => void;
  scenario: ScenarioPreset;
  onScenario: (preset: ScenarioPreset) => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
}

export function PrototypeSwitcher({
  current,
  onSelect,
  theme,
  onToggleTheme,
  scenario,
  onScenario,
  panelOpen,
  onTogglePanel,
}: PrototypeSwitcherProps) {
  const index = Math.max(0, VARIANTS.findIndex((v) => v.key === current));
  const active = VARIANTS[index];

  const cycle = (delta: number) => {
    const next = VARIANTS[(index + delta + VARIANTS.length) % VARIANTS.length];
    onSelect(next.key);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.getAttribute("role") === "separator" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        cycle(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        cycle(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!import.meta.env.DEV) return null;

  return (
    <div
      className={styles.bar}
      role="region"
      aria-label="Selettore varianti prototipo"
      data-prototype-switcher="true"
    >
      <span className={styles.tag}>PROTOTIPO #29</span>

      <div className={styles.stepper}>
        <button
          type="button"
          className={styles.navBtn}
          aria-label="Variante precedente (←)"
          title="Variante precedente (←)"
          onClick={() => cycle(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className={styles.label}>
          <b>{active.code}</b> ({active.name})
        </span>
        <button
          type="button"
          className={styles.navBtn}
          aria-label="Variante successiva (→)"
          title="Variante successiva (→)"
          onClick={() => cycle(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      <span className={styles.sep} aria-hidden="true" />

      <label className={styles.scenarioWrap}>
        <span className="sr-only">Scenario dati finti</span>
        <select
          className={styles.scenarioSelect}
          value={scenario}
          onChange={(e) => onScenario(e.target.value as ScenarioPreset)}
        >
          <option value="default">2 in attesa</option>
          <option value="urgent">Urgenza 15s</option>
          <option value="empty">Vuoto (solo decise)</option>
          <option value="closed-link">Link da toast chiusa</option>
        </select>
      </label>

      <button
        type="button"
        className={styles.chip}
        title="Ripristina i dati dello scenario"
        aria-label="Ripristina scenario"
        onClick={() => onScenario(scenario)}
      >
        <RotateCcw size={12} aria-hidden="true" />
      </button>

      <button type="button" className={styles.chip} onClick={onTogglePanel}>
        {panelOpen ? "Chiudi" : "Apri"}
      </button>

      <button
        type="button"
        className={styles.chip}
        aria-label={`Passa al tema ${theme === "dark" ? "chiaro" : "scuro"}`}
        onClick={onToggleTheme}
      >
        {theme === "dark" ? <Sun size={13} aria-hidden="true" /> : <Moon size={13} aria-hidden="true" />}
        {theme === "dark" ? "Chiaro" : "Scuro"}
      </button>
    </div>
  );
}
