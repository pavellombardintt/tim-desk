import { ConfirmDialogProvider } from "./components/ConfirmDialog";
import { Shell } from "./components/Shell";
import { DeskProvider, type DeskProviderProps } from "./state/DeskContext";

export function App(props: Omit<DeskProviderProps, "children"> = {}) {
  return (
    <DeskProvider {...props}>
      <ConfirmDialogProvider>
        <Shell />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
