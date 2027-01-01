import { useState, type ReactNode } from "react";
import type { Anime } from "../services/anipm";
import { Select } from "../Select";

export type HistoryEntry = { anime: Anime; episode: number; at: number };
const STATUSES: Record<string, string[]> = {
  watching: ["CURRENT", "WATCHING", "REPEATING", "REWATCHING"], planning: ["PLANNING", "PLAN_TO_WATCH"], completed: ["COMPLETED"],
  onhold: ["PAUSED", "ON_HOLD"], dropped: ["DROPPED"],
};
const TABS: [string, string][] = [["all", "All titles"], ["watching", "Watching"], ["planning", "Planning"], ["completed", "Completed"], ["onhold", "On hold"], ["dropped", "Dropped"], ["favorites", "Favorites"], ["continue", "Continue watching"], ["history", "Watch history"]];
const BLANK = { q: "", genre: "ALL", year: "ALL", season: "ALL", format: "ALL", sort: "UPDATED" };
const uniq = (values: (string | number | null | undefined)[]) => [...new Set(values.filter(Boolean).map(String))].sort();

type Props = {
  library: Anime[]; favorites: Anime[]; history: HistoryEntry[]; continuing: ReactNode; continueCount: number;
  grid: (items: Anime[]) => ReactNode; open: (anime: Anime, episode?: number) => void; clearHistory: () => void;
};

export function Library(p: Props) {
  const [tab, setTab] = useState("all");
  const [f, setF] = useState(BLANK);
  const status = (a: Anime) => String(a.userList?.status || "").toUpperCase();
  const pool = (t: string) => t === "favorites" ? p.favorites : t === "all" ? p.library : p.library.filter(a => STATUSES[t]?.includes(status(a)));
  const count = (t: string) => t === "history" ? p.history.length : t === "continue" ? p.continueCount : pool(t).length;
  const q = f.q.trim().toLowerCase();
  const items = pool(tab).filter(a => (!q || `${a.title} ${a.nativeTitle || ""} ${(a.genres || []).join(" ")}`.toLowerCase().includes(q))
    && (f.genre === "ALL" || a.genres?.includes(f.genre)) && (f.year === "ALL" || String(a.year) === f.year)
    && (f.season === "ALL" || a.season === f.season) && (f.format === "ALL" || a.format === f.format))
    .sort((a, b) => f.sort === "TITLE" ? a.title.localeCompare(b.title) : f.sort === "SCORE" ? (b.userList?.score || b.score || 0) - (a.userList?.score || a.score || 0)
      : f.sort === "YEAR" ? (b.year || 0) - (a.year || 0) : (b.userList?.updatedAt || 0) - (a.userList?.updatedAt || 0));
  const filter = (key: keyof typeof BLANK, label: string, values: string[], all: string) =>
    <Select aria-label={label} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}><option value="ALL">{all}</option>{values.map(v => <option key={v} value={v}>{v.replace(/_/g, " ")}</option>)}</Select>;

  return <section className="ob-page ob-library">
    <header className="ob-head"><div><h1>My List</h1><p>Your collection lives on this device. AniList and MyAnimeList are optional.</p></div></header>
    <div className="ob-split">
      <nav className="ob-tabs" aria-label="Library sections">{TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}><span>{label}</span><b>{count(id)}</b></button>)}</nav>
      <div className="ob-split-body">
        {tab === "continue" ? (p.continueCount ? <div className="ob-continue">{p.continuing}</div> : <div className="ob-state"><strong>Nothing in progress</strong><p>Episodes you start appear here.</p></div>)
          : tab === "history" ? (p.history.length ? <>
            <div className="ob-toolbar"><span>{p.history.length} recent plays</span><button className="ob-btn ghost" onClick={p.clearHistory}>Clear history</button></div>
            <ol className="ob-history">{p.history.map(h => <li key={`${h.anime.anilistId}-${h.episode}-${h.at}`}><button onClick={() => p.open(h.anime, h.episode)}>
              {h.anime.poster && <img src={h.anime.poster} alt="" loading="lazy" />}<span><strong>{h.anime.title}</strong><small>Episode {h.episode}</small></span>
              <time>{new Date(h.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></button></li>)}</ol>
          </> : <div className="ob-state"><strong>No history yet</strong><p>Each episode you play is listed here from this version on.</p></div>)
          : <>
            <div className="ob-toolbar">
              <input aria-label="Search your library" placeholder="Search this section…" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
              {filter("genre", "Genre", uniq(p.library.flatMap(a => a.genres || [])), "All genres")}
              {filter("year", "Year", uniq(p.library.map(a => a.year)).reverse(), "All years")}
              {filter("season", "Season", uniq(p.library.map(a => a.season)), "All seasons")}
              {filter("format", "Format", uniq(p.library.map(a => a.format)), "All formats")}
              <Select aria-label="Sort" value={f.sort} onChange={e => setF({ ...f, sort: e.target.value })}><option value="UPDATED">Recently updated</option><option value="TITLE">Title A–Z</option><option value="SCORE">Highest score</option><option value="YEAR">Newest year</option></Select>
              <button className="ob-btn ghost" onClick={() => setF(BLANK)}>Reset</button>
            </div>
            {items.length ? p.grid(items) : <div className="ob-state"><strong>{pool(tab).length ? "No titles match" : "This section is empty"}</strong>
              <p>{pool(tab).length ? "Change or reset the filters." : tab === "favorites" ? "Use the heart on any poster to add favorites." : "Add anime from Browse, or import a list in Settings."}</p></div>}
          </>}
      </div>
    </div>
  </section>;
}
