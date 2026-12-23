import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitBranch,
  History,
  Maximize2,
  MessageSquare,
  MoreHorizontal,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  Route,
  Search,
  Send,
  Square,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";

import { useConfirmDialog } from "../../web/src/components/ConfirmDialog";
import { STARTER_PROMPTS_FREE, STARTER_PROMPTS_WITH_TX } from "./mockData";
import {
  CopilotConnectCard,
  EnvBadge,
  HandOverContent,
  HighlightedCode,
  MessageRichBody,
  ModelSelector,
  ToolIcon,
  UnifiedSectionTopBar,
  shortTxId,
} from "./shared";
import type { ChatMessage, SavedChat, VariantProps } from "./types";
import styles from "./VariantD.module.css";

const RAIL_MIN_W = 220;
const RAIL_DEFAULT_W = 268;
const RAIL_MAX_W = 420;

const CTX_MIN_W = 320;
const CTX_DEFAULT_W = 380;
const CTX_MAX_W = 620;

function InlineStepsPill({
  message,
  onInspectEvidence,
}: {
  message: ChatMessage;
  onInspectEvidence: (evidenceId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const steps = message.steps ?? [];
  if (steps.length === 0) return null;

  const toolNames = Array.from(
    new Set(
      steps.map((s) =>
        s.tool === "kibana"
          ? "Kibana"
          : s.tool === "gitlab"
            ? "GitLab"
            : s.tool === "kubernetes"
              ? "Kubernetes"
              : s.tool === "http"
                ? "HTTP"
                : "Pagina",
      ),
    ),
  ).join(", ");

  return (
    <>
      <button
        type="button"
        className={styles.stepsPill}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
        <span>
          {steps.length} {steps.length === 1 ? "controllo eseguito" : "controlli eseguiti"} · {toolNames}
        </span>
      </button>
      {open ? (
        <div className={styles.stepsPanel}>
          {steps.map((st) => {
            const clickable = Boolean(st.evidenceId);
            return (
              <button
                key={st.id}
                type="button"
                className={`${styles.stepLine} ${clickable ? styles.stepLineClickable : ""}`}
                disabled={!clickable}
                onClick={() => st.evidenceId && onInspectEvidence(st.evidenceId)}
                title={clickable ? "Apri dettaglio in Contesto e prove" : undefined}
              >
                <span
                  className={`${styles.stepIcon} ${
                    st.status === "warning" || st.status === "waiting_confirmation"
                      ? styles.stepIconWarn
                      : ""
                  }`}
                >
                  <ToolIcon tool={st.tool} size={14} />
                </span>
                <div>
                  <div className={styles.stepLabel}>{st.label}</div>
                  <div className={styles.stepDetail}>{st.detail}</div>
                </div>
                <span className={styles.stepRight}>
                  {st.durationMs ? <span>{st.durationMs} ms</span> : null}
                  {clickable ? <ArrowUpRight size={12} aria-hidden="true" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

export function VariantD(props: VariantProps) {
  const {
    surface,
    dockPosition,
    chats,
    activeChat,
    pageTransaction,
    models,
    activeModelId,
    defaultModelId,
    copilotConnected,
    isStreaming,
    pendingConfirmations,
    actions,
    onExpandSection,
    onOpenInPanel,
    onToggleDockPosition,
    onClosePanel,
    locale,
    onLocaleChange,
  } = props;

  const isSection = surface === "section";
  const isBottomDock = surface === "bottom";
  const askConfirm = useConfirmDialog();

  const [railOpen, setRailOpen] = useState(true);
  const [railW, setRailW] = useState(RAIL_DEFAULT_W);
  const [railDragging, setRailDragging] = useState(false);
  const [railDragStart, setRailDragStart] = useState<{ x: number; startW: number } | null>(null);
  const [weekOpen, setWeekOpen] = useState(true);
  const [archivedOpen, setArchivedOpen] = useState(true);
  const [contextOpen, setContextOpen] = useState(
    () => window.innerWidth >= 1360 && activeChat.evidence.length > 0,
  );
  const [ctxW, setCtxW] = useState(CTX_DEFAULT_W);
  const [ctxDragging, setCtxDragging] = useState(false);
  const [panelContextView, setPanelContextView] = useState(false);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(
    activeChat.evidence[0]?.id ?? null,
  );
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [handOverOpen, setHandOverOpen] = useState(false);
  const [chatMenu, setChatMenu] = useState<{ chat: SavedChat; x: number; y: number } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const chatMenuRef = useRef<HTMLDivElement | null>(null);

  // Close custom chat context menu on outside click, Escape, or window resize
  useEffect(() => {
    if (!chatMenu) return;
    const onPointerDown = (ev: globalThis.PointerEvent) => {
      if (chatMenuRef.current && chatMenuRef.current.contains(ev.target as Node)) return;
      setChatMenu(null);
    };
    const onKeyDown = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === "Escape") setChatMenu(null);
    };
    const onDismiss = () => setChatMenu(null);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onDismiss);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onDismiss);
    };
  }, [chatMenu]);

  const openChatContextMenu = (chat: SavedChat, clientX: number, clientY: number) => {
    const menuW = 196;
    const menuH = 132;
    const x = Math.min(clientX, Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(clientY, Math.max(8, window.innerHeight - menuH - 8));
    setChatMenu({ chat, x, y });
  };

  const handleChatContextMenu = (ev: MouseEvent<HTMLDivElement>, chat: SavedChat) => {
    ev.preventDefault();
    openChatContextMenu(chat, ev.clientX, ev.clientY);
  };

  const startRename = (chat: SavedChat) => {
    setChatMenu(null);
    setRenamingId(chat.id);
    setRenameDraft(chat.title);
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      actions.onRenameChat(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
  };

  // Sync default open state of Contesto e prove when switching chats/scenarios
  useEffect(() => {
    setExpandedEvidenceId(activeChat.evidence[0]?.id ?? null);
    setPanelContextView(false);
    if (activeChat.evidence.length === 0) {
      setContextOpen(false);
    } else if (window.innerWidth >= 1360) {
      setContextOpen(true);
    }
  }, [activeChat.id, activeChat.evidence.length]);

  // Drag-resize for left Chat salvate rail
  useEffect(() => {
    if (!railDragging || !railDragStart) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const next = railDragStart.startW + (ev.clientX - railDragStart.x);
      setRailW(Math.max(RAIL_MIN_W, Math.min(RAIL_MAX_W, Math.round(next))));
    };
    const onUp = () => {
      setRailDragging(false);
      setRailDragStart(null);
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [railDragging, railDragStart]);

  const startRailDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setRailDragging(true);
    setRailDragStart({ x: ev.clientX, startW: railW });
    document.body.style.userSelect = "none";
  };

  const onRailKeyResize = (ev: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: -16, ArrowRight: 16 } as Record<string, number>)[ev.key];
    if (!step) return;
    ev.preventDefault();
    setRailW((w) => Math.max(RAIL_MIN_W, Math.min(RAIL_MAX_W, w + step)));
  };

  // Drag-resize for right Contesto e prove pane
  useEffect(() => {
    if (!ctxDragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const maxW = Math.min(CTX_MAX_W, Math.max(CTX_MIN_W, window.innerWidth - 640));
      setCtxW(Math.max(CTX_MIN_W, Math.min(maxW, Math.round(window.innerWidth - ev.clientX))));
    };
    const onUp = () => {
      setCtxDragging(false);
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [ctxDragging]);

  const startCtxDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setCtxDragging(true);
    document.body.style.userSelect = "none";
  };

  const onCtxKeyResize = (ev: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: 20, ArrowRight: -20 } as Record<string, number>)[ev.key];
    if (!step) return;
    ev.preventDefault();
    const maxW = Math.min(CTX_MAX_W, Math.max(CTX_MIN_W, window.innerWidth - 640));
    setCtxW((w) => Math.max(CTX_MIN_W, Math.min(maxW, w + step)));
  };

  const handleConfirmDelete = async (chat: SavedChat) => {
    const ok = await askConfirm({
      title: "Eliminare definitivamente questa chat?",
      body: `La chat «${chat.title}» verrà rimossa subito e non potrà essere recuperata.`,
      confirmLabel: "Elimina",
      cancelLabel: "Annulla",
      danger: true,
    });
    if (ok) {
      actions.onDeleteChat(chat.id);
    }
  };

  const filteredChats = chats.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.transaction?.id.toLowerCase().includes(q) ?? false) ||
      (c.transaction?.bff?.toLowerCase().includes(q) ?? false)
    );
  });

  const activeChats = filteredChats.filter((c) => !c.archived);
  const todayChats = activeChats.filter((c) => c.group === "today");
  const weekChats = activeChats.filter((c) => c.group === "week");
  const archivedChats = filteredChats.filter((c) => Boolean(c.archived));

  const handleSend = () => {
    const text = draft.trim();
    if (!text || isStreaming || activeChat.archived) return;
    actions.onSendMessage(text);
    setDraft("");
  };

  const handleComposerKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      handleSend();
    }
  };

  const handleInspectEvidence = (evidenceId: string) => {
    setExpandedEvidenceId(evidenceId);
    if (isSection) {
      setContextOpen(true);
    } else {
      setPanelContextView(true);
    }
  };

  const starters = activeChat.transaction ? STARTER_PROMPTS_WITH_TX : STARTER_PROMPTS_FREE;
  const proveCount = activeChat.evidence.length;

  const renderContextPane = (docked: boolean) => (
    <aside
      className={`${styles.contextPane} ${docked ? styles.contextPaneDocked : ""}`}
      style={!docked ? ({ "--ctx-w": `${ctxW}px` } as CSSProperties) : undefined}
      aria-label="Contesto e prove"
    >
      {!docked ? (
        <div
          className={`${styles.ctxResize} ${ctxDragging ? styles.ctxResizeDragging : ""}`}
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Larghezza pannello Contesto e prove (trascina, doppio clic per ripristinare, o ← →)"
          aria-valuemin={CTX_MIN_W}
          aria-valuemax={CTX_MAX_W}
          aria-valuenow={ctxW}
          onPointerDown={startCtxDrag}
          onDoubleClick={() => setCtxW(CTX_DEFAULT_W)}
          onKeyDown={onCtxKeyResize}
        />
      ) : null}

      <div className={styles.contextPaneHead}>
        <span className={styles.contextPaneTitle}>
          <BookOpen size={14} aria-hidden="true" />
          Contesto e prove
        </span>
        {docked ? (
          <button
            type="button"
            className="btn quiet"
            onClick={() => setPanelContextView(false)}
          >
            <ArrowLeft size={13} aria-hidden="true" />
            Torna alla chat
          </button>
        ) : (
          <button
            type="button"
            className="btn icon"
            aria-label="Chiudi pannello Contesto e prove"
            onClick={() => setContextOpen(false)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 1. Transaction under review */}
      <section className={`${styles.nbCard} ${!docked ? styles.sectionContextCard : ""}`}>
        <div className={styles.nbCardHead}>
          <span className={styles.nbTitle}>
            <Route size={13} aria-hidden="true" />
            Transaction in esame
          </span>
          {activeChat.transaction ? <EnvBadge env={activeChat.transaction.environment} /> : null}
        </div>
        {activeChat.transaction ? (
          <>
            <div className={styles.nbTxId}>{activeChat.transaction.id}</div>
            <div className={styles.nbMetaStack}>
              <div className={styles.nbMetaRow}>
                {activeChat.transaction.bff ? (
                  <>
                    <span className="mono">{activeChat.transaction.bff}</span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                <span>{activeChat.transaction.recordCount} record</span>
              </div>
              <div className={styles.nbMetaRow}>
                <span>Versione deployata:</span>
                {activeChat.transaction.deployedVersion ? (
                  <span
                    className={`${styles.contextVersion} ${
                      activeChat.transaction.tagRewrittenWarning ? styles.contextVersionWarn : ""
                    }`}
                  >
                    {activeChat.transaction.tagRewrittenWarning ? (
                      <AlertTriangle size={11} aria-hidden="true" />
                    ) : (
                      <GitBranch size={11} aria-hidden="true" />
                    )}
                    {activeChat.transaction.deployedVersion}
                  </span>
                ) : (
                  <span style={{ fontStyle: "italic" }}>assente nei log</span>
                )}
              </div>
            </div>
            {activeChat.transaction.tagRewrittenWarning ? (
              <div className={styles.nbMetaRow} style={{ color: "var(--warn)", fontWeight: 600 }}>
                <AlertTriangle size={13} aria-hidden="true" />
                <span>{activeChat.transaction.tagRewrittenWarning}</span>
              </div>
            ) : null}
            <div className={styles.nbActionRow}>
              <button
                type="button"
                className={`btn ${styles.nbActionBtn}`}
                onClick={actions.onOpenTransactionSection}
              >
                Percorso
                <ArrowUpRight size={12} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn quiet ${styles.nbActionBtn}`}
                onClick={() =>
                  actions.onCopyText(activeChat.transaction!.id, "ID transaction copiato")
                }
              >
                <Copy size={12} aria-hidden="true" />
                Copia ID
              </button>
              <button
                type="button"
                className={`btn quiet ${styles.nbActionBtn} ${styles.nbActionEnd}`}
                onClick={actions.onDetachTransaction}
              >
                <Unlink size={12} aria-hidden="true" />
                Scollega
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.nbMetaRow}>Nessuna transaction collegata a questa chat.</div>
            {pageTransaction ? (
              <div className={styles.nbActionRow}>
                <button
                  type="button"
                  className={`btn ${styles.nbActionBtn}`}
                  onClick={actions.onAttachPageTransaction}
                >
                  Collega {shortTxId(pageTransaction.id)}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* 2. Collected evidence */}
      <section className={`${styles.nbCard} ${!docked ? styles.sectionContextCard : ""}`}>
        <div className={styles.nbCardHead}>
          <span className={styles.nbTitle}>
            <BookOpen size={13} aria-hidden="true" />
            Prove raccolte
          </span>
          <span className={styles.countPill}>{activeChat.evidence.length}</span>
        </div>

        {activeChat.evidence.length === 0 ? (
          <div className={styles.nbMetaRow}>
            Record Kibana, file GitLab alla versione deployata e pod Kubernetes controllati dalla
            chat compariranno qui.
          </div>
        ) : (
          activeChat.evidence.map((ev) => {
            const isOpen = expandedEvidenceId === ev.id;
            return (
              <div
                key={ev.id}
                className={`${styles.evidenceItem} ${isOpen ? styles.evidenceItemSelected : ""}`}
              >
                <button
                  type="button"
                  className={styles.evidenceBtn}
                  aria-expanded={isOpen}
                  onClick={() => setExpandedEvidenceId(isOpen ? null : ev.id)}
                >
                  <ToolIcon tool={ev.kind} size={14} />
                  <span className={styles.evidenceInfo}>
                    <span className={styles.evidenceTitle}>{ev.title}</span>
                    <span className={styles.evidenceSub}>
                      {ev.subtitle}
                      {ev.versionTag ? ` · ${ev.versionTag}` : ""}
                    </span>
                  </span>
                  {isOpen ? (
                    <ChevronDown size={14} aria-hidden="true" />
                  ) : (
                    <ChevronRight size={14} aria-hidden="true" />
                  )}
                </button>
                {isOpen ? (
                  <div className={styles.evidenceSnippetWrap}>
                    <div className={styles.evidenceSnippetBar}>
                      <span>
                        {ev.kind === "kibana"
                          ? "Kibana · JSON"
                          : ev.kind === "gitlab"
                            ? `GitLab${ev.versionTag ? ` · ${ev.versionTag}` : ""}`
                            : "Kubernetes"}
                      </span>
                      <button
                        type="button"
                        className={styles.evidenceCopyBtn}
                        onClick={() => {
                          let formatted = ev.snippet;
                          const trimmed = ev.snippet.trim();
                          if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                            try {
                              formatted = JSON.stringify(JSON.parse(trimmed), null, 2);
                            } catch {
                              formatted = ev.snippet;
                            }
                          }
                          actions.onCopyText(formatted, "Prova copiata negli appunti");
                        }}
                      >
                        <Copy size={11} aria-hidden="true" />
                        Copia
                      </button>
                    </div>
                    <HighlightedCode code={ev.snippet} compact />
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </section>
    </aside>
  );

  const renderComposerCard = (compactBottom = false) => {
    if (activeChat.archived) {
      return (
        <div className={styles.archivedBar} role="status">
          <div className={styles.archivedBarLeft}>
            <Archive size={16} aria-hidden="true" style={{ color: "var(--muted)", flexShrink: 0 }} />
            <div className={styles.archivedBarText}>
              <strong>Chat archiviata (sola lettura)</strong>
              <span className={styles.archivedBarSub}>
                Ripristinala per continuare a scrivere in questa conversazione.
              </span>
            </div>
          </div>
          <div className={styles.archivedBarActions}>
            <button
              type="button"
              className="btn primary"
              onClick={() => actions.onRestoreChat(activeChat.id)}
            >
              <ArchiveRestore size={14} aria-hidden="true" />
              Ripristina
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => void handleConfirmDelete(activeChat)}
            >
              <Trash2 size={14} aria-hidden="true" />
              Elimina
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={`${styles.composerCard} ${compactBottom ? styles.bottomComposerCard : ""}`}>
        <label className="sr-only" htmlFor={compactBottom ? "var-d-bottom-input" : "var-d-composer"}>
          Scrivi un messaggio alla chat
        </label>
        <textarea
          id={compactBottom ? "var-d-bottom-input" : "var-d-composer"}
          className={styles.composerInput}
          rows={compactBottom ? 3 : 2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleComposerKeyDown}
          placeholder={
            activeChat.transaction
              ? `Chiedi su ${shortTxId(activeChat.transaction.id)} (Invio per inviare)`
              : "Chiedi su log, pod o servizi TIM… (Invio per inviare)"
          }
        />
        <div className={styles.composerBar}>
          <div className={styles.composerLeft}>
            <ModelSelector
              models={models}
              activeModelId={activeModelId}
              defaultModelId={defaultModelId}
              onSelectModel={actions.onSelectModel}
              onSetDefaultModel={actions.onSetDefaultModel}
              compact={!isSection}
            />
            {activeChat.handOver && !compactBottom ? (
              <button
                type="button"
                className="btn"
                onClick={() => setHandOverOpen(true)}
              >
                <ExternalLink size={14} aria-hidden="true" />
                Continua in locale
              </button>
            ) : null}
          </div>
          <div className={styles.composerRight}>
            {isStreaming ? (
              <button type="button" className="btn danger" onClick={actions.onStopStreaming}>
                <Square size={13} aria-hidden="true" />
                Ferma
              </button>
            ) : (
              <button
                type="button"
                className="btn primary"
                disabled={!draft.trim()}
                onClick={handleSend}
              >
                <Send size={14} aria-hidden="true" />
                Invia
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const messageFeed = (
    <div className={styles.feed}>
      {activeChat.messages.length === 0 ? (
        <div className={styles.emptyState}>
          <h2 className={styles.emptyTitle}>
            {activeChat.transaction
              ? `Pronto ad analizzare ${shortTxId(activeChat.transaction.id)}`
              : "Cosa vuoi controllare sulla rete TIM?"}
          </h2>
          <p className={styles.emptySub}>
            Diagnosi in sola lettura su Kibana, servizi TIM, Kubernetes e codice GitLab alla versione
            deployata. Nessuna modifica senza conferma in Conferme.
          </p>
          <div
            className={`${styles.starterGrid} ${!isSection && dockPosition === "right" ? styles.starterGridNarrow : ""}`}
          >
            {starters.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className={styles.starterChip}
                onClick={() => actions.onSendMessage(prompt)}
              >
                <span>{prompt}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
          {!activeChat.pageTransactionMismatch ? (
            <button
              type="button"
              className={styles.linkBtn}
              onClick={actions.onSimulateTxChange}
            >
              Simula cambio transaction sulla pagina
            </button>
          ) : null}
        </div>
      ) : (
        <div className={styles.feedInner}>
          {activeChat.messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className={styles.userRow}>
                <div className={styles.userBubble}>
                  <span>{msg.text}</span>
                  <span className={styles.userTime}>{msg.time}</span>
                </div>
              </div>
            ) : (
              <article key={msg.id} className={styles.assistantRow}>
                <div className={styles.assistantMeta}>
                  <span className={styles.assistantName}>Chat del Desk</span>
                  <span>· {msg.time}</span>
                  <button
                    type="button"
                    className={styles.copyReplyBtn}
                    onClick={() =>
                      actions.onCopyText(
                        msg.summary ? `${msg.summary}\n\n${msg.text}` : msg.text,
                        "Risposta copiata",
                      )
                    }
                  >
                    <Copy size={11} aria-hidden="true" />
                    Copia
                  </button>
                </div>
                <InlineStepsPill message={msg} onInspectEvidence={handleInspectEvidence} />
                <MessageRichBody
                  message={msg}
                  onCopyText={actions.onCopyText}
                  onResolveVersionChoice={actions.onResolveVersionChoice}
                  onOpenConfirmations={actions.onOpenConfirmations}
                  onOpenTransactionSection={actions.onOpenTransactionSection}
                />
              </article>
            ),
          )}
        </div>
      )}
    </div>
  );

  const contextStrip = (
    <>
      <div className={`${styles.contextStrip} ${isSection ? styles.contextStripSection : ""}`}>
        {activeChat.transaction ? (
          <>
            <div className={styles.contextLeft}>
              <Route size={14} aria-hidden="true" />
              <span className={styles.contextLabel}>Transaction in esame:</span>
              <span className={styles.contextTxId}>{shortTxId(activeChat.transaction.id)}</span>
              <EnvBadge env={activeChat.transaction.environment} />
              {activeChat.transaction.deployedVersion ? (
                <span
                  className={`${styles.contextVersion} ${
                    activeChat.transaction.tagRewrittenWarning ? styles.contextVersionWarn : ""
                  }`}
                >
                  {activeChat.transaction.tagRewrittenWarning ? (
                    <AlertTriangle size={11} aria-hidden="true" />
                  ) : (
                    <GitBranch size={11} aria-hidden="true" />
                  )}
                  {activeChat.transaction.deployedVersion}
                </span>
              ) : null}
            </div>
            <div className={styles.contextActions}>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={actions.onOpenTransactionSection}
              >
                Percorso
                <ArrowUpRight size={12} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.linkBtn} ${styles.linkBtnMuted}`}
                onClick={actions.onDetachTransaction}
                title="Scollega la transaction da questa chat"
              >
                <Unlink size={12} aria-hidden="true" />
                Scollega
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.contextLeft}>
              <MessageSquare size={14} aria-hidden="true" />
              <span className={styles.contextLabel}>Chat libera · nessuna transaction collegata</span>
            </div>
            {pageTransaction ? (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={actions.onAttachPageTransaction}
              >
                Collega {shortTxId(pageTransaction.id)}
              </button>
            ) : null}
          </>
        )}
      </div>

      {activeChat.pageTransactionMismatch ? (
        <div className={`${styles.mismatchBanner} ${isSection ? styles.mismatchBannerSection : ""}`}>
          <span>
            La <strong>transaction in esame</strong> sulla pagina ora è{" "}
            <strong className="mono">{shortTxId(activeChat.pageTransactionMismatch.id)}</strong> (
            {activeChat.pageTransactionMismatch.environment === "produzione"
              ? "Produzione"
              : "Collaudo"}
            ).
          </span>
          <div className={styles.contextActions}>
            <button
              type="button"
              className="btn primary"
              onClick={() => actions.onNewChat(true)}
            >
              Nuova chat su questa
            </button>
            <button type="button" className="btn quiet" onClick={actions.onDismissMismatch}>
              Resta qui
            </button>
          </div>
        </div>
      ) : null}
    </>
  );

  const handOverDialog = activeChat.handOver ? (
    <Dialog.Root open={handOverOpen} onOpenChange={setHandOverOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay} />
        <Dialog.Content className={styles.dialogContent} aria-describedby={undefined}>
          <div className={styles.dialogHead}>
            <Dialog.Title className={styles.dialogTitle}>Continua in locale</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn icon" aria-label="Chiudi">
                <X size={16} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <div className={styles.dialogBody}>
            <HandOverContent
              report={activeChat.handOver}
              onLaunchVsCode={() => {
                actions.onLaunchHandOverVsCode();
                setHandOverOpen(false);
              }}
              onCopyCli={actions.onCopyHandOverCli}
              onCopyText={actions.onCopyText}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  ) : null;

  // 1. Full section (#/chat)
  if (isSection) {
    return (
      <div className={styles.sectionRoot}>
        <UnifiedSectionTopBar
          title="Chat"
          pendingCount={pendingConfirmations.length}
          onOpenConfirmations={actions.onOpenConfirmations}
          locale={locale}
          onLocaleChange={onLocaleChange}
          slot={
            <>
              <button
                type="button"
                className="btn quiet"
                aria-expanded={railOpen}
                onClick={() => setRailOpen((v) => !v)}
              >
                <PanelLeft size={15} aria-hidden="true" />
                <span>Chat salvate ({chats.length})</span>
              </button>
              <button type="button" className="btn quiet" onClick={onOpenInPanel}>
                <PanelRight size={15} aria-hidden="true" />
                <span>Apri nel pannello</span>
              </button>
              <span style={{ flex: 1 }} />
              {copilotConnected ? (
                <button
                  type="button"
                  className={`${styles.proveToggle} ${contextOpen ? styles.proveToggleActive : ""}`}
                  aria-expanded={contextOpen}
                  onClick={() => setContextOpen((v) => !v)}
                >
                  <BookOpen size={13} aria-hidden="true" />
                  <span>Contesto e prove</span>
                  <span className={styles.countPill}>{proveCount}</span>
                </button>
              ) : null}
            </>
          }
        />

        <div className={styles.sectionBody}>
          {railOpen ? (
            <aside
              className={styles.rail}
              style={{ "--rail-w": `${railW}px` } as CSSProperties}
              aria-label="Chat salvate"
            >
              <div
                className={`${styles.railResize} ${railDragging ? styles.railResizeDragging : ""}`}
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Larghezza pannello Chat salvate (trascina, doppio clic per ripristinare, o ← →)"
                aria-valuemin={RAIL_MIN_W}
                aria-valuemax={RAIL_MAX_W}
                aria-valuenow={railW}
                onPointerDown={startRailDrag}
                onDoubleClick={() => setRailW(RAIL_DEFAULT_W)}
                onKeyDown={onRailKeyResize}
              />
              <div className={styles.railHead}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => actions.onNewChat(Boolean(pageTransaction))}
                >
                  <Plus size={15} aria-hidden="true" />
                  Nuova chat
                </button>
                <div className={styles.railSearchWrap}>
                  <Search size={13} className={styles.railSearchIcon} aria-hidden="true" />
                  <input
                    type="search"
                    className={styles.railSearch}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtra per titolo o transaction…"
                    aria-label="Filtra chat salvate"
                  />
                </div>
              </div>

              <div className={styles.railList}>
                {(() => {
                  const renderRailRow = (c: SavedChat, variant: "today" | "week" | "archived") => {
                    const isRenaming = renamingId === c.id;
                    return (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        className={`${styles.railItem} ${variant === "archived" ? styles.railItemArchived : ""} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                        onClick={() => {
                          if (!isRenaming) actions.onSelectChat(c.id);
                        }}
                        onContextMenu={(ev) => handleChatContextMenu(ev, c)}
                        onKeyDown={(e) => {
                          if (!isRenaming && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            actions.onSelectChat(c.id);
                          }
                        }}
                      >
                        {isRenaming ? (
                          <input
                            type="text"
                            className={styles.railRenameInput}
                            value={renameDraft}
                            autoFocus
                            aria-label="Nuovo nome della chat"
                            onClick={(ev) => ev.stopPropagation()}
                            onChange={(ev) => setRenameDraft(ev.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(ev) => {
                              ev.stopPropagation();
                              if (ev.key === "Enter") {
                                ev.preventDefault();
                                commitRename();
                              } else if (ev.key === "Escape") {
                                ev.preventDefault();
                                setRenamingId(null);
                              }
                            }}
                          />
                        ) : (
                          <span className={styles.railItemTitle}>{c.title}</span>
                        )}
                        <span className={styles.railItemMeta}>
                          {variant === "today" ? (
                            c.transaction ? (
                              <>
                                <EnvBadge env={c.transaction.environment} />
                                <span className="mono">{shortTxId(c.transaction.id)}</span>
                              </>
                            ) : (
                              <span>Chat libera</span>
                            )
                          ) : variant === "week" ? (
                            <>
                              {c.transaction ? (
                                <EnvBadge env={c.transaction.environment} />
                              ) : (
                                <span>Libera</span>
                              )}
                              <span
                                className={
                                  c.expiresInDays <= 1 ? styles.railExpirySoon : undefined
                                }
                              >
                                {c.expiresInDays <= 1
                                  ? "Scade domani"
                                  : `Scade fra ${c.expiresInDays} gg`}
                              </span>
                            </>
                          ) : (
                            <>
                              {c.transaction ? (
                                <EnvBadge env={c.transaction.environment} />
                              ) : (
                                <span>Libera</span>
                              )}
                              <span>Archiviata</span>
                            </>
                          )}
                        </span>
                        {!isRenaming ? (
                          <div className={styles.railRowActions}>
                            <button
                              type="button"
                              className={styles.railActionBtn}
                              aria-label={`Azioni per ${c.title}`}
                              aria-haspopup="menu"
                              title="Azioni chat (o tasto destro)"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                const rect = ev.currentTarget.getBoundingClientRect();
                                openChatContextMenu(c, rect.left, rect.bottom + 4);
                              }}
                            >
                              <MoreHorizontal size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  };

                  return (
                    <>
                      {todayChats.length > 0 ? (
                        <div className={styles.railGroup}>
                          <div className={styles.railGroupTitle}>Oggi</div>
                          {todayChats.map((c) => renderRailRow(c, "today"))}
                        </div>
                      ) : null}

                      {weekChats.length > 0 ? (
                        <div className={styles.railGroup}>
                          <button
                            type="button"
                            className={styles.railGroupToggle}
                            aria-expanded={weekOpen}
                            onClick={() => setWeekOpen((v) => !v)}
                          >
                            {weekOpen ? (
                              <ChevronDown size={13} aria-hidden="true" />
                            ) : (
                              <ChevronRight size={13} aria-hidden="true" />
                            )}
                            <span>Ultimi 7 giorni</span>
                            <span className={styles.railGroupCount}>{weekChats.length}</span>
                          </button>
                          {weekOpen ? weekChats.map((c) => renderRailRow(c, "week")) : null}
                        </div>
                      ) : null}

                      {archivedChats.length > 0 ? (
                        <div className={styles.railGroup}>
                          <button
                            type="button"
                            className={styles.railGroupToggle}
                            aria-expanded={archivedOpen}
                            onClick={() => setArchivedOpen((v) => !v)}
                          >
                            {archivedOpen ? (
                              <ChevronDown size={13} aria-hidden="true" />
                            ) : (
                              <ChevronRight size={13} aria-hidden="true" />
                            )}
                            <span>Archiviate</span>
                            <span className={styles.railGroupCount}>{archivedChats.length}</span>
                          </button>
                          {archivedOpen
                            ? archivedChats.map((c) => renderRailRow(c, "archived"))
                            : null}
                        </div>
                      ) : null}
                    </>
                  );
                })()}
              </div>

              <div className={styles.railFoot}>Le chat salvate vengono eliminate dopo 7 giorni.</div>
            </aside>
          ) : null}

          <div className={`${styles.chatColumn} ${styles.sectionChatColumn}`}>
            {!copilotConnected ? (
              <CopilotConnectCard
                onConnectDone={actions.onConnectCopilotDone}
                onCopyText={actions.onCopyText}
              />
            ) : (
              <>
                {!contextOpen ? contextStrip : activeChat.pageTransactionMismatch ? (
                  <div className={`${styles.mismatchBanner} ${styles.mismatchBannerSection}`}>
                    <span>
                      La <strong>transaction in esame</strong> sulla pagina ora è{" "}
                      <strong className="mono">{shortTxId(activeChat.pageTransactionMismatch.id)}</strong> (
                      {activeChat.pageTransactionMismatch.environment === "produzione"
                        ? "Produzione"
                        : "Collaudo"}
                      ).
                    </span>
                    <div className={styles.contextActions}>
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => actions.onNewChat(true)}
                      >
                        Nuova chat su questa
                      </button>
                      <button type="button" className="btn quiet" onClick={actions.onDismissMismatch}>
                        Resta qui
                      </button>
                    </div>
                  </div>
                ) : null}
                {messageFeed}
                <div className={styles.composerOuter}>{renderComposerCard(false)}</div>
              </>
            )}
          </div>

          {copilotConnected && contextOpen ? renderContextPane(false) : null}
        </div>

        {handOverDialog}

        {chatMenu ? (
          <div
            ref={chatMenuRef}
            className={styles.contextMenu}
            style={{ left: chatMenu.x, top: chatMenu.y }}
            role="menu"
            aria-label={`Azioni per ${chatMenu.chat.title}`}
          >
            <button
              type="button"
              role="menuitem"
              className={styles.contextMenuItem}
              onClick={() => startRename(chatMenu.chat)}
            >
              <Pencil size={14} aria-hidden="true" />
              Rinomina
            </button>
            {chatMenu.chat.archived ? (
              <button
                type="button"
                role="menuitem"
                className={styles.contextMenuItem}
                onClick={() => {
                  actions.onRestoreChat(chatMenu.chat.id);
                  setChatMenu(null);
                }}
              >
                <ArchiveRestore size={14} aria-hidden="true" />
                Ripristina
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                className={styles.contextMenuItem}
                onClick={() => {
                  actions.onArchiveChat(chatMenu.chat.id);
                  setChatMenu(null);
                }}
              >
                <Archive size={14} aria-hidden="true" />
                Archivia
              </button>
            )}
            <div className={styles.contextMenuSep} role="separator" />
            <button
              type="button"
              role="menuitem"
              className={`${styles.contextMenuItem} ${styles.contextMenuDanger}`}
              onClick={() => {
                const target = chatMenu.chat;
                setChatMenu(null);
                void handleConfirmDelete(target);
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              Elimina
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  // 2. Docked panel (right OR landscape 2-column bottom drawer!)
  return (
    <div className={styles.chatColumn}>
      <div className={styles.panelHead}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className={styles.panelChatPicker} aria-label="Cambia chat salvata">
              <History size={15} aria-hidden="true" />
              <span className={styles.panelChatPickerTitle}>{activeChat.title}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.historyMenu} align="start" sideOffset={6}>
              <DropdownMenu.Item
                className={styles.railItem}
                onSelect={() => actions.onNewChat(Boolean(pageTransaction))}
              >
                <span className={styles.railItemTitle}>+ Nuova chat</span>
              </DropdownMenu.Item>
              {chats
                .filter((c) => !c.archived)
                .map((c) => (
                  <DropdownMenu.Item
                    key={c.id}
                    className={`${styles.railItem} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                    onSelect={() => actions.onSelectChat(c.id)}
                  >
                    <span className={styles.railItemTitle}>{c.title}</span>
                    <span className={styles.railItemMeta}>
                      {c.transaction ? (
                        <EnvBadge env={c.transaction.environment} />
                      ) : (
                        <span>Libera</span>
                      )}
                      <span>{c.updatedLabel}</span>
                    </span>
                  </DropdownMenu.Item>
                ))}
              {chats.some((c) => c.archived) ? (
                <>
                  <div className={styles.railGroupTitle} style={{ marginTop: 6 }}>
                    Archiviate
                  </div>
                  {chats
                    .filter((c) => c.archived)
                    .map((c) => (
                      <DropdownMenu.Item
                        key={c.id}
                        className={`${styles.railItem} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                        onSelect={() => actions.onSelectChat(c.id)}
                      >
                        <span className={styles.railItemTitle}>{c.title}</span>
                        <span className={styles.railItemMeta}>
                          {c.transaction ? (
                            <EnvBadge env={c.transaction.environment} />
                          ) : (
                            <span>Libera</span>
                          )}
                          <span>Archiviata</span>
                        </span>
                      </DropdownMenu.Item>
                    ))}
                </>
              ) : null}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {copilotConnected ? (
          <button
            type="button"
            className={`${styles.proveToggle} ${panelContextView ? styles.proveToggleActive : ""}`}
            aria-pressed={panelContextView}
            onClick={() => setPanelContextView((v) => !v)}
            title="Mostra o nascondi Contesto e prove"
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>Prove</span>
            {proveCount > 0 ? <span className={styles.countPill}>{proveCount}</span> : null}
          </button>
        ) : null}

        <button
          type="button"
          className="btn icon"
          aria-label="Nuova chat"
          title="Nuova chat"
          onClick={() => actions.onNewChat(Boolean(pageTransaction))}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label={dockPosition === "right" ? "Sposta in basso" : "Sposta a destra"}
          title={dockPosition === "right" ? "Sposta in basso" : "Sposta a destra"}
          onClick={onToggleDockPosition}
        >
          {dockPosition === "right" ? (
            <PanelBottom size={16} aria-hidden="true" />
          ) : (
            <PanelRight size={16} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label="Apri come sezione Chat"
          title="Apri come sezione Chat"
          onClick={onExpandSection}
        >
          <Maximize2 size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label="Chiudi chat"
          title="Chiudi"
          onClick={onClosePanel}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {!copilotConnected ? (
        <CopilotConnectCard
          onConnectDone={actions.onConnectCopilotDone}
          onCopyText={actions.onCopyText}
        />
      ) : panelContextView ? (
        renderContextPane(true)
      ) : isBottomDock ? (
        <div className={styles.bottomSplit}>
          {messageFeed}
          <div className={styles.bottomSide}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                {activeChat.transaction ? (
                  <>
                    <Route size={14} aria-hidden="true" />
                    <strong className="mono" style={{ fontSize: 12.5 }}>
                      {shortTxId(activeChat.transaction.id)}
                    </strong>
                    <EnvBadge env={activeChat.transaction.environment} />
                    {activeChat.transaction.deployedVersion ? (
                      <span className={styles.contextVersion}>
                        {activeChat.transaction.deployedVersion}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Chat libera</span>
                )}
              </div>
              {activeChat.handOver ? (
                <button
                  type="button"
                  className="btn"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => setHandOverOpen(true)}
                >
                  <ExternalLink size={13} aria-hidden="true" />
                  Continua in locale
                </button>
              ) : null}
            </div>
            {renderComposerCard(true)}
          </div>
        </div>
      ) : (
        <>
          {contextStrip}
          {messageFeed}
          <div className={styles.composerOuterPanel}>{renderComposerCard(false)}</div>
        </>
      )}

      {handOverDialog}
    </div>
  );
}
