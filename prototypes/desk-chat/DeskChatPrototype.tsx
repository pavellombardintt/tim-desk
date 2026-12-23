import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { ChatBubble } from "../../web/src/components/ChatPanel";
import { ConfirmDialogProvider } from "../../web/src/components/ConfirmDialog";
import { ConfirmationsPanel } from "../../web/src/components/ConfirmationsPanel";
import { SIDE_COLLAPSED, SIDE_DEFAULT, Sidebar } from "../../web/src/components/Sidebar";
import type { SectionId } from "../../web/src/router";
import { DeskProvider } from "../../web/src/state/DeskContext";
import type { ConfirmationItem, StatusLightView, Theme } from "../../web/src/state/types";
import {
  CHAT_MODELS,
  SCENARIO_META,
  TX_PROD_LEGACY,
  buildScenario,
} from "./mockData";
import { PrototypeBar } from "./PrototypeBar";
import { MockTransactionHost, UnifiedSectionTopBar } from "./shared";
import type {
  LinkedTransaction,
  PrototypeActions,
  SavedChat,
  ScenarioId,
  SurfaceMode,
  VariantKey,
  VariantProps,
} from "./types";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";
import styles from "./DeskChatPrototype.module.css";

const CHAT_MIN_W = 320;
const CHAT_DEFAULT_W = 430;
const CHAT_MIN_H = 220;
const CHAT_DEFAULT_H = 340;

const FAKE_LIGHTS: StatusLightView[] = [
  { key: "container", label: "Container", state: "up", stateWord: "Attivo", detail: "Attivo da 2 h 14 min" },
  { key: "level1", label: "1° livello", state: "up", stateWord: "Attivo", detail: "10.214.12.8" },
  { key: "level2", label: "2° livello", state: "up", stateWord: "Attivo", detail: "172.18.4.22" },
  { key: "gcloud", label: "gcloud", state: "up", stateWord: "Attivo", detail: "p.lombardi@tim.it" },
  { key: "proxy", label: "Proxy", state: "up", stateWord: "Attivo", detail: "8479 · 8480" },
];

function readParams(): {
  variant: VariantKey;
  surface: SurfaceMode;
  scenario: ScenarioId;
  theme: Theme;
} {
  const sp = new URLSearchParams(window.location.search);
  const v = sp.get("variant")?.toLowerCase();
  const variant: VariantKey = v === "b" || v === "c" || v === "d" ? v : "a";

  const s = sp.get("surface")?.toLowerCase();
  const surface: SurfaceMode =
    s === "right" || s === "bottom" || s === "closed" ? s : "section";

  const sc = sp.get("scenario") as ScenarioId | null;
  const scenario: ScenarioId =
    sc && sc in SCENARIO_META ? sc : "diagnosi-completa";

  const th = sp.get("theme")?.toLowerCase();
  const theme: Theme =
    th === "dark"
      ? "dark"
      : th === "light"
        ? "light"
        : window.matchMedia?.("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";

  return { variant, surface, scenario, theme };
}

function writeParams(
  variant: VariantKey,
  surface: SurfaceMode,
  scenario: ScenarioId,
  theme: Theme,
) {
  const url = new URL(window.location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("surface", surface);
  url.searchParams.set("scenario", scenario);
  url.searchParams.set("theme", theme);
  url.hash = surface === "section" ? "#/chat" : "#/transaction";
  window.history.replaceState(null, "", url.toString());
}

/**
 * Three structurally different variants of the Desk chat section and docked panel,
 * switchable via `?variant=a|b|c`, mounted inside the real `/next` shell.
 */
export function DeskChatPrototype() {
  const initial = useMemo(() => readParams(), []);
  const [variant, setVariant] = useState<VariantKey>(initial.variant);
  const [surface, setSurface] = useState<SurfaceMode>(initial.surface);
  const [lastDock, setLastDock] = useState<"right" | "bottom">(
    initial.surface === "bottom" ? "bottom" : "right",
  );
  const [scenario, setScenario] = useState<ScenarioId>(initial.scenario);
  const [theme, setTheme] = useState<Theme>(initial.theme);
  const [locale, setLocale] = useState<"it" | "en">("it");

  // Shell sidebar & resize state
  const [sideWidth, setSideWidth] = useState(SIDE_DEFAULT);
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1200);
  const [chatW, setChatW] = useState(CHAT_DEFAULT_W);
  const [chatH, setChatH] = useState(CHAT_DEFAULT_H);
  const [dragging, setDragging] = useState(false);

  // Confirmations panel state
  const [cfOpen, setCfOpen] = useState(false);
  const [pendingConfirmations, setPendingConfirmations] = useState<ConfirmationItem[]>([]);
  const [decidedConfirmations, setDecidedConfirmations] = useState<ConfirmationItem[]>([]);

  // Chat scenario state
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [pageTransaction, setPageTransaction] = useState<LinkedTransaction | null>(null);
  const [copilotConnected, setCopilotConnected] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeModelId, setActiveModelId] = useState(CHAT_MODELS[0].id);
  const [defaultModelId, setDefaultModelId] = useState(CHAT_MODELS[0].id);
  const [toast, setToast] = useState("");
  const toastRef = useRef<number | null>(null);
  const streamTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastRef.current !== null) window.clearTimeout(toastRef.current);
    toastRef.current = window.setTimeout(() => setToast(""), 2800);
  }, []);

  const loadScenario = useCallback((sc: ScenarioId) => {
    if (streamTimer.current !== null) {
      window.clearTimeout(streamTimer.current);
      streamTimer.current = null;
    }
    const data = buildScenario(sc);
    setChats(data.chats);
    setActiveChatId(data.activeChatId);
    setPageTransaction(data.pageTransaction);
    setCopilotConnected(data.copilotConnected);
    setIsStreaming(data.isStreaming);
    setPendingConfirmations(data.pendingConfirmations);
    setDecidedConfirmations([]);
  }, []);

  useEffect(() => {
    loadScenario(scenario);
  }, [scenario, loadScenario]);

  useEffect(() => {
    writeParams(variant, surface, scenario, theme);
  }, [variant, surface, scenario, theme]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }, [theme, locale]);

  // Panel drag-resize
  const isRight = surface === "right";
  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      if (isRight) {
        const maxW = Math.max(CHAT_MIN_W, window.innerWidth - 520);
        setChatW(Math.max(CHAT_MIN_W, Math.min(maxW, Math.round(window.innerWidth - ev.clientX))));
      } else {
        const maxH = Math.max(CHAT_MIN_H, Math.round(window.innerHeight * 0.72));
        setChatH(Math.max(CHAT_MIN_H, Math.min(maxH, Math.round(window.innerHeight - ev.clientY))));
      }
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
  }, [dragging, isRight]);

  const startDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  const onKeyResize = (ev: KeyboardEvent<HTMLDivElement>) => {
    const step = isRight
      ? ({ ArrowLeft: 20, ArrowRight: -20 } as Record<string, number>)[ev.key]
      : ({ ArrowUp: 20, ArrowDown: -20 } as Record<string, number>)[ev.key];
    if (!step) return;
    ev.preventDefault();
    if (isRight) {
      const maxW = Math.max(CHAT_MIN_W, window.innerWidth - 520);
      setChatW((w) => Math.max(CHAT_MIN_W, Math.min(maxW, w + step)));
    } else {
      const maxH = Math.max(CHAT_MIN_H, Math.round(window.innerHeight * 0.72));
      setChatH((h) => Math.max(CHAT_MIN_H, Math.min(maxH, h + step)));
    }
  };

  const activeChat: SavedChat =
    chats.find((c) => c.id === activeChatId) ??
    chats[0] ?? {
      id: "fallback",
      title: "Nuova chat",
      updatedLabel: "Ora",
      group: "today",
      expiresInDays: 7,
      transaction: pageTransaction,
      messages: [],
      evidence: [],
      handOver: null,
    };

  const updateActiveChat = useCallback(
    (updater: (chat: SavedChat) => SavedChat) => {
      setChats((prev) => prev.map((c) => (c.id === activeChat.id ? updater(c) : c)));
    },
    [activeChat.id],
  );

  // Answer pending confirmation from real ConfirmationsPanel
  const answerConfirmation = useCallback(
    async (id: number, yes: boolean) => {
      const item = pendingConfirmations.find((p) => p.id === id);
      if (!item) return;
      const now = Math.floor(Date.now() / 1000);
      const closed: ConfirmationItem = {
        ...item,
        closed: yes ? "confirmed" : "refused",
        closed_at: now,
        result: yes
          ? { verdict: "allowed", status: 200, reason: null }
          : { verdict: "refused", status: null, reason: "Rifiutata dall'utente" },
      };
      setPendingConfirmations((prev) => prev.filter((p) => p.id !== id));
      setDecidedConfirmations((prev) => [closed, ...prev]);
      setIsStreaming(false);

      // Update the chat message waiting on this confirmation!
      updateActiveChat((c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.streaming
            ? {
                ...m,
                streaming: false,
                summary: yes
                  ? "Conferma concessa: il dry-run del refresh cache ha risposto 200 confermando l'endpoint evo-billing-02."
                  : "Richiesta rifiutata in Conferme: nessuna chiamata POST inviata.",
                text: yes
                  ? "Conferma ricevuta da **Conferme**. La chiamata `POST /api/v1/cache/refresh` (dry-run) ha risposto `200 OK`: il routing punta già al nuovo endpoint `evo-billing-02`, quindi la cache non è la causa del 504."
                  : "Hai rifiutato la chiamata in **Conferme**: mi fermo qui senza inviare nessuna richiesta di scrittura. Posso comunque proseguire con controlli in sola lettura.",
                steps: m.steps?.map((s) =>
                  s.confirmationId === id
                    ? {
                        ...s,
                        status: yes ? "done" : "warning",
                        label: yes ? "POST /api/v1/cache/refresh · 200 OK" : "POST rifiutata in Conferme",
                        detail: yes ? "Confermata dall'utente · dry-run completato" : "Bloccata su tua scelta",
                        durationMs: yes ? 280 : undefined,
                      }
                    : s,
                ),
              }
            : m,
        ),
      }));
      showToast(yes ? "Conferma concessa · la chat ha ripreso" : "Richiesta rifiutata in Conferme");
    },
    [pendingConfirmations, updateActiveChat, showToast],
  );

  const actions: PrototypeActions = {
    onSelectChat: (chatId) => setActiveChatId(chatId),
    onNewChat: (withPageTx) => {
      const id = `chat-new-${Date.now()}`;
      const newChat: SavedChat = {
        id,
        title: withPageTx && pageTransaction ? `Indagine ${pageTransaction.bff ?? "transaction"}` : "Nuova chat",
        updatedLabel: "Ora",
        group: "today",
        expiresInDays: 7,
        archived: false,
        transaction: withPageTx ? pageTransaction : null,
        messages: [],
        evidence: [],
        handOver: null,
      };
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(id);
      setIsStreaming(false);
    },
    onRenameChat: (chatId, title) => {
      const clean = title.trim();
      if (!clean) return;
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, title: clean } : c)));
      showToast("Chat rinominata");
    },
    onArchiveChat: (chatId) => {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, archived: true } : c)));
      showToast("Chat spostata in Archiviate");
    },
    onRestoreChat: (chatId) => {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, archived: false } : c)));
      showToast("Chat ripristinata · ora puoi scrivere");
    },
    onDeleteChat: (chatId) => {
      setChats((prev) => {
        const next = prev.filter((c) => c.id !== chatId);
        if (next.length === 0) {
          const fresh: SavedChat = {
            id: `chat-empty-${Date.now()}`,
            title: "Nuova chat",
            updatedLabel: "Ora",
            group: "today",
            expiresInDays: 7,
            transaction: pageTransaction,
            messages: [],
            evidence: [],
            handOver: null,
          };
          setActiveChatId(fresh.id);
          return [fresh];
        }
        if (chatId === activeChat.id) setActiveChatId(next[0].id);
        return next;
      });
      showToast("Chat eliminata");
    },
    onSendMessage: (text) => {
      const nowStr = new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      const userId = `u-${Date.now()}`;
      const replyId = `a-${Date.now() + 1}`;
      const isFirst = activeChat.messages.length === 0;

      updateActiveChat((c) => ({
        ...c,
        title: isFirst ? text.slice(0, 44) : c.title,
        updatedLabel: "Ora",
        messages: [
          ...c.messages,
          { id: userId, role: "user", time: nowStr, text },
          {
            id: replyId,
            role: "assistant",
            time: nowStr,
            streaming: true,
            text: "Sto interrogando gli strumenti del Desk (Kibana e GitLab alla versione deployata)…",
          },
        ],
      }));
      setIsStreaming(true);

      streamTimer.current = window.setTimeout(() => {
        setIsStreaming(false);
        updateActiveChat((c) => ({
          ...c,
          messages: c.messages.map((m) =>
            m.id === replyId
              ? {
                  ...m,
                  streaming: false,
                  summary: c.transaction
                    ? `Verifica completata su ${c.transaction.bff ?? "BFF"} (${c.transaction.deployedVersion ?? "senza tag"}): confermata l'origine dell'errore nel record indicato.`
                    : "Verifica in sola lettura completata tramite gli strumenti del Desk.",
                  text: c.transaction
                    ? `Ho controllato il percorso di \`${c.transaction.id.slice(0, 11)}…\` in **${c.transaction.environment === "produzione" ? "Produzione" : "Collaudo"}**. ${c.transaction.firstBadSummary}. Se vuoi fissarlo sul repo locale puoi usare **Continua in locale**.`
                    : "Ho verificato i log recenti in collaudo: nessuna anomalia sui pod attivi e nessuna chiamata bloccata dalla guardia.",
                  steps: [
                    {
                      id: `st-live-${Date.now()}`,
                      tool: "kibana",
                      label: "Ricerca Kibana",
                      detail: c.transaction
                        ? `${c.transaction.recordCount} record verificati`
                        : "Ultimi 15 minuti in Collaudo",
                      durationMs: 360,
                      status: "done",
                    },
                  ],
                }
              : m,
          ),
        }));
      }, 950);
    },
    onStopStreaming: () => {
      if (streamTimer.current !== null) {
        window.clearTimeout(streamTimer.current);
        streamTimer.current = null;
      }
      setIsStreaming(false);
      updateActiveChat((c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.streaming ? { ...m, streaming: false, text: `${m.text} (interrotta dall'utente)` } : m,
        ),
      }));
      showToast("Generazione interrotta");
    },
    onSelectModel: (modelId) => {
      setActiveModelId(modelId);
      const label = CHAT_MODELS.find((m) => m.id === modelId)?.label ?? modelId;
      showToast(`Modello attivo: ${label}`);
    },
    onSetDefaultModel: (modelId) => {
      setDefaultModelId(modelId);
      setActiveModelId(modelId);
      const label = CHAT_MODELS.find((m) => m.id === modelId)?.label ?? modelId;
      showToast(`${label} salvato come modello predefinito`);
    },
    onResolveVersionChoice: (messageId, choice) => {
      const nowStr = new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      updateActiveChat((c) => ({
        ...c,
        messages: [
          ...c.messages.map((m) =>
            m.id === messageId && m.versionPrompt
              ? { ...m, versionPrompt: { ...m.versionPrompt, resolvedChoice: choice } }
              : m,
          ),
          {
            id: `v-res-${Date.now()}`,
            role: "assistant",
            time: nowStr,
            summary: `Procedo con la tua scelta: ${choice}.`,
            text: `Perfetto, procedo come indicato (**${choice}**). Ho aperto \`BillingController.java\` su GitLab e verificato il timeout di ingresso verso il gateway.`,
          },
        ],
      }));
      showToast("Scelta versione confermata");
    },
    onDetachTransaction: () => {
      updateActiveChat((c) => ({ ...c, transaction: null, pageTransactionMismatch: null }));
      showToast("Transaction scollegata da questa chat");
    },
    onAttachPageTransaction: () => {
      if (!pageTransaction) return;
      updateActiveChat((c) => ({
        ...c,
        transaction: pageTransaction,
        pageTransactionMismatch: null,
      }));
      showToast("Transaction in esame collegata alla chat");
    },
    onDismissMismatch: () => {
      updateActiveChat((c) => ({ ...c, pageTransactionMismatch: null }));
    },
    onSimulateTxChange: () => {
      setPageTransaction(TX_PROD_LEGACY);
      updateActiveChat((c) => ({ ...c, pageTransactionMismatch: TX_PROD_LEGACY }));
      showToast("Transaction in esame cambiata sulla pagina");
    },
    onOpenConfirmations: () => setCfOpen(true),
    onOpenTransactionSection: () => {
      if (surface === "section") {
        setSurface(lastDock);
      }
      showToast("Aperto il percorso della transaction in esame");
    },
    onLaunchHandOverVsCode: () => {
      showToast(
        activeChat.handOver?.localRepoFound
          ? `VS Code avviato su ${activeChat.handOver.localRepoName} con report.md allegato`
          : "Report.md aperto in VS Code (copia locale non configurata)",
      );
    },
    onCopyHandOverCli: () => {
      const cmd = activeChat.handOver?.cliCommand ?? "";
      if (cmd && navigator.clipboard) void navigator.clipboard.writeText(cmd);
      showToast("Comando Copilot CLI copiato negli appunti");
    },
    onCopyText: (text, label) => {
      if (navigator.clipboard) void navigator.clipboard.writeText(text);
      showToast(label);
    },
    onConnectCopilotDone: () => {
      setCopilotConnected(true);
      showToast("Copilot collegato · chat pronta");
    },
  };

  const handleHostPickTx = (tx: LinkedTransaction) => {
    setPageTransaction(tx);
    if (activeChat.transaction && activeChat.transaction.id !== tx.id) {
      updateActiveChat((c) => ({ ...c, pageTransactionMismatch: tx }));
    }
    showToast(`Transaction in esame: ${tx.id.slice(0, 11)}… (${tx.environment})`);
  };

  const handleNavigateSidebar = (target: SectionId) => {
    if (target === "chat") {
      setSurface("section");
    } else if (surface === "section") {
      setSurface(lastDock);
    }
  };

  const handleSurfaceChange = (next: SurfaceMode) => {
    if (next === "right" || next === "bottom") setLastDock(next);
    setSurface(next);
  };

  const variantProps: VariantProps = {
    surface,
    dockPosition: surface === "bottom" ? "bottom" : "right",
    chats,
    activeChat,
    pageTransaction,
    models: CHAT_MODELS,
    activeModelId,
    defaultModelId,
    copilotConnected,
    isStreaming,
    pendingConfirmations,
    actions,
    onExpandSection: () => setSurface("section"),
    onOpenInPanel: () => setSurface(lastDock),
    onToggleDockPosition: () => handleSurfaceChange(surface === "right" ? "bottom" : "right"),
    onClosePanel: () => setSurface("closed"),
    locale,
    onLocaleChange: setLocale,
    theme,
  };

  const renderVariant = () => {
    if (variant === "b") return <VariantB {...variantProps} />;
    if (variant === "c") return <VariantC {...variantProps} />;
    if (variant === "d") return <VariantD {...variantProps} />;
    return <VariantA {...variantProps} />;
  };

  const sidebarTx = pageTransaction
    ? { id: pageTransaction.id, environment: pageTransaction.environment, at: null }
    : null;

  const sideActual = collapsed ? SIDE_COLLAPSED : sideWidth;
  const shellStyle = {
    "--side-actual": `${sideActual}px`,
    "--chat-w": `${chatW}px`,
    "--chat-h": `${chatH}px`,
  } as CSSProperties;

  return (
    <DeskProvider
      disableLive
      initialLocale={locale}
      initialTheme={theme}
      initialValue={{
        statusLights: FAKE_LIGHTS,
        transaction: sidebarTx,
        pendingConfirmations,
        decidedConfirmations,
        answerConfirmation,
        serverNow: Math.floor(Date.now() / 1000),
        setLanguage: async (loc) => setLocale(loc),
      }}
    >
      <ConfirmDialogProvider>
        <div
          className={`${styles.shell} ${surface === "right" ? styles.shellChatRight : ""}`}
          style={shellStyle}
        >
          <Sidebar
            activeSection={surface === "section" ? "chat" : "transaction"}
            onNavigate={handleNavigateSidebar}
            width={sideWidth}
            collapsed={collapsed}
            onWidthChange={setSideWidth}
            onCollapsedChange={setCollapsed}
          />

          <div className={styles.column}>
            {surface === "section" ? (
              renderVariant()
            ) : (
              <>
                <UnifiedSectionTopBar
                  title="Transaction"
                  pendingCount={pendingConfirmations.length}
                  onOpenConfirmations={() => setCfOpen(true)}
                  locale={locale}
                  onLocaleChange={setLocale}
                />
                <main
                  className={`${styles.hostMain} ${surface === "bottom" ? styles.hostMainBottomPad : ""}`}
                >
                  <MockTransactionHost
                    activeTx={pageTransaction}
                    onPickTx={handleHostPickTx}
                  />
                </main>
              </>
            )}

            {surface === "bottom" ? (
              <section className={styles.dockBottom} aria-label="Chat del Desk">
                <div
                  className={`${styles.resize} ${dragging ? styles.dragging : ""}`}
                  role="separator"
                  tabIndex={0}
                  aria-orientation="horizontal"
                  aria-label="Altezza pannello chat"
                  aria-valuenow={chatH}
                  onPointerDown={startDrag}
                  onDoubleClick={() => setChatH(CHAT_DEFAULT_H)}
                  onKeyDown={onKeyResize}
                />
                {renderVariant()}
              </section>
            ) : null}

            {surface === "closed" ? (
              <ChatBubble onOpen={() => setSurface(lastDock)} />
            ) : null}
          </div>

          {surface === "right" ? (
            <aside className={styles.dockRight} aria-label="Chat del Desk">
              <div
                className={`${styles.resize} ${dragging ? styles.dragging : ""}`}
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Larghezza pannello chat"
                aria-valuenow={chatW}
                onPointerDown={startDrag}
                onDoubleClick={() => setChatW(CHAT_DEFAULT_W)}
                onKeyDown={onKeyResize}
              />
              {renderVariant()}
            </aside>
          ) : null}
        </div>

        <ConfirmationsPanel open={cfOpen} onOpenChange={setCfOpen} focusId={null} />

        {toast ? (
          <div className={styles.toast} role="status" aria-live="polite">
            {toast}
          </div>
        ) : null}

        <PrototypeBar
          variant={variant}
          surface={surface}
          scenario={scenario}
          theme={theme}
          onVariantChange={setVariant}
          onSurfaceChange={handleSurfaceChange}
          onScenarioChange={setScenario}
          onThemeToggle={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          onReset={() => loadScenario(scenario)}
        />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
