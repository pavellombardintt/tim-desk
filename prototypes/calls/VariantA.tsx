import * as Dialog from "@radix-ui/react-dialog";
import {
  FolderOpen,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Upload,
  X,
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
import styles from "./VariantA.module.css";

export function VariantA({
  ctrl,
  onOpenTransaction,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
}) {
  const ask = useConfirmDialog();
  const [railMode, setRailMode] = useState<"collections" | "history">("collections");
  const [drawer, setDrawer] = useState<"vars" | "sequences" | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<number | null>(null);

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
    setSelectedHistoryId(null);
    ctrl.selectCall(colId, path);
  };

  const inspectedHistoryEntry =
    railMode === "history" && selectedHistoryId !== null
      ? ctrl.history.find((h) => h.id === selectedHistoryId) ?? null
      : null;

  return (
    <section className={styles.root} aria-label="Chiamate — Variante A">
      {/* Top Context Bar */}
      <div className={styles.topBar}>
        <h1 className={styles.title}>Chiamate</h1>

        <div className={styles.envControl}>
          <label htmlFor="va-env" className={styles.envLabel}>
            Variabili d&apos;ambiente
          </label>
          <select
            id="va-env"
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

        <span className={styles.grow} />

        <button type="button" className="btn" onClick={() => setDrawer("vars")}>
          <SlidersHorizontal size={15} aria-hidden="true" />
          Valori correnti
        </button>
        <button type="button" className="btn" onClick={() => setDrawer("sequences")}>
          <KeyRound size={15} aria-hidden="true" />
          Sequenze di login
        </button>
        <button type="button" className="btn" onClick={ctrl.importMockFile}>
          <Upload size={15} aria-hidden="true" />
          Importa…
        </button>
      </div>

      <FeedbackBanner banner={ctrl.banner} onClose={ctrl.clearBanner} />

      {/* Always-visible Login Strip for active Postman environment */}
      {ctrl.collections.length > 0 && ctrl.selectedEnvName ? (
        <div className={styles.loginStrip} role="region" aria-label="Login dell'ambiente scelto">
          <span className={styles.loginStripLabel}>
            <KeyRound size={14} aria-hidden="true" />
            Login
          </span>
          {ctrl.sessionViews.map((sv) => {
            const busy = ctrl.runningLoginId === sv.sequence.id;
            const isExpired = sv.status === "expired";
            const isSuperseded = sv.status === "superseded";
            return (
              <div
                key={sv.sequence.id}
                className={`${styles.loginChip} ${isExpired ? styles.loginChipExpired : ""} ${
                  isSuperseded ? styles.loginChipSuperseded : ""
                }`}
              >
                <LoginStatusIcon status={sv.status} size={15} />
                <span className={styles.loginChipText}>{sv.summaryLine}</span>
                <button
                  type="button"
                  className={styles.loginRefresh}
                  disabled={busy}
                  onClick={() => ctrl.runLoginSequence(sv.sequence.id)}
                >
                  <RefreshCw size={12} className={busy ? "spin" : undefined} aria-hidden="true" />
                  Rifai login
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {ctrl.collections.length === 0 ? (
        <EmptyCollectionsState onImport={ctrl.importMockFile} />
      ) : (
        <div className={styles.workbench}>
          {/* Left Rail: Collections | Cronologia */}
          <aside className={styles.rail} aria-label="Collection e cronologia">
            <div className={styles.railSeg} role="tablist" aria-label="Sorgente elenco">
              <button
                type="button"
                role="tab"
                aria-selected={railMode === "collections"}
                className={`${styles.railTab} ${railMode === "collections" ? styles.railTabActive : ""}`}
                onClick={() => setRailMode("collections")}
              >
                <FolderOpen size={14} aria-hidden="true" />
                Collection
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={railMode === "history"}
                className={`${styles.railTab} ${railMode === "history" ? styles.railTabActive : ""}`}
                onClick={() => setRailMode("history")}
              >
                <History size={14} aria-hidden="true" />
                Cronologia
              </button>
            </div>

            {railMode === "collections" ? (
              <CollectionTree
                collections={ctrl.collections}
                selectedCollectionId={ctrl.selectedRef?.collectionId ?? null}
                selectedPath={ctrl.selectedRef?.path ?? null}
                dirty={ctrl.dirty}
                onSelect={(c, p) => void handleSelectCall(c, p)}
              />
            ) : (
              <>
                <div className={styles.histFilters}>
                  <input
                    type="text"
                    className={styles.histInput}
                    placeholder="Filtra per transaction id…"
                    aria-label="Filtra cronologia per transaction id"
                    value={ctrl.historyFilter.transaction}
                    onChange={(e) => ctrl.setHistoryFilter({ transaction: e.target.value })}
                  />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 84px", gap: 6 }}>
                    <input
                      type="text"
                      className={styles.histInput}
                      placeholder="percorso, es. /token"
                      aria-label="Filtra cronologia per percorso"
                      value={ctrl.historyFilter.path}
                      onChange={(e) => ctrl.setHistoryFilter({ path: e.target.value })}
                    />
                    <input
                      type="text"
                      className={styles.histInput}
                      placeholder="200, 4xx"
                      aria-label="Filtra cronologia per stato HTTP"
                      value={ctrl.historyFilter.status}
                      onChange={(e) => ctrl.setHistoryFilter({ status: e.target.value })}
                    />
                  </div>
                  <span className={styles.histNote}>
                    {ctrl.filteredHistory.length} chiamate · restano 30 giorni
                  </span>
                </div>

                <div className={styles.histList}>
                  {ctrl.filteredHistory.map((h) => {
                    const sel = selectedHistoryId === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        className={`${styles.histRow} ${sel ? styles.histRowSelected : ""}`}
                        onClick={() => setSelectedHistoryId(h.id)}
                      >
                        <div className={styles.histRowTop}>
                          <HttpStatusBadge status={h.response?.status ?? null} />
                          <span>{formatHhMmSs(h.at)}</span>
                          <span className={styles.grow} />
                          <span>{h.postmanEnvironment}</span>
                        </div>
                        <div className={styles.histRowUrl}>
                          <strong>{h.sent?.method ?? h.call.method}</strong> {h.item.name}
                        </div>
                        {h.transaction ? (
                          <div className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                            {h.transaction}
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                  {ctrl.filteredHistory.length === 0 ? (
                    <p className={styles.histNote} style={{ padding: 8 }}>
                      Nessuna chiamata con questi filtri.
                    </p>
                  ) : null}
                </div>
              </>
            )}
          </aside>

          {/* Main Workspace */}
          <div className={styles.workspace}>
            {inspectedHistoryEntry ? (
              <div className={styles.card}>
                <div className={styles.callHeader}>
                  <span className={styles.callTitle}>
                    Cronologia · {inspectedHistoryEntry.collection.name} › {inspectedHistoryEntry.item.name}
                  </span>
                  <span className={styles.grow} />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      ctrl.reopenFromHistory(inspectedHistoryEntry.id);
                      setSelectedHistoryId(null);
                      setRailMode("collections");
                    }}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Riapri nell&apos;editor
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => ctrl.saveFromHistory(inspectedHistoryEntry.id)}
                  >
                    <Save size={14} aria-hidden="true" />
                    Salva nella collection
                  </button>
                  <button
                    type="button"
                    className="btn quiet"
                    onClick={() => setSelectedHistoryId(null)}
                  >
                    Torna all&apos;editor
                  </button>
                </div>
                <ResponseInspector
                  entry={inspectedHistoryEntry}
                  revealed={ctrl.resultRevealed}
                  onToggleReveal={ctrl.toggleResultReveal}
                  onOpenTransaction={onOpenTransaction}
                />
              </div>
            ) : (
              <>
                {/* Request Editor Card */}
                <div className={styles.card}>
                  {ctrl.draftCall && ctrl.selectedRef ? (
                    <>
                      <div className={styles.callHeader}>
                        <h2 className={styles.callTitle}>{ctrl.selectedRef.name}</h2>
                        {ctrl.dirty ? <span className={styles.dirtyBadge}>modificata</span> : null}
                        <span className={styles.grow} />
                        {ctrl.activeCallSession ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5 }}>
                            <LoginStatusIcon status={ctrl.activeCallSession.status} size={14} />
                            <span>{ctrl.activeCallSession.summaryLine}</span>
                          </span>
                        ) : null}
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

                        <button
                          type="button"
                          className="btn"
                          title="Scrive la chiamata nel suo file della collection"
                          onClick={ctrl.saveDraft}
                        >
                          <Save size={15} aria-hidden="true" />
                          Salva
                        </button>
                      </div>

                      {ctrl.destination ? (
                        <div className={styles.destRow}>
                          <EnvBadge env={ctrl.destination.destination} />
                          <code className={styles.destUrl}>{ctrl.destination.url}</code>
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

                {/* Response Card */}
                {ctrl.activeResult ? (
                  <div className={styles.card}>
                    <ResponseInspector
                      entry={ctrl.activeResult}
                      revealed={ctrl.resultRevealed}
                      onToggleReveal={ctrl.toggleResultReveal}
                      onOpenTransaction={onOpenTransaction}
                    />
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}

      {/* Slide-over drawer for Current Values or Login Sequences */}
      <Dialog.Root open={drawer !== null} onOpenChange={(open) => !open && setDrawer(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.drawerOverlay} />
          <Dialog.Content className={styles.drawerSheet}>
            <div className={styles.drawerHead}>
              <Dialog.Title className={styles.drawerTitle}>
                {drawer === "vars" ? "Valori correnti" : "Sequenze di login"}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="btn icon" aria-label="Chiudi pannello">
                  <X size={18} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <div className={styles.drawerBody}>
              {drawer === "vars" ? <CurrentValuesPanel ctrl={ctrl} /> : <LoginSequencesPanel ctrl={ctrl} />}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ExpiredLoginDialog ctrl={ctrl} />
    </section>
  );
}
