import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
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
  PanelBottom,
  PanelRight,
  Plus,
  Route,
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
import type { VariantProps } from "./types";
import styles from "./VariantB.module.css";

export function VariantB(props: VariantProps) {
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
  const [notebookOpen, setNotebookOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<"chat" | "context">("chat");
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(
    activeChat.evidence[0]?.id ?? null,
  );
  const [showFullHandOver, setShowFullHandOver] = useState(false);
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

  const focusEvidence = (evidenceId?: string) => {
    if (!evidenceId) return;
    setExpandedEvidenceId(evidenceId);
    if (isSection) {
      setNotebookOpen(true);
    } else {
      setPanelTab("context");
    }
  };

  const chatSwitcher = (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className={styles.chatDropdownTrigger} aria-label="Seleziona chat salvata">
          <History size={14} aria-hidden="true" />
          <span className={styles.chatDropdownTitle}>{activeChat.title}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.chatMenu} align="start" sideOffset={6}>
          {chats.map((c) => (
            <DropdownMenu.Item
              key={c.id}
              className={`${styles.chatMenuItem} ${c.id === activeChat.id ? styles.chatMenuItemActive : ""}`}
              onSelect={() => actions.onSelectChat(c.id)}
            >
              <div className={styles.chatMenuMain}>
                <span className={styles.chatMenuTitle}>{c.title}</span>
                <span className={styles.chatMenuMeta}>
                  {c.transaction ? <EnvBadge env={c.transaction.environment} /> : <span>Libera</span>}
                  <span>{c.updatedLabel}</span>
                  <span>· {c.expiresInDays <= 1 ? "scade domani" : `${c.expiresInDays} gg`}</span>
                </span>
              </div>
              <button
                type="button"
                className={styles.chatMenuDelete}
                aria-label={`Elimina ${c.title}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  actions.onDeleteChat(c.id);
                }}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );

  const notebookContent = (
    <aside
      className={`${styles.notebookPane} ${!isSection ? styles.notebookPaneTab : ""}`}
      aria-label="Contesto e prove"
    >
      {/* Mismatch notice */}
      {activeChat.pageTransactionMismatch ? (
        <div className={styles.mismatchCard}>
          <div>
            Sulla pagina hai aperto{" "}
            <strong className="mono">{shortTxId(activeChat.pageTransactionMismatch.id)}</strong> (
            {activeChat.pageTransactionMismatch.environment === "produzione"
              ? "Produzione"
              : "Collaudo"}
            ).
          </div>
          <div className={styles.nbActionRow}>
            <button type="button" className="btn primary" onClick={() => actions.onNewChat(true)}>
              Nuova chat su questa
            </button>
            <button type="button" className="btn quiet" onClick={actions.onDismissMismatch}>
              Resta su questa
            </button>
          </div>
        </div>
      ) : null}

      {/* 1. Transaction under review card */}
      <section className={styles.nbCard}>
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
                  · versione deployata <strong className="mono">{activeChat.transaction.deployedVersion}</strong>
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
                Apri percorso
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
            <div className={styles.nbMetaRow}>
              Nessuna transaction collegata a questa chat.
            </div>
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
      <section className={styles.nbCard}>
        <div className={styles.nbCardHead}>
          <span className={styles.nbTitle}>
            <BookOpen size={13} aria-hidden="true" />
            Prove raccolte
          </span>
          <span className={styles.nbCount}>{activeChat.evidence.length}</span>
        </div>

        {activeChat.evidence.length === 0 ? (
          <div className={styles.nbMetaRow}>
            Le fonti consultate dalla chat (record Kibana, file GitLab alla versione deployata, pod
            Kubernetes) compariranno qui.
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

      {/* 3. Continua in locale (Hand-over) directly inside the notebook */}
      <section className={styles.nbCard}>
        <div className={styles.nbCardHead}>
          <span className={styles.nbTitle}>
            <GitBranch size={13} aria-hidden="true" />
            Continua in locale
          </span>
          {activeChat.handOver ? (
            <span className={styles.nbCount}>
              {activeChat.handOver.localRepoFound ? "Repo pronto" : "Solo report B"}
            </span>
          ) : null}
        </div>

        {!activeChat.handOver ? (
          <div className={styles.nbMetaRow}>
            Disponibile appena la diagnosi raccoglie risultati e ipotesi da portare sul repository
            locale.
          </div>
        ) : showFullHandOver ? (
          <>
            <HandOverContent
              report={activeChat.handOver}
              onLaunchVsCode={actions.onLaunchHandOverVsCode}
              onCopyCli={actions.onCopyHandOverCli}
              onCopyText={actions.onCopyText}
            />
            <button
              type="button"
              className="btn quiet"
              onClick={() => setShowFullHandOver(false)}
            >
              Comprimi anteprima report
            </button>
          </>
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
                <span>Repo locale non trovato: disponibile trasferimento tramite report (B).</span>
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
                onClick={() => setShowFullHandOver(true)}
              >
                Anteprima report
              </button>
            </div>
          </>
        )}
      </section>
    </aside>
  );

  const starters = activeChat.transaction ? STARTER_PROMPTS_WITH_TX : STARTER_PROMPTS_FREE;

  const threadContent = !copilotConnected ? (
    <CopilotConnectCard
      onConnectDone={actions.onConnectCopilotDone}
      onCopyText={actions.onCopyText}
    />
  ) : (
    <div className={styles.threadPane}>
      <div className={styles.threadScroll}>
        <div className={`${styles.threadInner} ${!isSection ? styles.threadInnerCompact : ""}`}>
          {activeChat.messages.length === 0 ? (
            <div className={styles.emptyBox}>
              <h2 className={styles.emptyTitle}>
                {activeChat.transaction
                  ? `Indagine su ${shortTxId(activeChat.transaction.id)}`
                  : "Nuova indagine libera"}
              </h2>
              <p className={styles.emptySub}>
                Ogni controllo su Kibana, GitLab alla versione deployata e Kubernetes popola il
                quaderno <strong>Contesto e prove</strong>.
              </p>
              <div className={styles.starterList}>
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={styles.starterRow}
                    onClick={() => actions.onSendMessage(s)}
                  >
                    <span>{s}</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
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
            activeChat.messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className={styles.turnUser}>
                  <div className={styles.turnHeader}>
                    <span>Tu</span>
                    <span>· {msg.time}</span>
                  </div>
                  <div className={styles.turnUserText}>{msg.text}</div>
                </div>
              ) : (
                <article key={msg.id} className={styles.turnAssistant}>
                  <div className={styles.turnHeader}>
                    <span>Chat del Desk</span>
                    <span>· {msg.time}</span>
                  </div>

                  {msg.steps && msg.steps.length > 0 ? (
                    <div className={styles.timeline} aria-label="Passaggi eseguiti">
                      {msg.steps.map((st) => {
                        const isWarn =
                          st.status === "warning" || st.status === "waiting_confirmation";
                        return (
                          <button
                            key={st.id}
                            type="button"
                            className={`${styles.timelineRow} ${st.evidenceId ? styles.timelineRowClickable : ""} ${isWarn ? styles.timelineRowWarn : ""}`}
                            onClick={() => focusEvidence(st.evidenceId)}
                            disabled={!st.evidenceId}
                          >
                            <span
                              className={`${styles.timelineDot} ${isWarn ? styles.timelineDotWarn : ""}`}
                              aria-hidden="true"
                            />
                            <ToolIcon tool={st.tool} size={13} />
                            <span className={styles.timelineLabel}>{st.label}</span>
                            <span className={styles.timelineDetail}>{st.detail}</span>
                            {st.durationMs ? (
                              <span className={styles.timelineMs}>{st.durationMs} ms</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <MessageRichBody
                    message={msg}
                    onCopyText={actions.onCopyText}
                    onResolveVersionChoice={actions.onResolveVersionChoice}
                    onOpenConfirmations={actions.onOpenConfirmations}
                    onOpenTransactionSection={actions.onOpenTransactionSection}
                  />
                </article>
              ),
            )
          )}
        </div>
      </div>

      {/* Flat docked footer composer */}
      <div className={styles.composerFooter}>
        <div className={styles.composerTopStrip}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <ModelSelector
              models={models}
              activeModelId={activeModelId}
              defaultModelId={defaultModelId}
              onSelectModel={actions.onSelectModel}
              onSetDefaultModel={actions.onSetDefaultModel}
              compact
            />
            {activeChat.transaction ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className="mono">{shortTxId(activeChat.transaction.id)}</span>
                <EnvBadge env={activeChat.transaction.environment} />
              </span>
            ) : (
              <span style={{ color: "var(--muted)" }}>Chat libera</span>
            )}
          </div>
          <span style={{ color: "var(--muted)", fontSize: 11.5 }}>
            Solo diagnosi · conferme in Conferme
          </span>
        </div>

        <div className={styles.composerInputRow}>
          <label className="sr-only" htmlFor="var-b-composer">
            Messaggio alla chat
          </label>
          <textarea
            id="var-b-composer"
            className={styles.composerTextarea}
            rows={surface === "bottom" ? 1 : 2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Fai una domanda sui log, il codice alla versione deployata o i pod…"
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
              {chatSwitcher}
              <button
                type="button"
                className="btn"
                onClick={() => actions.onNewChat(Boolean(pageTransaction))}
              >
                <Plus size={14} aria-hidden="true" />
                Nuova
              </button>
              <button
                type="button"
                className="btn quiet"
                aria-expanded={notebookOpen}
                onClick={() => setNotebookOpen((v) => !v)}
              >
                <BookOpen size={14} aria-hidden="true" />
                <span>Contesto e prove ({activeChat.evidence.length})</span>
              </button>
              <button type="button" className="btn quiet" onClick={onOpenInPanel}>
                <PanelRight size={14} aria-hidden="true" />
                <span>Pannello</span>
              </button>
            </>
          }
        />

        <div className={`${styles.workbench} ${!notebookOpen ? styles.workbenchSingle : ""}`}>
          {threadContent}
          {notebookOpen ? notebookContent : null}
        </div>
      </div>
    );
  }

  // Docked panel view (right or bottom): 2-tab switch between Conversazione and Contesto e prove
  const contextBadgeCount =
    activeChat.evidence.length +
    (activeChat.pageTransactionMismatch ? 1 : 0) +
    (activeChat.handOver ? 1 : 0);

  return (
    <div className={styles.panelRoot}>
      <div className={styles.panelHead}>
        {chatSwitcher}
        <button
          type="button"
          className="btn icon"
          aria-label="Nuova chat"
          title="Nuova chat"
          onClick={() => actions.onNewChat(Boolean(pageTransaction))}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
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

      {copilotConnected ? (
        <div className={styles.panelTabs} role="tablist" aria-label="Viste della chat">
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "chat"}
            className={`${styles.panelTab} ${panelTab === "chat" ? styles.panelTabActive : ""}`}
            onClick={() => setPanelTab("chat")}
          >
            Conversazione
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "context"}
            className={`${styles.panelTab} ${panelTab === "context" ? styles.panelTabActive : ""}`}
            onClick={() => setPanelTab("context")}
          >
            Contesto e prove
            <span className={styles.nbCount}>{contextBadgeCount}</span>
          </button>
        </div>
      ) : null}

      {!copilotConnected || panelTab === "chat" ? threadContent : notebookContent}
    </div>
  );
}
