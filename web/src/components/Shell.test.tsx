import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { App } from "../App";
import { ConfirmDialogProvider, useConfirmDialog } from "./ConfirmDialog";
import { DeskProvider } from "../state/DeskContext";
import type { ConfirmationItem, ConnectionSnapshot } from "../state/types";

const SAMPLE_CONNECTION: ConnectionSnapshot = {
  levels: {
    level1: { state: "up", since: 1_800_000_000, address: "10.214.8.33" },
    level2: { state: "down", since: null },
    gcloud: { state: "expired", since: null, error: { code: "raw", params: { text: "reauth required" } } },
  },
  step: { name: "level2" },
  error: null,
  pac: null,
};

const SAMPLE_PENDING: ConfirmationItem = {
  id: 7,
  rev: 1,
  asked_at: 1_800_000_000,
  expires_at: 1_800_000_120,
  sentence: { code: "confirm_produzione_write", params: { host: "ordini.prod.example.test" } },
  technical: "POST https://ordini.prod.example.test/v1/orders",
  request: {
    method: "POST",
    url: "https://ordini.prod.example.test/v1/orders",
    rule: "produzione",
    caller: "copilot · VS Code",
    body: '{"id": 1}',
  },
  closed: null,
  closed_at: null,
};

describe("TIM Desk shell", () => {
  it("renders navigation, status lights card, transaction under review, and old-page links", async () => {
    window.location.hash = "#/connection";
    const user = userEvent.setup();

    render(
      <App
        disableLive
        initialLocale="it"
        initialTheme="light"
        initialValue={{
          containerState: "up",
          connection: SAMPLE_CONNECTION,
          serverNow: 1_800_000_060,
          transaction: { id: "B7E40125993C41D08F2A6E1C", environment: "produzione", at: null },
        }}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Sezioni" });
    expect(within(nav).getByRole("link", { name: "Collegamento" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Chiamate" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /Transaction/ })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Chat" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Registro" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Configurazione" })).toBeInTheDocument();

    // Transaction under review appears under the Transaction menu entry with its environment.
    expect(screen.getByTestId("sidebar-tx")).toHaveTextContent("B7E40125993C41D08F2A6E1C · produzione");

    // Status card ("Stato") shows all five live lights with state words.
    const lights = screen.getByTestId("status-lights");
    expect(within(lights).getByText("Container")).toBeInTheDocument();
    expect(within(lights).getByText("1° livello")).toBeInTheDocument();
    expect(within(lights).getByText("aspetta l'OTP")).toBeInTheDocument();
    expect(within(lights).getByText("scaduto")).toBeInTheDocument();
    expect(within(lights).getByText("Proxy")).toBeInTheDocument();

    // Unported section links to the old page on `/`.
    expect(screen.getByRole("link", { name: "Apri nella pagina attuale" })).toHaveAttribute("href", "/#/collegamento");

    // Navigating to Calls updates the link to the old Calls route.
    await user.click(within(nav).getByRole("link", { name: "Chiamate" }));
    expect(screen.getByRole("link", { name: "Apri nella pagina attuale" })).toHaveAttribute("href", "/#/chiamate");
  });

  it("collapses and expands the sidebar with custom status flyout and keyboard resize", async () => {
    window.location.hash = "#/connection";
    const user = userEvent.setup();

    render(
      <App
        disableLive
        initialLocale="it"
        initialTheme="dark"
        initialValue={{
          containerState: "up",
          connection: SAMPLE_CONNECTION,
          serverNow: 1_800_000_060,
        }}
      />,
    );

    expect(document.documentElement.dataset.theme).toBe("dark");
    const nav = screen.getByRole("navigation", { name: "Sezioni" });
    expect(nav).toHaveAttribute("data-collapsed", "false");
    expect(screen.queryByTestId("status-flyout")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Comprimi la barra" }));
    expect(nav).toHaveAttribute("data-collapsed", "true");
    expect(screen.getByTestId("status-flyout")).toBeInTheDocument();

    // Keyboard ArrowRight on separator expands collapsed sidebar again.
    const separator = screen.getByRole("separator", { name: /Larghezza della barra laterale/ });
    separator.focus();
    await user.keyboard("{ArrowRight}");
    expect(nav).toHaveAttribute("data-collapsed", "false");
  });

  it("switches language between Italian and English through the globe menu", async () => {
    window.location.hash = "#/connection";
    const user = userEvent.setup();

    render(
      <App
        disableLive
        initialLocale="it"
        initialTheme="light"
        initialValue={{
          containerState: "up",
          connection: SAMPLE_CONNECTION,
          serverNow: 1_800_000_060,
        }}
      />,
    );

    expect(document.documentElement.lang).toBe("it");
    expect(screen.getByRole("heading", { name: "Stato" })).toBeInTheDocument();

    await user.click(screen.getByTestId("language-trigger"));
    await user.click(screen.getByRole("menuitemradio", { name: "English" }));

    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("heading", { name: "Status" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connection" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmations" })).toBeInTheDocument();

    await user.click(screen.getByTestId("theme-trigger"));
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByTestId("theme-trigger"));
    await user.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("shows the confirmations notice, opens the side panel, and answers a pending confirmation", async () => {
    window.location.hash = "#/connection";
    const user = userEvent.setup();
    const answerSpy = vi.fn().mockResolvedValue(undefined);

    render(
      <App
        disableLive
        initialLocale="en"
        initialTheme="light"
        initialValue={{
          containerState: "up",
          connection: SAMPLE_CONNECTION,
          pendingConfirmations: [SAMPLE_PENDING],
          answerConfirmation: answerSpy,
          serverNow: 1_800_000_030,
        }}
      />,
    );

    const notice = screen.getByTestId("confirmations-notice");
    expect(notice).toHaveTextContent("The agent wants to write to produzione: ordini.prod.example.test");
    expect(screen.getByTestId("confirmations-badge")).toHaveTextContent("1");

    await user.click(within(notice).getByRole("button", { name: "Open" }));
    const panel = screen.getByTestId("confirmations-panel");
    expect(within(panel).getAllByText("POST https://ordini.prod.example.test/v1/orders").length).toBeGreaterThanOrEqual(
      1,
    );

    await user.click(within(panel).getByRole("button", { name: "Yes" }));
    expect(answerSpy).toHaveBeenCalledWith(7, true);
  });

  it("opens Desk chat from the bubble, switches dock position, and expands to the Chat section", async () => {
    window.location.hash = "#/connection";
    const user = userEvent.setup();

    render(<App disableLive initialLocale="en" initialTheme="light" />);

    await user.click(screen.getByTestId("chat-bubble"));
    const panel = screen.getByTestId("chat-panel");
    expect(panel).toHaveAttribute("data-position", "right");

    await user.click(within(panel).getByRole("button", { name: "Move to the bottom" }));
    expect(screen.getByTestId("chat-panel")).toHaveAttribute("data-position", "bottom");

    await user.click(within(screen.getByTestId("chat-panel")).getByRole("button", { name: "Open as a section" }));
    expect(screen.queryByTestId("chat-panel")).not.toBeInTheDocument();
    expect(screen.getByTestId("chat-section")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Open in the panel" }));
    expect(screen.getByTestId("chat-panel")).toBeInTheDocument();
  });

  it("focuses Cancel first on destructive ConfirmDialog and resolves user choice", async () => {
    const user = userEvent.setup();
    const results: boolean[] = [];

    function Trigger() {
      const ask = useConfirmDialog();
      return (
        <button
          type="button"
          onClick={async () => {
            results.push(
              await ask({
                title: "Disconnect all?",
                body: "Logs out of gcloud and closes both levels.",
                confirmLabel: "Disconnect all",
                danger: true,
              }),
            );
          }}
        >
          Trigger dialog
        </button>
      );
    }

    render(
      <DeskProvider disableLive initialLocale="en" initialTheme="light">
        <ConfirmDialogProvider>
          <Trigger />
        </ConfirmDialogProvider>
      </DeskProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Trigger dialog" }));
    const dialog = screen.getByRole("dialog", { name: "Disconnect all?" });
    const cancelBtn = within(dialog).getByRole("button", { name: "Cancel" });
    expect(cancelBtn).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Disconnect all" }));
    expect(results).toEqual([true]);
  });
});
