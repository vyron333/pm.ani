import { useEffect, useState, type ReactNode } from "react";
import type { Anime, RecentEpisode } from "../services/anipm";
import { getAniListAnime, getAniListCatalogue } from "../services/anilist";
import { Shelf } from "../ui/Shelf";
import { EpisodeCard } from "./Latest";

export function currentSeason(now = new Date()) {
  const m = now.getMonth();
  return { season: m === 11 || m < 2 ? "WINTER" : m < 5 ? "SPRING" : m < 8 ? "SUMMER" : "FALL", year: String(now.getFullYear() + (m === 11 ? 1 : 0)) };
}

export function useList(load: () => Promise<Anime[]>, key: string) {
  const [state, set] = useState<{ items: Anime[]; loading: boolean; error: string }>({ items: [], loading: true, error: "" });
  useEffect(() => {
    let alive = true;
    set({ items: [], loading: true, error: "" });
    load().then(items => { if (alive) set({ items, loading: false, error: "" }); })
      .catch((e: Error) => { if (alive) set({ items: [], loading: false, error: e.message }); });
    return () => { alive = false; };
  }, [key]);
  return state;
}

export function Status({ loading, error, empty }: { loading: boolean; error?: string; empty: string }) {
  return loading ? <div className="ob-skeletons row" role="status" aria-label="Loading"><i /><i /><i /><i /></div> : <p className="ob-note">{error || empty}</p>;
}

type Props = {
  hero: ReactNode; continuing: ReactNode; hasContinue: boolean;
  trending: Anime[]; popular: Anime[]; top: Anime[]; latest: RecentEpisode[]; loading: boolean; error: string; rankedLoading: boolean; rankedError: string;
  seeds: Anime[]; owned: number[];
  cards: (items: Anime[]) => ReactNode; open: (anime: Anime, episode?: number) => void;
  browse: () => void; allLatest: () => void;
};

export function Home(p: Props) {
  const now = currentSeason();
  const seasonal = useList(() => getAniListCatalogue(1, "", { ...now, sort: "POPULARITY" }).then(x => x.items), `${now.season}${now.year}`);
  const seeds = p.seeds.slice(0, 3);
  const recommended = useList(async () => {
    const results = await Promise.allSettled(seeds.map(a => getAniListAnime(a.anilistId)));
    if (seeds.length && results.every(r => r.status === "rejected")) throw new Error("Recommendations could not be loaded.");
    const seen = new Set(p.owned);
    return results.flatMap(r => r.status === "fulfilled" ? r.value.recommendations || [] : []).filter(a => !seen.has(a.anilistId) && seen.add(a.anilistId)).slice(0, 18);
  }, seeds.map(a => a.anilistId).join(","));
  const row = (items: Anime[], loading: boolean, error: string) => items.length ? p.cards(items) : <Status loading={loading} error={error} empty="Nothing to show yet." />;

  return <div className="ob-home">
    {p.hero}
    {p.hasContinue && <Shelf title="Continue watching" wide>{p.continuing}</Shelf>}
    <Shelf title="Recommended for you" note={seeds.length ? `Based on ${seeds.map(a => a.title).join(", ")}` : undefined}>
      {seeds.length ? row(recommended.items, recommended.loading, recommended.error) : <p className="ob-note">Watch or save an anime and suggestions will appear here.</p>}
    </Shelf>
    <Shelf title="Trending this week" action={<button className="ob-link" onClick={p.browse}>Browse all</button>}>{row(p.trending, p.loading, p.error)}</Shelf>
    <Shelf title="Latest episodes" wide action={<button className="ob-link" onClick={p.allLatest}>View all</button>}>
      {p.latest.length ? p.latest.slice(0, 16).map(ep => <EpisodeCard key={`${ep.anilistId}-${ep.episode}`} ep={ep} open={p.open} />) : <Status loading={p.loading} error={p.error} empty="No episodes found." />}
    </Shelf>
    <Shelf title={`${now.season[0]}${now.season.slice(1).toLowerCase()} ${now.year} season`}>{row(seasonal.items, seasonal.loading, seasonal.error)}</Shelf>
    <Shelf title="All-time popular">{row(p.popular, p.rankedLoading, p.rankedError)}</Shelf>
    <Shelf title="Top rated">{row(p.top, p.rankedLoading, p.rankedError)}</Shelf>
  </div>;
}
