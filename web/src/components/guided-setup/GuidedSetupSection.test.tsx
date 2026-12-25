import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "../../App";
import type { ConnectionSnapshot, SetupStatusSnapshot } from "../../state/types";

interface MockSecretSlot {
  environment: "collaudo" | "produzione" | null;
  set: boolean;
  missing: boolean;
  set_at: number | null;
  last_used: number | null;
  last_rejected: number | null;
}

interface MockSecretItem {
  name: string;
  purpose: { code: string; params: Record<string, unknown> } | string;
  network: boolean;
  mandatory: boolean;
  values: MockSecretSlot[];
}

interface MockHostClient {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  can_add: boolean;
}

export interface MockDeskBackend {
  config: {
    shared: {
      level1: { gateway: string; group: string; user_domain: string; domains: string[]; networks: string[] };
      level2: { server: string; pins: string[]; domains: string[]; networks: string[] };
      pac_url: string;
      environments: {
        collaudo: { hosts: string[]; kibana: string };
        produzione: { hosts: string[]; kibana: string };
      };
      clients: { gitlab: string; kube_clusters: string[] };
    };
    personal: {
      matricola: string;
      postman_folders: string[];
      chat_folders: string[];
      chat_model: string;
      browser: string;
      language: string;
      theme: string;
    };
  };
  secrets: MockSecretItem[];
  connection: ConnectionSnapshot;
  setup: SetupStatusSnapshot;
  helper: boolean;
  clients: MockHostClient[];
  onCheck?: (level: "level1" | "level2") => { error: unknown };
  onLogin?: (level: "level1" | "level2", body: Record<string, unknown>) => { error: unknown };
  onKibana?: (env: "collaudo" | "produzione") => { error: unknown };
  onComplete?: () => { status?: number; error?: unknown };
  onConnect?: () => void;
  onConnectionStep?: (body: Record<string, unknown>) => void;
}

function makeFreshBackend(overrides: Partial<MockDeskBackend> = {}): MockDeskBackend {
  const base: MockDeskBackend = {
    config: {
      shared: {
        level1: { gateway: "", group: "", user_domain: "", domains: [], networks: [] },
        level2: { server: "", pins: [], domains: [], networks: [] },
        pac_url: "",
        environments: {
          collaudo: { hosts: [], kibana: "" },
          produzione: { hosts: [], kibana: "" },
        },
        clients: { gitlab: "", kube_clusters: [] },
      },
      personal: {
        matricola: "",
        postman_folders: [],
        chat_folders: [],
        chat_model: "",
        browser: "",
        language: "it",
        theme: "",
      },
    },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: "PSK",
        network: true,
        mandatory: true,
        values: [{ environment: null, set: false, missing: true, set_at: null, last_used: null, last_rejected: null }],
      },
      {
        name: "PASSWORD_2_LIVELLO",
        purpose: "Password 2nd level",
        network: true,
        mandatory: true,
        values: [{ environment: null, set: false, missing: true, set_at: null, last_used: null, last_rejected: null }],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: "Kibana collaudo",
        network: false,
        mandatory: false,
        values: [{ environment: "collaudo", set: false, missing: false, set_at: null, last_used: null, last_rejected: null }],
      },
      {
        name: "PASSWORD_TIM",
        purpose: "Kibana produzione",
        network: false,
        mandatory: false,
        values: [{ environment: "produzione", set: false, missing: false, set_at: null, last_used: null, last_rejected: null }],
      },
    ],
    connection: {
      levels: {
        level1: { state: "down", since: null },
        level2: { state: "down", since: null },
        gcloud: { state: "down", since: null },
      },
      step: null,
      error: null,
      pac: { at: null, error: null },
    },
    setup: {
      open: true,
      completed: null,
      resume: "benvenuto",
      missing: [],
      steps: [
        { name: "benvenuto", mandatory: false, skippable: false, state: "todo" },
        { name: "condivisa", mandatory: true, skippable: false, state: "todo" },
        { name: "matricola", mandatory: true, skippable: false, state: "todo" },
        { name: "psk", mandatory: true, skippable: false, state: "todo" },
        { name: "level1", mandatory: true, skippable: false, state: "todo", free_check: false },
        {
          name: "level2",
          mandatory: true,
          skippable: false,
          state: "todo",
          free_check: false,
          server_pin: null,
          pin_trusted: true,
          saved_pins: [],
        },
        { name: "gcloud", mandatory: false, skippable: true, state: "todo" },
        { name: "kibana_collaudo", mandatory: false, skippable: true, state: "todo" },
        { name: "kibana_produzione", mandatory: false, skippable: true, state: "todo" },
        { name: "client", mandatory: false, skippable: true, state: "todo" },
        { name: "riepilogo", mandatory: false, skippable: false, state: "todo" },
      ],
    },
    helper: true,
    clients: [
      {
        name: "start-menu",
        label: "Collegamenti nel menu Start",
        description: "Start > TIM Desk",
        installed: true,
        can_add: true,
      },
      {
        name: "git",
        label: "Proxy git per GitLab TIM",
        description: "Configura git sulla corsia utente",
        installed: false,
        can_add: true,
      },
    ],
  };
  return { ...base, ...overrides };
}

function deepMerge(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object") {
      deepMerge(target[k] as Record<string, unknown>, v as Record<string, unknown>);
    } else {
      target[k] = v;
    }
  }
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function recomputeSetupFromState(state: MockDeskBackend): void {
  const sh = state.config.shared;
  const sharedOk = Boolean(sh.level1.gateway && sh.level1.group && sh.level2.server);
  const pskSet = Boolean(state.secrets.find((s) => s.name === "PSK_1_LIVELLO")?.values[0]?.set);
  const setStep = (name: string, patch: Record<string, unknown>) => {
    const s = state.setup.steps.find((x) => x.name === name);
    if (s) Object.assign(s, patch);
  };
  setStep("benvenuto", { state: sharedOk ? "done" : "todo" });
  setStep("condivisa", { state: sharedOk ? "done" : "todo" });
  setStep("matricola", { state: state.config.personal.matricola ? "done" : "todo" });
  setStep("psk", { state: pskSet ? "done" : "todo" });
  const l2 = state.setup.steps.find((x) => x.name === "level2");
  if (l2) {
    l2.saved_pins = [...sh.level2.pins];
    l2.pin_trusted = !l2.server_pin || sh.level2.pins.includes(l2.server_pin);
  }
  setStep("gcloud", { state: state.connection.levels.gcloud.state === "up" ? "done" : "todo" });
  const clientsOk = Boolean(sh.clients.gitlab || sh.clients.kube_clusters.length > 0);
  if (clientsOk) setStep("client", { state: "done" });
}

function installMockFetch(state: MockDeskBackend) {
  const calls: Array<{ method: string; url: string; body: unknown }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });

    if (url === "/api/config" && method === "GET") {
      return jsonRes({ ...state.config, fields: [] });
    }
    if (url === "/api/config" && method === "PUT") {
      deepMerge(state.config as unknown as Record<string, unknown>, body as Record<string, unknown>);
      recomputeSetupFromState(state);
      return jsonRes({ ok: true, changed: [] });
    }
    if (url === "/api/config/import" && method === "POST") {
      const doc = body as { shared?: Record<string, unknown> };
      if (!doc || typeof doc.shared !== "object" || Array.isArray(doc.shared)) {
        return jsonRes({ error: { code: "config_not_shared_export", params: {} } }, 400);
      }
      deepMerge(state.config.shared as unknown as Record<string, unknown>, doc.shared);
      recomputeSetupFromState(state);
      return jsonRes({ ok: true });
    }
    if (url === "/api/secrets" && method === "GET") {
      return jsonRes({ secrets: state.secrets });
    }
    if (url.startsWith("/api/secrets/") && method === "PUT") {
      const name = decodeURIComponent(url.slice("/api/secrets/".length));
      const payload = body as { environment?: "collaudo" | "produzione" | null; value: string };
      const env = payload.environment ?? null;
      const item = state.secrets.find((s) => s.name === name);
      if (item) {
        const slot = item.values.find((v) => v.environment === env);
        if (slot) {
          slot.set = true;
          slot.missing = false;
          slot.set_at = 1_800_000_000;
          slot.last_rejected = null;
        }
      }
      recomputeSetupFromState(state);
      return jsonRes({ ok: true });
    }
    if (url === "/api/connection" && method === "GET") {
      return jsonRes(state.connection);
    }
    if (url === "/api/confirmations" && method === "GET") {
      return jsonRes({ now: 1_800_000_000, pending: [], decided: [] });
    }
    if (url === "/api/transaction" && method === "GET") {
      return jsonRes({ transaction: null });
    }
    if (url === "/api/activity" && method === "GET") {
      return jsonRes({ rows: [] });
    }
    if (url === "/api/setup" && method === "GET") {
      return jsonRes(state.setup);
    }
    if (url === "/api/setup/complete" && method === "POST") {
      const res = state.onComplete?.() ?? {};
      if (res.status && res.status >= 400) {
        return jsonRes({ error: res.error }, res.status);
      }
      state.setup.completed = 1_800_000_100;
      state.setup.open = false;
      return jsonRes({ ...state.setup, error: res.error ?? null });
    }
    if ((url === "/api/setup/level1/check" || url === "/api/setup/level2/check") && method === "POST") {
      const level = url.includes("level1") ? "level1" : "level2";
      const res = state.onCheck?.(level) ?? { error: null };
      return jsonRes({ ...state.setup, error: res.error });
    }
    if ((url === "/api/setup/level1/login" || url === "/api/setup/level2/login") && method === "POST") {
      const level = url.includes("level1") ? "level1" : "level2";
      const res = state.onLogin?.(level, (body as Record<string, unknown>) ?? {}) ?? { error: null };
      return jsonRes({ ...state.setup, error: res.error });
    }
    if ((url === "/api/setup/kibana/collaudo" || url === "/api/setup/kibana/produzione") && method === "POST") {
      const env = url.endsWith("collaudo") ? "collaudo" : "produzione";
      const res = state.onKibana?.(env) ?? { error: null };
      return jsonRes({ ...state.setup, error: res.error });
    }
    if (url === "/api/connection/connect" && method === "POST") {
      state.onConnect?.();
      return jsonRes(state.connection);
    }
    if (url === "/api/connection/step" && method === "POST") {
      state.onConnectionStep?.((body as Record<string, unknown>) ?? {});
      return jsonRes(state.connection);
    }
    if (url === "/api/clients" && method === "GET") {
      if (!state.helper) {
        return jsonRes({ helper: false, clients: [], message: { code: "host_no_helper", params: {} } });
      }
      return jsonRes({ helper: true, clients: state.clients });
    }
    if ((url === "/api/clients/add" || url === "/api/clients/remove") && method === "POST") {
      const action = url.endsWith("/add") ? "add" : "remove";
      const chosen = ((body as { clients?: string[] })?.clients ?? []) as string[];
      for (const c of state.clients) {
        if (chosen.includes(c.name)) {
          c.installed = action === "add";
        }
      }
      return jsonRes({
        ok: true,
        output: chosen.map((name) => `[OK] ${action}: ${name}`).join("\n"),
        clients: state.clients,
      });
    }
    return jsonRes({ error: { code: "raw", params: { text: `Unexpected ${method} ${url}` } } }, 404);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

describe("Guided setup surface lifecycle & Variant D", () => {
  it("opens automatically on first start as a full-page surface, switches IT/EN, and exits to Configuration", async () => {
    window.location.hash = "";
    const backend = makeFreshBackend();
    const { calls } = installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);

    // Automatically enters Guided setup on Benvenuto without rendering the main sidebar navigation.
    const surface = await screen.findByTestId("guided-setup");
    expect(window.location.hash).toBe("#/guided-setup");
    expect(screen.queryByRole("navigation", { name: "Sezioni" })).not.toBeInTheDocument();

    expect(within(surface).getByRole("heading", { name: "Benvenuto in TIM Desk", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByText(/Scollega FortiClient prima di iniziare/)).toBeInTheDocument();

    // Read-only 4-phase progress bar + inline current-phase substeps are shown; live Stato strip stays hidden on Benvenuto.
    const phaseBar = within(surface).getByTestId("phase-bar");
    expect(within(phaseBar).getByText("Preparazione")).toBeInTheDocument();
    expect(within(phaseBar).getByText("Rete TIM")).toBeInTheDocument();
    expect(within(phaseBar).getByText("Strumenti facoltativi")).toBeInTheDocument();
    expect(within(phaseBar).getByText("Riepilogo")).toBeInTheDocument();
    expect(within(phaseBar).queryAllByRole("button")).toHaveLength(0);
    const substeps = within(surface).getByTestId("phase-substeps");
    expect(within(substeps).getByText("Benvenuto")).toBeInTheDocument();
    expect(within(substeps).getByText("Configurazione condivisa")).toBeInTheDocument();
    expect(within(substeps).getByText("Matricola")).toBeInTheDocument();
    expect(within(substeps).getByText("PSK del 1° livello")).toBeInTheDocument();
    expect(screen.queryByLabelText("Stato della rete")).not.toBeInTheDocument();

    // Real IT/EN language switcher and ThemeMenu in the slim top bar update UI and persist via PUT /api/config.
    await user.click(within(surface).getByTestId("theme-trigger"));
    await user.click(screen.getByRole("menuitemradio", { name: "Scuro" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      calls.some(
        (c) =>
          c.method === "PUT" &&
          c.url === "/api/config" &&
          (c.body as { personal?: { theme?: string } })?.personal?.theme === "dark",
      ),
    ).toBe(true);

    await user.click(within(surface).getByTestId("language-trigger"));
    await user.click(screen.getByRole("menuitemradio", { name: "English" }));
    await waitFor(() => {
      expect(within(surface).getByRole("heading", { name: "Welcome to TIM Desk", level: 1 })).toBeInTheDocument();
    });
    expect(
      calls.some(
        (c) =>
          c.method === "PUT" &&
          c.url === "/api/config" &&
          (c.body as { personal?: { language?: string } })?.personal?.language === "en",
      ),
    ).toBe(true);

    // "Configure manually" exits to #/configuration and mounts the main Shell without bouncing back.
    await user.click(within(surface).getByRole("button", { name: "Configure manually" }));
    expect(window.location.hash).toBe("#/configuration");
    await screen.findByTestId("section-configuration");
    expect(screen.queryByTestId("guided-setup")).not.toBeInTheDocument();
  });

  it("shows the automatic-reopen banner and resumes at setup.resume when mandatory data is missing", async () => {
    window.location.hash = "";
    const backend = makeFreshBackend();
    backend.setup.completed = 1_799_000_000;
    backend.setup.open = true;
    backend.setup.resume = "psk";
    backend.setup.missing = [{ code: "secret_missing_ref", params: { name: "PSK_1_LIVELLO" } }];
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = { server: "10.120.4.12", pins: ["pin-sha256:abc"], domains: [], networks: [] };
    backend.config.personal.matricola = "X012345";
    recomputeSetupFromState(backend);

    installMockFetch(backend);

    render(<App initialLocale="it" initialTheme="light" />);

    const surface = await screen.findByTestId("guided-setup");
    expect(within(surface).getByRole("heading", { name: "PSK del 1° livello", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByRole("status")).toHaveTextContent(
      /Configurazione guidata riaperta automaticamente:.*Segreto PSK_1_LIVELLO/,
    );
  });

  it("handles shared configuration JSON import with preview table and rejects invalid JSON files", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend();
    const { calls } = installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    // Step 1: Welcome -> Start -> Shared configuration
    await user.click(within(surface).getByRole("button", { name: "Inizia" }));
    expect(within(surface).getByRole("heading", { name: "Configurazione condivisa", level: 1 })).toBeInTheDocument();

    const fileInput = within(surface).getByTestId("shared-import-input") as HTMLInputElement;

    // Invalid JSON shows an error and does not call /api/config/import.
    const badFile = new File(["not-json"], "bad.json", { type: "application/json" });
    await user.upload(fileInput, badFile);
    expect(await within(surface).findByRole("alert")).toHaveTextContent("Il file selezionato non è un JSON valido.");

    // Incomplete shared file (missing 2nd level server) opens part 2 of 2 and lists only the missing shared field.
    backend.setup.missing = [
      { code: "secret_missing_ref", params: { name: "PSK_1_LIVELLO" } },
      { code: "field.personal.matricola", params: {} },
    ];
    const partialDoc = {
      shared: {
        level1: { gateway: "vpn.tim.example.it", group: "TIM_REMOTE_L1" },
        level2: { server: "" },
      },
    };
    await user.upload(fileInput, new File([JSON.stringify(partialDoc)], "partial.json", { type: "application/json" }));
    await user.click(await within(surface).findByRole("button", { name: "Importa e continua" }));
    expect(await within(surface).findByText("Parte 2 di 2")).toBeInTheDocument();
    const partialErr = within(surface).getByRole("alert");
    expect(partialErr).toHaveTextContent("Manca ancora: 2° livello · Server");
    expect(partialErr).not.toHaveTextContent("PSK_1_LIVELLO");

    // Valid exported shared file renders preview table before applying.
    const validDoc = {
      shared: {
        level1: { gateway: "vpn.tim.example.it", group: "TIM_REMOTE_L1", user_domain: "TELECOMITALIA" },
        level2: { server: "10.120.4.12" },
        pac_url: "http://pac.corp.example.it/proxy.pac",
        environments: {
          collaudo: { kibana: "https://kibana-evo.tim.example.it:5601" },
          produzione: { kibana: "https://kibana-prod.tim.example.it:5601" },
        },
        clients: { gitlab: "gitlab.tim.example.it", kube_clusters: [] },
      },
    };
    const importsBeforeValid = calls.filter((c) => c.url === "/api/config/import").length;
    const validFile = new File([JSON.stringify(validDoc)], "collega.json", { type: "application/json" });
    await user.upload(fileInput, validFile);

    expect(await within(surface).findByText("Anteprima: collega.json")).toBeInTheDocument();
    expect(within(surface).getByText("vpn.tim.example.it")).toBeInTheDocument();
    expect(within(surface).getByText("10.120.4.12")).toBeInTheDocument();
    expect(calls.filter((c) => c.url === "/api/config/import").length).toBe(importsBeforeValid);

    // Confirming import posts to /api/config/import and advances to Matricola.
    await user.click(within(surface).getByRole("button", { name: "Importa e continua" }));
    expect(await within(surface).findByRole("heading", { name: "Matricola", level: 1 })).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST" && c.url === "/api/config/import").length).toBe(
      importsBeforeValid + 1,
    );
  });

  it("supports 2-part manual shared configuration with collapsible help, X012345 matricola placeholder, and saved/edited PSK", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend();
    const { calls } = installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    await user.click(within(surface).getByRole("button", { name: "Inizia" }));
    await user.click(within(surface).getByRole("button", { name: /Compila a mano/ }));

    // Part 1 of 2 with collapsible "Dove trovarlo?" hint
    expect(within(surface).getByText("Parte 1 di 2")).toBeInTheDocument();
    const helpButtons = within(surface).getAllByRole("button", { name: "Dove trovarlo?" });
    await user.click(helpButtons[0]!);
    expect(within(surface).getByText(/Remote Gateway/)).toBeInTheDocument();

    await user.type(within(surface).getByLabelText(/^Gateway/), "vpn1.tim.example.it");
    await user.type(within(surface).getByLabelText(/^Gruppo/), "TIM_GROUP");
    await user.type(within(surface).getByLabelText(/^Dominio dell'utente/), "TIMDOM");
    await user.click(within(surface).getByRole("button", { name: "Avanti (2° livello)" }));

    // Part 2 of 2 strips https:// from Ivanti Server URL
    expect(await within(surface).findByText("Parte 2 di 2")).toBeInTheDocument();
    await user.type(within(surface).getByLabelText(/^Server/), "https://vpn2.tim.example.it/dana-na");
    await user.type(within(surface).getByLabelText(/^URL del PAC/), "http://pac.example.it/proxy.pac");
    await user.click(within(surface).getByRole("button", { name: "Salva e continua" }));

    // Matricola step must show placeholder X012345 (never A012345)
    expect(await within(surface).findByRole("heading", { name: "Matricola", level: 1 })).toBeInTheDocument();
    expect(backend.config.shared.level2.server).toBe("vpn2.tim.example.it");
    const matricolaInput = within(surface).getByLabelText(/^Matricola/, { selector: "input" }) as HTMLInputElement;
    expect(matricolaInput.placeholder).toBe("X012345");
    await user.type(matricolaInput, "X012345");
    await user.click(within(surface).getByRole("button", { name: "Continua" }));

    // PSK step saves to /api/secrets/PSK_1_LIVELLO
    expect(await within(surface).findByRole("heading", { name: "PSK del 1° livello", level: 1 })).toBeInTheDocument();
    await user.type(within(surface).getByLabelText(/^PSK del 1° livello/, { selector: "input" }), "super-psk");
    await user.click(within(surface).getByRole("button", { name: "Continua" }));

    // Advances to 1° livello, and navigating back to PSK shows saved-secret card with Cambia
    expect(await within(surface).findByRole("heading", { name: "1° livello", level: 1 })).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PUT" && c.url === "/api/secrets/PSK_1_LIVELLO")).toBe(true);

    await user.click(within(surface).getByRole("button", { name: "Indietro" }));
    expect(within(surface).getByText("PSK del 1° livello salvata nel Desk")).toBeInTheDocument();
    await user.click(within(surface).getByRole("button", { name: "Cambia" }));
    expect(within(surface).getByLabelText(/^PSK del 1° livello/, { selector: "input" })).toBeInTheDocument();
  }, 15_000);

  it("runs 1st level free check, handles DNS failure and OTP rejection with maxLength=6, and shows contextual Stato strip", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend();
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "TIM",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = { server: "10.120.4.12", pins: [], domains: [], networks: [] };
    backend.config.personal.matricola = "X012345";
    backend.secrets[0]!.values[0]!.set = true;
    backend.secrets[0]!.values[0]!.set_at = 1_800_000_000;
    backend.setup.resume = "level1";
    recomputeSetupFromState(backend);

    let checkAttempt = 0;
    backend.onCheck = (level) => {
      if (level === "level1") {
        checkAttempt += 1;
        if (checkAttempt === 1) {
          return {
            error: {
              code: "setup_check_failed",
              params: {
                level: { code: "level.level1", params: {} },
                detail: { code: "levels_dns_failed", params: { gateway: "vpn.tim.example.it", detail: "NXDOMAIN" } },
              },
            },
          };
        }
        const s = backend.setup.steps.find((x) => x.name === "level1")!;
        s.free_check = true;
        return { error: null };
      }
      return { error: null };
    };

    let loginAttempt = 0;
    backend.onLogin = (level, body) => {
      if (level === "level1") {
        loginAttempt += 1;
        if (loginAttempt === 1) {
          return { error: { code: "connection_xauth_rejected", params: {} } };
        }
        expect(body.otp).toBe("123456");
        const s = backend.setup.steps.find((x) => x.name === "level1")!;
        s.state = "done";
        backend.connection.levels.level1 = { state: "up", since: 1_800_000_000, address: "10.24.18.42" };
        backend.connection.pac = { at: 1_800_000_010, error: null };
        return { error: null };
      }
      return { error: null };
    };

    installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    expect(await within(surface).findByRole("heading", { name: "1° livello", level: 1 })).toBeInTheDocument();
    // Contextual Stato strip is now visible on 1st level.
    const liveStrip = within(surface).getByLabelText("Stato della rete");
    expect(liveStrip).toHaveTextContent("1° livello: spento");
    expect(within(surface).getByLabelText("Sottofasi 1° livello")).toBeInTheDocument();

    // First check fails DNS -> shows formatted coded error, no OTP field.
    await user.click(within(surface).getByRole("button", { name: "Verifica gateway" }));
    expect(await within(surface).findByRole("alert")).toHaveTextContent(/NXDOMAIN/);
    expect(within(surface).queryByLabelText("OTP PingID")).not.toBeInTheDocument();

    // Retry check succeeds -> OTP input appears strictly capped at maxLength=6.
    await user.click(within(surface).getByRole("button", { name: "Riprova verifica" }));
    const otpInput = (await within(surface).findByLabelText("OTP PingID")) as HTMLInputElement;
    expect(otpInput.maxLength).toBe(6);

    // Typing more than 6 chars is capped at 6.
    await user.type(otpInput, "00000099");
    expect(otpInput.value).toBe("000000");
    await user.click(within(surface).getByRole("button", { name: "Collega" }));
    expect(await within(surface).findByRole("alert")).toHaveTextContent(/OTP/);

    // Retry with valid 6-digit OTP brings 1st level up (re-query input after busy remount).
    const retryOtpInput = (await within(surface).findByLabelText("OTP PingID")) as HTMLInputElement;
    await user.type(retryOtpInput, "123456");
    await user.click(within(surface).getByRole("button", { name: "Riprova" }));
    expect(await within(surface).findByText("1° livello attivo e verificato")).toBeInTheDocument();
    expect(within(surface).getByLabelText("Stato della rete")).toHaveTextContent("1° livello: 10.24.18.42");
  });

  it("handles 2nd level certificate PIN mismatch jump, first-time PIN confirmation, redo notice, and OTP login", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend();
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "TIM",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = {
      server: "10.120.4.12",
      pins: ["pin-sha256:old-pin"],
      domains: [],
      networks: [],
    };
    backend.config.personal.matricola = "X012345";
    backend.secrets[0]!.values[0]!.set = true;
    backend.connection.levels.level1 = { state: "up", since: 1_800_000_000, address: "10.24.18.42" };
    backend.setup.resume = "level2";
    recomputeSetupFromState(backend);
    backend.setup.steps.find((s) => s.name === "level1")!.state = "done";
    // Start in redo state with free_check still true (the real backend state when password/matricola/PSK changed).
    const l2Init = backend.setup.steps.find((s) => s.name === "level2")!;
    l2Init.state = "redo";
    l2Init.free_check = true;

    backend.onCheck = (level) => {
      if (level === "level2") {
        const s = backend.setup.steps.find((x) => x.name === "level2")!;
        s.state = "todo";
        s.free_check = true;
        s.server_pin = "pin-sha256:rotated-pin";
        s.saved_pins = [...backend.config.shared.level2.pins];
        s.pin_trusted = backend.config.shared.level2.pins.includes(s.server_pin);
      }
      return { error: null };
    };
    backend.onLogin = (level, body) => {
      if (level === "level2") {
        expect(body).toEqual({ otp: "654321", password: "pw2" });
        const s = backend.setup.steps.find((x) => x.name === "level2")!;
        s.state = "done";
        backend.connection.levels.level2 = { state: "up", since: 1_800_000_020 };
        backend.secrets[1]!.values[0]!.set = true;
      }
      return { error: null };
    };

    installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    expect(await within(surface).findByRole("heading", { name: "2° livello", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByText("Dati del 2° livello cambiati.")).toBeInTheDocument();
    expect(within(surface).getByLabelText("Stato della rete")).toHaveTextContent("2° livello: da riverificare");

    // Pressing Continua on redo (even when free_check is true) runs /api/setup/level2/check and reveals PIN mismatch card.
    await user.click(within(surface).getByRole("button", { name: "Continua" }));
    expect(await within(surface).findByText("Il certificato del server è diverso da quello salvato")).toBeInTheDocument();
    expect(within(surface).getByText("pin-sha256:rotated-pin")).toBeInTheDocument();
    expect(within(surface).getByText("pin-sha256:old-pin")).toBeInTheDocument();

    // Jump button goes to Shared configuration, then step forward back to 2nd level.
    await user.click(within(surface).getByRole("button", { name: "Controlla Configurazione condivisa" }));
    expect(within(surface).getByRole("heading", { name: "Configurazione condivisa", level: 1 })).toBeInTheDocument();
    // Stato strip stays visible even on Shared configuration because 1st level is up.
    expect(within(surface).getByLabelText("Stato della rete")).toBeInTheDocument();

    // Advance through already-completed steps back to 2nd level.
    await user.click(within(surface).getByRole("button", { name: "Continua" }));
    await user.click(within(surface).getByRole("button", { name: "Continua" }));
    await user.click(within(surface).getByRole("button", { name: "Continua" }));
    await user.click(within(surface).getByRole("button", { name: "Continua" }));
    expect(await within(surface).findByRole("heading", { name: "2° livello", level: 1 })).toBeInTheDocument();

    // Confirming the rotated PIN saves it via PUT /api/config and unlocks password + OTP (maxLength=6).
    await user.click(within(surface).getByRole("button", { name: "Conferma il certificato" }));
    const otpInput = (await within(surface).findByLabelText(/Nuova OTP PingID/)) as HTMLInputElement;
    expect(otpInput.maxLength).toBe(6);

    await user.type(within(surface).getByLabelText(/^Password del 2° livello/, { selector: "input" }), "pw2");
    await user.type(otpInput, "654321");
    await user.click(within(surface).getByRole("button", { name: "Collega" }));

    expect(await within(surface).findByText("2° livello attivo e verificato")).toBeInTheDocument();
    expect(within(surface).getByLabelText("Stato della rete")).toHaveTextContent("2° livello: attivo");
  });

  it("supports optional fast-track skip, gcloud auth link/code flow, Kibana test call, host clients ConfirmDialog, and summary completion", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend();
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "TIM",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = {
      server: "10.120.4.12",
      pins: ["pin-sha256:ok"],
      domains: [],
      networks: [],
    };
    backend.config.personal.matricola = "X012345";
    backend.secrets[0]!.values[0]!.set = true;
    backend.secrets[1]!.values[0]!.set = true;
    backend.connection.levels.level1 = { state: "up", since: 1_800_000_000, address: "10.24.18.42" };
    backend.connection.levels.level2 = { state: "up", since: 1_800_000_010 };
    backend.setup.resume = "gcloud";
    recomputeSetupFromState(backend);
    backend.setup.steps.find((s) => s.name === "level1")!.state = "done";
    backend.setup.steps.find((s) => s.name === "level2")!.state = "done";

    backend.onConnect = () => {
      backend.connection.step = { name: "gcloud", url: "https://accounts.google.com/o/oauth2/auth?demo=1" };
    };
    backend.onConnectionStep = (body) => {
      if (body.skip) {
        backend.connection.step = null;
        return;
      }
      if (body.code === "google-code-42") {
        backend.connection.step = null;
        backend.connection.levels.gcloud = {
          state: "up",
          since: 1_800_000_030,
          account: "m.rossi@example.test",
        };
        backend.setup.steps.find((s) => s.name === "gcloud")!.state = "done";
      }
    };

    let kibanaAttempt = 0;
    backend.onKibana = (env) => {
      kibanaAttempt += 1;
      if (env === "collaudo" && kibanaAttempt === 1) {
        const slot = backend.secrets.find((s) => s.name === "KIBANA_API_KEY")!.values[0]!;
        slot.last_rejected = 1_800_000_005;
        return {
          error: {
            code: "setup_kibana_rejected",
            params: { environment: "collaudo", secret: "KIBANA_API_KEY" },
          },
        };
      }
      backend.setup.steps.find((s) => s.name === `kibana_${env}`)!.state = "done";
      return { error: null };
    };

    const { calls } = installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    // On gcloud with all mandatory steps done, fast-track banner is shown.
    expect(await within(surface).findByRole("heading", { name: "gcloud", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByText("Passi obbligatori completati:")).toBeInTheDocument();
    expect(within(surface).getByRole("button", { name: "Salta tutti i facoltativi → Riepilogo" })).toBeInTheDocument();

    // Real gcloud auth link + code flow.
    await user.click(within(surface).getByRole("button", { name: "Avvia il login gcloud" }));
    const openLink = await within(surface).findByRole("link", { name: "Apri link" });
    expect(openLink).toHaveAttribute("href", "https://accounts.google.com/o/oauth2/auth?demo=1");
    expect(openLink).toHaveAttribute("target", "_blank");

    await user.type(within(surface).getByLabelText("Incolla il codice mostrato da Google"), "google-code-42");
    await user.click(within(surface).getByRole("button", { name: "Fatto" }));
    expect(await within(surface).findByText("m.rossi@example.test")).toBeInTheDocument();
    await user.click(within(surface).getByRole("button", { name: "Continua" }));

    // Kibana collaudo: first attempt 401 stays on step with coded error; second attempt succeeds and advances.
    expect(await within(surface).findByRole("heading", { name: "Kibana collaudo", level: 1 })).toBeInTheDocument();
    await user.type(within(surface).getByLabelText("Host di Kibana"), "https://kibana-evo.tim.example.it:5601");
    await user.type(within(surface).getByLabelText("API key (KIBANA_API_KEY)"), "wrong-key");
    await user.click(within(surface).getByRole("button", { name: "Prova connessione e continua" }));
    expect(await within(surface).findByRole("alert")).toHaveTextContent("Kibana collaudo ha rifiutato KIBANA_API_KEY (401)");

    await user.type(within(surface).getByLabelText("API key (KIBANA_API_KEY)"), "good-key");
    await user.click(within(surface).getByRole("button", { name: "Prova connessione e continua" }));

    // Kibana produzione: skip it.
    expect(await within(surface).findByRole("heading", { name: "Kibana produzione", level: 1 })).toBeInTheDocument();
    await user.click(within(surface).getByRole("button", { name: "Salta" }));

    // Client step: configure git + remove start-menu through ConfirmDialog (Cancel focused first) + collapsible notes.
    expect(await within(surface).findByRole("heading", { name: "Client", level: 1 })).toBeInTheDocument();
    await user.type(within(surface).getByLabelText(/^Host del GitLab TIM/), "gitlab.tim.example.it");
    await user.click(within(surface).getByLabelText(/Proxy git per GitLab TIM/));
    await user.click(within(surface).getByRole("button", { name: "Configura selezionati" }));
    expect(await within(surface).findByText(/\[OK\] add: git/)).toBeInTheDocument();

    // Remove installed client opens ConfirmDialog with Cancel focused first.
    await user.click(within(surface).getByLabelText(/Collegamenti nel menu Start/));
    await user.click(within(surface).getByRole("button", { name: "Rimuovi…" }));
    const dialog = await screen.findByRole("dialog", { name: "Rimuovere da questo PC?" });
    expect(within(dialog).getByRole("button", { name: "Annulla" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Rimuovi" }));
    expect(await within(surface).findByText(/\[OK\] remove: start-menu/)).toBeInTheDocument();

    // Collapsible browser/Postman notes exist.
    expect(within(surface).getByText("Note su browser (profilo TIM Desk) e Postman")).toBeInTheDocument();

    await user.click(within(surface).getByRole("button", { name: "Continua" }));

    // Summary (Riepilogo): turns green in the top phase bar once all mandatory steps are done.
    expect(await within(surface).findByRole("heading", { name: "Riepilogo", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByTestId("phase-bar").querySelector('[data-phase="chiusura"]')).toHaveAttribute(
      "data-state",
      "done",
    );
    expect(within(surface).getByText("I livelli restano attivi:")).toBeInTheDocument();
    expect(within(surface).getByText("Più tardi in Configurazione")).toBeInTheDocument();

    await user.click(within(surface).getByRole("button", { name: "Vai al Collegamento" }));
    await waitFor(() => {
      expect(window.location.hash).toBe("#/connection");
    });
    expect(calls.some((c) => c.method === "POST" && c.url === "/api/setup/complete")).toBe(true);
    expect(await screen.findByTestId("shell")).toBeInTheDocument();
  }, 15_000);

  it("jumps directly to Summary via fast-track skip button and shows host helper notice when helper is absent", async () => {
    window.location.hash = "#/guided-setup";
    const backend = makeFreshBackend({ helper: false, clients: [] });
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = {
      server: "10.120.4.12",
      pins: ["pin-sha256:ok"],
      domains: [],
      networks: [],
    };
    backend.config.personal.matricola = "X012345";
    backend.secrets[0]!.values[0]!.set = true;
    backend.secrets[1]!.values[0]!.set = true;
    backend.connection.levels.level1 = { state: "up", since: 1_800_000_000, address: "10.24.18.42" };
    backend.connection.levels.level2 = { state: "up", since: 1_800_000_010 };
    backend.setup.resume = "gcloud";
    recomputeSetupFromState(backend);
    backend.setup.steps.find((s) => s.name === "level1")!.state = "done";
    backend.setup.steps.find((s) => s.name === "level2")!.state = "done";

    installMockFetch(backend);
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    const surface = await screen.findByTestId("guided-setup");

    expect(await within(surface).findByRole("heading", { name: "gcloud", level: 1 })).toBeInTheDocument();
    await user.click(within(surface).getByRole("button", { name: "Salta tutti i facoltativi → Riepilogo" }));
    expect(within(surface).getByRole("heading", { name: "Riepilogo", level: 1 })).toBeInTheDocument();

    // Jump back to Client from Summary and verify missing host helper notice.
    const clientRow = within(surface).getByText("Client").closest("div")?.parentElement?.parentElement?.parentElement;
    expect(clientRow).not.toBeNull();
    await user.click(within(clientRow!).getByRole("button", { name: "Apri" }));
    expect(within(surface).getByRole("heading", { name: "Client", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByText(/aiutante di TIM Desk/)).toBeInTheDocument();
  });

  it("shows an Exit button when reopening an already-completed Guided setup from Configuration and returns there", async () => {
    window.location.hash = "#/configuration";
    const backend = makeFreshBackend();
    backend.setup.completed = 1_800_000_000;
    backend.setup.open = false;
    // With VPN levels down, backend reports resume="level1", yet reopening should start at Welcome and never yank the user to level1.
    backend.setup.resume = "level1";
    backend.config.shared.level1 = {
      gateway: "vpn.tim.example.it",
      group: "TIM_L1",
      user_domain: "",
      domains: [],
      networks: [],
    };
    backend.config.shared.level2 = {
      server: "10.120.4.12",
      pins: ["pin-sha256:ok"],
      domains: [],
      networks: [],
    };
    backend.config.personal.matricola = "X012345";
    backend.secrets[0]!.values[0]!.set = true;
    backend.secrets[1]!.values[0]!.set = true;
    recomputeSetupFromState(backend);

    const clientResolvers: Array<() => void> = [];
    const { fetchMock } = installMockFetch(backend);
    const baseFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (
        url === "/api/clients" &&
        (init?.method ?? "GET").toUpperCase() === "GET" &&
        window.location.hash === "#/guided-setup"
      ) {
        await new Promise<void>((resolve) => {
          clientResolvers.push(resolve);
        });
      }
      return baseFetch(input, init);
    });
    const user = userEvent.setup();

    render(<App initialLocale="it" initialTheme="light" />);
    await screen.findByTestId("section-configuration");

    // Reopen Guided setup via "Rifai la configurazione guidata".
    await user.click(screen.getByRole("button", { name: "Configurazione guidata" }));
    await user.click(screen.getByRole("button", { name: "Rifai la configurazione guidata" }));

    const surface = await screen.findByTestId("guided-setup");
    expect(within(surface).getByRole("heading", { name: "Benvenuto in TIM Desk", level: 1 })).toBeInTheDocument();
    expect(within(surface).getByRole("button", { name: "Esci" })).toBeInTheDocument();
    expect(within(surface).queryByRole("button", { name: "Configura a mano" })).not.toBeInTheDocument();

    // Navigate to Shared configuration while /api/clients is still pending, then let /api/clients resolve.
    await user.click(within(surface).getByRole("button", { name: "Inizia" }));
    expect(within(surface).getByRole("heading", { name: "Configurazione condivisa", level: 1 })).toBeInTheDocument();
    expect(clientResolvers.length).toBeGreaterThan(0);
    for (const resolve of clientResolvers.splice(0)) resolve();
    await new Promise((r) => setTimeout(r, 20));
    expect(within(surface).getByRole("heading", { name: "Configurazione condivisa", level: 1 })).toBeInTheDocument();

    await user.click(within(surface).getByRole("button", { name: "Esci" }));
    expect(window.location.hash).toBe("#/configuration");
    await screen.findByTestId("section-configuration");
  });
});
