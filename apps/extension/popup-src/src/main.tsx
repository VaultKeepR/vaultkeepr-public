import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./lib/argon2Setup";
import { App } from "./App";
import { LocaleProvider } from "./context/LocaleContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./index.css";
import "./styles/ui-redesign.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <LocaleProvider>
        <App />
      </LocaleProvider>
    </ErrorBoundary>
  </StrictMode>
);