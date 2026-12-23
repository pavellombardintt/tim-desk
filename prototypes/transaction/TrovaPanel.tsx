import { AlertTriangle, CheckCircle2, Clock, FlaskConical, Search, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { FIND_CANDIDATES } from "./fakeData";
import { formatShortTime, statusTone } from "./jsonHighlight";
import shared from "./shared.module.css";
import styles from "./TrovaPanel.module.css";
import type { EnvironmentName, FindCandidate } from "./types";

interface TrovaPanelProps {
  environment: EnvironmentName;
  activeId: string | null;
  mode: "dialog" | "drawer" | "rail";
  onPick: (candidate: FindCandidate) => void;
  onEnvironmentChange?: (env: EnvironmentName) => void;
}

type TimePreset = "now" | "15m" | "1h" | "custom";

export function TrovaPanel({
  environment,
  activeId,
  mode,
  onPick,
  onEnvironmentChange,
}: TrovaPanelProps) {
  const [searchEnv, setSearchEnv] = useState<EnvironmentName>(environment);
  const [proxy, setProxy] = useState("");
  const [urlText, setUrlText] = useState("");
  const [timePreset, setTimePreset] = useState<TimePreset>("now");
  const [atTime, setAtTime] = useState("");
  const [minutes, setMinutes] = useState("15");

  // Submitted query (faithful to real Kibana /api/transaction/find: runs on clicking "Trova" or Enter).
  const [submitted, setSubmitted] = useState({ env: environment, proxy: "", url: "" });
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setSearchEnv(environment);
    setSubmitted((prev) => ({ ...prev, env: environment }));
  }, [environment]);

  const runSearch = (overrideEnv?: EnvironmentName) => {
    const targetEnv = overrideEnv ?? searchEnv;
    setSearching(true);
    window.setTimeout(() => {
      setSubmitted({ env: targetEnv, proxy: proxy.trim(), url: urlText.trim() });
      setSearching(false);
    }, 150);
  };

  const results = useMemo(() => {
    const p = submitted.proxy.toLowerCase();
    const u = submitted.url.toLowerCase();
    return FIND_CANDIDATES.filter((c) => {
      if (c.environment !== submitted.env) return false;
      if (p && !c.proxy.toLowerCase().includes(p)) return false;
      if (u && !c.url.toLowerCase().includes(u) && !c.id.toLowerCase().includes(u)) return false;
      return true;
    });
  }, [submitted]);

  const isRail = mode === "rail";

  return (
    <div className={`${styles.wrap} ${isRail ? styles.wrapRail : ""}`}>
      <form
        className={`${styles.form} ${isRail ? styles.formRail : styles.formWide}`}
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
      >
        {/* Row 1: Environment + Proxy + URL/Line + Explicit "Trova" button */}
        <div className={styles.envRow}>
          <span className={styles.label}>Cerca nei log gateway di</span>
          <div className={shared.segmented} role="group" aria-label="Ambiente di ricerca Trova">
            <button
              type="button"
              className={`${shared.segBtn} ${styles.miniSeg} ${searchEnv === "collaudo" ? shared.segBtnActive : ""}`}
              onClick={() => {
                setSearchEnv("collaudo");
                onEnvironmentChange?.("collaudo");
                runSearch("collaudo");
              }}
            >
              <FlaskConical size={12} aria-hidden="true" />
              Collaudo
            </button>
            <button
              type="button"
              className={`${shared.segBtn} ${styles.miniSeg} ${searchEnv === "produzione" ? shared.segBtnProdActive : ""}`}
              onClick={() => {
                setSearchEnv("produzione");
                onEnvironmentChange?.("produzione");
                runSearch("produzione");
              }}
            >
              <AlertTriangle size={12} aria-hidden="true" />
              Produzione
            </button>
          </div>
          <span className={shared.topGrow} />
          <span className={styles.resultCount}>
            {results.length} {results.length === 1 ? "chiamata" : "chiamate"}
          </span>
        </div>

        <div className={isRail ? styles.inputsStack : styles.inputsRow}>
          <label className={styles.field}>
            <span className={styles.label}>Testo URL o linea</span>
            <input
              type="text"
              className={shared.input}
              value={urlText}
              onChange={(e) => setUrlText(e.target.value)}
              placeholder="es. 3312404843 oppure /token"
              autoComplete="off"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.label}>Proxy (facoltativo)</span>
            <input
              type="text"
              className={shared.input}
              value={proxy}
              onChange={(e) => setProxy(e.target.value)}
              placeholder="es. KEYCLOAK, consistency, traffic"
              autoComplete="off"
            />
          </label>

          <div className={styles.timeGroup}>
            <span className={styles.label}>Quando</span>
            <div className={styles.timeControls}>
              <div className={styles.presetPills} role="group" aria-label="Preset orario">
                {(
                  [
                    ["now", "Adesso"],
                    ["15m", "-15m"],
                    ["1h", "-1h"],
                    ["custom", "Ora…"],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    className={`${styles.presetBtn} ${timePreset === id ? styles.presetActive : ""}`}
                    onClick={() => setTimePreset(id)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <select
                className={`${shared.select} ${styles.marginSelect}`}
                aria-label="Margine temporale"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              >
                <option value="5">± 5 min</option>
                <option value="15">± 15 min</option>
                <option value="30">± 30 min</option>
                <option value="60">± 60 min</option>
              </select>

              {!isRail ? (
                <button
                  type="submit"
                  disabled={searching}
                  className={`${shared.btnSm} ${shared.btnSmPrimary} ${styles.submitBtn}`}
                >
                  <Search size={14} aria-hidden="true" />
                  {searching ? "Cerco…" : "Trova"}
                </button>
              ) : null}
            </div>

            {timePreset === "custom" ? (
              <input
                type="datetime-local"
                step={1}
                className={`${shared.input} ${styles.customDateInput}`}
                value={atTime}
                onChange={(e) => setAtTime(e.target.value)}
                aria-label="Data e ora esatta"
              />
            ) : null}
          </div>

          {isRail ? (
            <button
              type="submit"
              disabled={searching}
              className={`${shared.btnSm} ${shared.btnSmPrimary} ${styles.submitFull}`}
            >
              <Search size={14} aria-hidden="true" />
              {searching ? "Cerco su Kibana…" : `Trova su ${searchEnv}`}
            </button>
          ) : null}
        </div>
      </form>

      {/* Results list */}
      <div className={`${styles.list} ${isRail ? styles.listRail : ""}`} role="list" aria-label="Candidati del gateway">
        {results.length === 0 ? (
          <div className={styles.empty}>
            Nessuna chiamata del gateway su <b>{submitted.env}</b> corrisponde ai filtri (prova a svuotare i campi o
            cambiare ambiente).
          </div>
        ) : (
          results.map((c) => {
            const tone = statusTone(c.status, c.status !== null && c.status >= 400);
            const selected = activeId === c.id;
            const isOkCode = c.error_code === "OK" || Boolean(c.error_code?.endsWith("_OK"));

            return (
              <div
                key={c.id}
                role="listitem"
                className={`${styles.item} ${isRail ? styles.itemRail : styles.itemRow} ${
                  selected ? styles.itemSelected : ""
                }`}
              >
                {isRail ? (
                  <button type="button" className={styles.railBtn} onClick={() => onPick(c)}>
                    <div className={styles.railTop}>
                      <span className={styles.time}>
                        <Clock size={11} aria-hidden="true" />
                        {formatShortTime(c.at)}
                      </span>
                      {c.status !== null ? (
                        <span
                          className={`${shared.statusBadge} ${
                            tone === "ok" ? shared.statusOk : tone === "warn" ? shared.statusWarn : shared.statusBad
                          }`}
                        >
                          {c.status}
                        </span>
                      ) : null}
                      {c.error_code ? (
                        <span className={isOkCode ? styles.okCode : styles.errCode} title={c.error_code}>
                          {c.error_code}
                        </span>
                      ) : null}
                      <span className={shared.topGrow} />
                      {selected ? <span className={styles.activeTag}>in esame</span> : null}
                    </div>
                    <div className={styles.railProxy} title={c.proxy}>
                      {c.proxy}
                    </div>
                    <div className={styles.railUrl} title={`${c.method} ${c.url}`}>
                      <b>{c.method}</b> {c.url}
                    </div>
                    <code className={styles.tidShort} title={c.id}>
                      {c.id}
                    </code>
                  </button>
                ) : (
                  <>
                    <span className={styles.time}>{formatShortTime(c.at)}</span>
                    {c.status !== null ? (
                      <span
                        className={`${shared.statusBadge} ${
                          tone === "ok" ? shared.statusOk : tone === "warn" ? shared.statusWarn : shared.statusBad
                        }`}
                      >
                        {tone === "ok" ? (
                          <CheckCircle2 size={11} aria-hidden="true" />
                        ) : (
                          <XCircle size={11} aria-hidden="true" />
                        )}
                        {c.status}
                      </span>
                    ) : (
                      <span className={shared.statusBadge}>—</span>
                    )}
                    <div className={styles.rowMain}>
                      <div className={styles.rowProxy} title={c.proxy}>
                        {c.proxy}
                      </div>
                      <div className={styles.rowUrl} title={`${c.method} ${c.url}`}>
                        <b>{c.method}</b> {c.url}
                      </div>
                    </div>
                    <code className={isOkCode ? styles.okCode : styles.errCode} title={c.error_code ?? ""}>
                      {c.error_code ?? ""}
                    </code>
                    <code className={styles.rowTid} title={c.id}>
                      {c.id.slice(0, 8)}…{c.id.slice(-6)}
                    </code>
                    <button
                      type="button"
                      className={`${shared.btnSm} ${selected ? "" : shared.btnSmPrimary}`}
                      onClick={() => onPick(c)}
                    >
                      {selected ? "In esame" : "Scegli"}
                    </button>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
