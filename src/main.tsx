import "./storage";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ProfileGate } from "./Profile";
import { ErrorBoundary, installDebugHooks } from "./debug";
import "./theme.css";
import "./ui.css";
import "./revamp.css";

installDebugHooks();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary><ProfileGate><App /></ProfileGate></ErrorBoundary>
  </React.StrictMode>,
);
