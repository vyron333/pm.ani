import { useEffect, useRef, useState } from "react";
import type { SeriesDetails } from "./services/anipm";
import { getEpisodeMeta, getEpisodeSynopsis } from "./services/meta";

type Episode = NonNullable<SeriesDetails["episodeList"]>[number];
type Props = {
  animeId: number; episodes: Episode[]; counts?: { sub: number; dub: number }; malId?: number | null; current: number; completed: number[];
  blur: boolean; setBlur: (v: boolean) => void; banner: string; loading: boolean; playing?: boolean; kinds?: Record<number, string>;
  onPlay: (n: number) => void; onComplete: (n: number) => void;
};
export const plain = (html: string) => new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, " "), "text/html").body.textContent || "";
const day = (value: string) => new Date(value.length === 10 ? `${value}T00:00` : value).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

/** The catalogue text, or MyAnimeList's per-episode synopsis fetched only once the row is on screen. */
export function useSynopsis(malId: number | null | undefined, episode: number, known?: string | null, animeId?: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [found, setFound] = useState("");
  useEffect(() => {
    setFound("");
    const node = ref.current;
    if ((known && plain(known).trim()) || !node) return;
    let alive = true;
    const load = async () => {
      let text = animeId ? (await getEpisodeMeta(animeId, [episode]).catch(() => null))?.get(episode)?.synopsis : "";
      if (!text && malId && alive) text = await getEpisodeSynopsis(malId, episode, () => alive).catch(() => "");
      if (alive) setFound(plain(text || "").trim() || "No description has been published for this episode yet.");
    };
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void load();
    });
    observer.observe(node);
    return () => { alive = false; observer.disconnect(); };
  }, [animeId, malId, episode, known]);
  return { ref, text: (known && plain(known).trim()) || found };
}

function Card({ ep, p }: { ep: Episode; p: Props }) {
  const { ref, text } = useSynopsis(p.malId, ep.number, ep.synopsis, p.animeId);
  const done = p.completed.includes(ep.number), now = p.current === ep.number;
  const kind = p.kinds?.[ep.number] || (ep.filler ? "FILLER" : ep.recap ? "RECAP" : "");
  return <article className={now ? "selected" : ""}>
    <button className="dx-ep" onClick={() => p.onPlay(ep.number)}>
      <span className="dx-thumb"><img src={ep.thumbnail || p.banner} alt="" loading="lazy" /><b>Episode {ep.number}</b>{ep.available?.dub && <i>DUB</i>}{ep.runtimeSeconds ? <time>{Math.floor(ep.runtimeSeconds / 60)}:{String(ep.runtimeSeconds % 60).padStart(2, "0")}</time> : null}{now && p.playing && <u>▷ Now playing</u>}</span>
      <span className="dx-ep-copy" ref={ref}><strong>{ep.title || `Episode ${ep.number}`}</strong>{text && <span title={text}>{text}</span>}<small>{ep.aired ? day(ep.aired) : ""}{kind && <em>{kind}</em>}</small></span>
    </button>
    <button className={`dx-done ${done ? "on" : ""}`} title={done ? "Mark as unwatched" : "Mark as watched"} onClick={() => p.onComplete(ep.number)}>✓</button>
  </article>;
}

export function Episodes(p: Props) {
  const [find, setFind] = useState("");
  const [dubOnly, setDubOnly] = useState(false);
  const [newest, setNewest] = useState(false);
  const [grid, setGrid] = useState(() => localStorage.getItem("ani-pm-episode-grid") !== "false");
  const [limit, setLimit] = useState(40);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { localStorage.setItem("ani-pm-episode-grid", String(grid)); }, [grid]);
  const q = find.trim().toLowerCase();
  const shown = p.episodes.filter(ep => (!dubOnly || ep.available?.dub) && (!q || String(ep.number) === q || ep.title?.toLowerCase().includes(q)));
  if (newest) shown.reverse();
  const at = shown.findIndex(ep => ep.number === p.current);
  const visible = p.playing ? Math.max(limit, at + 20) : limit;
  useEffect(() => {
    const list = scroller.current, row = list?.querySelector<HTMLElement>("article.selected");
    if (p.playing && list && row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 3;
  }, [p.current, p.playing, p.episodes.length]);
  return <>
    <div className="dx-tools">
      <input aria-label="Search episodes" placeholder="Search episodes" value={find} onChange={e => setFind(e.target.value)} />
      {p.counts?.sub ? <button aria-pressed={!dubOnly} onClick={() => setDubOnly(false)}>Sub <em>{p.counts.sub}</em></button> : null}
      {p.counts?.dub ? <button aria-pressed={dubOnly} onClick={() => setDubOnly(true)}>Dub <em>{p.counts.dub}</em></button> : null}
      <button title="Sort order" onClick={() => setNewest(v => !v)}>⇅ {newest ? "Newest" : "Oldest"}</button>
      {!p.playing && <button aria-pressed={grid} onClick={() => setGrid(v => !v)}>{grid ? "Grid" : "List"}</button>}
      <button aria-pressed={p.blur} title="Blur spoilers" onClick={() => p.setBlur(!p.blur)}>{p.blur ? "Spoilers hidden" : "Hide spoilers"}</button>
    </div>
    <div ref={scroller} className={`dx-episodes ${grid && !p.playing ? "grid" : ""} ${p.blur ? "blur-spoilers" : ""}`}>
      {shown.slice(0, visible).map(ep => <Card key={ep.number} ep={ep} p={p} />)}
      {shown.length > visible && <button className="dx-show" onClick={() => setLimit(visible + 80)}>Show more ({shown.length - visible} left)</button>}
      {!shown.length && <p className="empty">{p.loading ? "Loading episodes…" : "No matching episodes."}</p>}
    </div>
  </>;
}
