import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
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
import { useState, type KeyboardEvent } from "react";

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
import styles from "./VariantA.module.css";

function InlineStepsPill({ message }: { message: ChatMessage }) {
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
          {steps.map((st) => (
            <div key={st.id} className={styles.stepLine}>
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
              {st.durationMs ? <span className={styles.stepDur}>{st.durationMs} ms</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function VariantA(props: VariantProps) {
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
  const [railOpen, setRailOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [handOverOpen, setHandOverOpen] = useState(false);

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

  const starters = activeChat.transaction ? STARTER_PROMPTS_WITH_TX : STARTER_PROMPTS_FREE;

  const conversationBody = !copilotConnected ? (
    <CopilotConnectCard
      onConnectDone={actions.onConnectCopilotDone}
      onCopyText={actions.onCopyText}
    />
  ) : (
    <>
      {/* Transaction context strip */}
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

      {/* Mismatch notice when the page's transaction under review changed */}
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

      {/* Message stream */}
      <div className={styles.feed}>
        {activeChat.messages.length === 0 ? (
          <div className={styles.emptyState}>
            <h2 className={styles.emptyTitle}>
              {activeChat.transaction
                ? `Pronto ad analizzare ${shortTxId(activeChat.transaction.id)}`
                : "Cosa vuoi controllare sulla rete TIM?"}
            </h2>
            <p className={styles.emptySub}>
              Diagnosi in sola lettura su Kibana, servizi TIM, Kubernetes e codice GitLab alla
              versione deployata. Nessuna modifica senza conferma in Conferme.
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
                  </div>
                  <InlineStepsPill message={msg} />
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

      {/* Elevated rounded composer */}
      <div className={`${styles.composerOuter} ${!isSection ? styles.composerOuterPanel : ""}`}>
        <div className={styles.composerCard}>
          <label className="sr-only" htmlFor="var-a-composer">
            Scrivi un messaggio alla chat
          </label>
          <textarea
            id="var-a-composer"
            className={styles.composerInput}
            rows={surface === "bottom" ? 1 : 2}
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
              {activeChat.handOver ? (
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
      </div>

      {/* Hand-over Dialog (Radix) */}
      {activeChat.handOver ? (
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
      ) : null}
    </>
  );

  // Full section layout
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
            {conversationBody}
          </div>
        </div>
      </div>
    );
  }

  // Docked right or bottom panel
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

      {conversationBody}
    </div>
  );
}
