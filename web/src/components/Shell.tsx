import { useCallback, useEffect, useState, type CSSProperties } from "react";

import {
  TransactionPrototype,
  type TransactionSidebarSync,
} from "../../../prototypes/transaction/TransactionPrototype";
import { t } from "../i18n";
import { tUi } from "../i18n/ui";
import { parseHash, sectionHash, type SectionId } from "../router";
import { useDesk } from "../state/DeskContext";
import {
  CHAT_DEFAULT_H,
  CHAT_DEFAULT_W,
  ChatBubble,
  ChatPanel,
  ChatSection,
  type ChatDockPosition,
} from "./ChatPanel";
import { ConfirmationsNotice } from "./ConfirmationsNotice";
import { ConfirmationsPanel } from "./ConfirmationsPanel";
import { Header } from "./Header";
import { SectionPlaceholder } from "./SectionPlaceholder";
import { SIDE_COLLAPSED, SIDE_DEFAULT, Sidebar } from "./Sidebar";
import styles from "./Shell.module.css";

const NARROW_BREAKPOINT = 1200;

interface ShellProps {
  onPrototypeTransactionSync?: (tx: TransactionSidebarSync | null) => void;
}

export function Shell({ onPrototypeTransactionSync }: ShellProps = {}) {
  const { locale, locked, toastMessage, pendingConfirmations, showToast } = useDesk();

  const rawHash = typeof window !== "undefined" ? window.location.hash : "";
  const initialRoute = parseHash(rawHash);
  const [section, setSection] = useState<SectionId>(() =>
    !rawHash || rawHash === "#" || rawHash === "#/" ? "transaction" : initialRoute.section,
  );
  const [cfOpen, setCfOpen] = useState(initialRoute.confirmationId !== null);
  const [cfFocusId, setCfFocusId] = useState<number | null>(initialRoute.confirmationId);

  const [sideWidth, setSideWidth] = useState(SIDE_DEFAULT);
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < NARROW_BREAKPOINT : false,
  );

  const [chatOpen, setChatOpen] = useState(false);
  const [chatPos, setChatPos] = useState<ChatDockPosition>("right");
  const [chatW, setChatW] = useState(CHAT_DEFAULT_W);
  const [chatH, setChatH] = useState(CHAT_DEFAULT_H);

  // Auto-collapse navigation to icons below 1200 px, expand again above it.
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

  // Sync typed hash router with browser hash changes.
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash);
      setSection(parsed.section);
      if (parsed.confirmationId !== null) {
        setCfFocusId(parsed.confirmationId);
        setCfOpen(true);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((target: SectionId) => {
    setSection(target);
    if (target === "chat") {
      setChatOpen(false);
    }
    const nextHash = sectionHash(target);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, []);

  const openConfirmations = useCallback(() => {
    setCfFocusId(null);
    setCfOpen(true);
  }, []);

  const expandChatSection = useCallback(() => {
    setChatOpen(false);
    navigate("chat");
  }, [navigate]);

  const openChatInPanel = useCallback(() => {
    setChatOpen(true);
    navigate("connection");
  }, [navigate]);

  if (locked) {
    return (
      <main className={styles.locked}>
        <h1>{tUi(locale, "pageLockedTitle")}</h1>
        <p>{t(locale, "page_locked")}</p>
      </main>
    );
  }

  const chatDockActive = chatOpen && section !== "chat";
  const sideActual = collapsed ? SIDE_COLLAPSED : sideWidth;
  const shellStyle = {
    "--side-actual": `${sideActual}px`,
    "--chat-w": `${chatW}px`,
    "--chat-h": `${chatH}px`,
  } as CSSProperties;

  return (
    <div
      className={`${styles.shell} ${chatDockActive && chatPos === "right" ? styles.shellChatRight : ""}`}
      style={shellStyle}
      data-testid="shell"
    >
      <Sidebar
        activeSection={section}
        onNavigate={navigate}
        width={sideWidth}
        collapsed={collapsed}
        onWidthChange={setSideWidth}
        onCollapsedChange={setCollapsed}
      />

      <div className={styles.column}>
        {section === "transaction" ? (
          <TransactionPrototype
            pendingConfirmations={pendingConfirmations.length}
            onOpenConfirmations={openConfirmations}
            onOpenChat={() => setChatOpen(true)}
            onNotify={showToast}
            onTransactionSync={onPrototypeTransactionSync}
          />
        ) : (
          <>
            <Header onOpenConfirmations={openConfirmations} />

            <main className={`${styles.main} ${chatDockActive && chatPos === "bottom" ? styles.mainChatBottom : ""}`}>
              <div className={styles.content}>
                <ConfirmationsNotice onOpen={openConfirmations} />
                {section === "chat" ? (
                  <ChatSection onOpenInPanel={openChatInPanel} />
                ) : (
                  <SectionPlaceholder section={section} />
                )}
              </div>
            </main>
          </>
        )}

        {chatDockActive && chatPos === "bottom" ? (
          <ChatPanel
            position={chatPos}
            width={chatW}
            height={chatH}
            onPositionChange={setChatPos}
            onWidthChange={setChatW}
            onHeightChange={setChatH}
            onExpandSection={expandChatSection}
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
          onExpandSection={expandChatSection}
          onClose={() => setChatOpen(false)}
        />
      ) : null}

      <ConfirmationsPanel open={cfOpen} onOpenChange={setCfOpen} focusId={cfFocusId} />

      <div className={styles.toast} role="status" aria-live="polite">
        {toastMessage}
      </div>
    </div>
  );
}
