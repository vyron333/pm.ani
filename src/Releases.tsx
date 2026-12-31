import type { Anime } from "./services/anipm";
import { ratingStyle } from "./custom";

type Props = {
  view: "recent" | "schedule"; setView: (v: "recent" | "schedule") => void;
  latest: any[]; upcoming: { anime: Anime; episode: number; airingAt: number }[];
  days: { key: string; label: string; date: string; count: number }[]; day: string; setDay: (d: string) => void;
  open: (anime: Anime, episode: number) => void; loading: boolean; error: string; scheduleError: string;
};
const dayName = (t: number) => new Date(t * 1000).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
function until(t: number) {
  const m = Math.round((t * 1000 - Date.now()) / 60000);
  if (m <= 0) return "Aired";
  return m >= 1440 ? `in ${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h` : `in ${Math.floor(m / 60)}h ${m % 60}m`;
}

export function Releases(p: Props) {
  const groups = new Map<string, Props["upcoming"]>();
  for (const item of p.upcoming) groups.set(dayName(item.airingAt), [...(groups.get(dayName(item.airingAt)) || []), item]);
  const delay = (i: number) => ({ animationDelay: `${Math.min(i, 12) * 40}ms` });

  return <section className="releases">
    <header><h1>Releases</h1><p>New episodes and what airs next, in your local time.</p>
      <div className={`rel-switch ${p.view}`}>
        <button aria-pressed={p.view === "recent"} onClick={() => p.setView("recent")}>Latest episodes</button>
        <button aria-pressed={p.view === "schedule"} onClick={() => p.setView("schedule")}>Upcoming schedule</button>
      </div>
    </header>
    {p.view === "recent" ? <div className="rel-grid" key="recent">
      {p.latest.map((ep, i) => <button className="rel-card" style={delay(i)} key={`${ep.anilistId}-${ep.episode}-${i}`} onClick={() => p.open({ anilistId: ep.anilistId, title: ep.title, poster: ep.poster, embed: ep.embed } as Anime, ep.episode)}>
        <span className="rel-art">{(ep.thumbnail || ep.poster) && <img src={ep.thumbnail || ep.poster} alt="" loading="lazy" />}<b>EP {ep.episode}</b></span>
        <strong>{ep.title}</strong><small>{ep.episodeTitle || `Episode ${ep.episode}`}</small>
        <span className="rel-tags">{ep.sub && <i>SUB</i>}{ep.dub && <i>DUB</i>}</span>
      </button>)}
      {!p.latest.length && <p className="empty">{p.loading ? "Loading episodes…" : p.error || "No episodes found."}</p>}
    </div> : <div key="schedule">
      <div className="rel-days">
        <button aria-pressed={p.day === "ALL"} onClick={() => p.setDay("ALL")}><strong>All</strong><small>week</small></button>
        {p.days.map(d => <button key={d.key} aria-pressed={p.day === d.key} onClick={() => p.setDay(d.key)}><strong>{d.label}</strong><small>{d.date} · {d.count}</small></button>)}
      </div>
      {p.scheduleError ? <p className="empty">Upcoming schedule unavailable: {p.scheduleError}</p> : [...groups].map(([name, items]) => <div className="rel-day" key={name}>
        <h2>{name}</h2>
        {items.map((item, i) => <button className="rel-row" style={delay(i)} key={`${item.anime.anilistId}-${item.episode}-${i}`} onClick={() => p.open(item.anime, item.episode)}>
          <time>{new Date(item.airingAt * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
          {item.anime.poster ? <img src={item.anime.poster} alt="" loading="lazy" /> : <span />}
          <span><strong>{item.anime.title}</strong><small>Episode {item.episode} · {item.anime.format || "Anime"}{item.anime.score ? <> · <i style={ratingStyle(item.anime.score)}>★ {item.anime.score.toFixed(1)}</i></> : null}</small></span>
          <em>{until(item.airingAt)}</em>
        </button>)}
      </div>)}
      {!p.scheduleError && !p.upcoming.length && <p className="empty">{p.loading ? "Loading schedule…" : "Nothing scheduled for this day."}</p>}
    </div>}
  </section>;
}
