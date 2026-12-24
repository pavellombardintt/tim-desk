import {
  List,
  MessageSquare,
  PanelLeft,
  Plug,
  Route,
  Send,
  SlidersVertical,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { t } from "../i18n";
import { tUi } from "../i18n/ui";
import { NAV_SECTIONS, sectionHash, type NavSectionId, type SectionId } from "../router";
import { useDesk } from "../state/DeskContext";
import { StatusIcon } from "./StatusIcon";
import styles from "./Sidebar.module.css";

export const SIDE_MIN = 232;
export const SIDE_MAX = 360;
export const SIDE_DEFAULT = 248;
export const SIDE_COLLAPSED = 76;

const SECTION_ICON: Record<NavSectionId, LucideIcon> = {
  connection: Plug,
  calls: Send,
  transaction: Route,
  chat: MessageSquare,
  activity: List,
  configuration: SlidersVertical,
};

interface SidebarProps {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  width: number;
  collapsed: boolean;
  onWidthChange: (width: number) => void;
  onCollapsedChange: (collapsed: boolean) => void;
}

export function Sidebar({
  activeSection,
  onNavigate,
  width,
  collapsed,
  onWidthChange,
  onCollapsedChange,
}: SidebarProps) {
  const { locale, statusLights, transaction } = useDesk();
  const [dragging, setDragging] = useState(false);
  const tidRef = useRef<HTMLSpanElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);

  // Show full transaction id when the sidebar is wide enough, middle-truncated otherwise.
  useLayoutEffect(() => {
    const el = tidRef.current;
    if (!el || !transaction || collapsed) return;
    const id = transaction.id;
    el.textContent = id;
    if (el.clientWidth === 0) return;
    for (let n = 10; n >= 3 && el.scrollWidth > el.clientWidth; n--) {
      el.textContent = `${id.slice(0, n)}…${id.slice(-n)}`;
    }
  }, [transaction, width, collapsed]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const x = ev.clientX;
      if (collapsed) {
        if (x > 190) {
          onWidthChange(Math.max(SIDE_MIN, Math.min(SIDE_MAX, Math.round(x))));
          onCollapsedChange(false);
        }
        return;
      }
      if (x < 170) {
        onCollapsedChange(true);
        return;
      }
      onWidthChange(Math.max(SIDE_MIN, Math.min(SIDE_MAX, Math.round(x))));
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
  }, [dragging, collapsed, onWidthChange, onCollapsedChange]);

  const startDrag = (ev: PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(true);
    document.body.style.userSelect = "none";
  };

  const onHandleKeyDown = (ev: KeyboardEvent<HTMLDivElement>) => {
    const stepMap: Record<string, number> = {
      ArrowLeft: -16,
      ArrowRight: 16,
      Home: -999,
      End: 999,
    };
    const step = stepMap[ev.key];
    if (step === undefined) return;
    ev.preventDefault();
    if (collapsed) {
      if (step > 0) onCollapsedChange(false);
    } else if (step < 0 && width <= SIDE_MIN) {
      onCollapsedChange(true);
    } else {
      onWidthChange(Math.max(SIDE_MIN, Math.min(SIDE_MAX, width + step)));
    }
  };

  const collapseLabel = collapsed ? tUi(locale, "sideExpand") : tUi(locale, "sideCollapse");
  const statusLabel = t(locale, "section.status");
  const envClass =
    transaction?.environment === "produzione" ? styles.envProduzione : styles.envCollaudo;

  return (
    <nav
      className={`${styles.side} ${collapsed ? styles.collapsed : ""} ${envClass}`}
      aria-label={tUi(locale, "sections")}
      data-collapsed={collapsed ? "true" : "false"}
    >
      <div className={styles.brandRow}>
        <div className={styles.brand}>
          <b>TIM</b>
          <span>Desk</span>
        </div>
        <button
          type="button"
          className={`btn icon ${styles.collapseBtn}`}
          aria-expanded={!collapsed}
          aria-label={collapseLabel}
          onClick={() => onCollapsedChange(!collapsed)}
        >
          <PanelLeft size={16} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.navList}>
        {NAV_SECTIONS.map((section) => {
          const Icon = SECTION_ICON[section];
          const label = t(locale, `section.${section}`);
          const hasTx = section === "transaction" && transaction !== null;
          const current = section === activeSection;
          return (
            <a
              key={section}
              href={sectionHash(section)}
              className={`${styles.navLink} ${hasTx ? styles.hasSub : ""}`}
              aria-current={current ? "page" : undefined}
              onClick={(ev) => {
                ev.preventDefault();
                onNavigate(section);
              }}
            >
              <span className={styles.icw}>
                <Icon size={20} aria-hidden="true" strokeWidth={2} />
                {hasTx ? (
                  <i
                    className={styles.dot}
                    aria-hidden="true"
                    data-env={transaction.environment}
                  />
                ) : null}
              </span>
              <span className={styles.lbl}>
                {label}
                {hasTx ? (
                  <small className={styles.sub} data-testid="sidebar-tx">
                    <span className={styles.tid} ref={tidRef}>
                      {transaction.id}
                    </span>
                    <span className={styles.env}> · {transaction.environment}</span>
                  </small>
                ) : null}
              </span>
              <span className={styles.tip} aria-hidden="true">
                {hasTx ? (
                  <>
                    {tUi(locale, "transactionUnderReview")}
                    <small>
                      {transaction.id} · {transaction.environment}
                    </small>
                  </>
                ) : (
                  label
                )}
              </span>
            </a>
          );
        })}
      </div>

      <div className={styles.sideLights} tabIndex={collapsed ? 0 : undefined}>
        <div className={styles.box}>
          <h2 className={styles.boxTitle}>{statusLabel}</h2>
          <ul className={styles.lights} aria-label={statusLabel} data-testid="status-lights">
            {statusLights.map((light) => (
              <li
                key={light.key}
                className={styles.light}
                data-light={light.key}
                data-s={light.state}
              >
                <StatusIcon state={light.state} size={16} className={styles.lightIcon} />
                <span className={styles.lightName}>{light.label}</span>
                <span className={styles.lightState}>{light.stateWord}</span>
              </li>
            ))}
          </ul>
        </div>
        {collapsed ? (
          <div className={styles.fly} aria-hidden="true" data-testid="status-flyout">
            <h3>{statusLabel}</h3>
            {statusLights.map((light) => (
              <div key={light.key} className={styles.flyRow} data-s={light.state}>
                <StatusIcon state={light.state} size={16} className={styles.lightIcon} />
                <b>{light.label}</b>
                <span className={styles.flyState}>{light.stateWord}</span>
                {light.detail ? <span className={styles.flyDetail}>{light.detail}</span> : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div
        ref={handleRef}
        className={`${styles.resize} ${dragging ? styles.dragging : ""}`}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={tUi(locale, "sideWidth")}
        aria-valuemin={SIDE_MIN}
        aria-valuemax={SIDE_MAX}
        aria-valuenow={collapsed ? SIDE_COLLAPSED : width}
        onPointerDown={startDrag}
        onDoubleClick={() => {
          onCollapsedChange(false);
          onWidthChange(SIDE_DEFAULT);
        }}
        onKeyDown={onHandleKeyDown}
      />
    </nav>
  );
}
