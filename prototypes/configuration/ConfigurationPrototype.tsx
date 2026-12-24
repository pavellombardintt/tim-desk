// Three variants of the Configuration section, switchable via ?variant=a|b|c on #/configuration.

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { t, type Locale } from "../../web/src/i18n";
import { tUi } from "../../web/src/i18n/ui";
import { useDesk } from "../../web/src/state/DeskContext";
import { SCENARIOS, VARIANTS } from "./data";
import type { ScenarioKey, VariantKey } from "./types";
import { useConfigPrototypeState } from "./useConfigPrototypeState";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";
import styles from "./ConfigurationPrototype.module.css";

function readSearchParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

function updateSearchParams(patch: Record<string, string>) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    url.searchParams.set(k, v);
  }
  window.history.replaceState(null, "", url.toString());
}

function parseVariant(raw: string | null): VariantKey {
  const lower = (raw ?? "a").toLowerCase();
  return lower === "b" || lower === "c" || lower === "d" ? lower : "a";
}

function parseScenario(raw: string | null): ScenarioKey {
  if (raw === "attenzioni" || raw === "primo-uso" || raw === "senza-aiutante") return raw;
  return "normale";
}

interface ConfigurationPrototypeProps {
  onOpenConfirmations: () => void;
}

export function ConfigurationPrototype({ onOpenConfirmations }: ConfigurationPrototypeProps) {
  const { locale, setLanguage, pendingConfirmations, theme } = useDesk();

  const [variant, setVariant] = useState<VariantKey>(() => parseVariant(readSearchParam("variant")));
  const [scenario, setScenario] = useState<ScenarioKey>(() => parseScenario(readSearchParam("scenario")));
  const [localTheme, setLocalTheme] = useState<"light" | "dark">(() => {
    const q = readSearchParam("theme");
    if (q === "dark" || q === "light") return q;
    return theme;
  });
  const [resetToken, setResetToken] = useState(0);

  const state = useConfigPrototypeState(scenario, resetToken);

  const personalThemePref = state.draft["personal.theme"] ?? "";
  useEffect(() => {
    if (personalThemePref === "light" || personalThemePref === "dark") {
      setLocalTheme(personalThemePref);
    } else if (personalThemePref === "") {
      const q = readSearchParam("theme");
      if (q === "light" || q === "dark") {
        setLocalTheme(q);
      } else {
        setLocalTheme(theme);
      }
    }
  }, [personalThemePref, theme]);

  useEffect(() => {
    document.documentElement.dataset.theme = localTheme;
  }, [localTheme]);

  const setVariantAndUrl = useCallback((next: VariantKey) => {
    setVariant(next);
    updateSearchParams({ variant: next });
  }, []);

  const stepVariant = useCallback(
    (delta: number) => {
      const idx = VARIANTS.findIndex((v) => v.key === variant);
      const next = VARIANTS[(idx + delta + VARIANTS.length) % VARIANTS.length]!;
      setVariantAndUrl(next.key);
    },
    [variant, setVariantAndUrl],
  );

  const setScenarioAndUrl = useCallback((next: ScenarioKey) => {
    setScenario(next);
    updateSearchParams({ scenario: next });
  }, []);

  const toggleTheme = useCallback(() => {
    setLocalTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      updateSearchParams({ theme: next });
      return next;
    });
  }, []);

  // Keyboard arrow switching when not focused inside an editable element.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      stepVariant(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stepVariant]);

  const currentVariant = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0]!;
  const pendingCount = pendingConfirmations.length;
  const confirmationsLabel = t(locale, "section.confirmations");
  const currentLangName = locale === "it" ? tUi(locale, "languageItalian") : tUi(locale, "languageEnglish");

  const totalAlerts = state.secretAlerts.total + (state.setup.open ? state.setup.missing.length : 0);

  return (
    <div className={styles.root}>
      {/* Unified 56 px sticky top bar */}
      <header className={styles.topBar}>
        <h1 className={styles.title}>Configurazione</h1>

        {state.dirtyPaths.length > 0 ? (
          <span className={`${styles.statusPill} ${styles.statusDirty}`}>
            {state.dirtyPaths.length === 1 ? "1 modifica non salvata" : `${state.dirtyPaths.length} modifiche`}
          </span>
        ) : totalAlerts > 0 ? (
          <span className={`${styles.statusPill} ${styles.statusWarn}`}>
            <AlertTriangle size={12} aria-hidden="true" />
            <span>
              {totalAlerts === 1 ? "1 elemento da verificare" : `${totalAlerts} elementi da verificare`}
            </span>
          </span>
        ) : (
          <span className={`${styles.statusPill} ${styles.statusOk}`}>
            <CheckCircle2 size={12} aria-hidden="true" />
            <span>Pronta</span>
          </span>
        )}

        <span className={styles.grow} />

        <button type="button" className="btn quiet" onClick={onOpenConfirmations}>
          <ShieldCheck size={16} aria-hidden="true" />
          <span>{confirmationsLabel}</span>
          {pendingCount > 0 ? (
            <span className="badge" aria-hidden="true">
              {pendingCount}
            </span>
          ) : null}
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="btn quiet"
              aria-label={`${tUi(locale, "language")}: ${currentLangName}`}
            >
              <Globe size={16} aria-hidden="true" />
              <span>{locale.toUpperCase()}</span>
              <ChevronDown size={14} className={styles.langChevron} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={8}>
              <DropdownMenu.RadioGroup
                value={locale}
                onValueChange={(value) => {
                  if (value === "it" || value === "en") {
                    void setLanguage(value as Locale);
                  }
                }}
              >
                <DropdownMenu.RadioItem className={styles.langItem} value="it" lang="it">
                  <span className={styles.checkSlot}>
                    <DropdownMenu.ItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </DropdownMenu.ItemIndicator>
                  </span>
                  {tUi(locale, "languageItalian")}
                </DropdownMenu.RadioItem>
                <DropdownMenu.RadioItem className={styles.langItem} value="en" lang="en">
                  <span className={styles.checkSlot}>
                    <DropdownMenu.ItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </DropdownMenu.ItemIndicator>
                  </span>
                  {tUi(locale, "languageEnglish")}
                </DropdownMenu.RadioItem>
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </header>

      <main className={styles.body}>
        {variant === "a" ? <VariantA state={state} /> : null}
        {variant === "b" ? <VariantB state={state} /> : null}
        {variant === "c" ? <VariantC state={state} /> : null}
        {variant === "d" ? <VariantD state={state} /> : null}
      </main>

      {/* Throwaway prototype switcher bar (hidden in production builds) */}
      {import.meta.env.DEV ? (
        <aside className={styles.protoBar} aria-label="Controlli prototipo Configurazione">
          <span className={styles.protoTag}>Prototipo #33</span>

          <button
            type="button"
            className={styles.protoBtn}
            aria-label="Variante precedente"
            title="Variante precedente (←)"
            onClick={() => stepVariant(-1)}
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>

          <span className={styles.variantLabel} title={currentVariant.subtitle}>
            <span className={styles.variantKey}>{currentVariant.key.toUpperCase()}</span>
            <span>{currentVariant.name}</span>
          </span>

          <button
            type="button"
            className={styles.protoBtn}
            aria-label="Variante successiva"
            title="Variante successiva (→)"
            onClick={() => stepVariant(1)}
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>

          <span className={styles.protoSep} aria-hidden="true" />

          <select
            className={styles.protoSelect}
            aria-label="Scenario dati finti"
            value={scenario}
            onChange={(e) => setScenarioAndUrl(e.target.value as ScenarioKey)}
          >
            {(Object.keys(SCENARIOS) as ScenarioKey[]).map((key) => (
              <option key={key} value={key}>
                Scenario: {SCENARIOS[key].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={styles.protoBtn}
            aria-label={localTheme === "dark" ? "Passa al tema chiaro" : "Passa al tema scuro"}
            title={localTheme === "dark" ? "Tema chiaro" : "Tema scuro"}
            onClick={toggleTheme}
          >
            {localTheme === "dark" ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={styles.protoBtn}
            aria-label="Ripristina dati dello scenario"
            title="Ripristina scenario"
            onClick={() => setResetToken((n) => n + 1)}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </aside>
      ) : null}
    </div>
  );
}
