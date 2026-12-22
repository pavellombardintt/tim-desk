import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ChevronDown,
  History,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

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
import styles from "./VariantB.module.css";

export function VariantB({
  ctrl,
  onOpenTransaction,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
}) {
  const ask = useConfirmDialog();
  const [treeOpen, setTreeOpen] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const [drawer, setDrawer] = useState<"history" | "vars" | "sequences" | null>(null);
  const [histDetailId, setHistDetailId] = useState<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Close login popover on outside click or Escape.
  useEffect(() => {
    if (!loginOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setLoginOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLoginOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [loginOpen]);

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
  const activeCount = ctrl.sessionViews.filter((s) => s.status === "valid" || s.status === "expiring" || s.status === "unknown").length;
  const selectedColName =
    ctrl.collections.find((c) => c.id === ctrl.selectedRef?.collectionId)?.name ?? "";
  const histDetail = histDetailId !== null ? ctrl.history.find((h) => h.id === histDetailId) ?? null : null;

  return (
    <section className={styles.root} aria-label="Chiamate — Variante B">
      {/* Dense IDE Top Toolbar */}
      <div className={styles.toolbar}>
        <button
          type="button"
          className="btn icon"
          aria-expanded={treeOpen}
          aria-label={treeOpen ? "Nascondi elenco collection" : "Mostra elenco collection"}
          title={treeOpen ? "Nascondi collection" : "Mostra collection"}
          onClick={() => setTreeOpen((v) => !v)}
        >
          {treeOpen ? <PanelLeftClose size={17} aria-hidden="true" /> : <PanelLeftOpen size={17} aria-hidden="true" />}
        </button>

        <h1 className={styles.title}>Chiamate</h1>

        <span className={styles.divider} aria-hidden="true" />

        <label htmlFor="vb-env" className="sr-only">
          Variabili d&apos;ambiente
        </label>
        <select
          id="vb-env"
          className={styles.envSelect}
          title="Variabili d'ambiente"
          value={ctrl.selectedEnvName}
          onChange={(e) => ctrl.selectEnv(e.target.value)}
        >
          <option value="">Variabili d&apos;ambiente: nessuna</option>
          {ctrl.postmanEnvs.map((e) => (
            <option key={e.name} value={e.name}>
              Variabili d&apos;ambiente: {e.name}
            </option>
          ))}
        </select>

        {ctrl.selectedEnv ? <EnvBadge env={ctrl.selectedEnv.targetEnvironment} /> : null}

        {/* Login Selector Popover (1 row per login session of chosen Postman environment) */}
        {ctrl.collections.length > 0 && ctrl.selectedEnvName ? (
          <div className={styles.loginPopoverWrap} ref={popoverRef}>
            <button
              type="button"
              className={`${styles.loginTrigger} ${expiredCount > 0 ? styles.loginTriggerAlert : ""}`}
              aria-expanded={loginOpen}
              onClick={() => setLoginOpen((v) => !v)}
            >
              {expiredCount > 0 ? (
                <AlertTriangle size={14} aria-hidden="true" />
              ) : (
                <KeyRound size={14} aria-hidden="true" />
              )}
              <span>
                Login: {activeCount} {activeCount === 1 ? "attivo" : "attivi"}
                {expiredCount > 0 ? ` · ${expiredCount} scadut${expiredCount === 1 ? "o" : "i"}` : ""}
              </span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>

            {loginOpen ? (
              <div className={styles.loginPopover} role="dialog" aria-label="Sessioni di login">
                <div className={styles.popoverHead}>
                  <span>Login · {ctrl.selectedEnvName}</span>
                  <button
                    type="button"
                    className="btn quiet"
                    style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                    onClick={() => {
                      setLoginOpen(false);
                      setDrawer("sequences");
                    }}
                  >
                    Configura sequenze…
                  </button>
                </div>

                {ctrl.sessionViews.map((sv) => {
                  const busy = ctrl.runningLoginId === sv.sequence.id;
                  const expired = sv.status === "expired";
                  const superseded = sv.status === "superseded";
                  return (
                    <div
                      key={sv.sequence.id}
                      className={`${styles.sessionRow} ${expired ? styles.sessionRowExpired : ""} ${
                        superseded ? styles.sessionRowSuperseded : ""
                      }`}
                    >
                      <LoginStatusIcon status={sv.status} size={16} />
                      <div className={styles.sessionRowInfo}>
                        <span className={styles.sessionRowLine}>{sv.summaryLine}</span>
                        <span className={styles.sessionRowSub}>
                          Variabile <code className="mono">{sv.sequence.sessionVariable}</code>
                          {sv.conflictsWith.length > 0
                            ? ` · esclude ${sv.conflictsWith.map((c) => c.name).join(", ")}`
                            : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`btn ${expired ? "danger solid" : ""}`}
                        style={{ height: 30, padding: "0 11px", fontSize: 12 }}
                        disabled={busy}
                        onClick={() => ctrl.runLoginSequence(sv.sequence.id)}
                      >
                        <RefreshCw size={12} className={busy ? "spin" : undefined} aria-hidden="true" />
                        Rifai login
                      </button>
                    </div>
                  );
                })}

                <div className={styles.popoverFoot}>
                  <span>Nessun rinnovo automatico. All&apos;invio con login scaduto il Desk chiede conferma.</span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <span className={styles.grow} />

        <button type="button" className="btn quiet" onClick={() => setDrawer("history")}>
          <History size={15} aria-hidden="true" />
          Cronologia
        </button>
        <button type="button" className="btn quiet" onClick={() => setDrawer("vars")}>
          <SlidersHorizontal size={15} aria-hidden="true" />
          Valori correnti
        </button>
        <button type="button" className="btn" onClick={ctrl.importMockFile}>
          <Upload size={15} aria-hidden="true" />
          Importa…
        </button>
      </div>

      <FeedbackBanner banner={ctrl.banner} onClose={ctrl.clearBanner} />

      {ctrl.collections.length === 0 ? (
        <EmptyCollectionsState onImport={ctrl.importMockFile} />
      ) : (
        <div className={`${styles.ideLayout} ${treeOpen ? "" : styles.ideLayoutTreeClosed}`}>
          {/* Collapsible Collection Tree */}
          {treeOpen ? (
            <aside className={styles.treeCard} aria-label="Collection Postman">
              <CollectionTree
                collections={ctrl.collections}
                selectedCollectionId={ctrl.selectedRef?.collectionId ?? null}
                selectedPath={ctrl.selectedRef?.path ?? null}
                dirty={ctrl.dirty}
                onSelect={(c, p) => void handleSelectCall(c, p)}
              />
            </aside>
          ) : null}

          {/* Main IDE Canvas */}
          <div className={styles.ideMain}>
            {ctrl.draftCall && ctrl.selectedRef ? (
              <>
                {/* Full-width Command Bar */}
                <div className={styles.cmdCard}>
                  <div className={styles.cmdTop}>
                    <span className={styles.crumb}>
                      {selectedColName} › <strong>{ctrl.selectedRef.name}</strong>
                    </span>
                    {ctrl.dirty ? <span className={styles.dirtyDotText}>modificata</span> : null}
                    <span className={styles.grow} />
                    {ctrl.activeCallSession ? (
                      <button
                        type="button"
                        className="btn quiet"
                        style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                        onClick={() => setLoginOpen(true)}
                      >
                        <LoginStatusIcon status={ctrl.activeCallSession.status} size={14} />
                        <span>{ctrl.activeCallSession.summaryLine}</span>
                      </button>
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
                    <div className={styles.destStrip}>
                      <EnvBadge env={ctrl.destination.destination} />
                      <code className="mono" style={{ wordBreak: "break-all" }}>
                        {ctrl.destination.url}
                      </code>
                    </div>
                  ) : null}
                </div>

                {/* Side-by-side Request | Response Split */}
                <div className={styles.splitPane}>
                  <div className={styles.paneCard}>
                    <div className={styles.paneTitleRow}>
                      <h2 className={styles.paneTitle}>Richiesta</h2>
                    </div>
                    <CallRequestTabs
                      call={ctrl.draftCall}
                      onUpdateCall={ctrl.updateCall}
                      onUpdateQuery={ctrl.updateQuery}
                      onFormatJson={ctrl.formatJsonBody}
                    />
                  </div>

                  <div className={styles.paneCard}>
                    <div className={styles.paneTitleRow}>
                      <h2 className={styles.paneTitle}>Risposta</h2>
                    </div>
                    {ctrl.activeResult ? (
                      <ResponseInspector
                        entry={ctrl.activeResult}
                        revealed={ctrl.resultRevealed}
                        onToggleReveal={ctrl.toggleResultReveal}
                        onOpenTransaction={onOpenTransaction}
                      />
                    ) : (
                      <p style={{ color: "var(--muted)", fontSize: 13.5 }}>
                        Premi <strong>Invia</strong> per vedere qui la risposta accanto al corpo della richiesta.
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className={styles.paneCard}>
                <p style={{ color: "var(--muted)" }}>Scegli una chiamata da una collection.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-over Drawers */}
      <Dialog.Root open={drawer !== null} onOpenChange={(open) => !open && setDrawer(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.drawerOverlay} />
          <Dialog.Content className={styles.drawerSheet}>
            <div className={styles.drawerHead}>
              <Dialog.Title className={styles.drawerTitle}>
                {drawer === "history"
                  ? "Cronologia"
                  : drawer === "vars"
                    ? "Valori correnti"
                    : "Sequenze di login"}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="btn icon" aria-label="Chiudi pannello">
                  <X size={18} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            <div className={styles.drawerBody}>
              {drawer === "vars" ? <CurrentValuesPanel ctrl={ctrl} /> : null}
              {drawer === "sequences" ? <LoginSequencesPanel ctrl={ctrl} /> : null}
              {drawer === "history" ? (
                <>
                  <div className={styles.histFiltersBar}>
                    <input
                      type="text"
                      className={styles.histInput}
                      placeholder="transaction id"
                      aria-label="Filtra per transaction id"
                      value={ctrl.historyFilter.transaction}
                      onChange={(e) => ctrl.setHistoryFilter({ transaction: e.target.value })}
                    />
                    <input
                      type="text"
                      className={styles.histInput}
                      placeholder="percorso, es. /token"
                      aria-label="Filtra per percorso"
                      value={ctrl.historyFilter.path}
                      onChange={(e) => ctrl.setHistoryFilter({ path: e.target.value })}
                    />
                    <input
                      type="text"
                      className={styles.histInput}
                      placeholder="200, 4xx, errore"
                      aria-label="Filtra per stato"
                      value={ctrl.historyFilter.status}
                      onChange={(e) => ctrl.setHistoryFilter({ status: e.target.value })}
                    />
                    <span style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>
                      {ctrl.filteredHistory.length} · 30 giorni
                    </span>
                  </div>

                  <table className={styles.histTable}>
                    <thead>
                      <tr>
                        <th>Ora</th>
                        <th>Stato</th>
                        <th>Chiamata</th>
                        <th>Ambiente</th>
                        <th>Transaction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ctrl.filteredHistory.map((h) => (
                        <tr
                          key={h.id}
                          className={`${styles.histRowBtn} ${histDetailId === h.id ? styles.histRowSelected : ""}`}
                          onClick={() => setHistDetailId(histDetailId === h.id ? null : h.id)}
                        >
                          <td className="mono">{formatHhMmSs(h.at)}</td>
                          <td>
                            <HttpStatusBadge status={h.response?.status ?? null} />
                          </td>
                          <td>
                            <strong>{h.sent?.method ?? h.call.method}</strong> {h.item.name}
                          </td>
                          <td>
                            <EnvBadge env={h.destination} />
                          </td>
                          <td className="mono">{h.transaction ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {histDetail ? (
                    <div
                      style={{
                        padding: 14,
                        border: "1px solid var(--border-strong)",
                        borderRadius: "var(--radius)",
                        background: "var(--surface-2)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong>
                          {histDetail.collection.name} › {histDetail.item.name}
                        </strong>
                        <span className={styles.grow} />
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            ctrl.reopenFromHistory(histDetail.id);
                            setDrawer(null);
                          }}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          Riapri nell&apos;editor
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => ctrl.saveFromHistory(histDetail.id)}
                        >
                          <Save size={14} aria-hidden="true" />
                          Salva nella collection
                        </button>
                      </div>
                      <ResponseInspector
                        entry={histDetail}
                        revealed={ctrl.resultRevealed}
                        onToggleReveal={ctrl.toggleResultReveal}
                        onOpenTransaction={onOpenTransaction}
                      />
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ExpiredLoginDialog ctrl={ctrl} />
    </section>
  );
}
