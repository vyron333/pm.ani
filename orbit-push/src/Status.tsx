import { createContext, useContext, useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import type { Anime } from "./services/anipm";

export const STATUS: [string, string, string][] = [["WATCHING", "Watching", "▶"], ["COMPLETED", "Completed", "✓"], ["ON_HOLD", "On hold", "❚❚"], ["DROPPED", "Dropped", "✕"], ["REWATCHING", "Rewatching", "↻"], ["PLAN_TO_WATCH", "Plan to watch", "◷"]];
const ALIAS: Record<string, string> = { CURRENT: "WATCHING", PAUSED: "ON_HOLD", PLANNING: "PLAN_TO_WATCH", REPEATING: "REWATCHING" };
export const uiStatus = (value?: string) => ALIAS[value || ""] || value || "";

export const ListContext = createContext<{
  get: (id: number) => string;
  has: (id: number) => boolean;
  set: (anime: Anime, status: string) => Promise<string>;
  remove: (anime: Anime) => Promise<string>;
}>({ get: () => "", has: () => false, set: async () => "", remove: async () => "" });

/** Shared list-status control for artwork cards and the featured banner. */
export function StatusCircle({ anime, className = "", variant = "circle" }: { anime: Anime; className?: string; variant?: "circle" | "button" }) {
  const list = useContext(ListContext);
  const status = uiStatus(list.get(anime.anilistId));
  const saved = list.has(anime.anilistId);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const [note, setNote] = useState("");
  const current = STATUS.find(item => item[0] === status);
  useEffect(() => {
    if (!spot) return;
    const close = (event: Event) => { if (!(event.target as Element).closest?.(".sc-menu,.sc,.sc-action")) setSpot(null); };
    addEventListener("mousedown", close); addEventListener("scroll", close, true);
    return () => { removeEventListener("mousedown", close); removeEventListener("scroll", close, true); };
  }, [spot]);
  const pick = async (value: string) => {
    setNote("Saving…");
    setNote(await list.set(anime, value));
    setTimeout(() => { setSpot(null); setNote(""); }, 1600);
  };
  const remove = async () => {
    setNote("Removing…");
    setNote(await list.remove(anime));
    setTimeout(() => { setSpot(null); setNote(""); }, 1600);
  };
  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const r = event.currentTarget.getBoundingClientRect();
    setNote("");
    setSpot(spot ? null : { left: Math.max(8, Math.min(r.right - 190, innerWidth - 198)), top: r.bottom + 296 > innerHeight ? Math.max(8, r.top - 296) : r.bottom + 6 });
  };
  return <>
    <button type="button" className={`${variant === "button" ? "sc-action" : `sc ${status ? `s-${status}` : ""}`} ${className}`} title={current ? `${current[1]} — change` : "Add to your list"} aria-label={`${saved ? "Change list status" : "Add to your list"} for ${anime.title}`} aria-haspopup="true" aria-expanded={Boolean(spot)} onClick={openMenu}>
      {variant === "button" ? saved ? "✓ In library" : "+ Add to library" : current ? current[2] : "+"}
    </button>
    {spot && createPortal(<div className="sc-menu" style={spot} onClick={event => event.stopPropagation()}>
      {STATUS.map(([value, label, icon]) => <button type="button" key={value} aria-pressed={status === value} onClick={() => void pick(value)}><i>{icon}</i>{label}</button>)}
      {saved && <button type="button" className="sc-remove" onClick={() => void remove()}>Remove from library</button>}
      {note && <small role="status">{note}</small>}
    </div>, document.querySelector(".app") || document.body)}
  </>;
}
