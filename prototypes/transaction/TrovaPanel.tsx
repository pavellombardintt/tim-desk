import { ArrowDown, ArrowUp, CheckCircle2, Clock, Search, XCircle } from "lucide-react";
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
}

type WhenMode = "recent" | "around";

export function TrovaPanel({ environment, activeId, mode, onPick }: TrovaPanelProps) {
  const [proxy, setProxy] = useState("");
  const [urlText, setUrlText] = useState("");
  const [whenMode, setWhenMode] = useState<WhenMode>("recent");
  const [recentMinutes, setRecentMinutes] = useState("15");
  const [atTime, setAtTime] = useState("");
  const [aroundMargin, setAroundMargin] = useState("15");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const [submitted, setSubmitted] = useState({ env: environment, proxy: "", url: "" });
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setSubmitted((prev) => ({ ...prev, env: environment }));
  }, [environment]);

  const runSearch = () => {
    setSearching(true);
    window.setTimeout(() => {
      setSubmitted({ env: environment, proxy: proxy.trim(), url: urlText.trim() });
      setSearching(false);
    }, 150);
  };

  const results = useMemo(() => {
    const p = submitted.proxy.toLowerCase();
    const u = submitted.url.toLowerCase();
    const filtered = FIND_CANDIDATES.filter((c) => {
      if (c.environment !== submitted.env) return false;
      if (p && !c.proxy.toLowerCase().includes(p)) return false;
      if (u && !c.url.toLowerCase().includes(u) && !c.id.toLowerCase().includes(u)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => (sortDir === "desc" ? b.at - a.at : a.at - b.at));
  }, [submitted, sortDir]);

  const aroundPreview = useMemo(() => {
    if (whenMode !== "around") return null;
    const base = atTime ? new Date(atTime) : new Date();
    if (Number.isNaN(base.getTime())) return null;
    const m = Number(aroundMargin) || 15;
    const from = new Date(base.getTime() - m * 60_000);
    const to = new Date(base.getTime() + m * 60_000);
    const fmt = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return `Cerca fra le ${fmt(from)} e le ${fmt(to)}`;
  }, [whenMode, atTime, aroundMargin]);

  const isRail = mode === "rail";
  const envLabel = environment === "produzione" ? "Produzione" : "Collaudo";

  return (
    <div className={`${styles.wrap} ${isRail ? styles.wrapRail : ""}`}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
      >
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
            <div className={styles.whenHead}>
              <span className={styles.label}>Intervallo</span>
              <div className={styles.whenSwitch} role="group" aria-label="Tipo di intervallo">
                <button
                  type="button"
                  className={`${styles.whenBtn} ${whenMode === "recent" ? styles.whenBtnActive : ""}`}
                  onClick={() => setWhenMode("recent")}
                >
                  Ultimi minuti
                </button>
                <button
                  type="button"
                  className={`${styles.whenBtn} ${whenMode === "around" ? styles.whenBtnActive : ""}`}
                  onClick={() => setWhenMode("around")}
                >
                  Intorno a un&rsquo;ora
                </button>
              </div>
            </div>

            {whenMode === "recent" ? (
              <div className={styles.presetRow} role="group" aria-label="Ultimi minuti">
                {(
                  [
                    ["5", "5 min"],
                    ["15", "15 min"],
                    ["30", "30 min"],
                    ["60", "1 ora"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    className={`${styles.presetBtn} ${recentMinutes === val ? styles.presetActive : ""}`}
                    onClick={() => setRecentMinutes(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            ) : (
              <div className={styles.aroundStack}>
                <div className={styles.aroundRow}>
                  <input
                    type="datetime-local"
                    step={60}
                    className={`${shared.input} ${styles.dateInput}`}
                    value={atTime}
                    onChange={(e) => setAtTime(e.target.value)}
                    aria-label="Data e ora"
                    title="Vuoto: adesso"
                  />
                  <select
                    className={`${shared.select} ${styles.marginSelect}`}
                    aria-label="Margine prima e dopo"
                    value={aroundMargin}
                    onChange={(e) => setAroundMargin(e.target.value)}
                  >
                    <option value="5">± 5 min</option>
                    <option value="15">± 15 min</option>
                    <option value="30">± 30 min</option>
                    <option value="60">± 60 min</option>
                  </select>
                </div>
                {aroundPreview ? <span className={styles.rangeHint}>{aroundPreview}</span> : null}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={searching}
            className={`${shared.btnSm} ${shared.btnSmPrimary} ${isRail ? styles.submitFull : styles.submitBtn}`}
          >
            <Search size={14} aria-hidden="true" />
            {searching ? "Cerco…" : `Trova su ${envLabel}`}
          </button>
        </div>
      </form>

      <div className={styles.resultsBar}>
        <span className={styles.resultCount}>
          {results.length} {results.length === 1 ? "chiamata trovata" : "chiamate trovate"}
        </span>
        <button
          type="button"
          className={styles.sortBtn}
          onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
          title="Inverti ordinamento per data e ora"
        >
          {sortDir === "desc" ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />}
          {sortDir === "desc" ? "Più recenti" : "Meno recenti"}
        </button>
      </div>

      <div className={`${styles.list} ${isRail ? styles.listRail : ""}`} role="list" aria-label="Candidati del gateway">
        {results.length === 0 ? (
          <div className={styles.empty}>
            Nessuna chiamata del gateway su <b>{envLabel}</b> corrisponde ai filtri (prova ad allargare l&rsquo;intervallo
            o cambiare ambiente dalla toolbar).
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
