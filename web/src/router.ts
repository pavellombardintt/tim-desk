export type NavSectionId =
  | "connection"
  | "calls"
  | "transaction"
  | "chat"
  | "activity"
  | "configuration";

export type SectionId = NavSectionId | "guided-setup";

export interface RouteState {
  section: SectionId;
  confirmationId: number | null;
}

export const NAV_SECTIONS: readonly NavSectionId[] = [
  "connection",
  "calls",
  "transaction",
  "chat",
  "activity",
  "configuration",
] as const;

/** Maps each not-yet-ported section to its hash route on the current page at `/`. */
export const OLD_PAGE_HASH: Record<Exclude<SectionId, "chat">, string> = {
  connection: "/#/collegamento",
  calls: "/#/chiamate",
  transaction: "/#/transaction",
  activity: "/#/registro",
  configuration: "/#/configurazione",
  "guided-setup": "/#/benvenuto",
};

const VALID_SECTIONS = new Set<string>([...NAV_SECTIONS, "guided-setup"]);

export function parseHash(hash: string): RouteState {
  const clean = hash.replace(/^#\/?/, "").trim();
  if (!clean) {
    return { section: "connection", confirmationId: null };
  }
  const parts = clean.split("/").filter(Boolean);
  const head = parts[0]?.toLowerCase() ?? "";
  if (head === "conferme" || head === "confirmations") {
    const id = parts[1] && /^\d+$/.test(parts[1]) ? Number(parts[1]) : null;
    return { section: "connection", confirmationId: id };
  }
  if (VALID_SECTIONS.has(head)) {
    return { section: head as SectionId, confirmationId: null };
  }
  return { section: "connection", confirmationId: null };
}

export function sectionHash(section: SectionId): string {
  return `#/${section}`;
}
