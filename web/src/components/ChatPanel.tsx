import { Maximize2, MessageSquare, PanelBottom, PanelRight, Send, X } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";

import { t } from "../i18n";
import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import styles from "./ChatPanel.module.css";

export type ChatDockPosition = "right" | "bottom";

export const CHAT_MIN_W = 300;
export const CHAT_DEFAULT_W = 380;
export const CHAT_MIN_H = 180;
export const CHAT_DEFAULT_H = 300;

interface ChatBubbleProps {
  onOpen: () => void;
}

export function ChatBubble({ onOpen }: ChatBubbleProps) {
  const { locale } = useDesk();
  const label = t(locale, "section.chat");
  return (
    <button
      type="button"
      className={styles.fab}
      aria-label={label}
      onClick={onOpen}
      data-testid="chat-bubble"
    >
      <MessageSquare size={24} aria-hidden="true" />
    </button>
  );
}

interface ChatPanelProps {
  position: ChatDockPosition;
  width: number;
  height: number;
  onPositionChange: (pos: ChatDockPosition) => void;
  onWidthChange: (w: number) => void;
  onHeightChange: (h: number) => void;
  onExpandSection: () => void;
  onClose: () => void;
}

export function ChatPanel({
  position,
  width,
  height,
  onPositionChange,
  onWidthChange,
  onHeightChange,
  onExpandSection,
  onClose,
}: ChatPanelProps) {
  const { locale, transaction } = useDesk();
  const [dragging, setDragging] = useState(false);
  const isRight = position === "right";

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      if (isRight) {
        const maxW = Math.max(CHAT_MIN_W, window.innerWidth - 560);
        onWidthChange(Math.max(CHAT_MIN_W, Math.min(maxW, Math.round(window.innerWidth - ev.clientX))));
      } else {
        const maxH = Math.max(CHAT_MIN_H, Math.round(window.innerHeight * 0.7));
        onHeightChange(Math.max(CHAT_MIN_H, Math.min(maxH, Math.round(window.innerHeight - ev.clientY))));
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
  }, [dragging, isRight, onWidthChange, onHeightChange]);

  const startDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  const onKeyResize = (ev: KeyboardEvent<HTMLDivElement>) => {
    const step = isRight
      ? ({ ArrowLeft: 16, ArrowRight: -16 } as Record<string, number>)[ev.key]
      : ({ ArrowUp: 16, ArrowDown: -16 } as Record<string, number>)[ev.key];
    if (!step) return;
    ev.preventDefault();
    if (isRight) {
      const maxW = Math.max(CHAT_MIN_W, window.innerWidth - 560);
      onWidthChange(Math.max(CHAT_MIN_W, Math.min(maxW, width + step)));
    } else {
      const maxH = Math.max(CHAT_MIN_H, Math.round(window.innerHeight * 0.7));
      onHeightChange(Math.max(CHAT_MIN_H, Math.min(maxH, height + step)));
    }
  };

  const chatTitle = t(locale, "section.chat");
  const sub = transaction
    ? `${tUi(locale, "chatTiedToTransaction")} · ${transaction.id.slice(0, 8)}… (${transaction.environment})`
    : tUi(locale, "chatNoTransaction");
  const toggleLabel = isRight ? tUi(locale, "chatMoveBottom") : tUi(locale, "chatMoveRight");

  const Tag = isRight ? "aside" : "section";

  return (
    <Tag
      className={isRight ? styles.dock : styles.drawer}
      aria-label={chatTitle}
      data-testid="chat-panel"
      data-position={position}
    >
      <div className={styles.head}>
        <MessageSquare size={18} aria-hidden="true" />
        <div className={styles.titleWrap}>
          <h2 className={styles.title}>{chatTitle}</h2>
          <div className={styles.sub}>{sub}</div>
        </div>
        <button
          type="button"
          className="btn icon"
          aria-label={toggleLabel}
          onClick={() => onPositionChange(isRight ? "bottom" : "right")}
        >
          {isRight ? <PanelBottom size={16} aria-hidden="true" /> : <PanelRight size={16} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label={tUi(locale, "chatOpenSection")}
          onClick={onExpandSection}
        >
          <Maximize2 size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label={tUi(locale, "close")}
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.body}>
        <p className={styles.placeholderNote}>{tUi(locale, "chatComingSoon")}</p>
      </div>

      <div className={styles.composer}>
        <label className="sr-only" htmlFor="chat-panel-input">
          {tUi(locale, "chatPlaceholder")}
        </label>
        <input
          id="chat-panel-input"
          className={styles.input}
          placeholder={tUi(locale, "chatPlaceholder")}
          disabled
        />
        <button type="button" className="btn primary" disabled>
          <Send size={15} aria-hidden="true" />
          {tUi(locale, "chatSend")}
        </button>
      </div>

      <div
        className={`${styles.resize} ${dragging ? styles.dragging : ""}`}
        role="separator"
        tabIndex={0}
        aria-orientation={isRight ? "vertical" : "horizontal"}
        aria-label={tUi(locale, "chatResize")}
        aria-valuenow={isRight ? width : height}
        onPointerDown={startDrag}
        onKeyDown={onKeyResize}
      />
    </Tag>
  );
}

interface ChatSectionProps {
  onOpenInPanel: () => void;
}

export function ChatSection({ onOpenInPanel }: ChatSectionProps) {
  const { locale, transaction } = useDesk();
  const sub = transaction
    ? `${tUi(locale, "chatTiedToTransaction")} · ${transaction.id.slice(0, 8)}… (${transaction.environment})`
    : tUi(locale, "chatNoTransaction");

  return (
    <div data-testid="chat-section">
      <div className={styles.pageHead}>
        <h1>{t(locale, "section.chat")}</h1>
        <span className={styles.sub}>{sub}</span>
        <span className={styles.pageGrow} />
        <button type="button" className="btn" onClick={onOpenInPanel}>
          <PanelRight size={16} aria-hidden="true" />
          {tUi(locale, "chatOpenPanel")}
        </button>
      </div>
      <div className={styles.pageCard}>
        <div className={styles.body}>
          <p className={styles.placeholderNote}>{tUi(locale, "chatComingSoon")}</p>
        </div>
        <div className={styles.composer}>
          <label className="sr-only" htmlFor="chat-section-input">
            {tUi(locale, "chatPlaceholder")}
          </label>
          <input
            id="chat-section-input"
            className={styles.input}
            placeholder={tUi(locale, "chatPlaceholder")}
            disabled
          />
          <button type="button" className="btn primary" disabled>
            <Send size={15} aria-hidden="true" />
            {tUi(locale, "chatSend")}
          </button>
        </div>
      </div>
    </div>
  );
}
