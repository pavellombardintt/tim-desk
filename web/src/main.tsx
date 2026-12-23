import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { DeskChatPrototype } from "../../prototypes/desk-chat/DeskChatPrototype";
import "./styles/tokens.css";
import "./styles/global.css";

// Throwaway branch prototype/desk-chat: mounts the Desk chat prototype inside the /next shell.
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <DeskChatPrototype />
    </StrictMode>,
  );
}
