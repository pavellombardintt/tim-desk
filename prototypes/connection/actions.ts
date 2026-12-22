import type { ConfirmDialogOptions } from "../../web/src/components/ConfirmDialog";
import { comeBackSummary } from "./scenarios";
import type { ConnectionProtoState, LevelKey } from "./types";

export function buildDisconnectStepDialog(
  state: ConnectionProtoState,
  level: LevelKey,
): ConfirmDialogOptions {
  if (level === "level1") {
    const alsoLevel2 = state.levels.level2.state === "up";
    const back = comeBackSummary(state, ["level1", "level2"]);
    return {
      title: "Scollegare il 1° livello?",
      body: `${alsoLevel2 ? "Chiude anche il 2° livello, che passa dal 1°. " : ""}${back}`,
      confirmLabel: "Scollega",
      cancelLabel: "Annulla",
      danger: true,
    };
  }
  if (level === "level2") {
    return {
      title: "Scollegare il 2° livello?",
      body: comeBackSummary(state, ["level2"]),
      confirmLabel: "Scollega",
      cancelLabel: "Annulla",
      danger: true,
    };
  }
  const hasLevel1 = state.levels.level1.state === "up";
  return {
    title: "Fare il logout di gcloud?",
    body: `${
      hasLevel1
        ? "Google revoca il login"
        : "Senza il 1° livello le credenziali si cancellano solo nel Desk"
    }; kubectl e Lens restano senza token. ${comeBackSummary(state, ["gcloud"])}`,
    confirmLabel: "Scollega",
    cancelLabel: "Annulla",
    danger: true,
  };
}

export function buildDisconnectAllDialog(state: ConnectionProtoState): ConfirmDialogOptions {
  return {
    title: "Scollegare tutto?",
    body: `Logout di gcloud, poi chiude 2° e 1° livello; il Desk resta acceso. ${comeBackSummary(
      state,
      ["level1", "level2", "gcloud"],
    )}`,
    confirmLabel: "Scollega tutto",
    cancelLabel: "Annulla",
    danger: true,
  };
}
