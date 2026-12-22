import { ChevronLeft, ChevronRight, Moon, RotateCcw, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { SCENARIO_LIST, SCENARIOS, type ScenarioId } from "./data";
import { useGuidedSetupState } from "./useGuidedSetupState";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";
import styles from "./GuidedSetupPrototype.module.css";

type VariantKey = "a" | "b" | "c" | "d";
type ThemeMode = "light" | "dark";

const VARIANTS: readonly { key: VariantKey; name: string }[] = [
  { key: "a", name: "Percorso laterale" },
  { key: "b", name: "Scheda centrata" },
  { key: "c", name: "Checklist interattiva" },
  { key: "d", name: "Essenziale (B + A)" },
];

function readSearchParams() {
  const params = new URLSearchParams(window.location.search);
  const rawVar = (params.get("variant") ?? "a").toLowerCase();
  const variant: VariantKey =
    rawVar === "b" || rawVar === "c" || rawVar === "d" ? rawVar : "a";

  const rawTheme = params.get("theme")?.toLowerCase();
  const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const theme: ThemeMode =
    rawTheme === "dark" || rawTheme === "light" ? rawTheme : systemDark ? "dark" : "light";

  const rawScenario = params.get("scenario") ?? "primo-avvio";
  const scenario: ScenarioId = rawScenario in SCENARIOS ? (rawScenario as ScenarioId) : "primo-avvio";

  return { variant, theme, scenario };
}

function updateQueryParam(key: string, value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(key, value);
  window.history.replaceState(null, "", url.toString());
}

export function GuidedSetupPrototype() {
  const initial = readSearchParams();
  const [variant, setVariant] = useState<VariantKey>(initial.variant);
  const [theme, setTheme] = useState<ThemeMode>(initial.theme);
  const [scenario, setScenario] = useState<ScenarioId>(initial.scenario);

  const ctrl = useGuidedSetupState(scenario);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const selectVariant = useCallback((next: VariantKey) => {
    setVariant(next);
    updateQueryParam("variant", next);
  }, []);

  const cycleVariant = useCallback(
    (delta: number) => {
      const idx = VARIANTS.findIndex((v) => v.key === variant);
      const next = VARIANTS[(idx + delta + VARIANTS.length) % VARIANTS.length];
      selectVariant(next.key);
    },
    [variant, selectVariant],
  );

  const selectTheme = useCallback((next: ThemeMode) => {
    setTheme(next);
    updateQueryParam("theme", next);
  }, []);

  const selectScenario = useCallback((next: ScenarioId) => {
    setScenario(next);
    updateQueryParam("scenario", next);
  }, []);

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
      if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        cycleVariant(-1);
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        cycleVariant(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cycleVariant]);

  const currentVar = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];

  return (
    <>
      {variant === "a" ? (
        <VariantA ctrl={ctrl} />
      ) : variant === "b" ? (
        <VariantB ctrl={ctrl} />
      ) : variant === "c" ? (
        <VariantC ctrl={ctrl} />
      ) : (
        <VariantD ctrl={ctrl} />
      )}

      {ctrl.toast ? (
        <div className={styles.toast} role="status" aria-live="polite">
          {ctrl.toast}
        </div>
      ) : null}

      {import.meta.env.DEV ? (
        <div className={styles.bar} role="region" aria-label="Controlli prototipo">
          <button
            type="button"
            className={`${styles.barBtn} ${styles.barBtnIcon}`}
            aria-label="Variante precedente"
            onClick={() => cycleVariant(-1)}
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>

          <span className={styles.variantLabel}>
            {currentVar.key.toUpperCase()} · {currentVar.name}
          </span>

          <button
            type="button"
            className={`${styles.barBtn} ${styles.barBtnIcon}`}
            aria-label="Variante successiva"
            onClick={() => cycleVariant(1)}
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>

          <span className={styles.divider} aria-hidden="true" />

          <label className="sr-only" htmlFor="proto-scenario">
            Scenario prototipo
          </label>
          <select
            id="proto-scenario"
            className={styles.select}
            value={scenario}
            onChange={(e) => selectScenario(e.target.value as ScenarioId)}
          >
            {SCENARIO_LIST.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={styles.barBtn}
            onClick={() => selectTheme(theme === "light" ? "dark" : "light")}
            aria-label={theme === "light" ? "Passa a tema scuro" : "Passa a tema chiaro"}
          >
            {theme === "light" ? <Moon size={13} aria-hidden="true" /> : <Sun size={13} aria-hidden="true" />}
            <span>{theme === "light" ? "Scuro" : "Chiaro"}</span>
          </button>

          <button
            type="button"
            className={`${styles.barBtn} ${styles.barBtnIcon}`}
            title="Ripristina scenario"
            aria-label="Ripristina scenario"
            onClick={ctrl.resetScenario}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </>
  );
}
