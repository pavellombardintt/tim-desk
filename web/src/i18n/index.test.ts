import { describe, expect, it } from "vitest";
import { CATALOG, formatMessage, formatPlural, resolveLanguage, t } from "./index";

const PLACEHOLDER = /\{([a-zA-Z0-9_]+)\}/g;

function placeholders(template: string): string[] {
  return [...new Set([...template.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
}

describe("resolveLanguage", () => {
  it("picks Italian when no preference is saved and the browser speaks Italian", () => {
    expect(resolveLanguage("", ["it-IT", "en-US"])).toBe("it");
    expect(resolveLanguage(null, ["it"])).toBe("it");
    expect(resolveLanguage(undefined, ["IT-ch"])).toBe("it");
  });

  it("picks English when no preference is saved and the browser is not Italian", () => {
    expect(resolveLanguage("", ["en-US"])).toBe("en");
    expect(resolveLanguage("", ["fr-FR", "it-IT"])).toBe("en");
    expect(resolveLanguage("", [])).toBe("en");
  });

  it("respects the user's saved choice regardless of the browser language", () => {
    expect(resolveLanguage("en", ["it-IT"])).toBe("en");
    expect(resolveLanguage("it", ["en-US"])).toBe("it");
  });
});

describe("catalogue parity", () => {
  it("has the exact same message codes and placeholders in Italian and English", () => {
    const itKeys = Object.keys(CATALOG.it).sort();
    const enKeys = Object.keys(CATALOG.en).sort();
    expect(itKeys).toEqual(enKeys);

    for (const key of itKeys) {
      const itText = (CATALOG.it as Record<string, string>)[key];
      const enText = (CATALOG.en as Record<string, string>)[key];
      expect(itText.trim().length, `empty Italian text for ${key}`).toBeGreaterThan(0);
      expect(enText.trim().length, `empty English text for ${key}`).toBeGreaterThan(0);
      expect(placeholders(itText), `placeholder mismatch for ${key}`).toEqual(placeholders(enText));
    }
  });
});

describe("formatMessage and Intl", () => {
  it("renders a coded Activity row in both Italian and English with localized numbers", () => {
    const row = {
      code: "user_lane_connection",
      params: {
        client: "git",
        target: "www.example.org:443",
        outcome: { code: "outcome_opened_direct", params: {} },
        bytes_out: { code: "fmt_bytes", params: { bytes: 1500 } },
        bytes_in: { code: "fmt_bytes", params: { bytes: 10 } },
        duration: { code: "fmt_duration", params: { seconds: 65 } },
      },
    };
    expect(formatMessage("it", row)).toBe("git · www.example.org:443 · aperta, diretta · 1,5 kB inviati, 10 B ricevuti · 1 min 5 s");
    expect(formatMessage("en", row)).toBe("git · www.example.org:443 · opened, direct · 1.5 kB sent, 10 B received · 1 min 5 s");
  });

  it("preserves {{secret:NAME}} placeholders inside messages", () => {
    expect(t("it", "agent_lane_secret_missing", { name: "KIBANA_API_KEY", environment: "collaudo" })).toBe(
      "Corsia agente: segnaposto {{secret:KIBANA_API_KEY}} senza valore per collaudo",
    );
    expect(t("en", "agent_lane_secret_missing", { name: "KIBANA_API_KEY", environment: "collaudo" })).toBe(
      "Agent lane: placeholder {{secret:KIBANA_API_KEY}} has no value for collaudo",
    );
  });

  it("supports typed lookups and Intl plurals", () => {
    expect(t("it", "desk_started")).toBe("Desk avviato");
    expect(t("en", "desk_started")).toBe("Desk started");
    expect(t("en", "action.close_all")).toBe("Disconnect all");
    expect(formatPlural("en", 1, { one: "row", other: "rows" })).toBe("row");
    expect(formatPlural("en", 3, { one: "row", other: "rows" })).toBe("rows");
  });
});
