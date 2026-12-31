import type { Anime } from "./anipm";

const ENDPOINT = "https://graphql.anilist.co";
const CATALOGUE_QUERY = `
query ($page: Int!, $search: String) {
  Page(page: $page, perPage: 30) {
    pageInfo { currentPage hasNextPage total }
    media(type: ANIME, search: $search, sort: [POPULARITY_DESC, SCORE_DESC], isAdult: false) {
      id
      idMal
      title { romaji english native }
      format
      status
      seasonYear
      averageScore
      episodes
      duration
      genres
      tags { name rank isMediaSpoiler }
      studios(isMain: true) { nodes { name } }
      description(asHtml: false)
      coverImage { extraLarge large }
      bannerImage
      siteUrl
    }
  }
}`;

const DETAIL_QUERY = `
query ($id: Int!) {
  Media(id: $id, type: ANIME) {
    id idMal
    title { romaji english native }
    format status seasonYear averageScore episodes duration genres
    tags { name rank isMediaSpoiler }
    streamingEpisodes { title thumbnail url }
    studios(isMain: true) { nodes { name } }
    description(asHtml: false)
    coverImage { extraLarge large }
    bannerImage siteUrl
  }
}`;

type AniListMedia = {
  id: number; idMal?: number | null;
  title?: { romaji?: string; english?: string; native?: string };
  format?: string | null; status?: string | null; seasonYear?: number | null;
  averageScore?: number | null; episodes?: number | null; duration?: number | null;
  genres?: string[];
  tags?: { name: string; rank: number; isMediaSpoiler?: boolean }[];
  streamingEpisodes?: { title: string; thumbnail?: string; url?: string }[];
  studios?: { nodes?: { name: string }[] };
  description?: string | null; coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string | null; siteUrl?: string;
};

function mapMedia(m: AniListMedia): Anime {
  return {
    anilistId: m.id,
    malId: m.idMal,
    title: m.title?.english || m.title?.romaji || m.title?.native || `Anime ${m.id}`,
    nativeTitle: m.title?.native,
    format: m.format,
    status: m.status,
    year: m.seasonYear,
    score: m.averageScore == null ? null : m.averageScore / 10,
    durationMinutes: m.duration,
    episodes: m.episodes ? { total: m.episodes, sub: 0, dub: 0 } : undefined,
    genres: m.genres || [],
    tags: (m.tags || []).filter(t => !t.isMediaSpoiler).map(t => ({ name: t.name, rank: t.rank })),
    streamingEpisodes: m.streamingEpisodes || [],
    studios: m.studios?.nodes?.map(s => s.name) || [],
    synopsis: m.description || "",
    poster: m.coverImage?.extraLarge || m.coverImage?.large || null,
    banner: m.bannerImage || null,
    url: m.siteUrl,
    adult: false,
  };
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.errors?.length) {
    throw new Error(payload?.errors?.[0]?.message || `AniList request failed (${response.status})`);
  }
  return payload.data as T;
}

export type AniListPage = { items: Anime[]; page: number; hasMore: boolean; total: number };
export async function getAniListCatalogue(page = 1, search = ""): Promise<AniListPage> {
  const data = await graphql<{ Page: { pageInfo: { currentPage: number; hasNextPage: boolean; total: number }; media: AniListMedia[] } }>(CATALOGUE_QUERY, { page, search: search.trim() || undefined });
  return {
    items: (data.Page.media || []).map(mapMedia),
    page: data.Page.pageInfo.currentPage,
    hasMore: data.Page.pageInfo.hasNextPage,
    total: data.Page.pageInfo.total,
  };
}

export async function getAniListAnime(id: number): Promise<Anime> {
  const data = await graphql<{ Media: AniListMedia }>(DETAIL_QUERY, { id });
  if (!data.Media) throw new Error("AniList could not find this anime.");
  return mapMedia(data.Media);
}


export type UpcomingAiring = {
  airingAt: number;
  timeUntilAiring: number;
  episode: number;
  anime: Anime;
};

const AIRING_QUERY = `
query ($page: Int!, $from: Int!, $to: Int!) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
      airingAt
      timeUntilAiring
      episode
      media {
        id idMal
        title { romaji english native }
        format status seasonYear averageScore episodes duration genres
        studios(isMain: true) { nodes { name } }
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage siteUrl
      }
    }
  }
}`;

export async function getUpcomingAiring(days = 7): Promise<UpcomingAiring[]> {
  const now = Math.floor(Date.now() / 1000);
  const data = await graphql<{ Page: { airingSchedules: { airingAt: number; timeUntilAiring: number; episode: number; media: AniListMedia }[] } }>(
    AIRING_QUERY,
    { page: 1, from: now, to: now + days * 86400 },
  );
  return (data.Page.airingSchedules || []).map(item => ({
    airingAt: item.airingAt,
    timeUntilAiring: item.timeUntilAiring,
    episode: item.episode,
    anime: mapMedia(item.media),
  }));
}
