import { useState } from "react";
import type { Anime, RecentEpisode } from "../services/anipm";
import { useEpisode } from "../services/meta";
import { Select } from "../Select";
import { Shelf } from "../ui/Shelf";

type Open = (anime: Anime, episode?: number) => void;
const time = (iso?: string) => iso ? Date.parse(iso) || 0 : 0;
export const released = (iso?: string) => time(iso) ? new Date(iso!).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Release time not published";
const stub = (ep: RecentEpisode) => ({ anilistId: ep.anilistId, title: ep.title, poster: ep.poster, embed: ep.embed }) as Anime;
const Audio = ({ ep }: { ep: RecentEpisode }) => <span className="ob-audio">{ep.sub && <i>SUB</i>}{ep.dub && <i>DUB</i>}</span>;

export function EpisodeCard({ ep, open }: { ep: RecentEpisode; open: Open }) {
  const meta = useEpisode(ep.anilistId, ep.episode);
  const name = ep.episodeTitle || meta.title;
  const image = ep.thumbnail || meta.thumbnail || ep.poster;
  return <button className="ob-ep" onClick={() => open(stub(ep), ep.episode)}>
    <span className="ob-ep-art">{image && <img src={image} alt="" loading="lazy" />}<b>EP {ep.episode}</b><Audio ep={ep} /></span>
    <strong>{ep.title}</strong>
    {name && <span className="ob-ep-name">{name}</span>}
    <small>{released(ep.addedAt)}</small>
  </button>;
}

function Lead({ ep, open }: { ep: RecentEpisode; open: Open }) {
  const meta = useEpisode(ep.anilistId, ep.episode);
  const name = ep.episodeTitle || meta.title;
  const synopsis = ep.synopsis || meta.synopsis;
  const image = ep.thumbnail || meta.thumbnail || ep.poster;
  return <article className="ob-lead">
    {image && <img className="ob-lead-art" src={image} alt="" />}
    <div>
      <span className="ob-kicker">Newest episode</span>
      <h2>{ep.title}</h2>
      <p className="ob-lead-num"><b>Episode {ep.episode}</b>{name && <span>{name}</span>}<Audio ep={ep} /></p>
      {synopsis && <p className="ob-lead-text">{synopsis.replace(/<[^>]*>/g, " ")}</p>}
      <small>{released(ep.addedAt)}</small>
      <button className="ob-btn" onClick={() => open(stub(ep), ep.episode)}>▶ Watch episode</button>
    </div>
  </article>;
}

export function Latest({ latest, open, loading, error, retry }: { latest: RecentEpisode[]; open: Open; loading: boolean; error: string; retry: () => void }) {
  const [query, setQuery] = useState("");
  const [audio, setAudio] = useState<"all" | "sub" | "dub">("all");
  const [sort, setSort] = useState("new");
  const newest = [...latest].sort((a, b) => time(b.addedAt) - time(a.addedAt));
  const list = newest.filter(ep => (audio === "all" || ep[audio]) && ep.title.toLowerCase().includes(query.trim().toLowerCase()));
  if (sort === "old") list.reverse();
  if (sort === "title") list.sort((a, b) => a.title.localeCompare(b.title) || a.episode - b.episode);
  if (sort === "episode") list.sort((a, b) => b.episode - a.episode);
  const series = new Map<number, RecentEpisode[]>();
  for (const ep of newest) series.set(ep.anilistId, [...(series.get(ep.anilistId) || []), ep]);
  const filtering = query.trim() !== "" || audio !== "all" || sort !== "new";

  return <section className="ob-page ob-latest">
    <header className="ob-head"><div><h1>Latest episodes</h1><p>Fresh from the catalog, shown in your local time.</p></div>
      <button className="ob-btn ghost" disabled={loading} onClick={retry}>{loading ? "Refreshing…" : "Refresh"}</button></header>
    {error && <div className="ob-state" role="alert"><strong>Could not load episodes</strong><p>{error}</p><button className="ob-btn" onClick={retry}>Try again</button></div>}
    {!latest.length && !error && (loading ? <div className="ob-skeletons" role="status" aria-label="Loading episodes"><i /><i /><i /></div> : <div className="ob-state"><strong>No new episodes</strong><p>The catalog returned nothing just now.</p></div>)}
    {latest.length > 0 && <>
      {!filtering && <Lead ep={newest[0]} open={open} />}
      {!filtering && <Shelf title="Recently updated series" note="Series with new additions, latest first">
        {[...series.values()].slice(0, 16).map(eps => {
          const nums = eps.map(e => e.episode), low = Math.min(...nums), high = Math.max(...nums);
          return <button key={eps[0].anilistId} className="ob-series" onClick={() => open(stub(eps[0]), low)}>
            {eps[0].poster && <img src={eps[0].poster!} alt="" loading="lazy" />}
            <strong>{eps[0].title}</strong><small>{low === high ? `Episode ${low}` : `Episodes ${low}–${high}`}</small>
          </button>;
        })}
      </Shelf>}
      <div className="ob-toolbar">
        <input aria-label="Search latest episodes" placeholder="Search these episodes…" value={query} onChange={e => setQuery(e.target.value)} />
        <div className="ob-seg" role="group" aria-label="Audio">{(["all", "sub", "dub"] as const).map(v => <button key={v} aria-pressed={audio === v} onClick={() => setAudio(v)}>{v === "all" ? "All" : v === "sub" ? "Sub" : "Dub"}</button>)}</div>
        <Select aria-label="Sort episodes" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="title">Title A–Z</option><option value="episode">Episode number</option></Select>
        <span>{list.length} of {latest.length}</span>
      </div>
      {list.length ? <div className="ob-ep-grid">{list.map(ep => <EpisodeCard key={`${ep.anilistId}-${ep.episode}`} ep={ep} open={open} />)}</div>
        : <div className="ob-state"><strong>No matches</strong><p>Try another title or audio filter.</p></div>}
    </>}
  </section>;
}
