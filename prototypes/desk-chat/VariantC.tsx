import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Copy,
  ExternalLink,
  GitBranch,
  History,
  Maximize2,
  PanelBottom,
  PanelRight,
  Plus,
  Route,
  Send,
  Square,
  Terminal,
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
import type { ChatMessage, EvidenceItem, VariantProps } from "./types";
import styles from "./VariantC.module.css";

function BriefingCard({
  message,
  evidence,
  onCopyText,
  onResolveVersionChoice,
  onOpenConfirmations,
  onOpenTransactionSection,
}: {
  message: ChatMessage;
  evidence: EvidenceItem[];
  onCopyText: (text: string, label: string) => void;
  onResolveVersionChoice: (messageId: string, choice: string) => void;
  onOpenConfirmations: () => void;
  onOpenTransactionSection: () => void;
}) {
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const steps = message.steps ?? [];
  const selectedStep = steps.find((s) => s.id === selectedStepId) ?? null;
  const linkedEvidence = selectedStep?.evidenceId
    ? evidence.find((e) => e.id === selectedStep.evidenceId) ?? null
    : null;

  return (
    <article className={styles.briefingCard}>
      {message.summary ? (
        <div className={styles.sintesiBox}>
          <div>
            <span className={styles.sintesiLabel}>Sintesi · {message.time}</span>
            <div className={styles.sintesiText}>{message.summary}</div>
          </div>
          <button
            type="button"
            className={styles.sintesiCopy}
            onClick={() => onCopyText(message.summary!, "Sintesi copiata")}
          >
            <Copy size={11} aria-hidden="true" />
            Copia sintesi
          </button>
        </div>
      ) : null}

      <div className={styles.briefingBody}>
        <MessageRichBody
          message={message}
          onCopyText={onCopyText}
          onResolveVersionChoice={onResolveVersionChoice}
          onOpenConfirmations={onOpenConfirmations}
          onOpenTransactionSection={onOpenTransactionSection}
        />
      </div>

      {steps.length > 0 ? (
        <div className={styles.sourcesFooter}>
          <div className={styles.sourcesRow}>
            <span className={styles.sourcesCaption}>Fonti e strumenti</span>
            {steps.map((st) => {
              const active = selectedStepId === st.id;
              const isWarn = st.status === "warning" || st.status === "waiting_confirmation";
              return (
                <button
                  key={st.id}
                  type="button"
                  className={`${styles.sourceChip} ${active ? styles.sourceChipActive : ""} ${isWarn ? styles.sourceChipWarn : ""}`}
                  aria-expanded={active}
                  onClick={() => setSelectedStepId(active ? null : st.id)}
                >
                  <ToolIcon tool={st.tool} size={12} />
                  <span>{st.label}</span>
                  {st.durationMs ? <span className="mono">{st.durationMs}ms</span> : null}
                </button>
              );
            })}
          </div>

          {selectedStep ? (
            <div className={styles.sourceTray}>
              <strong>{selectedStep.label}</strong>
              <span style={{ color: "var(--muted)" }}>{selectedStep.detail}</span>
              {linkedEvidence ? (
                <pre className={styles.sourceTrayPre}>{linkedEvidence.snippet}</pre>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function VariantC(props: VariantProps) {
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
  const [handOverDrawerOpen, setHandOverDrawerOpen] = useState(false);
  const [draft, setDraft] = useState("");

  const handleSend = () => {
    const text = draft.trim();
    if (!text || isStreaming) return;
    actions.onSendMessage(text);
    setDraft("");
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      handleSend();
    }
  };

  const starters = activeChat.transaction ? STARTER_PROMPTS_WITH_TX : STARTER_PROMPTS_FREE;

  const splitHandOverButton = activeChat.handOver ? (
    <div className={styles.splitBtn}>
      <button
        type="button"
        className={styles.splitMain}
        aria-expanded={handOverDrawerOpen}
        onClick={() => setHandOverDrawerOpen((v) => !v)}
      >
        <ExternalLink size={13} aria-hidden="true" />
        Continua in locale
      </button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className={styles.splitCaret}
            aria-label="Opzioni Continua in locale"
          >
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className={styles.menuPanel} align="end" sideOffset={6}>
            <DropdownMenu.Item
              className={styles.menuAction}
              onSelect={actions.onLaunchHandOverVsCode}
            >
              <ExternalLink size={14} aria-hidden="true" />
              Apri in VS Code con il report (B)
            </DropdownMenu.Item>
            {activeChat.handOver.cliForkAvailable ? (
              <DropdownMenu.Item
                className={styles.menuAction}
                onSelect={actions.onCopyHandOverCli}
              >
                <Terminal size={14} aria-hidden="true" />
                Copia comando Copilot CLI (A)
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Item
              className={styles.menuAction}
              onSelect={() => setHandOverDrawerOpen((v) => !v)}
            >
              <GitBranch size={14} aria-hidden="true" />
              {handOverDrawerOpen ? "Chiudi anteprima report" : "Mostra anteprima report"}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  ) : null;

  const contextBanner = (
    <div className={`${styles.contextBannerWrap} ${!isSection ? styles.contextBannerWrapPanel : ""}`}>
      <div className={styles.contextBanner}>
        <div className={styles.contextBannerRow}>
          <div className={styles.contextBannerInfo}>
            {activeChat.transaction ? (
              <>
                <Route size={15} aria-hidden="true" />
                <strong className="mono">{shortTxId(activeChat.transaction.id)}</strong>
                <EnvBadge env={activeChat.transaction.environment} />
                {activeChat.transaction.bff ? (
                  <span className="mono" style={{ color: "var(--muted)", fontSize: 12 }}>
                    {activeChat.transaction.bff}
                  </span>
                ) : null}
                {activeChat.transaction.deployedVersion ? (
                  <span
                    className={`${styles.sourceChip} ${
                      activeChat.transaction.tagRewrittenWarning ? styles.sourceChipWarn : ""
                    }`}
                    style={{ cursor: "default" }}
                  >
                    {activeChat.transaction.tagRewrittenWarning ? (
                      <AlertTriangle size={12} aria-hidden="true" />
                    ) : (
                      <GitBranch size={12} aria-hidden="true" />
                    )}
                    {activeChat.transaction.deployedVersion}
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <span style={{ color: "var(--muted)" }}>Chat libera · nessuna transaction</span>
                {pageTransaction ? (
                  <button
                    type="button"
                    className="btn quiet"
                    onClick={actions.onAttachPageTransaction}
                  >
                    Collega {shortTxId(pageTransaction.id)}
                  </button>
                ) : null}
              </>
            )}
          </div>

          <div className={styles.contextBannerActions}>
            {activeChat.transaction ? (
              <>
                <button
                  type="button"
                  className="btn quiet"
                  onClick={actions.onOpenTransactionSection}
                >
                  Percorso
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn icon"
                  aria-label="Scollega transaction"
                  title="Scollega transaction"
                  onClick={actions.onDetachTransaction}
                >
                  <Unlink size={14} aria-hidden="true" />
                </button>
              </>
            ) : null}
            {splitHandOverButton}
          </div>
        </div>

        {activeChat.pageTransactionMismatch ? (
          <div className={styles.mismatchStrip}>
            <span>
              Transaction aperta sulla pagina:{" "}
              <strong className="mono">{shortTxId(activeChat.pageTransactionMismatch.id)}</strong> (
              {activeChat.pageTransactionMismatch.environment === "produzione"
                ? "Produzione"
                : "Collaudo"}
              )
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => actions.onNewChat(true)}
              >
                Apri nuova chat su questa
              </button>
              <button type="button" className="btn quiet" onClick={actions.onDismissMismatch}>
                Ignora
              </button>
            </div>
          </div>
        ) : null}

        {handOverDrawerOpen && activeChat.handOver ? (
          <div className={styles.inlineHandOver}>
            <div className={styles.inlineHandOverHead}>
              <strong>Anteprima Continua in locale</strong>
              <button
                type="button"
                className="btn icon"
                aria-label="Chiudi anteprima Continua in locale"
                onClick={() => setHandOverDrawerOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <HandOverContent
              report={activeChat.handOver}
              onLaunchVsCode={() => {
                actions.onLaunchHandOverVsCode();
                setHandOverDrawerOpen(false);
              }}
              onCopyCli={actions.onCopyHandOverCli}
              onCopyText={actions.onCopyText}
            />
          </div>
        ) : null}
      </div>
    </div>
  );

  const cardsFeed = (
    <div className={`${styles.feed} ${!isSection ? styles.feedPanel : ""}`}>
      {activeChat.messages.length === 0 ? (
        <div className={styles.emptyCard}>
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>
            {activeChat.transaction
              ? `Nuova indagine su ${shortTxId(activeChat.transaction.id)}`
              : "Nuova indagine sulla rete TIM"}
          </h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Ogni risposta produce una <strong>Sintesi</strong> pronta da copiare e i chip{" "}
            <strong>Fonti e strumenti</strong> ispezionabili al volo.
          </p>
          <div className={styles.starterPills}>
            {starters.map((s) => (
              <button
                key={s}
                type="button"
                className={styles.starterPill}
                onClick={() => actions.onSendMessage(s)}
              >
                <span>{s}</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            ))}
          </div>
          {!activeChat.pageTransactionMismatch ? (
            <button
              type="button"
              className="btn quiet"
              style={{ alignSelf: "flex-start" }}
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
              <div key={msg.id} className={styles.userCard}>
                <span className={styles.userCardText}>{msg.text}</span>
                <span className={styles.userCardTime}>{msg.time}</span>
              </div>
            ) : (
              <BriefingCard
                key={msg.id}
                message={msg}
                evidence={activeChat.evidence}
                onCopyText={actions.onCopyText}
                onResolveVersionChoice={actions.onResolveVersionChoice}
                onOpenConfirmations={actions.onOpenConfirmations}
                onOpenTransactionSection={actions.onOpenTransactionSection}
              />
            ),
          )}
        </div>
      )}
    </div>
  );

  // Full section view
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
              <ModelSelector
                models={models}
                activeModelId={activeModelId}
                defaultModelId={defaultModelId}
                onSelectModel={actions.onSelectModel}
                onSetDefaultModel={actions.onSetDefaultModel}
              />
              <button type="button" className="btn quiet" onClick={onOpenInPanel}>
                <PanelRight size={14} aria-hidden="true" />
                <span>Apri nel pannello</span>
              </button>
            </>
          }
        />

        {/* Horizontal saved-chats strip (zero sidebars!) */}
        <div className={styles.chatStrip} role="region" aria-label="Chat salvate (7 giorni)">
          <button
            type="button"
            className={styles.stripNewBtn}
            onClick={() => actions.onNewChat(Boolean(pageTransaction))}
          >
            <Plus size={14} aria-hidden="true" />
            Nuova chat
          </button>

          {chats.map((c) => (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              className={`${styles.stripPill} ${c.id === activeChat.id ? styles.stripPillActive : ""}`}
              onClick={() => actions.onSelectChat(c.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  actions.onSelectChat(c.id);
                }
              }}
            >
              {c.transaction ? <EnvBadge env={c.transaction.environment} /> : null}
              <span className={styles.stripPillTitle}>{c.title}</span>
              <span
                className={`${styles.stripPillExp} ${c.expiresInDays <= 1 ? styles.stripPillExpSoon : ""}`}
              >
                {c.expiresInDays <= 1 ? "1g" : `${c.expiresInDays}g`}
              </span>
              <button
                type="button"
                className={styles.stripPillDel}
                aria-label={`Elimina ${c.title}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  actions.onDeleteChat(c.id);
                }}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className={styles.canvas}>
          {!copilotConnected ? (
            <CopilotConnectCard
              onConnectDone={actions.onConnectCopilotDone}
              onCopyText={actions.onCopyText}
            />
          ) : (
            <>
              {contextBanner}
              {cardsFeed}
              <div className={styles.composerSection}>
                <div className={styles.composerInner}>
                  <label className="sr-only" htmlFor="var-c-composer">
                    Scrivi una domanda
                  </label>
                  <textarea
                    id="var-c-composer"
                    className={styles.composerInput}
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Chiedi una verifica su log, versione deployata o Kubernetes… (Invio per inviare)"
                  />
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
            </>
          )}
        </div>
      </div>
    );
  }

  // Docked panel view (right OR landscape 2-column bottom drawer!)
  return (
    <div className={styles.panelRoot}>
      <div className={styles.panelHead}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="btn quiet" style={{ padding: "0 8px", maxWidth: 220 }}>
              <History size={14} aria-hidden="true" />
              <span className={styles.stripPillTitle}>{activeChat.title}</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.menuPanel} align="start" sideOffset={6}>
              <DropdownMenu.Item
                className={styles.menuAction}
                onSelect={() => actions.onNewChat(Boolean(pageTransaction))}
              >
                <Plus size={14} aria-hidden="true" />
                Nuova chat
              </DropdownMenu.Item>
              {chats.map((c) => (
                <DropdownMenu.Item
                  key={c.id}
                  className={styles.menuAction}
                  onSelect={() => actions.onSelectChat(c.id)}
                >
                  {c.transaction ? <EnvBadge env={c.transaction.environment} /> : null}
                  <span className={styles.stripPillTitle}>{c.title}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <ModelSelector
          models={models}
          activeModelId={activeModelId}
          defaultModelId={defaultModelId}
          onSelectModel={actions.onSelectModel}
          onSetDefaultModel={actions.onSetDefaultModel}
          compact
        />

        <span style={{ flex: 1 }} />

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
      ) : isBottomDock ? (
        /* Landscape 2-column split optimized for wide bottom drawers */
        <div className={styles.bottomSplit}>
          {cardsFeed}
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
                  </>
                ) : (
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Chat libera</span>
                )}
              </div>
              {splitHandOverButton}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="sr-only" htmlFor="var-c-bottom-composer">
                Scrivi una domanda
              </label>
              <textarea
                id="var-c-bottom-composer"
                className={styles.composerInput}
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Chiedi sulla transaction in esame… (Invio invia)"
              />
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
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
      ) : (
        <>
          {contextBanner}
          {cardsFeed}
          <div className={`${styles.composerSection} ${styles.composerSectionPanel}`}>
            <div className={styles.composerInner}>
              <label className="sr-only" htmlFor="var-c-panel-composer">
                Scrivi una domanda
              </label>
              <textarea
                id="var-c-panel-composer"
                className={styles.composerInput}
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Scrivi… (Invio invia)"
              />
              {isStreaming ? (
                <button type="button" className="btn danger" onClick={actions.onStopStreaming}>
                  <Square size={13} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  disabled={!draft.trim()}
                  onClick={handleSend}
                >
                  <Send size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
