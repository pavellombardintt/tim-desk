import { ConfirmDialogProvider } from "./components/ConfirmDialog";
import { Shell } from "./components/Shell";
import { DeskProvider, type DeskProviderProps } from "./state/DeskContext";

const now = Math.floor(Date.now() / 1000);

const PROTOTYPE_INITIAL_VALUE: DeskProviderProps["initialValue"] = {
  containerState: "up",
  connection: {
    levels: {
      level1: { state: "up", since: now - 5400, address: "10.80.14.22" },
      level2: { state: "up", since: now - 5340, address: "10.92.4.18" },
      gcloud: { state: "up", since: now - 4800, account: "x012345@telecomitalia.it" },
    },
    step: null,
    error: null,
    pac: { state: "ok", error: null },
  },
  transaction: {
    id: "tid-20261222-9f4c82ab10de",
    environment: "collaudo",
    at: now - 420,
    call: 12,
  },
};

export function App(props: Omit<DeskProviderProps, "children"> = {}) {
  const urlTheme =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("theme") : null;
  const initialTheme = urlTheme === "light" || urlTheme === "dark" ? urlTheme : undefined;

  const mergedProps: Omit<DeskProviderProps, "children"> = import.meta.env.DEV
    ? {
        initialLocale: "it",
        initialTheme,
        disableLive: true,
        initialValue: PROTOTYPE_INITIAL_VALUE,
        ...props,
      }
    : props;

  return (
    <DeskProvider {...mergedProps}>
      <ConfirmDialogProvider>
        <Shell />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
