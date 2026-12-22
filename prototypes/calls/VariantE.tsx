import * as Dialog from "@radix-ui/react-dialog";
import {
  ChevronLeft,
  ChevronRight,
  FileCode2,
  History,
  KeyRound,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Save,
  Send,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";

import {
  buildVarLookup,
  CallRequestTabs,
  CallUrlBar,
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
  MethodBadge,
  PostmanEnvDropdown,
  ResponseInspector,
} from "./shared";
import type { OpenCallTab } from "./types";
import { formatHhMmSs, type CallsPrototypeController } from "./useCallsPrototype";
import styles from "./VariantE.module.css";

type SubView = "editor" | "history" | "vars" | "sequences";
type DockTab = "history" | "vars";

const TREE_MIN = 200;
const TREE_MAX = 560;
const PANE_MIN = 310;
const PANE_MAX = 760;

function defaultTreeWidth(): number {
  if (typeof window === "undefined") return 290;
  if (window.innerWidth >= 2200) return 360;
  if (window.innerWidth >= 1600) return 290;
  return 252;
}

function defaultPaneWidth(): number {
  if (typeof window === "undefined") return 390;
  if (window.innerWidth >= 2200) return 480;
  if (window.innerWidth >= 1600) return 390;
  return 350;
}

export function VariantE({
  ctrl,
  onOpenTransaction,
}: {
  ctrl: CallsPrototypeController;
  onOpenTransaction?: (txId: string) => void;
}) {
  const [subView, setSubView] = useState<SubView>("editor");
  const [panelOpen, setPanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1320 : true,
  );
  const [dockTab, setDockTab] = useState<DockTab>("vars");
  const [treeWidth, setTreeWidth] = useState(defaultTreeWidth);
  const [draggingTree, setDraggingTree] = useState(false);
  const treeRef = useRef<HTMLElement | null>(null);

  const [paneWidth, setPaneWidth] = useState(defaultPaneWidth);
  const [dragging, setDragging] = useState(false);

  // Open tabs bar scroll state (wheel scroll + non-shifting left/right arrows)
  const tabsBarRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [closingDirtyTab, setClosingDirtyTab] = useState<OpenCallTab | null>(null);

  const updateTabsScroll = useCallback(() => {
    const el = tabsBarRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    setHasOverflow(overflow);
    setCanScrollLeft(overflow && el.scrollLeft > 2);
    setCanScrollRight(overflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateTabsScroll();
    const el = tabsBarRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateTabsScroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ctrl.openTabs.length, panelOpen, treeWidth, paneWidth, updateTabsScroll]);

  // Keep newly active tab scrolled smoothly into view.
  useEffect(() => {
    const el = tabsBarRef.current;
    if (!el || !ctrl.activeTabId) return;
    const activeEl = el.querySelector<HTMLElement>('[aria-selected="true"]');
    activeEl?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  }, [ctrl.activeTabId, ctrl.openTabs.length]);

  // Native non-passive wheel listener with rAF eased interpolation: silky-smooth horizontal scroll, zero page scroll.
  useEffect(() => {
    const el = tabsBarRef.current;
    if (!el) return;
    let rafId = 0;
    let target = el.scrollLeft;

    const animate = () => {
      const diff = target - el.scrollLeft;
      if (Math.abs(diff) < 0.75) {
        el.scrollLeft = target;
        rafId = 0;
        return;
      }
      el.scrollLeft += diff * 0.24;
      rafId = window.requestAnimationFrame(animate);
    };

    const onWheel = (ev: globalThis.WheelEvent) => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 1) return;
      const delta = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
      if (delta === 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (rafId === 0) target = el.scrollLeft;
      target = Math.max(0, Math.min(max, target + delta));
      if (rafId === 0) rafId = window.requestAnimationFrame(animate);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [ctrl.openTabs.length, subView]);

  const scrollTabsBy = (delta: number) => {
    tabsBarRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const varLookup = useMemo(
    () =>
      buildVarLookup(ctrl.selectedEnv, ctrl.draftCall, ctrl.varsRevealed, {
        onSaveEnvVar: ctrl.setVarCurrent,
        onSavePathVar: (key, value) =>
          ctrl.updateCall((prev) => ({
            ...prev,
            path_variables: prev.path_variables.map((pv) => (pv.key === key ? { ...pv, value } : pv)),
          })),
      }),
    [ctrl.selectedEnv, ctrl.draftCall, ctrl.varsRevealed, ctrl.setVarCurrent, ctrl.updateCall],
  );

  useEffect(() => {
    if (!draggingTree) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const left = treeRef.current?.getBoundingClientRect().left ?? 0;
      const next = Math.round(ev.clientX - left);
      setTreeWidth(Math.max(TREE_MIN, Math.min(TREE_MAX, next)));
    };
    const onUp = () => {
      setDraggingTree(false);
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingTree]);

  const startTreeResize = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDraggingTree(true);
    document.body.style.userSelect = "none";
  };

  const onTreeResizeKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      setTreeWidth((w) => Math.min(TREE_MAX, w + 24));
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      setTreeWidth((w) => Math.max(TREE_MIN, w - 24));
    }
  };

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const fromRight = window.innerWidth - ev.clientX - 28;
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

  const handleSelectCall = (colId: string, path: string) => {
    ctrl.openCallInTab(colId, path);
  };

  const handleCloseTab = (tab: OpenCallTab) => {
    if (ctrl.isTabDirty(tab)) {
      setClosingDirtyTab(tab);
      return;
    }
    ctrl.closeTab(tab.id);
  };

  const [headerSlotEl, setHeaderSlotEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeaderSlotEl(document.getElementById("desk-header-slot"));
  }, []);

  const expiredCount = ctrl.sessionViews.filter((s) => s.status === "expired").length;

  const headerControls = (
    <>
      <h1 className={styles.title}>Chiamate</h1>

      <PostmanEnvDropdown ctrl={ctrl} />

      <LoginDropdownSelector
        ctrl={ctrl}
        onOpenSequences={() => setSubView("sequences")}
      />

      <button type="button" className="btn" onClick={ctrl.importMockFile}>
        <Upload size={15} aria-hidden="true" />
        Importa…
      </button>
    </>
  );

  return (
    <section className={styles.root} aria-label="Chiamate — Variante E">
      {/* Mount title + Env + Login + Import directly into the sticky top bar to eliminate wasted vertical space */}
      {headerSlotEl ? createPortal(headerControls, headerSlotEl) : <div className={styles.header}>{headerControls}</div>}

      {/* Top Underlined Tabs (from C) + Right Panel Toggle when in Editor */}
      <div className={styles.navRow}>
        <div className={styles.navTabs} role="tablist" aria-label="Sezioni di Chiamate">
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

        <span className={styles.grow} />

        {subView === "editor" && ctrl.collections.length > 0 ? (
          <button
            type="button"
            className="btn quiet"
            style={{ marginBottom: 4, height: 32, padding: "0 12px", fontSize: 12.5 }}
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((v) => !v)}
          >
            {panelOpen ? (
              <PanelRightClose size={15} aria-hidden="true" />
            ) : (
              <PanelRightOpen size={15} aria-hidden="true" />
            )}
            {panelOpen ? "Nascondi pannello" : "Pannello laterale"}
          </button>
        ) : null}
      </div>

      <FeedbackBanner banner={ctrl.banner} onClose={ctrl.clearBanner} />

      {ctrl.collections.length === 0 ? (
        <EmptyCollectionsState onImport={ctrl.importMockFile} />
      ) : null}

      {/* SUB-VIEW 1: Editor + Resizable Left Collection + Optional Resizable Right Panel */}
      {ctrl.collections.length > 0 && subView === "editor" ? (
        <div className={`${styles.editorGrid} ${panelOpen ? "" : styles.editorGridNoPanel}`}>
          <aside ref={treeRef} className={styles.treeWrapOuter} aria-label="Collection Postman">
            <div className={styles.treeAside} style={{ width: treeWidth }}>
              <span className={styles.railHeading}>Collection</span>
              <CollectionTree
                collections={ctrl.collections}
                selectedCollectionId={ctrl.selectedRef?.collectionId ?? null}
                selectedPath={ctrl.selectedRef?.path ?? null}
                dirty={ctrl.dirty}
                dirtyKeys={ctrl.dirtyCallKeys}
                onSelect={handleSelectCall}
              />
            </div>
            <div
              className={`${styles.resizeHandle} ${draggingTree ? styles.resizeHandleActive : ""}`}
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Larghezza elenco collection (trascina o ← →)"
              aria-valuemin={TREE_MIN}
              aria-valuemax={TREE_MAX}
              aria-valuenow={treeWidth}
              onPointerDown={startTreeResize}
              onDoubleClick={() => setTreeWidth(defaultTreeWidth())}
              onKeyDown={onTreeResizeKey}
            />
          </aside>

          <div className={styles.centerCol}>
            {ctrl.openTabs.length > 0 ? (
              <div className={styles.callTabsShell}>
                {hasOverflow ? (
                  <button
                    type="button"
                    className={styles.tabScrollBtn}
                    disabled={!canScrollLeft}
                    aria-label="Scorri schede a sinistra"
                    onClick={() => scrollTabsBy(-220)}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                ) : null}

                <div
                  ref={tabsBarRef}
                  className={styles.callTabsBar}
                  role="tablist"
                  aria-label="Chiamate aperte"
                  onScroll={updateTabsScroll}
                >
                  {ctrl.openTabs.map((tab) => {
                    const isActive = tab.id === ctrl.activeTabId;
                    const tabDirty = ctrl.isTabDirty(tab);
                    const tabTitle = tab.fromHistoryAt
                      ? `${tab.ref.name} (${formatHhMmSs(tab.fromHistoryAt)})`
                      : tab.ref.name;
                    return (
                      <div
                        key={tab.id}
                        role="tab"
                        tabIndex={0}
                        aria-selected={isActive}
                        className={`${styles.callTab} ${isActive ? styles.callTabActive : ""}`}
                        title={tabTitle}
                        onClick={() => ctrl.activateTab(tab.id)}
                        onMouseDown={(ev) => {
                          if (ev.button === 1) {
                            ev.preventDefault();
                          }
                        }}
                        onAuxClick={(ev) => {
                          if (ev.button === 1) {
                            ev.preventDefault();
                            handleCloseTab(tab);
                          }
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key === "Enter" || ev.key === " ") {
                            ev.preventDefault();
                            ctrl.activateTab(tab.id);
                          }
                        }}
                      >
                        <MethodBadge method={tab.draftCall.method} />
                        <span className={styles.callTabName}>{tabTitle}</span>
                        {tabDirty ? (
                          <span className={styles.callTabDirty} title="Modificata (non salvata)" aria-label="Modificata" />
                        ) : null}
                        <button
                          type="button"
                          className={styles.callTabClose}
                          aria-label={`Chiudi ${tabTitle}`}
                          title="Chiudi scheda (click medio)"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleCloseTab(tab);
                          }}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {hasOverflow ? (
                  <button
                    type="button"
                    className={styles.tabScrollBtn}
                    disabled={!canScrollRight}
                    aria-label="Scorri schede a destra"
                    onClick={() => scrollTabsBy(220)}
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}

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
                    <CallUrlBar
                      method={ctrl.draftCall.method}
                      url={ctrl.draftCall.url}
                      varLookup={varLookup}
                      onMethodChange={(m) => ctrl.updateCall((prev) => ({ ...prev, method: m }))}
                      onUrlChange={ctrl.updateUrl}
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
                    <div className={styles.destRow}>
                      <EnvBadge env={ctrl.destination.destination} />
                      <code className={styles.destUrl}>{ctrl.destination.url}</code>
                    </div>
                  ) : null}

                  <CallRequestTabs
                    call={ctrl.draftCall}
                    varLookup={varLookup}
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

          {panelOpen ? (
            <aside className={styles.sidePanelWrap} aria-label="Pannello laterale rapido">
              <div
                className={`${styles.resizeHandle} ${dragging ? styles.resizeHandleActive : ""}`}
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Larghezza pannello laterale (trascina o ← →)"
                aria-valuemin={PANE_MIN}
                aria-valuemax={PANE_MAX}
                aria-valuenow={paneWidth}
                onPointerDown={startResize}
                onDoubleClick={() => setPaneWidth(defaultPaneWidth())}
                onKeyDown={onResizeKey}
              />
              <div className={styles.sidePanelInner} style={{ width: paneWidth }}>
                <div className={styles.sidePanelHead}>
                  <div className={styles.segBar} role="tablist" aria-label="Vista pannello laterale">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dockTab === "vars"}
                      className={`${styles.segBtn} ${dockTab === "vars" ? styles.segBtnActive : ""}`}
                      onClick={() => setDockTab("vars")}
                    >
                      Valori
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dockTab === "history"}
                      className={`${styles.segBtn} ${dockTab === "history" ? styles.segBtnActive : ""}`}
                      onClick={() => setDockTab("history")}
                    >
                      Cronologia
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn icon"
                    title="Apri a tutta pagina"
                    aria-label="Apri questa sezione a tutta pagina"
                    onClick={() => setSubView(dockTab)}
                  >
                    <Maximize2 size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn icon"
                    title="Chiudi pannello"
                    aria-label="Chiudi pannello laterale"
                    onClick={() => setPanelOpen(false)}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <div className={styles.sidePanelBody}>
                  {dockTab === "history" ? (
                    <CompactHistoryPane ctrl={ctrl} onOpenTransaction={onOpenTransaction} />
                  ) : (
                    <CompactCurrentValuesPane
                      ctrl={ctrl}
                      onlyUsedInActiveCall
                      onOpenAll={() => setSubView("vars")}
                    />
                  )}
                </div>
              </div>
            </aside>
          ) : null}
        </div>
      ) : null}

      {/* FULL-PAGE SUB-VIEWS (matching Variant C) */}
      {ctrl.collections.length > 0 && subView === "history" ? (
        <FullHistoryView
          ctrl={ctrl}
          onOpenTransaction={onOpenTransaction}
          onReopenedToEditor={() => setSubView("editor")}
        />
      ) : null}

      {ctrl.collections.length > 0 && subView === "vars" ? (
        <div className={styles.card}>
          <CurrentValuesPanel ctrl={ctrl} />
        </div>
      ) : null}

      {ctrl.collections.length > 0 && subView === "sequences" ? (
        <div className={styles.card}>
          <LoginSequencesPanel ctrl={ctrl} />
        </div>
      ) : null}

      <ExpiredLoginDialog ctrl={ctrl} />

      {/* 3-way Save / Discard / Cancel dialog when closing a dirty tab */}
      <Dialog.Root
        open={closingDirtyTab !== null}
        onOpenChange={(open) => {
          if (!open) setClosingDirtyTab(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={styles.closeDialogOverlay}>
            <Dialog.Content className={styles.closeDialogContent}>
              <Dialog.Title className={styles.closeDialogTitle}>
                Salvare le modifiche a «{closingDirtyTab?.ref.name}»?
              </Dialog.Title>
              <Dialog.Description className={styles.closeDialogBody}>
                Questa scheda contiene modifiche non salvate nella collection. Puoi salvarle prima di chiudere oppure
                scartarle.
              </Dialog.Description>
              <div className={styles.closeDialogActions}>
                <button
                  type="button"
                  className="btn quiet"
                  onClick={() => setClosingDirtyTab(null)}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    if (closingDirtyTab) ctrl.closeTab(closingDirtyTab.id);
                    setClosingDirtyTab(null);
                  }}
                >
                  Scarta modifiche
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    if (closingDirtyTab) {
                      ctrl.saveTabById(closingDirtyTab.id);
                      ctrl.closeTab(closingDirtyTab.id);
                    }
                    setClosingDirtyTab(null);
                  }}
                >
                  <Save size={14} aria-hidden="true" />
                  Salva e chiudi
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
