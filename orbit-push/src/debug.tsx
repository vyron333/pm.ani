import { Component, useEffect, useRef, useState, type ReactNode } from "react";

const logs: string[] = [];
const listeners = new Set<() => void>();
const redact = (s: string) => s
  .replace(/(bearer\s+|(?:access_token|refresh_token|code|token|client_secret)["']?\s*[=:]\s*["']?)[^\s&"',}]+/gi, "$1[hidden]")
  .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[hidden]");

export function log(level: string, ...parts: unknown[]) {
  const text = parts.map(p => {
    if (p instanceof Error) return p.stack || p.message;
    if (typeof p === "string") return p;
    try { return JSON.stringify(p); } catch { return String(p); }
  }).join(" ");
  logs.push(`${new Date().toISOString()} [${level}] ${redact(text).slice(0, 1500)}`);
  if (logs.length > 150) logs.shift();
  queueMicrotask(() => listeners.forEach(f => f()));
}
const report = () => `ORBIT diagnostics\n${navigator.userAgent}\nOnline: ${navigator.onLine}\n\n${logs.join("\n") || "No problems recorded."}`;
const copy = () => navigator.clipboard?.writeText(report()).catch(e => log("warn", "Copy failed", e));

export function installDebugHooks() {
  window.addEventListener("error", e => log("error", e.error || e.message));
  window.addEventListener("unhandledrejection", e => log("promise", e.reason));
  for (const level of ["error", "warn"] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => { original(...args); log(level, ...args); };
  }
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) { log("crash", error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="ux-crash"><h1>ORBIT encountered a problem</h1><p>Reload to continue. If it happens again, copy the report and share it.</p>
      <button className="ux-btn" onClick={() => location.reload()}>Reload</button> <button className="ux-btn" onClick={copy}>Copy report</button>
      <pre>{report()}</pre></div>;
  }
}

export function Tools({ page, saved }: { page: string; saved: number }) {
  const [panel, setPanel] = useState<"" | "debug" | "keys">("");
  const [toast, setToast] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [scrolled, setScrolled] = useState(false);
  const [, refresh] = useState(0);
  const previous = useRef(saved);

  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  useEffect(() => {
    if (saved === previous.current) return;
    setToast(saved > previous.current ? "Added to library" : "Removed from library");
    previous.current = saved;
  }, [saved]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    const net = () => setOnline(navigator.onLine);
    const scroll = () => setScrolled(window.scrollY > 500);
    listeners.add(update);
    window.addEventListener("online", net); window.addEventListener("offline", net);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { listeners.delete(update); window.removeEventListener("online", net); window.removeEventListener("offline", net); window.removeEventListener("scroll", scroll); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input,textarea,select");
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") { e.preventDefault(); setPanel(p => p === "debug" ? "" : "debug"); }
      else if (e.key === "Escape" && panel) { e.stopPropagation(); setPanel(""); }
      else if (!typing && e.key === "?") setPanel("keys");
      else if (!typing && e.key === "/") { e.preventDefault(); document.querySelector<HTMLInputElement>(".search input")?.focus(); }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [panel]);

  return <>
    {!online && <div className="ux-banner" role="status">You're offline. Saved titles are still here.</div>}
    {toast && <div className="ux-toast" role="status">{toast}</div>}
    {scrolled && <button className="ux-btn ux-top" aria-label="Back to top" title="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>↑</button>}
    <div className="ux-fab">
      
      <button className="ux-btn" aria-label="Help and diagnostics" onClick={() => setPanel(p => p ? "" : "keys")}>?</button>
    </div>
    {panel === "keys" && <div className="ux-panel"><h3>Shortcuts</h3>
      <div className="keys"><p><span>Search</span><kbd>/ or Ctrl/⌘ K</kbd></p><p><span>Switch pages</span><kbd>Ctrl/⌘ 1–5</kbd></p><p><span>Back or close</span><kbd>Esc</kbd></p><p><span>Diagnostics</span><kbd>Ctrl/⌘ Shift D</kbd></p></div>
      <button className="ux-btn" onClick={() => setPanel("debug")}>Open diagnostics</button></div>}
    {panel === "debug" && <div className="ux-panel"><h3>Diagnostics</h3>
      <button className="ux-btn" onClick={copy}>Copy report</button> <button className="ux-btn" onClick={() => { logs.length = 0; refresh(n => n + 1); }}>Clear</button>
      <pre>{report()}</pre></div>}
  </>;
}
