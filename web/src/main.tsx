import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ConfirmationsPrototypeApp } from "../../prototypes/confirmations/ConfirmationsPrototypeApp";
import "./styles/tokens.css";
import "./styles/global.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ConfirmationsPrototypeApp />
    </StrictMode>,
  );
}
