import {
  ArrowLeft,
  History,
  KeyRound,
  Maximize2,
  PanelRight,
  Save,
  Send,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import {
  CallRequestTabs,
  CollectionTree,
  CompactCurrentValuesPane,
  CompactHistoryPane,
  CurrentValuesPanel,
  EmptyCollectionsState,
  EnvBadge,
  ExpiredLoginDialog,
  FeedbackBanner,
  FullHistoryView,
  LoginDropdownSelector,
  LoginSequencesPanel,
  LoginStatusIcon,
  METHODS,
  ResponseInspector,
} from "./shared";
import type { HttpMethod } from "./types";
import type { CallsPrototypeController } from "./useCallsPrototype";
import styles from "./VariantD.module.css";

type UtilitySection = "history" | "vars" | "sequences";

const PANE_MIN = 310;
const PANE_MAX = 600;
const PANE_DEFAULT = 370;

const SECTION_META: Record<UtilitySection, { label: string }> = {
  history: { label: "Cronologia" },
  vars: { label: "Valori correnti" },
  sequences: { label: "Sequenze di login" },
};

export function VariantD({
  ctrl,
  onOpenTransaction,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
}) {
  const ask = useConfirmDialog();
  // Null = collapsed to 48px icon rail; starts expanded on wide screens (>= 1320px).
  const [docked, setDocked] = useState<UtilitySection | null>(() =>
    typeof window !== "undefined" && window.innerWidth >= 1320 ? "history" : null,
  );
  // When set, that section expands to full page (like Variant C), with quick return to Editor or Dock.
  const [fullPage, setFullPage] = useState<UtilitySection | null>(null);
  const [paneWidth, setPaneWidth] = useState(PANE_DEFAULT);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const fromRight = window.innerWidth - ev.clientX - 72;
      setPaneWidth(Math.max(PANE_MIN, Math.min(PANE_MAX, Math.round(fromRight))));
    };
    const onUp = () => {
      setDragging(false);
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging]);

  const startResize = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  const onResizeKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      setPaneWidth((w) => Math.min(PANE_MAX, w + 24));
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      setPaneWidth((w) => Math.max(PANE_MIN, w - 24));
    }
  };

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

  const toggleRailSection = (target: UtilitySection) => {
    setDocked((prev) => (prev === target ? null : target));
  };

  const expiredCount = ctrl.sessionViews.filter((s) => s.status === "expired").length;

  return (
    <section className={styles.root} aria-label="Chiamate — Variante D">
      {/* Top Bar: Title + Env + Login Dropdown (B) + Import */}
      <div className={styles.topBar}>
        <h1 className={styles.title}>Chiamate</h1>

        <div className={styles.envControl}>
          <label htmlFor="vd-env" className={styles.envLabel}>
            Variabili d&apos;ambiente
          </label>
          <select
            id="vd-env"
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

        <LoginDropdownSelector
          ctrl={ctrl}
          onOpenSequences={() => {
            setFullPage(null);
            setDocked("sequences");
          }}
        />

        <span className={styles.grow} />

        <button type="button" className="btn" onClick={ctrl.importMockFile}>
          <Upload size={15} aria-hidden="true" />
          Importa…
        </button>
      </div>

      <FeedbackBanner banner={ctrl.banner} onClose={ctrl.clearBanner} />

      {ctrl.collections.length === 0 ? (
        <EmptyCollectionsState onImport={ctrl.importMockFile} />
      ) : fullPage !== null ? (
        /* FULL-PAGE MODE (like Variant C) with quick return to Editor or Dock-on-right */
        <>
          <div className={styles.fullPageHeader}>
            <button type="button" className="btn" onClick={() => setFullPage(null)}>
              <ArrowLeft size={15} aria-hidden="true" />
              Torna all&apos;Editor
            </button>

            <div className={styles.fullPageSwitch} role="tablist" aria-label="Sezioni a tutta pagina">
              <button
                type="button"
                role="tab"
                aria-selected={fullPage === "history"}
                className={`${styles.switchBtn} ${fullPage === "history" ? styles.switchBtnActive : ""}`}
                onClick={() => setFullPage("history")}
              >
                <History size={14} aria-hidden="true" />
                Cronologia ({ctrl.history.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fullPage === "vars"}
                className={`${styles.switchBtn} ${fullPage === "vars" ? styles.switchBtnActive : ""}`}
                onClick={() => setFullPage("vars")}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                Valori correnti
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fullPage === "sequences"}
                className={`${styles.switchBtn} ${fullPage === "sequences" ? styles.switchBtnActive : ""}`}
                onClick={() => setFullPage("sequences")}
              >
                <KeyRound size={14} aria-hidden="true" />
                Sequenze di login
              </button>
            </div>

            <span className={styles.grow} />

            <button
              type="button"
              className="btn quiet"
              onClick={() => {
                setDocked(fullPage);
                setFullPage(null);
              }}
            >
              <PanelRight size={15} aria-hidden="true" />
              Riduci nel pannello a destra
            </button>
          </div>

          {fullPage === "history" ? (
            <FullHistoryView
              ctrl={ctrl}
              onOpenTransaction={onOpenTransaction}
              onReopenedToEditor={() => setFullPage(null)}
            />
          ) : null}

          {fullPage === "vars" ? (
            <div className={styles.card}>
              <CurrentValuesPanel ctrl={ctrl} />
            </div>
          ) : null}

          {fullPage === "sequences" ? (
            <div className={styles.card}>
              <LoginSequencesPanel ctrl={ctrl} />
            </div>
          ) : null}
        </>
      ) : (
        /* WORKBENCH MODE: Collection-only left | Stacked Editor+Response center | Postman Right Dock */
        <div className={styles.workbench}>
          <aside className={styles.collectionRail} aria-label="Collection Postman">
            <span className={styles.railHeading}>Collection</span>
            <CollectionTree
              collections={ctrl.collections}
              selectedCollectionId={ctrl.selectedRef?.collectionId ?? null}
              selectedPath={ctrl.selectedRef?.path ?? null}
              dirty={ctrl.dirty}
              onSelect={(c, p) => void handleSelectCall(c, p)}
            />
          </aside>

          <div className={styles.centerCol}>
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
          </div>

          {/* Right Postman-style collapsible + resizable utility panel + icon rail */}
          <aside className={styles.rightDock} aria-label="Pannello strumenti Chiamate">
            {docked !== null ? (
              <>
                <div
                  className={`${styles.resizeHandle} ${dragging ? styles.resizeHandleActive : ""}`}
                  role="separator"
                  tabIndex={0}
                  aria-orientation="vertical"
                  aria-label="Larghezza pannello strumenti (trascina o ← →)"
                  aria-valuemin={PANE_MIN}
                  aria-valuemax={PANE_MAX}
                  aria-valuenow={paneWidth}
                  onPointerDown={startResize}
                  onDoubleClick={() => setPaneWidth(PANE_DEFAULT)}
                  onKeyDown={onResizeKey}
                />
                <div className={styles.utilityPane} style={{ width: paneWidth }}>
                  <div className={styles.utilityHead}>
                    <span className={styles.utilityTitle}>{SECTION_META[docked].label}</span>
                    <button
                      type="button"
                      className="btn icon"
                      title="Apri a tutta pagina"
                      aria-label={`Apri ${SECTION_META[docked].label} a tutta pagina`}
                      onClick={() => setFullPage(docked)}
                    >
                      <Maximize2 size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn icon"
                      title="Comprimi pannello"
                      aria-label="Comprimi pannello"
                      onClick={() => setDocked(null)}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className={styles.utilityBody}>
                    {docked === "history" ? (
                      <CompactHistoryPane ctrl={ctrl} onOpenTransaction={onOpenTransaction} />
                    ) : docked === "vars" ? (
                      <CompactCurrentValuesPane ctrl={ctrl} />
                    ) : (
                      <LoginSequencesPanel ctrl={ctrl} />
                    )}
                  </div>
                </div>
              </>
            ) : null}

            <div className={styles.iconRail} role="toolbar" aria-orientation="vertical" aria-label="Strumenti laterali">
              <button
                type="button"
                className={`${styles.railIconBtn} ${docked === "history" ? styles.railIconBtnActive : ""}`}
                aria-pressed={docked === "history"}
                aria-label="Cronologia"
                onClick={() => toggleRailSection("history")}
              >
                <History size={18} aria-hidden="true" />
                <span className={styles.railBadge}>{ctrl.history.length}</span>
                <span className={styles.railTip} aria-hidden="true">
                  Cronologia
                </span>
              </button>

              <button
                type="button"
                className={`${styles.railIconBtn} ${docked === "vars" ? styles.railIconBtnActive : ""}`}
                aria-pressed={docked === "vars"}
                aria-label="Valori correnti"
                onClick={() => toggleRailSection("vars")}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span className={styles.railTip} aria-hidden="true">
                  Valori correnti
                </span>
              </button>

              <button
                type="button"
                className={`${styles.railIconBtn} ${docked === "sequences" ? styles.railIconBtnActive : ""}`}
                aria-pressed={docked === "sequences"}
                aria-label="Sequenze di login"
                onClick={() => toggleRailSection("sequences")}
              >
                <KeyRound size={18} aria-hidden="true" />
                {expiredCount > 0 ? (
                  <span className={`${styles.railBadge} ${styles.railBadgeBad}`}>{expiredCount}</span>
                ) : null}
                <span className={styles.railTip} aria-hidden="true">
                  Sequenze di login
                </span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <ExpiredLoginDialog ctrl={ctrl} />
    </section>
  );
}
