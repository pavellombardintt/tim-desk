import { GuidedSetupPrototype } from "../../prototypes/guided-setup/GuidedSetupPrototype";
import { ConfirmDialogProvider } from "./components/ConfirmDialog";
import { Shell } from "./components/Shell";
import { DeskProvider, type DeskProviderProps } from "./state/DeskContext";

export function App(props: Omit<DeskProviderProps, "children"> = {}) {
  if (import.meta.env.DEV && typeof window !== "undefined") {
    const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
    const hasVariant = new URLSearchParams(window.location.search).has("variant");
    if (hasVariant || !hash || hash === "guided-setup" || hash === "benvenuto") {
      return <GuidedSetupPrototype />;
    }
  }
  return (
    <DeskProvider {...props}>
      <ConfirmDialogProvider>
        <Shell />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
