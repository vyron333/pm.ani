import { useEffect, useState } from "react";
import { getSeries, type Anime, type SeriesDetails } from "./services/anipm";
import { getAniListAnime } from "./services/anilist";
import { getEpisodeMeta } from "./services/meta";

/** Episode titles and art from AniList's streaming list, keyed by episode number. */
export function streamingSamples(info: Anime) {
  return new Map((info.streamingEpisodes || []).flatMap(item => {
    const match = item.title.match(/^\s*(?:episode|ep\.?)\s*(\d+)\s*[-:：]?\s*(.*)$/i);
    return match ? [[Number(match[1]), { title: match[2], thumbnail: item.thumbnail }] as const] : [];
  }));
}

/** One request per series per session; failures are forgotten so they can be retried. */
function once<T>(load: (id: number) => Promise<T>) {
  const cache = new Map<number, Promise<T | null>>();
  return (id: number) => {
    let hit = cache.get(id);
    if (!hit) {
      hit = load(id).catch(() => { cache.delete(id); return null; });
      cache.set(id, hit);
    }
    return hit;
  };
}
const series = once<SeriesDetails>(getSeries);
const info = once<Anime>(getAniListAnime);

type Art = { thumb?: string | null; banner?: string | null; poster?: string | null; runtimeSeconds?: number | null };

/** Same order as the episode list: ANI.PM, then AniList, then AniZip/Kitsu. Then banner, then poster. */
async function findArt(anime: Anime, episode: number): Promise<Art> {
  const own = await series(anime.anilistId);
  const episodeInfo = own?.episodeList?.find(item => item.number === episode);
  let thumb = episodeInfo?.thumbnail;
  let runtimeSeconds = episodeInfo?.runtimeSeconds || (anime.durationMinutes ? anime.durationMinutes * 60 : null);
  let list: Anime | null = null;
  if (!thumb || !runtimeSeconds) {
    list = await info(anime.anilistId);
    if (list) {
      if (!thumb) thumb = streamingSamples(list).get(episode)?.thumbnail;
      runtimeSeconds ||= list.durationMinutes ? list.durationMinutes * 60 : null;
    }
  }
  if (!thumb) thumb = (await getEpisodeMeta(anime.anilistId, [episode], anime.malId).catch(() => null))?.get(episode)?.thumbnail;
  return { thumb, banner: list?.banner || own?.banner || anime.banner, poster: list?.poster || own?.poster || anime.poster, runtimeSeconds };
}

type Props = { anime: Anime; episode: number; currentTime?: number; durationSeconds?: number; blur: boolean; onPlay: () => void; onRemove: () => void };

export function ContinueCard({ anime, episode, currentTime, durationSeconds, blur, onPlay, onRemove }: Props) {
  const key = `${anime.anilistId}:${episode}`;
  const [found, setFound] = useState<{ key: string; art: Art } | null>(null);
  useEffect(() => {
    let alive = true;
    void findArt(anime, episode).then(art => { if (alive) setFound({ key, art }); });
    return () => { alive = false; };
  }, [key]);
  // While a new episode's art loads, never keep showing the previous episode's picture.
  const art = found?.key === key ? found.art : null;
  const image = art ? art.thumb || art.banner || art.poster : anime.banner || anime.poster;
  const reportedDuration = durationSeconds || art?.runtimeSeconds || (anime.durationMinutes ? anime.durationMinutes * 60 : 0);
  const duration = Number.isFinite(reportedDuration) && reportedDuration > 0 ? reportedDuration : 0;
  const position = Number.isFinite(currentTime) ? Math.max(0, currentTime || 0) : 0;
  const minutesLeft = duration ? Math.max(0, Math.ceil((duration - position) / 60)) : null;

  return <div className="cw-item">
    <button onClick={onPlay}>
      <span className={blur && art?.thumb ? "cw-spoiler" : ""}>{image && <img key={image} loading="lazy" src={image} alt="" />}<b>▶</b></span>
      <strong>{anime.title}</strong><small>Episode {episode}{minutesLeft == null ? " - time left unavailable" : ` - ${minutesLeft} ${minutesLeft === 1 ? "minute" : "minutes"} left`}</small>
    </button>
    <button className="cw-remove" aria-label={`Remove ${anime.title} from continue watching`} title="Remove" onClick={onRemove}>✕</button>
  </div>;
}
