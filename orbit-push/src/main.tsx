import "./storage";
import { setHideFromCapture } from "./platform";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary, installDebugHooks } from "./debug";
import "./theme.css";
import "./ui.css";
import "./revamp.css";
import "./redesign.css";

installDebugHooks();
if (localStorage.getItem("orbit-hide-capture") === "true") void setHideFromCapture(true).catch(console.warn);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>,
);
