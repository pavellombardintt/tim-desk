import { Moon, Sun } from "lucide-react";

import type { Theme } from "../../web/src/state/types";
import styles from "./PrototypeSwitcher.module.css";
import type { PrototypeScenario } from "./types";

export const SCENARIO_LIST: Array<{ key: PrototypeScenario; label: string }> = [
  { key: "normal", label: "Normale (EVO)" },
  { key: "produzione", label: "Produzione (GREEN)" },
  { key: "expired", label: "Login scaduto (prova Invia)" },
  { key: "empty", label: "Vuoto / 1° avvio" },
];

export function PrototypeSwitcher({
  theme,
  scenario,
  onThemeChange,
  onScenarioChange,
}: {
  theme: Theme;
  scenario: PrototypeScenario;
  onThemeChange: (next: Theme) => void;
  onScenarioChange: (next: PrototypeScenario) => void;
}) {
  if (!import.meta.env.DEV) return null;

  return (
    <div className={styles.bar} role="region" aria-label="Controlli prototipo Chiamate">
      <span className={styles.tag}>Prototipo #30</span>
      <span className={styles.variantName}>Variante E (scelta)</span>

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
