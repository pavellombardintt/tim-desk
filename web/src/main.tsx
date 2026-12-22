import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ConnectionPrototypeApp } from "../../prototypes/connection/ConnectionPrototypeApp";
import "./styles/tokens.css";
import "./styles/global.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ConnectionPrototypeApp />
    </StrictMode>,
  );
}
