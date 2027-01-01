/** Episode art/text and title logos. AniZip first, then Kitsu, then MAL (Jikan). Every source may fail safely. */
import { useEffect, useState } from "react";
import { getKitsuEpisodes } from "./kitsu";

export type EpMeta = { title?: string; synopsis?: string; thumbnail?: string; aired?: string };
type Zip = { episodes?: Record<string, any>; images?: { coverType: string; url: string }[] };

// At most 4 lookups at once, so long schedules never stall the UI.
let active = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= 4) await new Promise<void>(done => waiting.push(done));
  else active++;
  try { return await task(); }
  finally { const next = waiting.shift(); if (next) next(); else active--; }
}
const json = async (url: string) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
};
/** Memoise per id, but forget empty or failed results so they are retried later. */
function memo<T>(load: (id: number) => Promise<T | null>) {
  const cache = new Map<number, Promise<T | null>>();
  return (id: number) => {
    let hit = cache.get(id);
    if (!hit) {
      hit = load(id).catch(() => null).then(value => { if (value == null) cache.delete(id); return value; });
      cache.set(id, hit);
    }
    return hit;
  };
}
const zip = memo<Zip>(id => limited(() => json(`https://api.ani.zip/mappings?anilist_id=${id}`)));
const kitsu = memo(async id => { const malId = (await zip(id) as any)?.mappings?.mal_id; return limited(() => getKitsuEpisodes(id, malId)); });
const jikan = memo(malId => limited(async () => (await json(`https://api.jikan.moe/v4/anime/${malId}/episodes`)).data as any[]));

export async function getTitleLogo(id: number) {
  return (await zip(id))?.images?.find(image => image.coverType?.toLowerCase() === "clearlogo")?.url || null;
}

function plainText(html?: string | null) {
  if (!html) return undefined;
  const text = new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/p>/gi, "\n"), "text/html").body.textContent || "";
  return text.replace(/\[Written by MAL Rewrite\]/gi, "").replace(/\n{3,}/g, "\n\n").trim() || undefined;
}

export async function getEpisodeMeta(id: number, numbers: number[], malId?: number | null, early?: (found: Map<number, EpMeta>) => void) {
  const found = new Map<number, EpMeta>();
  const fill = (n: number, extra: EpMeta) => {
    const entry: any = found.get(n) || {};
    for (const [key, value] of Object.entries(extra)) if (value && !entry[key]) entry[key] = value;
    found.set(n, entry);
  };
  const data = await zip(id);
  for (const n of numbers) {
    const e = data?.episodes?.[String(n)];
    if (e) fill(n, { title: e.title?.en || e.title?.["x-jat"], synopsis: plainText(e.overview || e.summary), thumbnail: e.image, aired: e.airDate || e.airdate });
  }
  if (found.size) early?.(new Map([...found].map(([n, value]) => [n, { ...value }])));
  if (numbers.some(n => !found.get(n)?.synopsis || !found.get(n)?.thumbnail))
    for (const e of (await kitsu(id)) || []) fill(e.number, { title: e.title || undefined, synopsis: e.synopsis || undefined, thumbnail: e.thumbnail || undefined, aired: e.aired || undefined });
  if (malId && numbers.some(n => !found.get(n)?.title))
    for (const e of (await jikan(malId)) || []) fill(e.mal_id, { title: e.title, aired: e.aired });
  return found;
}

export function useEpisode(id: number, episode: number, malId?: number | null) {
  const [meta, setMeta] = useState<EpMeta>({});
  useEffect(() => {
    let alive = true;
    setMeta({});
    getEpisodeMeta(id, [episode], malId).then(all => { if (alive) setMeta(all.get(episode) || {}); }).catch(() => {});
    return () => { alive = false; };
  }, [id, episode, malId]);
  return meta;
}

// MyAnimeList only gives episode synopses one at a time and allows about 3 requests a second.
let turn: Promise<unknown> = Promise.resolve();
export function getEpisodeSynopsis(malId: number, episode: number, wanted: () => boolean = () => true): Promise<string> {
  const key = `pm-ani-synopsis:${malId}:${episode}`;
  const saved = localStorage.getItem(key);
  if (saved) return Promise.resolve(saved);
  const job = turn.then(async () => {
    if (!wanted()) return "";
    await new Promise(done => setTimeout(done, 450));
    const text: string = (await json(`https://api.jikan.moe/v4/anime/${malId}/episodes/${episode}`).catch(() => null))?.data?.synopsis || "";
    if (text) try { localStorage.setItem(key, text); } catch { /* optional cache */ }
    return text;
  });
  turn = job.catch(() => {});
  return job;
}
