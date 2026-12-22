import {
  FileCode2,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useState } from "react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import {
  CallRequestTabs,
  CollectionTree,
  CurrentValuesPanel,
  EmptyCollectionsState,
  EnvBadge,
  ExpiredLoginDialog,
  FeedbackBanner,
  HttpStatusBadge,
  LoginSequencesPanel,
  LoginStatusIcon,
  METHODS,
  ResponseInspector,
} from "./shared";
import type { HttpMethod } from "./types";
import { formatHhMmSs, type CallsPrototypeController } from "./useCallsPrototype";
import styles from "./VariantC.module.css";

type SubView = "editor" | "history" | "vars" | "sequences";

export function VariantC({
  ctrl,
  onOpenTransaction,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
}) {
  const ask = useConfirmDialog();
  const [subView, setSubView] = useState<SubView>("editor");
  const [selectedHistoryId, setSelectedHistoryId] = useState<number | null>(() => ctrl.history[0]?.id ?? null);

  const handleSelectCall = async (colId: string, path: string) => {
    if (ctrl.dirty) {
      const ok = await ask({
        title: "Lasciare le modifiche?",
        body: "La chiamata aperta ha modifiche non salvate nella collection.",
        confirmLabel: "Lascia",
        danger: true,
      });
      if (!ok) return;
    }
    ctrl.selectCall(colId, path);
  };

  const expiredCount = ctrl.sessionViews.filter((s) => s.status === "expired").length;
  const activeHistoryEntry =
    ctrl.filteredHistory.find((h) => h.id === selectedHistoryId) ?? ctrl.filteredHistory[0] ?? null;

  return (
    <section className={styles.root} aria-label="Chiamate — Variante C">
      {/* Calm Header */}
      <div className={styles.header}>
        <h1 className={styles.title}>Chiamate</h1>

        <span className={styles.grow} />

        <div className={styles.envGroup}>
          <label htmlFor="vc-env" className={styles.envLabel}>
            Variabili d&apos;ambiente
          </label>
          <select
            id="vc-env"
            className={styles.envSelect}
            value={ctrl.selectedEnvName}
            onChange={(e) => ctrl.selectEnv(e.target.value)}
          >
            <option value="">nessuna</option>
            {ctrl.postmanEnvs.map((e) => (
              <option key={e.name} value={e.name}>
                {e.name}
              </option>
            ))}
          </select>
          {ctrl.selectedEnv ? <EnvBadge env={ctrl.selectedEnv.targetEnvironment} /> : null}
        </div>

        <button type="button" className="btn" onClick={ctrl.importMockFile}>
          <Upload size={15} aria-hidden="true" />
          Importa…
        </button>
      </div>

      {/* 4 Dedicated Sub-Views */}
      <div className={styles.navTabs} role="tablist" aria-label="Sotto-viste di Chiamate">
        <button
          type="button"
          role="tab"
          aria-selected={subView === "editor"}
          className={`${styles.navTab} ${subView === "editor" ? styles.navTabActive : ""}`}
          onClick={() => setSubView("editor")}
        >
          <FileCode2 size={15} aria-hidden="true" />
          Editor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "history"}
          className={`${styles.navTab} ${subView === "history" ? styles.navTabActive : ""}`}
          onClick={() => setSubView("history")}
        >
          <History size={15} aria-hidden="true" />
          Cronologia
          <span className={styles.pillCount}>{ctrl.history.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "vars"}
          className={`${styles.navTab} ${subView === "vars" ? styles.navTabActive : ""}`}
          onClick={() => setSubView("vars")}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          Valori correnti
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "sequences"}
          className={`${styles.navTab} ${subView === "sequences" ? styles.navTabActive : ""}`}
          onClick={() => setSubView("sequences")}
        >
          <KeyRound size={15} aria-hidden="true" />
          Sequenze di login
          {expiredCount > 0 ? (
            <span className={`${styles.pillCount} ${styles.pillCountBad}`} title="Login scaduti">
              {expiredCount}
            </span>
          ) : null}
        </button>
      </div>

      <FeedbackBanner banner={ctrl.banner} onClose={ctrl.clearBanner} />

      {ctrl.collections.length === 0 ? (
        <EmptyCollectionsState onImport={ctrl.importMockFile} />
      ) : null}

      {/* SUB-VIEW 1: Editor + Right Login Panel */}
      {ctrl.collections.length > 0 && subView === "editor" ? (
        <div className={styles.editorGrid}>
          <aside className={styles.treeAside} aria-label="Collection Postman">
            <CollectionTree
              collections={ctrl.collections}
              selectedCollectionId={ctrl.selectedRef?.collectionId ?? null}
              selectedPath={ctrl.selectedRef?.path ?? null}
              dirty={ctrl.dirty}
              onSelect={(c, p) => void handleSelectCall(c, p)}
            />
          </aside>

          <div className={styles.centerCol}>
            <div className={styles.panelCard}>
              {ctrl.draftCall && ctrl.selectedRef ? (
                <>
                  <div className={styles.callTitleRow}>
                    <h2 className={styles.callTitle}>{ctrl.selectedRef.name}</h2>
                    {ctrl.dirty ? <span className={styles.dirtyTag}>modificata</span> : null}
                  </div>

                  <div className={styles.urlRow}>
                    <select
                      className={styles.methodSelect}
                      aria-label="Metodo HTTP"
                      value={ctrl.draftCall.method}
                      onChange={(e) =>
                        ctrl.updateCall((prev) => ({ ...prev, method: e.target.value as HttpMethod }))
                      }
                    >
                      {METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      className={styles.urlInput}
                      aria-label="URL della chiamata"
                      spellCheck={false}
                      value={ctrl.draftCall.url}
                      onChange={(e) => ctrl.updateUrl(e.target.value)}
                    />

                    <button
                      type="button"
                      className="btn primary"
                      disabled={ctrl.sending}
                      onClick={ctrl.requestSend}
                    >
                      <Send size={15} aria-hidden="true" />
                      {ctrl.sending ? "Invio…" : "Invia"}
                    </button>

                    <button type="button" className="btn" onClick={ctrl.saveDraft}>
                      <Save size={15} aria-hidden="true" />
                      Salva
                    </button>
                  </div>

                  {ctrl.destination ? (
                    <div className={styles.destBar}>
                      <EnvBadge env={ctrl.destination.destination} />
                      <code className="mono" style={{ wordBreak: "break-all" }}>
                        {ctrl.destination.url}
                      </code>
                    </div>
                  ) : null}

                  <CallRequestTabs
                    call={ctrl.draftCall}
                    onUpdateCall={ctrl.updateCall}
                    onUpdateQuery={ctrl.updateQuery}
                    onFormatJson={ctrl.formatJsonBody}
                  />
                </>
              ) : (
                <p style={{ color: "var(--muted)" }}>Scegli una chiamata da una collection.</p>
              )}
            </div>

            {ctrl.activeResult ? (
              <div className={styles.panelCard}>
                <ResponseInspector
                  entry={ctrl.activeResult}
                  revealed={ctrl.resultRevealed}
                  onToggleReveal={ctrl.toggleResultReveal}
                  onOpenTransaction={onOpenTransaction}
                />
              </div>
            ) : null}
          </div>

          {/* Right Persistent Login Panel */}
          <aside className={styles.loginAside} aria-label="Login attivi">
            <div className={styles.asideHead}>
              <h2 className={styles.asideTitle}>
                <KeyRound size={14} aria-hidden="true" />
                Login · {ctrl.selectedEnvName || "—"}
              </h2>
              <button
                type="button"
                className="btn quiet"
                style={{ height: 26, padding: "0 8px", fontSize: 12 }}
                onClick={() => setSubView("sequences")}
              >
                Gestisci
              </button>
            </div>

            {ctrl.selectedEnvName ? (
              <div className={styles.loginCardList}>
                {ctrl.sessionViews.map((sv) => {
                  const busy = ctrl.runningLoginId === sv.sequence.id;
                  const expired = sv.status === "expired";
                  const superseded = sv.status === "superseded";
                  const total = sv.sequence.durationSeconds ?? 1800;
                  const pct =
                    sv.remainingSeconds !== null ? Math.max(0, Math.min(100, (sv.remainingSeconds / total) * 100)) : null;
                  const meterCls =
                    expired ? styles.meterBad : sv.status === "expiring" ? styles.meterWarn : styles.meterOk;
                  return (
                    <div
                      key={sv.sequence.id}
                      className={`${styles.loginCard} ${expired ? styles.loginCardExpired : ""} ${
                        superseded ? styles.loginCardSuperseded : ""
                      }`}
                    >
                      <div className={styles.loginCardTop}>
                        <LoginStatusIcon status={sv.status} size={16} />
                        <span>{sv.summaryLine}</span>
                      </div>

                      {pct !== null || expired ? (
                        <div className={styles.loginMeterTrack} aria-hidden="true">
                          <div
                            className={`${styles.loginMeterFill} ${meterCls}`}
                            style={{ width: `${expired ? 100 : pct}%` }}
                          />
                        </div>
                      ) : null}

                      <div className={styles.loginCardFoot}>
                        <span className="mono">{sv.sequence.sessionVariable}</span>
                        <button
                          type="button"
                          className={`btn ${expired ? "danger solid" : ""}`}
                          style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                          disabled={busy}
                          onClick={() => ctrl.runLoginSequence(sv.sequence.id)}
                        >
                          <RefreshCw size={12} className={busy ? "spin" : undefined} aria-hidden="true" />
                          Rifai login
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ fontSize: 12.5, color: "var(--muted)" }}>
                Scegli le variabili d&apos;ambiente in alto per vedere i login.
              </p>
            )}
          </aside>
        </div>
      ) : null}

      {/* SUB-VIEW 2: Dedicated Master-Detail Call History */}
      {ctrl.collections.length > 0 && subView === "history" ? (
        <div className={styles.historyView}>
          <div className={styles.historyFilters}>
            <input
              type="text"
              className={styles.filterInput}
              placeholder="transaction id"
              aria-label="Filtra per transaction id"
              value={ctrl.historyFilter.transaction}
              onChange={(e) => ctrl.setHistoryFilter({ transaction: e.target.value })}
            />
            <input
              type="text"
              className={styles.filterInput}
              placeholder="percorso, es. /token"
              aria-label="Filtra per percorso"
              value={ctrl.historyFilter.path}
              onChange={(e) => ctrl.setHistoryFilter({ path: e.target.value })}
            />
            <input
              type="text"
              className={styles.filterInput}
              style={{ minWidth: 150 }}
              placeholder="stato: 200, 4xx, errore"
              aria-label="Filtra per stato"
              value={ctrl.historyFilter.status}
              onChange={(e) => ctrl.setHistoryFilter({ status: e.target.value })}
            />
            <span className={styles.grow} />
            <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
              {ctrl.filteredHistory.length} chiamate · restano 30 giorni
            </span>
          </div>

          <div className={styles.masterDetail}>
            <div className={styles.masterList} role="listbox" aria-label="Cronologia chiamate">
              {ctrl.filteredHistory.map((h) => {
                const selected = activeHistoryEntry?.id === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`${styles.masterItem} ${selected ? styles.masterItemSelected : ""}`}
                    onClick={() => setSelectedHistoryId(h.id)}
                  >
                    <div className={styles.masterTop}>
                      <span className="mono">{formatHhMmSs(h.at)}</span>
                      <HttpStatusBadge status={h.response?.status ?? null} />
                      <EnvBadge env={h.destination} />
                      <span className={styles.grow} />
                      <span>{h.postmanEnvironment}</span>
                    </div>
                    <div className={styles.masterUrl}>
                      <strong>{h.sent?.method ?? h.call.method}</strong> {h.sent?.url ?? h.call.url}
                    </div>
                    {h.transaction ? (
                      <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>
                        {h.transaction}
                      </div>
                    ) : null}
                  </button>
                );
              })}
              {ctrl.filteredHistory.length === 0 ? (
                <p style={{ padding: 18, color: "var(--muted)", fontSize: 13.5 }}>
                  Nessuna chiamata con questi filtri.
                </p>
              ) : null}
            </div>

            {activeHistoryEntry ? (
              <div className={styles.panelCard}>
                <div className={styles.callTitleRow}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>
                    {activeHistoryEntry.collection.name} › {activeHistoryEntry.item.name}
                  </span>
                  <span className={styles.grow} />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      ctrl.reopenFromHistory(activeHistoryEntry.id);
                      setSubView("editor");
                    }}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Riapri nell&apos;editor
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => ctrl.saveFromHistory(activeHistoryEntry.id)}
                  >
                    <Save size={14} aria-hidden="true" />
                    Salva nella collection
                  </button>
                </div>
                <ResponseInspector
                  entry={activeHistoryEntry}
                  revealed={ctrl.resultRevealed}
                  onToggleReveal={ctrl.toggleResultReveal}
                  onOpenTransaction={onOpenTransaction}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* SUB-VIEW 3: Current Values */}
      {ctrl.collections.length > 0 && subView === "vars" ? (
        <div className={styles.panelCard}>
          <CurrentValuesPanel ctrl={ctrl} />
        </div>
      ) : null}

      {/* SUB-VIEW 4: Login Sequences Configuration */}
      {ctrl.collections.length > 0 && subView === "sequences" ? (
        <div className={styles.panelCard}>
          <LoginSequencesPanel ctrl={ctrl} />
        </div>
      ) : null}

      <ExpiredLoginDialog ctrl={ctrl} />
    </section>
  );
}
