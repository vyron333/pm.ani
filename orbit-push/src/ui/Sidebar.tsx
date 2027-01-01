import type { ReactNode, RefObject } from "react";
import { Logo } from "./Logo";

export type Page = "Home" | "Browse" | "Latest" | "Upcoming" | "Library" | "Settings";
export const PAGES: Page[] = ["Home", "Browse", "Latest", "Upcoming", "Library", "Settings"];
export const pageName = (p: Page) => p === "Library" ? "My List" : p;

const ICONS: Record<Page, string> = {
  Home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  Browse: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5",
  Latest: "M12 3a9 9 0 100 18 9 9 0 000-18zM10 8.5l6 3.5-6 3.5z",
  Upcoming: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  Library: "M6 4h12v17l-6-4-6 4z",
  Settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
};

export function Sidebar({ active, go, search, surprise, rolling }: { active: Page; go: (p: Page) => void; search: ReactNode; surprise: () => void; rolling: string }) {
  const item = (p: Page) => <button key={p} className="ob-nav" aria-current={active === p ? "page" : undefined} aria-label={pageName(p)} title={pageName(p)} onClick={() => go(p)}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[p]} /></svg><span>{pageName(p)}</span>
  </button>;
  return <aside className="ob-side">
    <button className="ob-brand" aria-label="ORBIT home" onClick={() => go("Home")}><Logo mark className="mark" /><Logo className="word" /></button>
    {search}
    <nav aria-label="Main">{PAGES.slice(0, 4).map(item)}</nav>
    <nav aria-label="Your library">{item("Library")}
      <button className={`ob-nav ob-dice ${rolling === "Rolling…" ? "rolling" : ""}`} aria-label="Surprise me" title="Surprise me" disabled={rolling === "Rolling…"} onClick={surprise}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" />{[[8.5, 8.5], [15.5, 8.5], [12, 12], [8.5, 15.5], [15.5, 15.5]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r=".9" />)}</svg><span>{rolling || "Surprise me"}</span>
      </button>
    </nav>
    <nav className="ob-side-foot" aria-label="Preferences">{item("Settings")}</nav>
  </aside>;
}
export type SearchRef = RefObject<HTMLInputElement | null>;
