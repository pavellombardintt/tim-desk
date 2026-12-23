import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  GitBranch,
  Globe2,
  Layers,
  Server,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { HopTreeNode } from "./hopTree";
import styles from "./HopMapTree.module.css";
import { kindLabel, statusTone } from "./jsonHighlight";
import shared from "./shared.module.css";
import type { ExchangeKind } from "./types";

export type HopMapMode = "left-tree" | "compact-top" | "vertical-tree";

interface HopMapTreeProps {
  roots: HopTreeNode[];
  mode: HopMapMode;
  focusedService: string | null;
  onFocusService: (name: string | null) => void;
  onJumpToRow: (rowKey: string) => void;
  expanded?: boolean;
}

function KindIcon({ kind, size = 12 }: { kind: ExchangeKind; size?: number }) {
  if (kind === "gateway") return <Globe2 size={size} aria-hidden="true" />;
  if (kind === "bff") return <Layers size={size} aria-hidden="true" />;
  return <Server size={size} aria-hidden="true" />;
}

function HorizontalNode({
  node,
  compact,
  focusedService,
  onFocusService,
  onJumpToRow,
}: {
  node: HopTreeNode;
  compact: boolean;
  focusedService: string | null;
  onFocusService: (name: string | null) => void;
  onJumpToRow: (rowKey: string) => void;
}) {
  const isMissing = node.kind === "missing";
  const isFocused = focusedService === node.name;
  const tone = statusTone(node.status, node.badCount > 0);
  const hasParallelChildren = node.children.some((c) => c.isParallel);

  return (
    <div className={styles.hNodeGroup}>
      <div
        data-first-bad={node.hasFirstBad ? "true" : undefined}
        className={`${styles.cardWrap} ${compact ? styles.cardCompact : ""} ${
          isMissing
            ? styles.cardMissing
            : node.hasFirstBad
              ? styles.cardFirstBad
              : node.badCount > 0
                ? styles.cardWarn
                : styles.cardOk
        } ${isFocused ? styles.cardFocused : ""}`}
      >
        <button
          type="button"
          disabled={isMissing}
          aria-pressed={isFocused}
          className={styles.cardMain}
          onClick={() => onFocusService(isFocused ? null : node.name)}
        >
          <div className={styles.cardHead}>
            <span className={styles.cardKind}>
              {isMissing ? <AlertTriangle size={11} aria-hidden="true" /> : <KindIcon kind={node.kind as ExchangeKind} size={12} />}
              {isMissing ? "Nessun log" : kindLabel(node.kind as ExchangeKind)}
            </span>
            {node.status !== null ? (
              <span
                className={`${shared.statusBadge} ${styles.miniStatus} ${
                  tone === "ok" ? shared.statusOk : tone === "warn" ? shared.statusWarn : shared.statusBad
                }`}
              >
                {node.status}
              </span>
            ) : null}
          </div>

          <div className={styles.cardName} title={node.name}>
            {node.name}
          </div>

          <div className={styles.cardFoot}>
            {isMissing ? (
              <span className={styles.missingText}>Nessuna riga in Kibana</span>
            ) : (
              <>
                {node.elapsed !== null ? <span className="mono">{node.elapsed} ms</span> : null}
                {node.deployedVersion && !compact ? <span className={styles.verTag}>v{node.deployedVersion}</span> : null}
                {node.hasFirstBad && node.outbounds.every((o) => !o.hasFirstBad) ? (
                  <span className={shared.firstBadBadge}>1° errore</span>
                ) : null}
              </>
            )}
          </div>
        </button>

        {node.outbounds.length > 0 ? (
          <div className={`${styles.outList} ${compact ? styles.outListCompact : ""}`}>
            {node.outbounds.map((out) => {
              const outTone = statusTone(out.worstStatus, out.hasBad);
              return (
                <button
                  key={out.target}
                  type="button"
                  className={`${styles.outChip} ${
                    out.hasFirstBad ? styles.outFirst : out.hasBad ? styles.outBad : styles.outOk
                  }`}
                  title={`Ispeziona la chiamata a ${out.target}`}
                  onClick={() => onJumpToRow(out.firstRowKey)}
                >
                  <CornerDownRight size={10} aria-hidden="true" />
                  <span className={styles.outName}>{out.target}</span>
                  {out.worstStatus !== null ? (
                    <span
                      className={
                        outTone === "ok" ? styles.stOk : outTone === "warn" ? styles.stWarn : styles.stBad
                      }
                    >
                      {out.worstStatus}
                    </span>
                  ) : null}
                  {out.count > 1 ? <span className={styles.outCount}>×{out.count}</span> : null}
                  {out.hasFirstBad ? <span className={styles.outFirstTag}>1° err</span> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {node.children.length === 1 ? (
        <div className={styles.singleChild}>
          <ArrowRight size={14} className={styles.arrow} aria-hidden="true" />
          <HorizontalNode
            node={node.children[0]}
            compact={compact}
            focusedService={focusedService}
            onFocusService={onFocusService}
            onJumpToRow={onJumpToRow}
          />
        </div>
      ) : node.children.length > 1 ? (
        <div className={styles.branchWrap}>
          <div className={styles.branchStem}>
            <span className={styles.stemLine} aria-hidden="true" />
            {hasParallelChildren ? (
              <span className={styles.parallelPill} title="Chiamate eseguite in parallelo dallo stesso servizio">
                <GitBranch size={10} aria-hidden="true" />
                parallelo
              </span>
            ) : null}
          </div>
          <div className={styles.branchCol}>
            {node.children.map((child) => (
              <div key={child.id} className={styles.branchItem}>
                <span className={styles.branchArm} aria-hidden="true" />
                <HorizontalNode
                  node={child}
                  compact={compact}
                  focusedService={focusedService}
                  onFocusService={onFocusService}
                  onJumpToRow={onJumpToRow}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VerticalNode({
  node,
  depth,
  focusedService,
  onFocusService,
  onJumpToRow,
}: {
  node: HopTreeNode;
  depth: number;
  focusedService: string | null;
  onFocusService: (name: string | null) => void;
  onJumpToRow: (rowKey: string) => void;
}) {
  const isMissing = node.kind === "missing";
  const isFocused = focusedService === node.name;
  const tone = statusTone(node.status, node.badCount > 0);

  return (
    <div className={styles.vNodeBlock}>
      <div
        className={`${styles.vRow} ${
          isMissing
            ? styles.vRowMissing
            : node.hasFirstBad
              ? styles.vRowFirstBad
              : node.badCount > 0
                ? styles.vRowWarn
                : styles.vRowOk
        } ${isFocused ? styles.vRowFocused : ""}`}
        style={{ marginLeft: `${depth * 22}px` }}
      >
        {depth > 0 ? <span className={styles.vElbow} aria-hidden="true" /> : null}

        <button
          type="button"
          disabled={isMissing}
          aria-pressed={isFocused}
          className={styles.vMainBtn}
          onClick={() => onFocusService(isFocused ? null : node.name)}
        >
          <span className={styles.vKind}>
            {isMissing ? <AlertTriangle size={12} aria-hidden="true" /> : <KindIcon kind={node.kind as ExchangeKind} size={13} />}
            {isMissing ? "Nessun log" : kindLabel(node.kind as ExchangeKind)}
          </span>

          <span className={styles.vName} title={node.name}>
            {node.name}
          </span>

          {node.deployedVersion ? <span className={styles.verTag}>v{node.deployedVersion}</span> : null}

          {node.isParallel ? (
            <span className={styles.parallelInline} title="Eseguito in parallelo con altri servizi fratelli">
              <GitBranch size={10} aria-hidden="true" />
              parallelo
            </span>
          ) : null}

          {isMissing ? (
            <span className={styles.missingText}>Nessuna riga in Kibana</span>
          ) : null}

          {node.hasFirstBad && node.outbounds.every((o) => !o.hasFirstBad) ? (
            <span className={shared.firstBadBadge}>1° errore</span>
          ) : null}

          <span className={shared.topGrow} />

          {node.status !== null ? (
            <span
              className={`${shared.statusBadge} ${styles.miniStatus} ${
                tone === "ok" ? shared.statusOk : tone === "warn" ? shared.statusWarn : shared.statusBad
              }`}
            >
              {node.status}
            </span>
          ) : null}

          {node.elapsed !== null ? <span className={styles.vElapsed}>{node.elapsed} ms</span> : null}
        </button>

        {node.outbounds.length > 0 ? (
          <div className={styles.vOutRow}>
            {node.outbounds.map((out) => {
              const outTone = statusTone(out.worstStatus, out.hasBad);
              return (
                <button
                  key={out.target}
                  type="button"
                  className={`${styles.outChip} ${styles.vOutChip} ${
                    out.hasFirstBad ? styles.outFirst : out.hasBad ? styles.outBad : styles.outOk
                  }`}
                  onClick={() => onJumpToRow(out.firstRowKey)}
                >
                  <CornerDownRight size={10} aria-hidden="true" />
                  <span className={styles.outName}>{out.target}</span>
                  {out.worstStatus !== null ? (
                    <span className={outTone === "ok" ? styles.stOk : outTone === "warn" ? styles.stWarn : styles.stBad}>
                      {out.worstStatus}
                    </span>
                  ) : null}
                  {out.count > 1 ? <span className={styles.outCount}>×{out.count}</span> : null}
                  {out.hasFirstBad ? <span className={styles.outFirstTag}>1° err</span> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {node.children.map((child) => (
        <VerticalNode
          key={child.id}
          node={child}
          depth={depth + 1}
          focusedService={focusedService}
          onFocusService={onFocusService}
          onJumpToRow={onJumpToRow}
        />
      ))}
    </div>
  );
}

export function HopMapTree({
  roots,
  mode,
  focusedService,
  onFocusService,
  onJumpToRow,
  expanded = false,
}: HopMapTreeProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollHints = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  // Auto-scroll to bring the first-bad node into view when a deep horizontal chain overflows!
  useEffect(() => {
    if (mode === "vertical-tree") return;
    const el = scrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      const badNode = el.querySelector<HTMLElement>('[data-first-bad="true"]');
      if (badNode && el.scrollWidth > el.clientWidth + 8) {
        const targetLeft = Math.max(0, badNode.offsetLeft - el.clientWidth + badNode.offsetWidth + 32);
        el.scrollTo({ left: targetLeft, behavior: "smooth" });
      }
      updateScrollHints();
    });
    window.addEventListener("resize", updateScrollHints);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateScrollHints);
    };
  }, [roots, mode, expanded]);

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  if (mode === "vertical-tree" && !expanded) {
    return (
      <div className={styles.vTree}>
        {roots.map((root) => (
          <VerticalNode
            key={root.id}
            node={root}
            depth={0}
            focusedService={focusedService}
            onFocusService={onFocusService}
            onJumpToRow={onJumpToRow}
          />
        ))}
      </div>
    );
  }

  const compact = mode === "compact-top" && !expanded;

  return (
    <div className={styles.hScrollerOuter}>
      {canLeft ? (
        <button
          type="button"
          className={`${styles.scrollBtn} ${styles.scrollLeft}`}
          aria-label="Scorri mappa a sinistra"
          onClick={() => scrollBy(-260)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      ) : null}

      <div
        ref={scrollRef}
        className={`${styles.hScroller} ${canLeft ? styles.fadeLeft : ""} ${canRight ? styles.fadeRight : ""}`}
        onScroll={updateScrollHints}
      >
        <div className={styles.hCanvas}>
          <div className={styles.originPill} aria-hidden="true">
            <User size={13} />
            <span>Bot</span>
          </div>
          <ArrowRight size={14} className={styles.arrow} aria-hidden="true" />

          {roots.length === 1 ? (
            <HorizontalNode
              node={roots[0]}
              compact={compact}
              focusedService={focusedService}
              onFocusService={onFocusService}
              onJumpToRow={onJumpToRow}
            />
          ) : (
            <div className={styles.branchCol}>
              {roots.map((root) => (
                <HorizontalNode
                  key={root.id}
                  node={root}
                  compact={compact}
                  focusedService={focusedService}
                  onFocusService={onFocusService}
                  onJumpToRow={onJumpToRow}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {canRight ? (
        <button
          type="button"
          className={`${styles.scrollBtn} ${styles.scrollRight}`}
          aria-label="Scorri mappa a destra"
          onClick={() => scrollBy(260)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
