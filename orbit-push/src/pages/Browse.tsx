import type { ReactNode, Ref } from "react";
import type { Anime, RecentEpisode } from "../services/anipm";
import { Select } from "../Select";
import { Shelf } from "../ui/Shelf";
import { Status } from "./Home";
import { EpisodeCard } from "./Latest";

export type Filter = { label: string; value: string; set: (v: string) => void; options: [string, string][] };
type Props = {
  query: string; setQuery: (q: string) => void; filters: Filter[]; reset: () => void; pristine: boolean;
  tag: string; clearTag: () => void; total: number; results: Anime[]; loading: boolean; error: string;
  sentinel: Ref<HTMLDivElement>; moreLoading: boolean; hasMore: boolean;
  trending: Anime[]; popular: Anime[]; latest: RecentEpisode[];
  cards: (items: Anime[]) => ReactNode; grid: (items: Anime[]) => ReactNode; open: (anime: Anime, episode?: number) => void;
};

export function Browse(p: Props) {
  const recent = [...new Map(p.latest.map(ep => [ep.anilistId, ep])).values()];
  return <section className="ob-page ob-browse">
    <header className="ob-head"><div><h1>Discover</h1><p>{p.total ? `${p.total.toLocaleString()} titles in this view` : "Search and filter the AniList catalogue."}</p></div></header>
    <input className="ob-search-big" aria-label="Search anime" placeholder="Search by title…" value={p.query} onChange={e => p.setQuery(e.target.value)} autoFocus />
    <div className="ob-filters">
      {p.filters.map(f => <label key={f.label}><span>{f.label}</span><Select value={f.value} onChange={e => f.set(e.target.value)}>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></label>)}
      <button className="ob-btn ghost" onClick={() => { p.reset(); p.setQuery(""); }}>Clear</button>
    </div>
    {p.tag && <button className="ob-chip" onClick={p.clearTag}>Tag: {p.tag} ✕</button>}
    {p.pristine && <>
      {p.trending.length > 0 && <Shelf title="Trending">{p.cards(p.trending)}</Shelf>}
      {p.popular.length > 0 && <Shelf title="Popular">{p.cards(p.popular)}</Shelf>}
      {recent.length > 0 && <Shelf title="Recently updated" wide>{recent.slice(0, 14).map(ep => <EpisodeCard key={ep.anilistId} ep={ep} open={p.open} />)}</Shelf>}
    </>}
    <h2 className="ob-sub">{p.query.trim() ? `Results for “${p.query.trim()}”` : p.pristine ? "The whole catalogue" : "Filtered results"}</h2>
    {p.error ? <div className="ob-state" role="alert"><strong>Could not load the catalogue</strong><p>{p.error}</p></div>
      : p.results.length ? <>{p.grid(p.results)}<div ref={p.sentinel} className="ob-note">{p.moreLoading ? "Loading more titles…" : p.hasMore ? "Scroll to load more" : `Showing ${p.results.length} titles`}</div></>
      : <Status loading={p.loading} empty="No matching titles. Try changing your filters." />}
  </section>;
}
