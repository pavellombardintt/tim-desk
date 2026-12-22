/**
 * Prototype #29 — Three structurally different variants of the Confirmations side panel,
 * switchable via ?variant=a|b|c and the floating bottom bar, mounted inside the real TIM Desk shell.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import {
  CHAT_DEFAULT_H,
  CHAT_DEFAULT_W,
  ChatBubble,
  ChatPanel,
  ChatSection,
  type ChatDockPosition,
} from "../../web/src/components/ChatPanel";
import { ConfirmDialogProvider } from "../../web/src/components/ConfirmDialog";
import { ConfirmationsNotice } from "../../web/src/components/ConfirmationsNotice";
import { Header } from "../../web/src/components/Header";
import { SectionPlaceholder } from "../../web/src/components/SectionPlaceholder";
import shellStyles from "../../web/src/components/Shell.module.css";
import { SIDE_COLLAPSED, SIDE_DEFAULT, Sidebar } from "../../web/src/components/Sidebar";
import { parseHash, sectionHash, type SectionId } from "../../web/src/router";
import { DeskProvider, buildStatusLights } from "../../web/src/state/DeskContext";
import type { ConnectionSnapshot, Theme, TransactionUnderReview } from "../../web/src/state/types";
import {
  buildInitialDecided,
  buildInitialPending,
  buildUrgentPending,
  formatClockTime,
  outcomeWord,
} from "./fakeData";
import { PrototypeSwitcher, type ScenarioPreset } from "./PrototypeSwitcher";
import type { PrototypeConfirmationItem, VariantKey } from "./types";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";

const NARROW_BREAKPOINT = 1200;

function readInitialVariant(): VariantKey {
  const raw = new URLSearchParams(window.location.search).get("variant")?.toLowerCase();
  if (raw === "b" || raw === "c" || raw === "d") return raw;
  return "a";
}

function readInitialTheme(): Theme {
  const raw = new URLSearchParams(window.location.search).get("theme")?.toLowerCase();
  if (raw === "light" || raw === "dark") return raw;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function syncSearchParams(variant: VariantKey, theme: Theme): void {
  const url = new URL(window.location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("theme", theme);
  window.history.replaceState(null, "", url.toString());
}

export function ConfirmationsPrototypeApp() {
  const [variant, setVariant] = useState<VariantKey>(readInitialVariant);
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [scenario, setScenario] = useState<ScenarioPreset>("default");

  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const startedAtRef = useRef(now - 5120);

  const [pending, setPending] = useState<PrototypeConfirmationItem[]>(() => buildInitialPending(now));
  const [decided, setDecided] = useState<PrototypeConfirmationItem[]>(() => buildInitialDecided(now));
  const [answeringId, setAnsweringId] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [focusId, setFocusId] = useState<number | null>(null);
  const [focusNotice, setFocusNotice] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState("");
  const toastTimer = useRef<number | null>(null);

  const [section, setSection] = useState<SectionId>(() => parseHash(window.location.hash).section);
  const [sideWidth, setSideWidth] = useState(SIDE_DEFAULT);
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < NARROW_BREAKPOINT);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPos, setChatPos] = useState<ChatDockPosition>("right");
  const [chatW, setChatW] = useState(CHAT_DEFAULT_W);
  const [chatH, setChatH] = useState(CHAT_DEFAULT_H);

  const showToast = useCallback((text: string) => {
    setToastMessage(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(""), 3200);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    syncSearchParams(variant, theme);
  }, [variant, theme]);

  // 1-second ticking clock + live automatic expiry into decided list.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextNow = Math.floor(Date.now() / 1000);
      setNow(nextNow);
      setPending((prev) => {
        const expired = prev.filter((item) => item.expires_at <= nextNow);
        if (expired.length === 0) return prev;
        setDecided((prevDecided) => {
          const existingIds = new Set(prevDecided.map((d) => d.id));
          const fresh = expired
            .filter((item) => !existingIds.has(item.id))
            .map((item) => ({
              ...item,
              rev: (item.rev ?? 1) + 1,
              closed: "expired" as const,
              closed_at: nextNow,
              result: {
                verdict: "expired",
                status: 403,
                reason: "no answer from the user within 2 minutes",
              },
            }));
          return fresh.length > 0 ? [...fresh, ...prevDecided] : prevDecided;
        });
        return prev.filter((item) => item.expires_at > nextNow);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let wasNarrow = window.innerWidth < NARROW_BREAKPOINT;
    const onResize = () => {
      const narrow = window.innerWidth < NARROW_BREAKPOINT;
      if (narrow !== wasNarrow) {
        wasNarrow = narrow;
        setCollapsed(narrow);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const navigate = useCallback((target: SectionId) => {
    setSection(target);
    if (target === "chat") setChatOpen(false);
    const nextHash = sectionHash(target);
    if (window.location.hash !== nextHash) window.location.hash = nextHash;
  }, []);

  const applyScenario = useCallback((preset: ScenarioPreset) => {
    const t = Math.floor(Date.now() / 1000);
    setNow(t);
    setScenario(preset);
    setFocusId(null);
    setFocusNotice(null);
    setPanelOpen(true);

    if (preset === "default") {
      setPending(buildInitialPending(t));
      setDecided(buildInitialDecided(t));
    } else if (preset === "urgent") {
      setPending(buildUrgentPending(t));
      setDecided(buildInitialDecided(t));
    } else if (preset === "empty") {
      setPending([]);
      setDecided(buildInitialDecided(t));
    } else if (preset === "closed-link") {
      const dec = buildInitialDecided(t);
      setPending([]);
      setDecided(dec);
      const target = dec[1]; // refused entry
      setFocusId(target.id);
      setFocusNotice(
        `Questa conferma è già chiusa: ${outcomeWord(target.closed)} alle ${formatClockTime(
          target.closed_at ?? t,
        )}.`,
      );
    }
  }, []);

  const handleAnswer = useCallback(
    (id: number, yes: boolean) => {
      const target = pending.find((p) => p.id === id);
      if (!target) return;
      setAnsweringId(id);
      const closedAt = Math.floor(Date.now() / 1000);
      window.setTimeout(() => {
        const closedItem: PrototypeConfirmationItem = {
          ...target,
          rev: (target.rev ?? 1) + 1,
          closed: yes ? "confirmed" : "refused",
          closed_at: closedAt,
          result: yes
            ? { verdict: "confirmed", status: 200, reason: null }
            : { verdict: "refused", status: 403, reason: "the user answered No" },
        };
        setPending((prev) => prev.filter((p) => p.id !== id));
        setDecided((prev) => [closedItem, ...prev]);
        setAnsweringId(null);
        showToast(`Risposta inviata: ${yes ? "Consentita" : "Rifiutata"}`);
      }, 180);
    },
    [pending, showToast],
  );

  const handleOpenActivity = useCallback(
    (confirmationId: number) => {
      setPanelOpen(false);
      navigate("activity");
      showToast(`Aperto Registro (focus su conferma #${confirmationId})`);
    },
    [navigate, showToast],
  );

  const handleCopy = useCallback(
    (text: string, label: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast(label);
    },
    [showToast],
  );

  const fakeConnection: ConnectionSnapshot = useMemo(
    () => ({
      levels: {
        level1: { state: "up", since: startedAtRef.current + 12, address: "10.42.8.19" },
        level2: { state: "up", since: startedAtRef.current + 48, address: "10.88.14.3" },
        gcloud: { state: "up", since: startedAtRef.current + 90, account: "a012345@esempio.it" },
      },
      step: null,
      error: null,
      pac: { state: "ok", error: null },
    }),
    [],
  );

  const fakeTransaction: TransactionUnderReview = useMemo(
    () => ({
      id: "tx-9f81c2e4-4a12",
      environment: "produzione",
      at: startedAtRef.current + 4900,
    }),
    [],
  );

  const statusLights = useMemo(
    () => buildStatusLights("it", "up", fakeConnection, startedAtRef.current, now),
    [fakeConnection, now],
  );

  const chatDockActive = chatOpen && section !== "chat";
  const sideActual = collapsed ? SIDE_COLLAPSED : sideWidth;
  const shellStyle = {
    "--side-actual": `${sideActual}px`,
    "--chat-w": `${chatW}px`,
    "--chat-h": `${chatH}px`,
  } as CSSProperties;

  const variantProps = {
    open: panelOpen,
    onOpenChange: setPanelOpen,
    pending,
    decided,
    serverNow: now,
    theme,
    answeringId,
    focusId,
    focusNotice,
    onAnswer: handleAnswer,
    onOpenActivity: handleOpenActivity,
    onCopyText: handleCopy,
  };

  return (
    <DeskProvider
      disableLive
      initialLocale="it"
      initialTheme={theme}
      initialValue={{
        locale: "it",
        setLanguage: async () => showToast("Il prototipo di sezione è in italiano (come da ticket #29)"),
        theme,
        containerState: "up",
        connection: fakeConnection,
        statusLights,
        pendingConfirmations: pending,
        decidedConfirmations: decided,
        answerConfirmation: async (id, yes) => handleAnswer(id, yes),
        answeringId,
        serverNow: now,
        transaction: fakeTransaction,
        locked: false,
        toastMessage,
        showToast,
      }}
    >
      <ConfirmDialogProvider>
        <div
          className={`${shellStyles.shell} ${chatDockActive && chatPos === "right" ? shellStyles.shellChatRight : ""}`}
          style={shellStyle}
        >
          <Sidebar
            activeSection={section}
            onNavigate={navigate}
            width={sideWidth}
            collapsed={collapsed}
            onWidthChange={setSideWidth}
            onCollapsedChange={setCollapsed}
          />

          <div className={shellStyles.column}>
            <Header
              onOpenConfirmations={() => {
                setFocusId(null);
                setPanelOpen(true);
              }}
            />

            <main
              className={`${shellStyles.main} ${chatDockActive && chatPos === "bottom" ? shellStyles.mainChatBottom : ""}`}
            >
              <div className={shellStyles.content}>
                <ConfirmationsNotice
                  onOpen={() => {
                    setFocusId(null);
                    setPanelOpen(true);
                  }}
                />
                {section === "chat" ? (
                  <ChatSection
                    onOpenInPanel={() => {
                      setChatOpen(true);
                      navigate("connection");
                    }}
                  />
                ) : (
                  <SectionPlaceholder section={section} />
                )}
              </div>
            </main>

            {chatDockActive && chatPos === "bottom" ? (
              <ChatPanel
                position={chatPos}
                width={chatW}
                height={chatH}
                onPositionChange={setChatPos}
                onWidthChange={setChatW}
                onHeightChange={setChatH}
                onExpandSection={() => {
                  setChatOpen(false);
                  navigate("chat");
                }}
                onClose={() => setChatOpen(false)}
              />
            ) : null}

            {!chatDockActive && section !== "chat" ? (
              <ChatBubble onOpen={() => setChatOpen(true)} />
            ) : null}
          </div>

          {chatDockActive && chatPos === "right" ? (
            <ChatPanel
              position={chatPos}
              width={chatW}
              height={chatH}
              onPositionChange={setChatPos}
              onWidthChange={setChatW}
              onHeightChange={setChatH}
              onExpandSection={() => {
                setChatOpen(false);
                navigate("chat");
              }}
              onClose={() => setChatOpen(false)}
            />
          ) : null}

          {variant === "a" ? <VariantA {...variantProps} /> : null}
          {variant === "b" ? <VariantB {...variantProps} /> : null}
          {variant === "c" ? <VariantC {...variantProps} /> : null}
          {variant === "d" ? <VariantD {...variantProps} /> : null}

          <div className={shellStyles.toast} role="status" aria-live="polite">
            {toastMessage}
          </div>

          <PrototypeSwitcher
            current={variant}
            onSelect={setVariant}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            scenario={scenario}
            onScenario={applyScenario}
            panelOpen={panelOpen}
            onTogglePanel={() => setPanelOpen((o) => !o)}
          />
        </div>
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
