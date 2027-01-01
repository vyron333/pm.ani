import { resilientFetch } from "./resilient";
type KitsuMappingResponse = {
  data?: Array<{
    id: string;
    relationships?: { item?: { data?: { id?: string; type?: string } } };
  }>;
};

type KitsuEpisodeResource = {
  id: string;
  attributes?: {
    canonicalTitle?: string | null;
    titles?: Record<string, string>;
    synopsis?: string | null;
    description?: string | null;
    number?: number | null;
    relativeNumber?: number | null;
    airdate?: string | null;
    length?: number | null;
    thumbnail?: { original?: string } | string | null;
  };
};

type KitsuEpisodesResponse = { data?: KitsuEpisodeResource[]; links?: { next?: string | null } };

export type KitsuEpisodeMetadata = {
  number: number;
  title?: string | null;
  synopsis?: string | null;
  thumbnail?: string | null;
  aired?: string | null;
  runtimeMinutes?: number | null;
};

const KITSU_API = "https://kitsu.io/api/edge";

async function kitsuGet<T>(url: string): Promise<T> {
  const response = await resilientFetch(url, {
    headers: { Accept: "application/vnd.api+json" },
  });
  if (!response.ok) throw new Error(`Kitsu request failed (${response.status})`);
  return response.json() as Promise<T>;
}

/**
 * Kitsu has episode titles, descriptions, dates and thumbnails.
 * Resolve its anime record through Kitsu's official AniList mapping first;
 * if there is no exact mapping, return an empty list rather than fuzzy-match
 * the wrong series.
 */
const episodeCache = new Map<number, Promise<KitsuEpisodeMetadata[]>>();

async function findKitsuId(anilistId: number, malId?: number | null): Promise<string | undefined> {
  for (const [site, id] of [["anilist/anime", anilistId], ["myanimelist/anime", malId]] as const) {
    if (!id) continue;
    const url = new URL(`${KITSU_API}/mappings`);
    url.searchParams.set("filter[externalSite]", site);
    url.searchParams.set("filter[externalId]", String(id));
    url.searchParams.set("include", "item");
    const mapping = await kitsuGet<KitsuMappingResponse>(url.toString());
    const found = mapping.data?.find(item => item.relationships?.item?.data?.type === "anime")?.relationships?.item?.data?.id;
    if (found) return found;
  }
  return undefined;
}

export async function getKitsuEpisodes(anilistId: number, malId?: number | null): Promise<KitsuEpisodeMetadata[]> {
  if (!Number.isFinite(anilistId) || anilistId <= 0) return [];
  if (episodeCache.has(anilistId)) return episodeCache.get(anilistId)!;
  const pending = fetchKitsuEpisodes(anilistId, malId);
  episodeCache.set(anilistId, pending);
  pending.then(list => { if (!list.length) episodeCache.delete(anilistId); }, () => episodeCache.delete(anilistId));
  return pending;
}

async function fetchKitsuEpisodes(anilistId: number, malId?: number | null): Promise<KitsuEpisodeMetadata[]> {
  const animeId = await findKitsuId(anilistId, malId);
  if (!animeId) return [];

  let nextUrl: string | null = `${KITSU_API}/anime/${encodeURIComponent(animeId)}/episodes?page%5Blimit%5D=20&page%5Boffset%5D=0`;
  const resources: KitsuEpisodeResource[] = [];
  let pageCount = 0;
  while (nextUrl && pageCount < 12) {
    const page: KitsuEpisodesResponse =
  await kitsuGet<KitsuEpisodesResponse>(nextUrl);
    resources.push(...(page.data || []));
    nextUrl = page.links?.next || null;
    pageCount += 1;
  }

  return resources.flatMap(resource => {
    const attrs = resource.attributes || {};
    const number = attrs.number ?? attrs.relativeNumber;
    if (typeof number !== "number" || number <= 0) return [];
    const thumbnail = typeof attrs.thumbnail === "string"
      ? attrs.thumbnail
      : attrs.thumbnail?.original;
    return [{
      number,
      title: attrs.canonicalTitle || attrs.titles?.en_us || attrs.titles?.en_jp || null,
      synopsis: attrs.synopsis || attrs.description || null,
      thumbnail: thumbnail || null,
      aired: attrs.airdate || null,
      runtimeMinutes: typeof attrs.length === "number" ? attrs.length : null,
    }];
  });
}


export type KitsuAnimeMetadata = {
  synopsis?: string | null;
  banner?: string | null;
  poster?: string | null;
};

const animeMetadataCache = new Map<number, Promise<KitsuAnimeMetadata | null>>();

/** Resolve Kitsu metadata through its exact AniList mapping; never fuzzy-match titles. */
export async function getKitsuAnimeMetadata(anilistId: number, malId?: number | null): Promise<KitsuAnimeMetadata | null> {
  if (!Number.isFinite(anilistId) || anilistId <= 0) return null;
  if (animeMetadataCache.has(anilistId)) return animeMetadataCache.get(anilistId)!;
  const pending = (async () => {
    try {
      const animeId = await findKitsuId(anilistId, malId);
      if (!animeId) return null;
      const anime = await kitsuGet<{ data?: { attributes?: { synopsis?: string | null; coverImage?: { original?: string } | null; posterImage?: { original?: string } | null } } }>(`${KITSU_API}/anime/${encodeURIComponent(animeId)}`);
      const attrs = anime.data?.attributes;
      return attrs ? {
        synopsis: attrs.synopsis || null,
        banner: attrs.coverImage?.original || null,
        poster: attrs.posterImage?.original || null,
      } : null;
    } catch {
      return null;
    }
  })();
  animeMetadataCache.set(anilistId, pending);
  return pending;
}
