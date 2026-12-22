import { useMemo } from "react";

import { ConfirmDialogProvider } from "../../web/src/components/ConfirmDialog";
import { Shell } from "../../web/src/components/Shell";
import { buildStatusLights, DeskProvider } from "../../web/src/state/DeskContext";
import type { TransactionUnderReview } from "../../web/src/state/types";
import { PrototypeBar } from "./PrototypeBar";
import { useConnectionProto } from "./useConnectionProto";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";
import { VariantE, VariantEHeader } from "./VariantE";

const SAMPLE_TRANSACTION: TransactionUnderReview = {
  id: "tx-94f2a8c1-7d3e-4b90-811e-6c20b14fa3d9",
  environment: "collaudo",
  at: Math.round(Date.now() / 1000) - 900,
};

/**
 * Throwaway wrapper mounting the 3 Connection layout variants inside the real TIM Desk /next shell.
 * Sidebar Status lights react live to every Connect / OTP / Disconnect action in the prototype.
 */
export function ConnectionPrototypeApp() {
  const controller = useConnectionProto();

  const statusLights = useMemo(
    () =>
      buildStatusLights(
        "it",
        controller.state.container,
        controller.connectionSnapshot,
        controller.state.deskStartedAt,
        controller.now,
      ),
    [controller.state.container, controller.connectionSnapshot, controller.state.deskStartedAt, controller.now],
  );

  const connectionView = (
    <div style={{ paddingBottom: 72 }}>
      {controller.variant === "a" ? <VariantA controller={controller} /> : null}
      {controller.variant === "b" ? <VariantB controller={controller} /> : null}
      {controller.variant === "c" ? <VariantC controller={controller} /> : null}
      {controller.variant === "d" ? <VariantD controller={controller} /> : null}
      {controller.variant === "e" ? <VariantE controller={controller} /> : null}
    </div>
  );

  return (
    <DeskProvider
      disableLive
      initialLocale="it"
      initialTheme={controller.theme}
      initialValue={{
        containerState: controller.state.container,
        connection: controller.connectionSnapshot,
        statusLights,
        transaction: SAMPLE_TRANSACTION,
        serverNow: controller.now,
      }}
    >
      <ConfirmDialogProvider>
        <Shell
          connectionSlot={connectionView}
          headerLeftSlot={controller.variant === "e" ? <VariantEHeader controller={controller} /> : undefined}
          compactHeader={controller.variant === "e"}
          wideContent={controller.variant === "c" || controller.variant === "e"}
        />
        <PrototypeBar controller={controller} />
      </ConfirmDialogProvider>
    </DeskProvider>
  );
}
