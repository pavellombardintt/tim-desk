/**
 * Builds a real caller -> callee call tree from TransactionPathData,
 * supporting parallel sibling detection, deep chains, missing BFFs,
 * and deduplicated external provider chips on BFF nodes.
 */

import type { ExchangeKind, TransactionExchange, TransactionPathData } from "./types";

export interface OutboundProviderChip {
  target: string;
  count: number;
  worstStatus: number | null;
  hasBad: boolean;
  hasFirstBad: boolean;
  firstRowKey: string;
}

export interface HopTreeNode {
  id: string;
  kind: ExchangeKind | "missing";
  name: string;
  deployedVersion?: string;
  status: number | null;
  elapsed: number | null;
  startMs: number;
  endMs: number;
  badCount: number;
  hasFirstBad: boolean;
  isParallel: boolean;
  outbounds: OutboundProviderChip[];
  children: HopTreeNode[];
}

function normalizeService(name: string): string {
  return name.toLowerCase().replace(/httpclient$|http$|client$/i, "").replace(/[^a-z0-9]/g, "");
}

function parseCaller(who: string): string | null {
  const idx = who.indexOf("→");
  if (idx === -1) return null;
  return who.slice(0, idx).trim();
}

function parseCallee(who: string): string | null {
  const idx = who.indexOf("→");
  if (idx === -1) return null;
  return who.slice(idx + 1).trim();
}

function markParallelChildren(node: HopTreeNode) {
  if (node.children.length >= 2) {
    for (let i = 0; i < node.children.length; i++) {
      for (let j = i + 1; j < node.children.length; j++) {
        const a = node.children[i];
        const b = node.children[j];
        if (a.kind === "missing" || b.kind === "missing") continue;
        // Intervals overlap => parallel execution!
        const aEnd = Math.max(a.endMs, a.startMs + 5);
        const bEnd = Math.max(b.endMs, b.startMs + 5);
        if (a.startMs < bEnd && b.startMs < aEnd) {
          a.isParallel = true;
          b.isParallel = true;
        }
      }
    }
  }
  for (const child of node.children) {
    markParallelChildren(child);
  }
}

export function buildHopTree(data: TransactionPathData | null): HopTreeNode[] {
  if (!data || data.exchanges.length === 0) return [];

  const nodesByName = new Map<string, HopTreeNode>();
  const ordered: { ex: TransactionExchange; node: HopTreeNode }[] = [];

  for (const ex of data.exchanges) {
    const primary = ex.rows[0];
    const startMs = primary ? primary.at * 1000 : 0;
    const dur = primary?.elapsed ?? 0;
    const endMs = startMs + dur;
    const badRows = ex.rows.filter((r) => r.bad);
    const hasFirstBad = Boolean(data.first_bad && ex.rows.some((r) => r.records.includes(data.first_bad!)));

    const node: HopTreeNode = {
      id: `${ex.kind}:${ex.name}`,
      kind: ex.kind,
      name: ex.name,
      deployedVersion: ex.deployedVersion,
      status: primary?.status ?? null,
      elapsed: primary?.elapsed ?? null,
      startMs,
      endMs,
      badCount: badRows.length,
      hasFirstBad,
      isParallel: false,
      outbounds: [],
      children: [],
    };
    nodesByName.set(ex.name.toLowerCase(), node);
    ordered.push({ ex, node });
  }

  const gatewayNode = ordered.find((o) => o.ex.kind === "gateway")?.node ?? null;
  const roots: HopTreeNode[] = [];

  for (let i = 0; i < ordered.length; i++) {
    const { ex, node } = ordered[i];
    if (ex.kind === "gateway") {
      roots.push(node);
      continue;
    }

    const primaryWho = ex.rows[0]?.who ?? "";
    const callerRaw = parseCaller(primaryWho);
    let parent: HopTreeNode | null = null;

    if (callerRaw && callerRaw.toLowerCase() === "gateway" && gatewayNode) {
      parent = gatewayNode;
    } else if (callerRaw) {
      parent = nodesByName.get(callerRaw.toLowerCase()) ?? null;
    }

    // For a provider container (e.g. bu-kc-login) with no arrow in `who`, attach to the innermost enclosing BFF.
    if (!parent && ex.kind === "provider") {
      for (let j = i - 1; j >= 0; j--) {
        const cand = ordered[j];
        if (cand.ex.kind === "bff" && cand.node.startMs <= node.startMs && cand.node.endMs >= node.startMs) {
          parent = cand.node;
          break;
        }
      }
      if (!parent && i > 0) {
        parent = ordered[i - 1].node;
      }
    }

    if (!parent && gatewayNode) {
      parent = gatewayNode;
    }

    if (parent && parent !== node) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // Attach any missing BFFs reported by the gateway under the gateway node.
  for (const missingBff of data.missing) {
    const missingNode: HopTreeNode = {
      id: `missing:${missingBff}`,
      kind: "missing",
      name: missingBff,
      status: null,
      elapsed: null,
      startMs: 0,
      endMs: 0,
      badCount: 1,
      hasFirstBad: false,
      isParallel: false,
      outbounds: [],
      children: [],
    };
    if (gatewayNode) {
      gatewayNode.children.push(missingNode);
    } else {
      roots.push(missingNode);
    }
  }

  // Populate outbound external provider chips on BFF nodes (excluding children already rendered as tree nodes).
  for (const { ex, node } of ordered) {
    if (ex.kind !== "bff") continue;
    const childNorms = new Set(node.children.map((c) => normalizeService(c.name)));
    const outMap = new Map<string, OutboundProviderChip>();

    for (const r of ex.rows.slice(1)) {
      const target = parseCallee(r.who);
      if (!target) continue;
      if (childNorms.has(normalizeService(target))) continue;

      const rowKey = r.records.join(",");
      const isRowFirst = Boolean(data.first_bad && r.records.includes(data.first_bad));
      const existing = outMap.get(target);
      if (!existing) {
        outMap.set(target, {
          target,
          count: 1,
          worstStatus: r.status,
          hasBad: r.bad,
          hasFirstBad: isRowFirst,
          firstRowKey: rowKey,
        });
      } else {
        existing.count += 1;
        if (r.bad) existing.hasBad = true;
        if (isRowFirst) {
          existing.hasFirstBad = true;
          existing.firstRowKey = rowKey;
        }
        if (r.status !== null && (existing.worstStatus === null || r.status > existing.worstStatus)) {
          existing.worstStatus = r.status;
        }
      }
    }
    node.outbounds = [...outMap.values()];
  }

  for (const root of roots) {
    markParallelChildren(root);
  }

  return roots;
}

export function treeMetrics(roots: HopTreeNode[]): { maxDepth: number; nodeCount: number; hasBranches: boolean } {
  let maxDepth = 0;
  let nodeCount = 0;
  let hasBranches = false;

  const walk = (nodes: HopTreeNode[], depth: number) => {
    if (nodes.length > 1) hasBranches = true;
    for (const n of nodes) {
      nodeCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      if (n.children.length > 0) {
        walk(n.children, depth + 1);
      }
    }
  };
  walk(roots, 1);
  return { maxDepth, nodeCount, hasBranches };
}
