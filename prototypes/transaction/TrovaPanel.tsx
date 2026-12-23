import { CheckCircle2, Clock, Search, XCircle } from "lucide-react";
import { useMemo, useState } from "react";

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

export function TrovaPanel({ environment, activeId, mode, onPick }: TrovaPanelProps) {
  const [proxy, setProxy] = useState("");
  const [urlText, setUrlText] = useState("3312404843");
  const [atTime, setAtTime] = useState("");
  const [minutes, setMinutes] = useState("15");
  const [onlyCurrentEnv, setOnlyCurrentEnv] = useState(false);

  const results = useMemo(() => {
    const p = proxy.trim().toLowerCase();
    const u = urlText.trim().toLowerCase();
    return FIND_CANDIDATES.filter((c) => {
      if (onlyCurrentEnv && c.environment !== environment) return false;
      if (p && !c.proxy.toLowerCase().includes(p)) return false;
      if (u && !c.url.toLowerCase().includes(u) && !c.id.toLowerCase().includes(u)) return false;
      return true;
    });
  }, [proxy, urlText, onlyCurrentEnv, environment]);

  const isRail = mode === "rail";

  return (
    <div className={`${styles.wrap} ${isRail ? styles.wrapRail : ""}`}>
      <form
        className={`${styles.form} ${isRail ? styles.formRail : styles.formWide}`}
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <label className={styles.field}>
          <span className={styles.label}>Proxy</span>
          <input
            type="text"
            className={shared.input}
            value={proxy}
            onChange={(e) => setProxy(e.target.value)}
            placeholder="es. consistency-v2-mobile-lines"
            autoComplete="off"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Testo URL o linea</span>
          <input
            type="text"
            className={shared.input}
            value={urlText}
            onChange={(e) => setUrlText(e.target.value)}
            placeholder="es. 3312404843"
            autoComplete="off"
          />
        </label>

        <div className={styles.timePair}>
          <label className={styles.field}>
            <span className={styles.label}>Intorno all&rsquo;ora</span>
            <input
              type="datetime-local"
              step={1}
              className={shared.input}
              value={atTime}
              onChange={(e) => setAtTime(e.target.value)}
              title="Vuoto: adesso"
            />
          </label>
          <label className={styles.fieldSmall}>
            <span className={styles.label}>Margine</span>
            <select className={shared.select} value={minutes} onChange={(e) => setMinutes(e.target.value)}>
              <option value="5">± 5 min</option>
              <option value="15">± 15 min</option>
              <option value="30">± 30 min</option>
              <option value="60">± 60 min</option>
            </select>
          </label>
        </div>

        <div className={styles.formFoot}>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={onlyCurrentEnv}
              onChange={(e) => setOnlyCurrentEnv(e.target.checked)}
            />
            Solo {environment}
          </label>
          <span className={styles.resultCount}>
            <Search size={12} aria-hidden="true" />
            {results.length} {results.length === 1 ? "chiamata trovata" : "chiamate trovate"}
          </span>
        </div>
      </form>

      <div className={`${styles.list} ${isRail ? styles.listRail : ""}`} role="list" aria-label="Candidati del gateway">
        {results.length === 0 ? (
          <div className={styles.empty}>
            Nessuna chiamata del gateway corrisponde ai filtri (prova a svuotare Proxy o usare <code>3312404843</code>).
          </div>
        ) : (
          results.map((c) => {
            const tone = statusTone(c.status, c.status !== null && c.status >= 400);
            const selected = activeId === c.id;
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
                      <span
                        className={`${shared.envChip} ${
                          c.environment === "produzione" ? shared.envProduzione : shared.envCollaudo
                        } ${styles.miniEnv}`}
                      >
                        {c.environment === "produzione" ? "Prod" : "Collaudo"}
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
                    </div>
                    <div className={styles.railProxy} title={c.proxy}>
                      {c.proxy}
                    </div>
                    <div className={styles.railUrl} title={`${c.method} ${c.url}`}>
                      <b>{c.method}</b> {c.url}
                    </div>
                    <div className={styles.railFoot}>
                      <code className={styles.tidShort} title={c.id}>
                        {c.id}
                      </code>
                      {c.error_code ? (
                        <span
                          className={
                            c.error_code === "OK" || c.error_code.endsWith("_OK")
                              ? styles.okCode
                              : styles.errCode
                          }
                          title={c.error_code}
                        >
                          {c.error_code}
                        </span>
                      ) : null}
                    </div>
                  </button>
                ) : (
                  <>
                    <span className={styles.time}>{formatShortTime(c.at)}</span>
                    <span
                      className={`${shared.envChip} ${
                        c.environment === "produzione" ? shared.envProduzione : shared.envCollaudo
                      } ${styles.miniEnv}`}
                    >
                      {c.environment === "produzione" ? "Produzione" : "Collaudo"}
                    </span>
                    <div className={styles.rowMain}>
                      <div className={styles.rowProxy} title={c.proxy}>
                        {c.proxy}
                      </div>
                      <div className={styles.rowUrl} title={`${c.method} ${c.url}`}>
                        <b>{c.method}</b> {c.url}
                      </div>
                    </div>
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
                    <code className={styles.rowCode}>{c.error_code ?? ""}</code>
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
