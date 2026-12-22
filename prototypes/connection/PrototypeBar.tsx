import { ChevronLeft, ChevronRight, Moon, Sun } from "lucide-react";
import { useEffect } from "react";

import { SCENARIO_LIST, VARIANT_META } from "./scenarios";
import type { ConnectionProtoController, ProtoScenarioId, ProtoVariantId } from "./types";
import styles from "./PrototypeBar.module.css";

const ORDER: ProtoVariantId[] = ["a", "b", "c", "d", "e"];

interface PrototypeBarProps {
  controller: ConnectionProtoController;
}

/** Floating bottom switcher for the throwaway prototype (hidden in production builds). */
export function PrototypeBar({ controller }: PrototypeBarProps) {
  const { variant, setVariant, scenario, setScenario, theme, setTheme } = controller;

  const cycle = (delta: -1 | 1) => {
    const idx = ORDER.indexOf(variant);
    const next = ORDER[(idx + delta + ORDER.length) % ORDER.length];
    setVariant(next);
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        cycle(-1);
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        cycle(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (import.meta.env.PROD) return null;

  const meta = VARIANT_META[variant];

  return (
    <aside className={styles.bar} aria-label="Controlli prototipo Collegamento">
      <span className={styles.tag}>PROTOTIPO #28</span>

      <div className={styles.group}>
        <button
          type="button"
          className={styles.arrowBtn}
          aria-label="Variante precedente"
          onClick={() => cycle(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className={styles.variantName} title={meta.subtitle}>
          {meta.name}
        </span>
        <button
          type="button"
          className={styles.arrowBtn}
          aria-label="Variante successiva"
          onClick={() => cycle(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      <span className={styles.sep} aria-hidden="true" />

      <label className={styles.scenarioWrap}>
        <span className={styles.scenarioLbl}>Scenario</span>
        <select
          className={styles.select}
          value={scenario}
          onChange={(e) => setScenario(e.target.value as ProtoScenarioId)}
        >
          {SCENARIO_LIST.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className={styles.themeBtn}
        onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        aria-label={theme === "light" ? "Passa al tema scuro" : "Passa al tema chiaro"}
      >
        {theme === "light" ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
        {theme === "light" ? "Scuro" : "Chiaro"}
      </button>
    </aside>
  );
}
