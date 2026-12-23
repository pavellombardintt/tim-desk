import { ChevronLeft, ChevronRight, Moon, RotateCcw, Sun } from "lucide-react";
import { useEffect } from "react";

import { SCENARIO_META } from "./fakeData";
import styles from "./PrototypeBar.module.css";
import type { ScenarioId, VariantId } from "./types";

export const VARIANTS: { id: VariantId; label: string; name: string }[] = [
  { id: "a", label: "A", name: "Percorso + Ispettore" },
  { id: "b", label: "B", name: "Cascata temporale" },
  { id: "c", label: "C", name: "Mappa dei salti + Trova" },
  { id: "d", label: "D", name: "Sintesi E2E (C + A)" },
];

interface PrototypeBarProps {
  variant: VariantId;
  scenario: ScenarioId;
  theme: "light" | "dark";
  onVariantChange: (v: VariantId) => void;
  onScenarioChange: (s: ScenarioId) => void;
  onThemeToggle: () => void;
  onReset: () => void;
}

export function PrototypeBar({
  variant,
  scenario,
  theme,
  onVariantChange,
  onScenarioChange,
  onThemeToggle,
  onReset,
}: PrototypeBarProps) {
  const currentIdx = VARIANTS.findIndex((v) => v.id === variant);
  const current = VARIANTS[currentIdx] ?? VARIANTS[0];

  const cycle = (delta: number) => {
    const nextIdx = (currentIdx + delta + VARIANTS.length) % VARIANTS.length;
    onVariantChange(VARIANTS[nextIdx].id);
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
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
      ev.preventDefault();
      cycle(ev.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIdx]);

  return (
    <div className={styles.bar} role="region" aria-label="Controlli prototipo Transaction">
      <span className={styles.tag}>PROTOTIPO #34</span>

      <div className={styles.stepper}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Variante precedente"
          title="Variante precedente (←)"
          onClick={() => cycle(-1)}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>

        <div className={styles.pills}>
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`${styles.pill} ${v.id === variant ? styles.pillActive : ""}`}
              onClick={() => onVariantChange(v.id)}
              title={`${v.label} — ${v.name}`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <span className={styles.variantName}>{current.name}</span>

        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Variante successiva"
          title="Variante successiva (→)"
          onClick={() => cycle(1)}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      <span className={styles.sep} aria-hidden="true" />

      <label className={styles.scenarioWrap}>
        <span className="sr-only">Scenario</span>
        <select
          className={styles.select}
          value={scenario}
          onChange={(e) => onScenarioChange(e.target.value as ScenarioId)}
          aria-label="Scenario di prova"
        >
          {SCENARIO_META.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className={styles.iconBtn}
        onClick={onThemeToggle}
        title={theme === "dark" ? "Passa a tema chiaro" : "Passa a tema scuro grafite"}
        aria-label="Cambia tema"
      >
        {theme === "dark" ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      </button>

      <button
        type="button"
        className={styles.iconBtn}
        onClick={onReset}
        title="Ripristina scenario"
        aria-label="Ripristina scenario"
      >
        <RotateCcw size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
