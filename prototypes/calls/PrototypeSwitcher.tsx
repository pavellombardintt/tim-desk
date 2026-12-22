import { ArrowLeft, ArrowRight, Moon, Sun } from "lucide-react";
import { useEffect } from "react";

import type { Theme } from "../../web/src/state/types";
import styles from "./PrototypeSwitcher.module.css";
import type { PrototypeScenario, PrototypeVariant } from "./types";

export const VARIANT_LIST: Array<{ key: PrototypeVariant; label: string }> = [
  { key: "a", label: "A · Banco di lavoro + Striscia Login" },
  { key: "b", label: "B · Split 3 colonne + Selettore Login" },
  { key: "c", label: "C · Sotto-viste + Scheda Login" },
  { key: "d", label: "D · Barra Postman destra + Espandi" },
  { key: "e", label: "E · Tab in alto + Pannello destro" },
];

export const SCENARIO_LIST: Array<{ key: PrototypeScenario; label: string }> = [
  { key: "normal", label: "Normale (EVO)" },
  { key: "produzione", label: "Produzione (GREEN)" },
  { key: "expired", label: "Login scaduto (prova Invia)" },
  { key: "empty", label: "Vuoto / 1° avvio" },
];

export function PrototypeSwitcher({
  variant,
  theme,
  scenario,
  onVariantChange,
  onThemeChange,
  onScenarioChange,
}: {
  variant: PrototypeVariant;
  theme: Theme;
  scenario: PrototypeScenario;
  onVariantChange: (next: PrototypeVariant) => void;
  onThemeChange: (next: Theme) => void;
  onScenarioChange: (next: PrototypeScenario) => void;
}) {
  const idx = VARIANT_LIST.findIndex((v) => v.key === variant);
  const current = VARIANT_LIST[idx] ?? VARIANT_LIST[0];

  const step = (delta: number) => {
    const next = VARIANT_LIST[(idx + delta + VARIANT_LIST.length) % VARIANT_LIST.length];
    onVariantChange(next.key);
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable ||
          el.getAttribute("role") === "separator")
      ) {
        return;
      }
      ev.preventDefault();
      step(ev.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!import.meta.env.DEV) return null;

  return (
    <div className={styles.bar} role="region" aria-label="Controlli prototipo Chiamate">
      <span className={styles.tag}>Prototipo #30</span>

      <button type="button" className={styles.arrow} aria-label="Variante precedente" onClick={() => step(-1)}>
        <ArrowLeft size={14} aria-hidden="true" />
      </button>
      <span className={styles.variantName}>{current.label}</span>
      <button type="button" className={styles.arrow} aria-label="Variante successiva" onClick={() => step(1)}>
        <ArrowRight size={14} aria-hidden="true" />
      </button>

      <span className={styles.sep} aria-hidden="true" />

      <button
        type="button"
        className={styles.pillBtn}
        aria-label={`Passa a tema ${theme === "light" ? "scuro" : "chiaro"}`}
        onClick={() => onThemeChange(theme === "light" ? "dark" : "light")}
      >
        {theme === "light" ? <Moon size={13} aria-hidden="true" /> : <Sun size={13} aria-hidden="true" />}
        {theme === "light" ? "Scuro" : "Chiaro"}
      </button>

      <label htmlFor="proto-scenario" className="sr-only">
        Scenario dati finti
      </label>
      <select
        id="proto-scenario"
        className={styles.scenarioSelect}
        value={scenario}
        onChange={(e) => onScenarioChange(e.target.value as PrototypeScenario)}
      >
        {SCENARIO_LIST.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}
