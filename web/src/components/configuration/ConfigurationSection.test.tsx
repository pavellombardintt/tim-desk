import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmDialogProvider } from "../ConfirmDialog";
import { DeskProvider } from "../../state/DeskContext";
import { ConfigurationSection } from "./ConfigurationSection";

interface MockBackendState {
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
  secrets: Array<{
    name: string;
    purpose: { code: string; params: Record<string, unknown> } | string;
    network: boolean;
    mandatory: boolean;
    values: Array<{
      environment: "collaudo" | "produzione" | null;
      set: boolean;
      missing: boolean;
      set_at: number | null;
      last_used: number | null;
      last_rejected: number | null;
    }>;
  }>;
  secretValues: Record<string, string>;
  setup: {
    open: boolean;
    completed: number | null;
    resume: string;
    missing: Array<{ code: string; params: Record<string, unknown> }>;
  };
  helper: boolean;
  clients: Array<{
    name: string;
    label: string;
    description: string;
    installed: boolean;
    can_add: boolean;
  }>;
  pickFolderResult?: string | null;
  pickFileResult?: string | null;
}

function makeDefaultBackend(overrides: Partial<MockBackendState> = {}): MockBackendState {
  return {
    config: {
      shared: {
        level1: {
          gateway: "vpn1.example.test",
          group: "TIM-DEV",
          user_domain: "tim.local",
          domains: [".evo.example.test"],
          networks: ["10.80.0.0/16"],
        },
        level2: {
          server: "vpn2.example.test",
          pins: ["pin-sha256:abcdef123456"],
          domains: ["gitlab.example.test"],
          networks: ["10.92.0.0/16"],
        },
        pac_url: "http://pac.example.test/proxy.pac",
        environments: {
          collaudo: { hosts: ["wf-*-evo.example.test"], kibana: "kibana-evo.example.test:5601" },
          produzione: { hosts: ["wf-*-green.example.test"], kibana: "kibana-green.example.test" },
        },
        clients: {
          gitlab: "gitlab.example.test",
          kube_clusters: ["collaudo=tim-evo/europe-west4/gke-evo"],
        },
      },
      personal: {
        matricola: "X012345",
        postman_folders: ["C:\\Users\\demo\\Postman"],
        chat_folders: ["C:\\Users\\demo\\Projects\\bff"],
        chat_model: "claude-sonnet-4.5",
        browser: "",
        language: "it",
        theme: "",
      },
    },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: { code: "secret_purpose.PSK_1_LIVELLO", params: {} },
        network: true,
        mandatory: true,
        values: [{ environment: null, set: true, missing: false, set_at: 1_800_000_000, last_used: null, last_rejected: null }],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: { code: "secret_purpose.KIBANA_API_KEY", params: {} },
        network: false,
        mandatory: true,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            set_at: 1_800_000_000,
            last_used: 1_800_000_100,
            last_rejected: null,
          },
        ],
      },
    ],
    secretValues: {
      "PSK_1_LIVELLO|": "psk-secret-value",
      "KIBANA_API_KEY|collaudo": "kibana-evo-key-123",
    },
    setup: { open: false, completed: 1_800_000_000, resume: "benvenuto", missing: [] },
    helper: true,
    clients: [
      {
        name: "git",
        label: "Proxy git per GitLab TIM",
        description: "Configura git",
        installed: true,
        can_add: true,
      },
      {
        name: "browser-edge",
        label: "Profilo TIM Desk di Edge",
        description: "Crea un profilo Edge dedicato",
        installed: true,
        can_add: true,
      },
      {
        name: "kube",
        label: "Contesti kube attraverso il Desk",
        description: "Contesti kube",
        installed: false,
        can_add: true,
      },
    ],
    pickFolderResult: "C:\\Users\\demo\\Postman\\new-folder",
    pickFileResult: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    ...overrides,
  };
}

function installFetchMock(state: MockBackendState) {
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
    calls.push({ url, method, body });

    const jsonRes = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json", ...headers },
      });

    if (url === "/api/config" && method === "GET") {
      return jsonRes({ ...state.config, fields: [] });
    }
    if (url === "/api/config" && method === "PUT") {
      const changed: string[] = [];
      const applyMerge = (target: Record<string, unknown>, patch: Record<string, unknown>, prefix: string) => {
        for (const [k, v] of Object.entries(patch)) {
          const full = prefix ? `${prefix}.${k}` : k;
          if (v && typeof v === "object" && !Array.isArray(v)) {
            target[k] = (target[k] as Record<string, unknown>) ?? {};
            applyMerge(target[k] as Record<string, unknown>, v as Record<string, unknown>, full);
          } else if (JSON.stringify(target[k]) !== JSON.stringify(v)) {
            target[k] = v;
            changed.push(full);
          }
        }
      };
      if (body?.shared) applyMerge(state.config.shared as unknown as Record<string, unknown>, body.shared as Record<string, unknown>, "shared");
      if (body?.personal) applyMerge(state.config.personal as unknown as Record<string, unknown>, body.personal as Record<string, unknown>, "personal");
      return jsonRes({ ok: true, changed });
    }
    if (url === "/api/config/export" && method === "GET") {
      return jsonRes(
        { shared: state.config.shared },
        200,
        { "Content-Disposition": 'attachment; filename="tim-desk-configurazione-condivisa.json"' },
      );
    }
    if (url === "/api/config/import" && method === "POST") {
      if (!body || typeof body.shared !== "object") {
        return jsonRes({ error: { code: "config_not_shared_export", params: {} } }, 400);
      }
      state.config.shared = body.shared as MockBackendState["config"]["shared"];
      return jsonRes({ ok: true });
    }
    if (url === "/api/secrets" && method === "GET") {
      return jsonRes({ secrets: state.secrets });
    }
    if (url.startsWith("/api/secrets/") && url.endsWith("/reveal") && method === "POST") {
      const name = decodeURIComponent(url.slice("/api/secrets/".length, -"/reveal".length));
      const env = (body?.environment as string | null) ?? "";
      const val = state.secretValues[`${name}|${env}`];
      if (val === undefined) return jsonRes({ error: { code: "secret_no_value", params: { name } } }, 404);
      return jsonRes({ value: val });
    }
    if (url.startsWith("/api/secrets/") && method === "PUT") {
      const name = decodeURIComponent(url.slice("/api/secrets/".length));
      const env = (body?.environment as "collaudo" | "produzione" | null) ?? null;
      const val = String(body?.value ?? "");
      const purpose = typeof body?.purpose === "string" ? body.purpose : "";
      state.secretValues[`${name}|${env ?? ""}`] = val;
      const existing = state.secrets.find((s) => s.name === name);
      if (existing) {
        existing.values = existing.values.map((slot) =>
          slot.environment === env
            ? { ...slot, set: true, missing: false, set_at: 1_800_000_500, last_rejected: null }
            : slot,
        );
      } else {
        state.secrets.push({
          name,
          purpose,
          network: false,
          mandatory: false,
          values: (["collaudo", "produzione"] as const).map((e) => ({
            environment: e,
            set: e === env,
            missing: false,
            set_at: e === env ? 1_800_000_500 : null,
            last_used: null,
            last_rejected: null,
          })),
        });
      }
      return jsonRes({ ok: true });
    }
    if (url.startsWith("/api/secrets/") && method === "DELETE") {
      const parsed = new URL(url, "http://127.0.0.1");
      const name = decodeURIComponent(parsed.pathname.slice("/api/secrets/".length));
      const env = (parsed.searchParams.get("environment") as "collaudo" | "produzione" | null) || null;
      delete state.secretValues[`${name}|${env ?? ""}`];
      state.secrets = state.secrets
        .map((s) =>
          s.name !== name
            ? s
            : {
                ...s,
                values: s.values.map((slot) =>
                  slot.environment === env
                    ? { ...slot, set: false, missing: s.mandatory, set_at: null, last_used: null, last_rejected: null }
                    : slot,
                ),
              },
        )
        .filter((s) => s.mandatory || s.values.some((v) => v.set));
      return jsonRes({ ok: true });
    }
    if (url === "/api/setup" && method === "GET") {
      return jsonRes(state.setup);
    }
    if (url === "/api/clients" && method === "GET") {
      if (!state.helper) {
        return jsonRes({ helper: false, clients: [], message: { code: "host_no_helper", params: {} } });
      }
      return jsonRes({ helper: true, clients: state.clients });
    }
    if (url === "/api/clients/pick-folder" && method === "POST") {
      if (!state.helper) return jsonRes({ error: { code: "host_no_helper", params: {} } }, 503);
      return jsonRes({ ok: true, path: state.pickFolderResult ?? null, output: "" });
    }
    if (url === "/api/clients/pick-file" && method === "POST") {
      if (!state.helper) return jsonRes({ error: { code: "host_no_helper", params: {} } }, 503);
      return jsonRes({ ok: true, path: state.pickFileResult ?? null, output: "" });
    }
    if ((url === "/api/clients/add" || url === "/api/clients/remove") && method === "POST") {
      if (!state.helper) return jsonRes({ error: { code: "host_no_helper", params: {} } }, 503);
      const action = url.endsWith("/add") ? "add" : "remove";
      const chosen = new Set((body?.clients as string[]) ?? []);
      state.clients = state.clients.map((c) => (chosen.has(c.name) ? { ...c, installed: action === "add" } : c));
      return jsonRes({ ok: true, output: `[OK] ${action} ${Array.from(chosen).join(", ")}`, clients: state.clients });
    }
    if (url === "/api/page-key/regenerate" && method === "POST") {
      return jsonRes({ ok: true });
    }
    return jsonRes({ error: { code: "raw", params: { text: `Unhandled ${method} ${url}` } } }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

function renderSection(locale: "it" | "en" = "it") {
  return render(
    <DeskProvider disableLive initialLocale={locale} initialTheme="light">
      <ConfirmDialogProvider>
        <ConfigurationSection onOpenConfirmations={vi.fn()} />
      </ConfirmDialogProvider>
    </DeskProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.dataset.theme = "light";
  window.location.hash = "";
});

describe("ConfigurationSection (Variant B wired to backend)", () => {
  it("loads backend data, previews personal.theme live, saves without touching chat_model, auto-reapplies git, and shows restart banner", async () => {
    const state = makeDefaultBackend();
    const { calls } = installFetchMock(state);
    const user = userEvent.setup();

    renderSection("it");

    // Top bar and default Secrets pane load from backend.
    await expect(screen.findByRole("heading", { name: "Configurazione", level: 1 })).resolves.toBeInTheDocument();
    await expect(screen.findByText("PSK_1_LIVELLO")).resolves.toBeInTheDocument();
    expect(screen.getByText("KIBANA_API_KEY")).toBeInTheDocument();

    // Switch to Personal configuration -> Theme live preview -> Discard restores -> Dark + Save persists.
    await user.click(screen.getByRole("button", { name: /Configurazione personale/ }));
    expect(screen.queryByLabelText(/Modello della chat/i)).not.toBeInTheDocument();

    const themeGroup = screen.getByRole("radiogroup", { name: "Tema della pagina" });
    await user.click(within(themeGroup).getByRole("radio", { name: "Scuro" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Scarta" }));
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.click(within(themeGroup).getByRole("radio", { name: "Scuro" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    // Also add a Postman folder via native Sfoglia… picker (triggers restart banner on save).
    const browseButtons = screen.getAllByRole("button", { name: "Sfoglia…" });
    await user.click(browseButtons[0]!);
    await expect(screen.findByText("C:\\Users\\demo\\Postman\\new-folder")).resolves.toBeInTheDocument();

    // Switch to GitLab & kube clusters and update gitlab host (triggers git auto-reapply on save).
    await user.click(screen.getByRole("button", { name: /GitLab e cluster kube/ }));
    const gitlabInput = screen.getByLabelText("Host del GitLab TIM");
    await user.clear(gitlabInput);
    await user.type(gitlabInput, "gitlab-new.example.test");

    await user.click(screen.getByRole("button", { name: "Salva configurazione" }));

    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/config" && c.method === "PUT")).toBe(true);
    });
    const putCall = calls.find((c) => c.url === "/api/config" && c.method === "PUT")!;
    const putBody = putCall.body as { personal?: Record<string, unknown> };
    expect(putBody.personal?.theme).toBe("dark");
    expect(putBody.personal).not.toHaveProperty("chat_model");
    expect(state.config.personal.chat_model).toBe("claude-sonnet-4.5");

    // Auto-reapply called /api/clients/add for git.
    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.url === "/api/clients/add" &&
            c.method === "POST" &&
            Array.isArray((c.body as { clients?: string[] })?.clients) &&
            (c.body as { clients: string[] }).clients.includes("git"),
        ),
      ).toBe(true);
    });

    // Non-disruptive restart banner appears because postman_folders changed.
    await expect(screen.findByTestId("restart-banner")).resolves.toHaveTextContent(/Cartelle Postman/);
  });

  it("reveals, edits, adds, deletes secrets and imports secrets from a Postman JSON file", async () => {
    const state = makeDefaultBackend();
    const { calls } = installFetchMock(state);
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);

    renderSection("it");
    await expect(screen.findByText("KIBANA_API_KEY")).resolves.toBeInTheDocument();

    // Reveal KIBANA_API_KEY via /reveal and hide again.
    await user.click(screen.getByRole("button", { name: "Mostra valore di KIBANA_API_KEY (collaudo)" }));
    await expect(screen.findByText("kibana-evo-key-123")).resolves.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Nascondi valore di KIBANA_API_KEY (collaudo)" }));
    expect(screen.queryByText("kibana-evo-key-123")).not.toBeInTheDocument();

    // Copy placeholder {{secret:KIBANA_API_KEY}}.
    await user.click(screen.getByRole("button", { name: "Copia segnaposto {{secret:KIBANA_API_KEY}}" }));
    expect(writeText).toHaveBeenCalledWith("{{secret:KIBANA_API_KEY}}");

    // Edit KIBANA_API_KEY via the Edit dialog.
    await user.click(screen.getByRole("button", { name: "Modifica KIBANA_API_KEY (collaudo)" }));
    const editDlg = screen.getByRole("dialog");
    await user.type(within(editDlg).getByLabelText("Nuovo valore"), "new-kibana-key");
    await user.click(within(editDlg).getByRole("button", { name: "Salva valore" }));
    await waitFor(() => {
      expect(state.secretValues["KIBANA_API_KEY|collaudo"]).toBe("new-kibana-key");
    });

    // Add a new custom secret via Nuovo segreto (testing segmented Collaudo/Produzione control).
    await user.click(screen.getByRole("button", { name: "Nuovo segreto" }));
    const addDlg = screen.getByRole("dialog", { name: "Nuovo segreto del Desk" });
    const envGroup = within(addDlg).getByRole("radiogroup", { name: "Ambiente" });
    expect(within(envGroup).getByRole("radio", { name: "Collaudo" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(envGroup).getByRole("radio", { name: "Produzione" }));
    expect(within(envGroup).getByRole("radio", { name: "Produzione" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(envGroup).getByRole("radio", { name: "Collaudo" }));
    await user.type(within(addDlg).getByLabelText("Nome"), "CLIENT_SECRET_MAILBOT");
    await user.type(within(addDlg).getByLabelText("A cosa serve"), "BFF Mailbot OAuth2");
    await user.type(within(addDlg).getByLabelText("Valore"), "mailbot-secret-1");
    await user.click(within(addDlg).getByRole("button", { name: "Salva segreto" }));
    await expect(screen.findByText("CLIENT_SECRET_MAILBOT")).resolves.toBeInTheDocument();

    // Delete CLIENT_SECRET_MAILBOT via overflow menu + danger ConfirmDialog.
    await user.click(screen.getByRole("button", { name: "Altre azioni per CLIENT_SECRET_MAILBOT (collaudo)" }));
    await user.click(screen.getByRole("menuitem", { name: "Elimina valore…" }));
    const confirmDlg = await screen.findByRole("dialog", { name: "Cancellare CLIENT_SECRET_MAILBOT per collaudo?" });
    await user.click(within(confirmDlg).getByRole("button", { name: "Cancella" }));
    await waitFor(() => {
      expect(screen.queryByText("CLIENT_SECRET_MAILBOT")).not.toBeInTheDocument();
    });

    // Import a secret from a Postman environment JSON file.
    await user.click(screen.getByRole("button", { name: "Importa da Postman…" }));
    const pmDlg = screen.getByRole("dialog", { name: "Importa segreti da Postman" });
    const fileInput = pmDlg.querySelector('input[type="file"]') as HTMLInputElement;
    const pmFile = new File(
      [
        JSON.stringify({
          name: "DCC_Green",
          values: [{ key: "api_key", value: "dcc-prod-secret-99", enabled: true }],
        }),
      ],
      "DCC_Green.postman_environment.json",
      { type: "application/json" },
    );
    await user.upload(fileInput, pmFile);
    const checkbox = await within(pmDlg).findByRole("checkbox", { name: "Seleziona API_KEY" });
    await user.click(checkbox);
    await user.click(within(pmDlg).getByRole("button", { name: /Salva selezionati \(1\)/ }));
    await expect(screen.findByText("API_KEY")).resolves.toBeInTheDocument();
    expect(calls.some((c) => c.url === "/api/secrets/API_KEY" && c.method === "PUT")).toBe(true);
  });

  it("opens symmetrical Export and Import modals and confirms before replacing shared config", async () => {
    const state = makeDefaultBackend();
    const { calls } = installFetchMock(state);
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const user = userEvent.setup();

    renderSection("it");
    await expect(screen.findByText("PSK_1_LIVELLO")).resolves.toBeInTheDocument();

    // Export modal with two summary cards and bordered Cancel button.
    await user.click(screen.getByRole("button", { name: "Esporta" }));
    const expDlg = screen.getByRole("dialog", { name: "Esporta configurazione condivisa" });
    expect(within(expDlg).getByText("Cosa contiene il file:")).toBeInTheDocument();
    expect(within(expDlg).getByText("Cosa resta escluso:")).toBeInTheDocument();
    expect(within(expDlg).getByRole("button", { name: "Annulla" })).toHaveClass("btn");
    await user.click(within(expDlg).getByRole("button", { name: "Scarica file JSON" }));
    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/config/export" && c.method === "GET")).toBe(true);
    });
    expect(clickSpy).toHaveBeenCalled();

    // Import modal closes before opening ConfirmDialog and then POSTs /api/config/import.
    await user.click(screen.getByRole("button", { name: "Importa" }));
    const impDlg = screen.getByRole("dialog", { name: "Importa configurazione condivisa" });
    expect(within(impDlg).getByText("Cosa viene sostituito:")).toBeInTheDocument();
    expect(within(impDlg).getByText("Cosa resta invariato:")).toBeInTheDocument();
    const fileInput = impDlg.querySelector('input[type="file"]') as HTMLInputElement;
    const sharedFile = new File(
      [JSON.stringify({ shared: { ...state.config.shared, pac_url: "http://new-pac.example.test/proxy.pac" } })],
      "tim-desk-condivisa.json",
      { type: "application/json" },
    );
    await user.upload(fileInput, sharedFile);

    const confirmDlg = await screen.findByRole("dialog", { name: "Sostituire la configurazione condivisa?" });
    expect(screen.queryByRole("dialog", { name: "Importa configurazione condivisa" })).not.toBeInTheDocument();
    await user.click(within(confirmDlg).getByRole("button", { name: "Sostituisci" }));
    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/config/import" && c.method === "POST")).toBe(true);
    });
  });

  it("configures/removes host clients, auto-reapplies browser profile on domain change, and handles offline picker fallback", async () => {
    const state = makeDefaultBackend();
    const { calls } = installFetchMock(state);
    const user = userEvent.setup();

    const { unmount } = renderSection("it");
    await expect(screen.findByText("PSK_1_LIVELLO")).resolves.toBeInTheDocument();

    // Configure kube and remove git via Host clients pane.
    await user.click(screen.getByRole("button", { name: /Client sull'host/ }));
    await user.click(screen.getByLabelText(/Contesti kube attraverso il Desk/));
    await user.click(screen.getByRole("button", { name: "Configura" }));
    await expect(screen.findByText("[OK] add kube")).resolves.toBeInTheDocument();

    await user.click(screen.getByLabelText(/Proxy git per GitLab TIM/));
    await user.click(screen.getByRole("button", { name: "Rimuovi…" }));
    const confirmRemove = await screen.findByRole("dialog", { name: "Rimuovere da questo PC?" });
    await user.click(within(confirmRemove).getByRole("button", { name: "Rimuovi" }));
    await expect(screen.findByText("[OK] remove git")).resolves.toBeInTheDocument();

    // Pick custom browser .exe via native picker.
    await user.click(screen.getByRole("button", { name: /Configurazione personale/ }));
    const browserGroup = screen.getByRole("radiogroup", { name: "Browser della pagina" });
    await user.click(within(browserGroup).getByRole("radio", { name: "Personalizzato (.exe)" }));
    await user.click(screen.getByRole("button", { name: "Sfoglia .exe…" }));
    await expect(
      screen.findByDisplayValue("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"),
    ).resolves.toBeInTheDocument();

    // Add a level1 domain (verifying input is above the list and duplicates are rejected) and save -> auto-reapplies browser-edge.
    await user.click(screen.getByRole("button", { name: /1° e 2° livello/ }));
    const domInputs = screen.getAllByPlaceholderText("Es. .tim.it o gitlab.tim.it (Invio)");
    const existingDom = screen.getByText(".evo.example.test");
    expect(Boolean(domInputs[0]!.compareDocumentPosition(existingDom) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    await user.type(domInputs[0]!, ".evo.example.test{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/già presente/);
    await user.clear(domInputs[0]!);
    await user.type(domInputs[0]!, "extra.example.test{Enter}");
    await user.click(screen.getByRole("button", { name: "Salva configurazione" }));
    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.url === "/api/clients/add" &&
            Array.isArray((c.body as { clients?: string[] })?.clients) &&
            (c.body as { clients: string[] }).clients.includes("browser-edge"),
        ),
      ).toBe(true);
    });

    unmount();

    // Offline host helper disables Sfoglia buttons and shows manual fallback.
    const offlineState = makeDefaultBackend({ helper: false, clients: [] });
    installFetchMock(offlineState);
    renderSection("it");
    await user.click(await screen.findByRole("button", { name: /Configurazione personale/ }));
    const offBrowse = screen.getAllByRole("button", { name: "Sfoglia…" })[0]!;
    expect(offBrowse).toBeDisabled();
    expect(screen.getAllByText(/Aiutante sull'host offline/i).length).toBeGreaterThanOrEqual(1);
  });

  it("supports gcloud cluster paste, guided setup link, page key regeneration, and English i18n", async () => {
    const state = makeDefaultBackend({
      setup: {
        open: true,
        completed: null,
        resume: "condivisa",
        missing: [{ code: "secret_missing_ref", params: { name: "PSK_1_LIVELLO" } }],
      },
    });
    const { calls } = installFetchMock(state);
    const user = userEvent.setup();

    renderSection("en");
    await expect(screen.findByRole("heading", { name: "Configuration", level: 1 })).resolves.toBeInTheDocument();

    // Guided setup resume button navigates to #/guided-setup.
    await user.click(screen.getByRole("button", { name: "Resume guided setup" }));
    expect(window.location.hash).toBe("#/guided-setup");

    // Environments pane places Corporate network above Collaudo and Produzione.
    await user.click(screen.getByRole("button", { name: /Network & environments/ }));
    const envHeadings = screen.getAllByRole("heading", { level: 3 }).map((el) => el.textContent?.trim());
    expect(envHeadings).toEqual(["Corporate network", "Collaudo", "Produzione"]);

    // Cluster modal parses gcloud command, button is above the table, and shows restart banner after save.
    await user.click(screen.getByRole("button", { name: /GitLab & kube clusters/ }));
    const addClusterBtn = screen.getByRole("button", { name: "Add cluster" });
    const clusterTable = screen.getByRole("table");
    expect(Boolean(addClusterBtn.compareDocumentPosition(clusterTable) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    await user.click(addClusterBtn);
    const clDlg = screen.getByRole("dialog", { name: "Add GKE cluster" });
    await user.type(
      within(clDlg).getByLabelText(/Quick fill from gcloud/),
      "gcloud container clusters get-credentials gke-wf-prod --region europe-west4 --project tim-wf-prod",
    );
    expect(within(clDlg).getByLabelText("Short name")).toHaveValue("produzione");
    expect(within(clDlg).getByLabelText("GCP project")).toHaveValue("tim-wf-prod");
    await user.click(within(clDlg).getByRole("button", { name: "Add cluster" }));
    await user.click(screen.getByRole("button", { name: "Save configuration" }));
    await expect(screen.findByTestId("restart-banner")).resolves.toHaveTextContent(/Kubernetes clusters/);

    // Page key regenerate triggers danger ConfirmDialog and POSTs /api/page-key/regenerate.
    await user.click(screen.getByRole("button", { name: /Page key/ }));
    await user.click(screen.getByRole("button", { name: "Regenerate page key" }));
    const pkDlg = await screen.findByRole("dialog", { name: "Regenerate the page key?" });
    await user.click(within(pkDlg).getByRole("button", { name: "Regenerate" }));
    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/page-key/regenerate" && c.method === "POST")).toBe(true);
    });
  });
});
