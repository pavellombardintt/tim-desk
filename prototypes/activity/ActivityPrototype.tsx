/**
 * Three variants of the Activity ("Registro") section, switchable via ?variant=a|b|c,
 * mounted inside the real TIM Desk /next shell (#31, throwaway prototype).
 */

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Moon,
  Pause,
  Plus,
  Radio,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { t, type Locale } from "../../web/src/i18n";
import { tUi } from "../../web/src/i18n/ui";
import { useDesk } from "../../web/src/state/DeskContext";
import {
  SCENARIOS,
  buildScenarioRows,
  defaultFilters,
  nextSimulatedRow,
  type ActivityEntry,
  type ActivityFilters,
  type ScenarioId,
} from "./data";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";
import { VariantE } from "./VariantE";
import { VariantF } from "./VariantF";
import { VariantG } from "./VariantG";
import styles from "./ActivityPrototype.module.css";

type VariantId = "a" | "b" | "c" | "d" | "e" | "f" | "g";

const VARIANTS: Array<{ id: VariantId; label: string }> = [
  { id: "g", label: "G · Sintesi scelta (C + D + E)" },
  { id: "d", label: "D · C senza grafico + Ispettore" },
  { id: "e", label: "E · C con KPI + Scheda inline" },
  { id: "f", label: "F · C con sparkline + Pannello giù" },
  { id: "c", label: "C · Console originale" },
  { id: "a", label: "A · Tabella + Ispettore" },
  { id: "b", label: "B · Stream cronologico" },
];

function readParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

function updateSearchParams(patch: Record<string, string>) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    url.searchParams.set(k, v);
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function parseVariant(raw: string | null): VariantId {
  const v = (raw ?? "g").toLowerCase();
  if (v === "a" || v === "b" || v === "c" || v === "d" || v === "e" || v === "f" || v === "g") return v;
  return "g";
}

function parseScenario(raw: string | null): ScenarioId {
  const v = (raw ?? "giornata").toLowerCase();
  if (SCENARIOS.some((s) => s.id === v)) return v as ScenarioId;
  return "giornata";
}

export interface ActivityPrototypeProps {
  onOpenConfirmations: () => void;
}

export function ActivityPrototype({ onOpenConfirmations }: ActivityPrototypeProps) {
  const { locale, setLanguage, pendingConfirmations, showToast } = useDesk();

  const [variant, setVariant] = useState<VariantId>(() => parseVariant(readParam("variant")));
  const [scenario, setScenario] = useState<ScenarioId>(() => parseScenario(readParam("scenario")));
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const param = readParam("theme");
    if (param === "dark" || param === "light") return param;
    if (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark") {
      return "dark";
    }
    return "light";
  });

  const [rows, setRows] = useState<ActivityEntry[]>(() => buildScenarioRows(parseScenario(readParam("scenario"))));
  const [queuedRows, setQueuedRows] = useState<ActivityEntry[]>([]);
  const [paused, setPaused] = useState(false);
  const [filters, setFilters] = useState<ActivityFilters>(() => defaultFilters());
  const [focusRowId, setFocusRowId] = useState<number | null>(() => {
    const meta = SCENARIOS.find((s) => s.id === parseScenario(readParam("scenario")));
    return meta?.focusRowId ?? null;
  });

  const simTick = useRef(0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Sync theme attribute on <html>
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Switch scenario
  const applyScenario = useCallback((next: ScenarioId) => {
    setScenario(next);
    updateSearchParams({ scenario: next });
    const meta = SCENARIOS.find((s) => s.id === next);
    setRows(buildScenarioRows(next));
    setQueuedRows([]);
    setPaused(false);
    setFilters(defaultFilters());
    setFocusRowId(meta?.focusRowId ?? null);
    simTick.current = 0;
  }, []);

  const applyVariant = useCallback((next: VariantId) => {
    setVariant(next);
    updateSearchParams({ variant: next });
  }, []);

  const cycleVariant = useCallback(
    (delta: number) => {
      const idx = VARIANTS.findIndex((v) => v.id === variant);
      const next = VARIANTS[(idx + delta + VARIANTS.length) % VARIANTS.length];
      applyVariant(next.id);
    },
    [variant, applyVariant],
  );

  // Keyboard ← / → on floating switcher when not inside an editable element
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.getAttribute("role") === "separator");
      if (inEditable) return;
      if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        cycleVariant(-1);
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        cycleVariant(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cycleVariant]);

  // Simulate one incoming live row
  const injectEvent = useCallback(() => {
    const tick = simTick.current++;
    if (pausedRef.current) {
      setQueuedRows((q) => {
        const refList = q.length > 0 ? q : rows;
        return [...q, nextSimulatedRow(refList, tick)];
      });
    } else {
      setRows((prev) => [...prev, nextSimulatedRow(prev, tick)]);
    }
  }, [rows]);

  // Auto-stream timer when scenario === "live"
  useEffect(() => {
    if (scenario !== "live") return;
    const id = window.setInterval(() => {
      const tick = simTick.current++;
      if (pausedRef.current) {
        setQueuedRows((q) => [...q, nextSimulatedRow(q.length > 0 ? q : rows, tick)]);
      } else {
        setRows((prev) => [...prev, nextSimulatedRow(prev, tick)]);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [scenario, rows]);

  const flushLive = useCallback(() => {
    setRows((prev) => (queuedRows.length > 0 ? [...prev, ...queuedRows] : prev));
    setQueuedRows([]);
    setPaused(false);
  }, [queuedRows]);

  const handleTogglePaused = useCallback(() => {
    if (paused) {
      flushLive();
    } else {
      setPaused(true);
    }
  }, [paused, flushLive]);

  const handleJump = useCallback(
    (target: string) => {
      if (target.startsWith("Conferme")) {
        onOpenConfirmations();
        showToast(`Aperto pannello Conferme (${target})`);
      } else {
        showToast(`Prototipo: navigazione verso ${target}`);
      }
    },
    [onOpenConfirmations, showToast],
  );

  const pendingCount = pendingConfirmations.length;
  const confirmationsLabel = t(locale, "section.confirmations");
  const currentLangName =
    locale === "it" ? tUi(locale, "languageItalian") : tUi(locale, "languageEnglish");
  const currentVariantMeta = VARIANTS.find((v) => v.id === variant) ?? VARIANTS[0];

  return (
    <div className={styles.page}>
      {/* Unified 56 px sticky top bar (consistent with Calls #30 and Connection #28) */}
      <header className={styles.topBar}>
        <div className={styles.topLeft}>
          <h1 className={styles.title}>Registro</h1>
          <span
            className={`${styles.streamPill} ${paused ? styles.streamPaused : styles.streamLive}`}
            role="status"
          >
            {paused ? (
              <>
                <Pause size={12} aria-hidden="true" />
                <span>
                  In pausa{queuedRows.length > 0 ? ` · +${queuedRows.length} nuove` : ""}
                </span>
              </>
            ) : (
              <>
                <Radio size={12} aria-hidden="true" />
                <span>In ascolto · {rows.length} righe</span>
              </>
            )}
          </span>

          {focusRowId !== null ? (
            <span className={styles.arrivalChip}>
              <span>Aperto da Conferme · riga #{focusRowId}</span>
              <button
                type="button"
                className={styles.arrivalClose}
                onClick={() => setFocusRowId(null)}
                aria-label="Chiudi riferimento da Conferme"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </div>

        <div className={styles.topRight}>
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
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={8}>
                <DropdownMenu.RadioGroup
                  value={locale}
                  onValueChange={(value) => {
                    if (value === "it" || value === "en") void setLanguage(value as Locale);
                  }}
                >
                  <DropdownMenu.RadioItem className={styles.langItem} value="it">
                    <span className={styles.checkSlot}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={14} aria-hidden="true" />
                      </DropdownMenu.ItemIndicator>
                    </span>
                    Italiano
                  </DropdownMenu.RadioItem>
                  <DropdownMenu.RadioItem className={styles.langItem} value="en">
                    <span className={styles.checkSlot}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={14} aria-hidden="true" />
                      </DropdownMenu.ItemIndicator>
                    </span>
                    English
                  </DropdownMenu.RadioItem>
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      {/* Active prototype variant */}
      <div className={styles.body}>
        {variant === "g" ? (
          <VariantG
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : variant === "d" ? (
          <VariantD
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : variant === "e" ? (
          <VariantE
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : variant === "f" ? (
          <VariantF
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : variant === "a" ? (
          <VariantA
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : variant === "b" ? (
          <VariantB
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        ) : (
          <VariantC
            rows={rows}
            filters={filters}
            onFiltersChange={setFilters}
            paused={paused}
            onTogglePaused={handleTogglePaused}
            pendingLiveCount={queuedRows.length}
            onFlushLive={flushLive}
            focusRowId={focusRowId}
            onJump={handleJump}
          />
        )}
      </div>

      {/* Floating Prototype Switcher (dev-only, never ships in production) */}
      {import.meta.env.DEV ? (
        <nav className={styles.switcher} aria-label="Controlli prototipo Registro">
          <button
            type="button"
            className={styles.swArrow}
            onClick={() => cycleVariant(-1)}
            title="Variante precedente (←)"
            aria-label="Variante precedente"
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>

          <span className={styles.swLabel}>{currentVariantMeta.label}</span>

          <button
            type="button"
            className={styles.swArrow}
            onClick={() => cycleVariant(1)}
            title="Variante successiva (→)"
            aria-label="Variante successiva"
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>

          <span className={styles.swSep} aria-hidden="true" />

          <label className={styles.swSelectWrap}>
            <span className="sr-only">Scenario prototipo</span>
            <select
              className={styles.swSelect}
              value={scenario}
              onChange={(e) => applyScenario(e.target.value as ScenarioId)}
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={styles.swBtn}
            onClick={injectEvent}
            title="Inietta una nuova riga in tempo reale"
          >
            <Plus size={13} aria-hidden="true" />
            <span>Simula evento</span>
          </button>

          <button
            type="button"
            className={styles.swBtn}
            onClick={() => {
              const next = theme === "light" ? "dark" : "light";
              setTheme(next);
              updateSearchParams({ theme: next });
            }}
            title="Cambia tema chiaro / scuro"
            aria-label={theme === "light" ? "Passa al tema scuro" : "Passa al tema chiaro"}
          >
            {theme === "light" ? <Moon size={13} aria-hidden="true" /> : <Sun size={13} aria-hidden="true" />}
            <span>{theme === "light" ? "Scuro" : "Chiaro"}</span>
          </button>
        </nav>
      ) : null}
    </div>
  );
}
