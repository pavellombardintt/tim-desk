import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { CallsPrototypeApp } from "../../prototypes/calls/CallsPrototypeApp";
import "./styles/tokens.css";
import "./styles/global.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <CallsPrototypeApp />
    </StrictMode>,
  );
}
