import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitBranch,
  History,
  Maximize2,
  MessageSquare,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Plus,
  Route,
  Search,
  Send,
  Square,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";

import { STARTER_PROMPTS_FREE, STARTER_PROMPTS_WITH_TX } from "./mockData";
import {
  CopilotConnectCard,
  EnvBadge,
  HandOverContent,
  MessageRichBody,
  ModelSelector,
  ToolIcon,
  UnifiedSectionTopBar,
  shortTxId,
} from "./shared";
import type { ChatMessage, VariantProps } from "./types";
import styles from "./VariantD.module.css";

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

  const [railOpen, setRailOpen] = useState(true);
  const [contextOpen, setContextOpen] = useState(
    () =>
      window.innerWidth >= 1360 &&
      (activeChat.evidence.length > 0 || Boolean(activeChat.handOver)),
  );
  const [panelContextView, setPanelContextView] = useState(false);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(
    activeChat.evidence[0]?.id ?? null,
  );
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [handOverOpen, setHandOverOpen] = useState(false);

  // Sync default open state of Contesto e prove when switching chats/scenarios
  useEffect(() => {
    setExpandedEvidenceId(activeChat.evidence[0]?.id ?? null);
    setPanelContextView(false);
    if (activeChat.evidence.length === 0 && !activeChat.handOver) {
      setContextOpen(false);
    } else if (window.innerWidth >= 1360) {
      setContextOpen(true);
    }
  }, [activeChat.id, activeChat.evidence.length, activeChat.handOver]);

  const filteredChats = chats.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.transaction?.id.toLowerCase().includes(q) ?? false) ||
      (c.transaction?.bff?.toLowerCase().includes(q) ?? false)
    );
  });

  const todayChats = filteredChats.filter((c) => c.group === "today");
  const weekChats = filteredChats.filter((c) => c.group === "week");

  const handleSend = () => {
    const text = draft.trim();
    if (!text || isStreaming) return;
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
  const proveCount = activeChat.evidence.length + (activeChat.handOver ? 1 : 0);

  const renderContextPane = (docked: boolean) => (
    <aside
      className={`${styles.contextPane} ${docked ? styles.contextPaneDocked : ""}`}
      aria-label="Contesto e prove"
    >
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
            <div className={styles.nbMetaRow}>
              {activeChat.transaction.bff ? (
                <span className="mono">{activeChat.transaction.bff}</span>
              ) : null}
              <span>· {activeChat.transaction.recordCount} record</span>
              {activeChat.transaction.deployedVersion ? (
                <span>
                  · versione deployata{" "}
                  <strong className="mono">{activeChat.transaction.deployedVersion}</strong>
                </span>
              ) : (
                <span>· versione deployata assente</span>
              )}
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
                className="btn"
                onClick={actions.onOpenTransactionSection}
              >
                Percorso
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn quiet"
                onClick={() =>
                  actions.onCopyText(activeChat.transaction!.id, "ID transaction copiato")
                }
              >
                <Copy size={12} aria-hidden="true" />
                Copia ID
              </button>
              <button
                type="button"
                className="btn quiet"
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
                <button type="button" className="btn" onClick={actions.onAttachPageTransaction}>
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
                {isOpen ? <pre className={styles.evidenceSnippet}>{ev.snippet}</pre> : null}
              </div>
            );
          })
        )}
      </section>

      {/* 3. Continua in locale readiness card */}
      <section className={`${styles.nbCard} ${!docked ? styles.sectionContextCard : ""}`}>
        <div className={styles.nbCardHead}>
          <span className={styles.nbTitle}>
            <GitBranch size={13} aria-hidden="true" />
            Continua in locale
          </span>
          {activeChat.handOver ? (
            <span className={styles.countPill}>
              {activeChat.handOver.localRepoFound ? "Repo pronto" : "Solo B"}
            </span>
          ) : null}
        </div>

        {!activeChat.handOver ? (
          <div className={styles.nbMetaRow}>
            Si attiva quando la diagnosi raccoglie risultati e ipotesi da portare sul repository
            locale.
          </div>
        ) : (
          <>
            <div className={styles.nbMetaRow}>
              <CheckCircle2 size={14} style={{ color: "var(--ok)" }} aria-hidden="true" />
              <span>
                {activeChat.handOver.findings.length} risultati ·{" "}
                {activeChat.handOver.hypotheses.length} ipotesi pronte
              </span>
            </div>
            {activeChat.handOver.localRepoFound ? (
              <div className={styles.nbMetaRow}>
                <span>
                  Repo locale: <strong className="mono">{activeChat.handOver.localRepoName}</strong>{" "}
                  ({activeChat.handOver.localGitDescribe})
                </span>
              </div>
            ) : (
              <div className={styles.nbMetaRow} style={{ color: "var(--warn)" }}>
                <AlertTriangle size={13} aria-hidden="true" />
                <span>Repo locale assente: disponibile il report per VS Code (B).</span>
              </div>
            )}
            <div className={styles.nbActionRow}>
              <button
                type="button"
                className="btn primary"
                onClick={actions.onLaunchHandOverVsCode}
              >
                <ExternalLink size={13} aria-hidden="true" />
                Apri in VS Code
              </button>
              {activeChat.handOver.cliForkAvailable ? (
                <button type="button" className="btn" onClick={actions.onCopyHandOverCli}>
                  Copia CLI
                </button>
              ) : null}
              <button
                type="button"
                className="btn quiet"
                onClick={() => setHandOverOpen(true)}
              >
                Anteprima report
              </button>
            </div>
          </>
        )}
      </section>
    </aside>
  );

  const renderComposerCard = (compactBottom = false) => (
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
            <aside className={styles.rail} aria-label="Chat salvate">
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
                {todayChats.length > 0 ? (
                  <div className={styles.railGroup}>
                    <div className={styles.railGroupTitle}>Oggi</div>
                    {todayChats.map((c) => (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        className={`${styles.railItem} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                        onClick={() => actions.onSelectChat(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            actions.onSelectChat(c.id);
                          }
                        }}
                      >
                        <span className={styles.railItemTitle}>{c.title}</span>
                        <span className={styles.railItemMeta}>
                          {c.transaction ? (
                            <>
                              <EnvBadge env={c.transaction.environment} />
                              <span className="mono">{shortTxId(c.transaction.id)}</span>
                            </>
                          ) : (
                            <span>Chat libera</span>
                          )}
                        </span>
                        <button
                          type="button"
                          className={styles.railDelete}
                          aria-label={`Elimina ${c.title}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            actions.onDeleteChat(c.id);
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}

                {weekChats.length > 0 ? (
                  <div className={styles.railGroup}>
                    <div className={styles.railGroupTitle}>Ultimi 7 giorni</div>
                    {weekChats.map((c) => (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        className={`${styles.railItem} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                        onClick={() => actions.onSelectChat(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            actions.onSelectChat(c.id);
                          }
                        }}
                      >
                        <span className={styles.railItemTitle}>{c.title}</span>
                        <span className={styles.railItemMeta}>
                          {c.transaction ? (
                            <EnvBadge env={c.transaction.environment} />
                          ) : (
                            <span>Libera</span>
                          )}
                          <span
                            className={c.expiresInDays <= 1 ? styles.railExpirySoon : undefined}
                          >
                            {c.expiresInDays <= 1
                              ? "Scade domani"
                              : `Scade fra ${c.expiresInDays} gg`}
                          </span>
                        </span>
                        <button
                          type="button"
                          className={styles.railDelete}
                          aria-label={`Elimina ${c.title}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            actions.onDeleteChat(c.id);
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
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
              {chats.map((c) => (
                <DropdownMenu.Item
                  key={c.id}
                  className={`${styles.railItem} ${c.id === activeChat.id ? styles.railItemActive : ""}`}
                  onSelect={() => actions.onSelectChat(c.id)}
                >
                  <span className={styles.railItemTitle}>{c.title}</span>
                  <span className={styles.railItemMeta}>
                    {c.transaction ? <EnvBadge env={c.transaction.environment} /> : <span>Libera</span>}
                    <span>{c.updatedLabel}</span>
                  </span>
                </DropdownMenu.Item>
              ))}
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
