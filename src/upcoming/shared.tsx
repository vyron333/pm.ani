import { useEffect, useState } from "react";
import type { Anime } from "../services/anipm";
import type { UpcomingAiring } from "../services/anilist";
import { getAvailability, type Availability } from "../services/availability";

export type OpenAnime = (anime: Anime, episode?: number) => void;
export type Audio = "all" | "sub" | "dub";

/** Unix seconds at local midnight, `offset` days from today (safe across clock changes). */
export function dayStart(offset: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return Math.floor(d.getTime() / 1000);
}
export const onDay = (items: UpcomingAiring[], offset: number) =>
  items.filter(i => i.airingAt >= dayStart(offset) && i.airingAt < dayStart(offset + 1));
export const clock = (t: number) => new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const dateText = (t: number, options: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleDateString([], options);
export function until(t: number) {
  const m = Math.round((t * 1000 - Date.now()) / 60000);
  if (m <= 0) return "Aired";
  return m >= 1440 ? `in ${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h` : `in ${Math.floor(m / 60)}h ${m % 60}m`;
}
export const openAiring = (open: OpenAnime, item: UpcomingAiring) =>
  open(item.anime, item.airingAt * 1000 <= Date.now() ? item.episode : undefined);

/** Looks up Sub/Dub only while one of those filters is on. */
export function useAudioFilter(items: UpcomingAiring[], audio: Audio) {
  const [known, setKnown] = useState<Record<number, Availability | null>>({});
  const ids = [...new Set(items.map(i => i.anime.anilistId))];
  const key = ids.join(",");
  useEffect(() => {
    if (audio === "all") return;
    let alive = true;
    for (const id of ids) if (!known[id]) void getAvailability(id).then(value => { if (alive) setKnown(old => ({ ...old, [id]: value })); });
    return () => { alive = false; };
  }, [audio, key]);
  const match = (item: UpcomingAiring) => audio === "all" || Boolean(known[item.anime.anilistId]?.[audio]);
  const checking = audio === "all" ? 0 : ids.filter(id => known[id] === undefined).length;
  const unknown = audio === "all" ? 0 : ids.filter(id => known[id] === null).length;
  return { match, checking, unknown };
}

export function AudioFilter({ value, onChange }: { value: Audio; onChange: (v: Audio) => void }) {
  return <div className="ob-seg" role="group" aria-label="Audio availability">
    {(["all", "sub", "dub"] as const).map(v => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{v === "all" ? "All" : v === "sub" ? "Sub" : "Dub"}</button>)}
  </div>;
}
export function AudioNote({ audio, checking, unknown }: { audio: Audio; checking: number; unknown: number }) {
  if (audio === "all") return null;
  return <p className="ob-note" role="status">Showing series that already have {audio === "sub" ? "subtitled" : "dubbed"} episodes in the catalog. Upcoming episodes may arrive later.
    {checking > 0 && ` Checking ${checking} series…`}{unknown > 0 && ` ${unknown} series could not be checked and are hidden.`}</p>;
}
