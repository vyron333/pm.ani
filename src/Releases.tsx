import type { Anime } from "./services/anipm";
import { useEpisode } from "./services/meta";

type Props = {
  view: "recent" | "schedule"; setView: (v: "recent" | "schedule") => void;
  latest: any[]; upcoming: { anime: Anime; episode: number; airingAt: number }[];
  days: { key: string; label: string; date: string; count: number }[]; day: string; setDay: (d: string) => void;
  open: (anime: Anime, episode: number) => void; loading: boolean; error: string; scheduleError: string;
};
function until(t: number) {
  const m = Math.round((t * 1000 - Date.now()) / 60000);
  if (m <= 0) return "Aired";
  return m >= 1440 ? `in ${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h` : `in ${Math.floor(m / 60)}h ${m % 60}m`;
}

type Latest = { anilistId: number; title: string; episode: number; poster?: string | null; thumbnail?: string | null; synopsis?: string | null; episodeTitle?: string | null; embed?: string; sub?: boolean; dub?: boolean; addedAt?: string; runtimeSeconds?: number | null };
type Open = Props["open"];
const ago = (iso?: string) => {
  const minutes = iso ? Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)) : NaN;
  return !minutes ? "" : minutes < 60 ? `${minutes} min ago` : minutes < 2880 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} d ago`;
};
const stub = (ep: Latest) => ({ anilistId: ep.anilistId, title: ep.title, poster: ep.poster, embed: ep.embed }) as Anime;

type Item = Props["upcoming"][number];
const clock = (t: number) => new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const byDay = (items: Item[]) => {
  const map = new Map<string, Item[]>();
  for (const item of [...items].sort((x, y) => x.airingAt - y.airingAt)) {
    const key = new Date(item.airingAt * 1000).toDateString();
    map.set(key, [...(map.get(key) || []), item]);
  }
  return map;
};

/** Home's right column: a small agenda with one date tile per day. */
export function UpcomingAgenda({ items, open }: { items: Item[]; open: Open }) {
  return <div className="agenda">{[...byDay(items)].map(([key, list]) => <div className="agenda-day" key={key}>
    <time><small>{new Date(key).toLocaleDateString([], { weekday: "short" })}</small><b>{new Date(key).getDate()}</b></time>
    <div>{list.map(item => <button key={`${item.anime.anilistId}-${item.episode}`} onClick={() => open(item.anime, item.episode)}>
      <strong title={item.anime.title}>{item.anime.title}</strong><small>{clock(item.airingAt)}, episode {item.episode}</small>
    </button>)}</div>
  </div>)}</div>;
}
function Calendar({ items, open }: { items: Item[]; open: Open }) {
  const map = byDay(items);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  for (const key of map.keys()) if (!week.some(d => d.toDateString() === key)) week.push(new Date(key));
  return <div className="cal">{week.sort((x, y) => x.getTime() - y.getTime()).map(d => <div className={`cal-day ${d.toDateString() === new Date().toDateString() ? "today" : ""}`} key={d.toDateString()}>
    <h2><span>{d.toLocaleDateString([], { weekday: "short" })}</span><b>{d.getDate()}</b></h2>
    {(map.get(d.toDateString()) || []).map(item => <button key={`${item.anime.anilistId}-${item.episode}`} title={`${item.anime.title}, ${until(item.airingAt)}`} onClick={() => open(item.anime, item.episode)}>
      <img src={item.anime.poster || ""} alt="" loading="lazy" />
      <span><time>{clock(item.airingAt)}</time><strong>{item.anime.title}</strong><small>Episode {item.episode}</small></span>
    </button>)}
    {!map.has(d.toDateString()) && <p>No episodes</p>}
  </div>)}</div>;
}

function LatestCard({ eps, open }: { eps: Latest[]; open: Open }) {
  const ep = eps[0];
  const numbers = eps.map(item => item.episode);
  const low = Math.min(...numbers), high = Math.max(...numbers);
  const meta = useEpisode(ep.anilistId, low);
  const name = low === high ? ep.episodeTitle || meta.title : "";
  return <div className="lc">
    <button onClick={() => open(stub(ep), low)}>
      <img src={ep.thumbnail || meta.thumbnail || ep.poster || ""} alt="" loading="lazy" />
      <span className="lc-tags">{ep.sub && <i>SUB</i>}{ep.dub && <i>DUB</i>}</span>
      {ep.runtimeSeconds ? <time>{Math.floor(ep.runtimeSeconds / 60)}:{String(ep.runtimeSeconds % 60).padStart(2, "0")}</time> : null}
      <span className="lc-copy"><strong>{ep.title}</strong><small>{[low === high ? `Episode ${low}` : `Episodes ${low}–${high}`, name, ago(ep.addedAt)].filter(Boolean).join("  •  ")}</small></span>
    </button>
  </div>;
}
export function LatestGrid({ latest, open, max = 40 }: { latest: Latest[]; open: Open; max?: number }) {
  const groups = new Map<number, Latest[]>();
  for (const ep of latest) groups.set(ep.anilistId, [...(groups.get(ep.anilistId) || []), ep]);
  return <div className="lc-grid">{[...groups.values()].slice(0, max).map(eps => <LatestCard key={eps[0].anilistId} eps={eps} open={open} />)}</div>;
}

export function Releases(p: Props) {
  return <section className="releases">
    <header><h1>{p.view === "recent" ? "Latest episodes" : "Upcoming"}</h1><p>{p.view === "recent" ? "Newly added episodes." : "What airs this week, in your local time."}</p></header>

    {p.view === "recent" ? <div key="recent">
      <LatestGrid latest={p.latest} open={p.open} />
      {!p.latest.length && <p className="empty">{p.loading ? "Loading episodes…" : p.error || "No episodes found."}</p>}
    </div> : <div key="schedule">
      {p.scheduleError ? <p className="empty">Upcoming schedule unavailable: {p.scheduleError}</p> : <Calendar items={p.upcoming} open={p.open} />}
      {!p.scheduleError && !p.upcoming.length && <p className="empty">{p.loading ? "Loading schedule…" : "Nothing scheduled for this day."}</p>}
    </div>}
  </section>;
}
