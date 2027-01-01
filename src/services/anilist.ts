import { resilientFetch } from "./resilient";
import type { Anime } from "./anipm";

const ENDPOINT = "https://graphql.anilist.co";
const CATALOGUE_QUERY = `
query (
  $page: Int!, $search: String, $genres: [String], $tags: [String], $season: MediaSeason,
  $seasonYear: Int, $yearGreater: FuzzyDateInt, $yearLesser: FuzzyDateInt,
  $formats: [MediaFormat], $status: MediaStatus, $scoreGreater: Int,
  $popularityGreater: Int, $sort: [MediaSort]
) {
  Page(page: $page, perPage: 30) {
    pageInfo { currentPage hasNextPage total }
    media(
      type: ANIME, search: $search, isAdult: false, genre_in: $genres, tag_in: $tags,
      season: $season, seasonYear: $seasonYear,
      startDate_greater: $yearGreater, startDate_lesser: $yearLesser,
      format_in: $formats, status: $status,
      averageScore_greater: $scoreGreater, popularity_greater: $popularityGreater,
      sort: $sort
    ) {
      id idMal title { romaji english native } format status seasonYear averageScore
      episodes duration genres tags { name rank isMediaSpoiler }
      studios(isMain: true) { nodes { id name } }
      description(asHtml: false) coverImage { extraLarge large } bannerImage trailer { id site } siteUrl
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
    studios(isMain: true) { nodes { id name } }
    description(asHtml: false)
    coverImage { extraLarge large }
    bannerImage siteUrl trailer { id site } season
    relations { edges { relationType node { id idMal type title { romaji english native } format status seasonYear averageScore episodes coverImage { extraLarge large } } } }
    recommendations(perPage: 12, sort: RATING_DESC) { nodes { mediaRecommendation { id idMal type title { romaji english native } format status seasonYear averageScore episodes coverImage { extraLarge large } isAdult } } }
    characters(perPage: 12, sort: [ROLE, RELEVANCE]) { edges { role node { name { full } image { medium } } voiceActors(language: JAPANESE) { name { full } } } }
  }
}`;

type AniListMedia = {
  season?: string | null;
  id: number; idMal?: number | null;
  title?: { romaji?: string; english?: string; native?: string };
  format?: string | null; status?: string | null; seasonYear?: number | null;
  averageScore?: number | null; episodes?: number | null; duration?: number | null;
  genres?: string[];
  tags?: { name: string; rank: number; isMediaSpoiler?: boolean }[];
  streamingEpisodes?: { title: string; thumbnail?: string; url?: string }[];
  studios?: { nodes?: { id: number; name: string }[] };
  description?: string | null; coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string | null; relations?: { edges?: { relationType: string; node: AniListMedia & { type?: string } }[] }; recommendations?: { nodes?: { mediaRecommendation?: AniListMedia & { isAdult?: boolean } | null }[] }; characters?: { edges?: { role: string; node: { name: { full: string }; image?: { medium?: string } }; voiceActors?: { name: { full: string } }[] }[] }; trailer?: { id?: string | null; site?: string | null } | null; siteUrl?: string;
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
    season: m.season,
    score: m.averageScore == null ? null : m.averageScore / 10,
    durationMinutes: m.duration,
    episodes: m.episodes ? { total: m.episodes, sub: 0, dub: 0 } : undefined,
    genres: m.genres || [],
    tags: (m.tags || []).filter(t => !t.isMediaSpoiler).map(t => ({ name: t.name, rank: t.rank })),
    streamingEpisodes: m.streamingEpisodes || [],
    studios: m.studios?.nodes?.map(s => s.name) || [],
    studioLinks: m.studios?.nodes || [],
    synopsis: m.description || "",
    poster: m.coverImage?.extraLarge || m.coverImage?.large || null,
    banner: m.bannerImage || null,
    trailer: m.trailer?.site === "youtube" && m.trailer.id ? `https://www.youtube-nocookie.com/embed/${m.trailer.id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${m.trailer.id}&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&fs=0` : null,
    url: m.siteUrl,
    related: m.relations?.edges?.filter(e => e.node.type === "ANIME").map(e => ({ ...mapMedia(e.node), relation: e.relationType.replace(/_/g, " ") })),
    recommendations: m.recommendations?.nodes?.flatMap(n => n.mediaRecommendation && !n.mediaRecommendation.isAdult ? [mapMedia(n.mediaRecommendation)] : []),
    cast: m.characters?.edges?.map(e => ({ name: e.node.name.full, image: e.node.image?.medium, role: e.role, voice: e.voiceActors?.[0]?.name.full })),
    adult: false,
  };
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const send = () => resilientFetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const response = await send();
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.errors?.length) {
    throw new Error(payload?.errors?.[0]?.message || `AniList request failed (${response.status})`);
  }
  return payload.data as T;
}

export type AniListPage = { items: Anime[]; page: number; hasMore: boolean; total: number };
export type CatalogueFilters = {
  tag?: string;
  genre?: string; season?: string; year?: string; format?: string; status?: string;
  minimumScore?: number; minimumPopularity?: number; sort?: string;
};
export async function getAniListCatalogue(page = 1, search = "", filters: CatalogueFilters = {}): Promise<AniListPage> {
  const year = filters.year ? Number(filters.year) : undefined;
  const season = filters.season || undefined;
  const sortMap: Record<string, string[]> = {
    POPULARITY: ["POPULARITY_DESC", "SCORE_DESC"], SCORE: ["SCORE_DESC", "POPULARITY_DESC"],
    TRENDING: ["TRENDING_DESC", "POPULARITY_DESC"], NEWEST: ["START_DATE_DESC", "POPULARITY_DESC"],
    TITLE: ["TITLE_ROMAJI"],
  };
  const variables = {
    page, search: search.trim() || undefined,
    genres: filters.genre ? [filters.genre] : undefined,
    tags: filters.tag ? [filters.tag] : undefined,
    season,
    seasonYear: season && year ? year : undefined,
    yearGreater: year && !season ? year * 10000 : undefined,
    yearLesser: year && !season ? year * 10000 + 9999 : undefined,
    formats: filters.format ? [filters.format] : undefined,
    status: filters.status || undefined,
    scoreGreater: filters.minimumScore ? filters.minimumScore * 10 : undefined,
    popularityGreater: filters.minimumPopularity || undefined,
    sort: sortMap[filters.sort || "POPULARITY"] || sortMap.POPULARITY,
  };
  const data = await graphql<{ Page: { pageInfo: { currentPage: number; hasNextPage: boolean; total: number }; media: AniListMedia[] } }>(CATALOGUE_QUERY, variables);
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
        studios(isMain: true) { nodes { id name } }
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage siteUrl isAdult
      }
    }
  }
}`;

type AiringRow = { airingAt: number; timeUntilAiring: number; episode: number; media: AniListMedia & { isAdult?: boolean } };

/** Every episode airing in [from, to), following AniList's 50-per-page paging. */
export async function getAiring(from: number, to: number): Promise<UpcomingAiring[]> {
  const rows: AiringRow[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await graphql<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: AiringRow[] } }>(AIRING_QUERY, { page, from: from - 1, to });
    rows.push(...(data.Page.airingSchedules || []));
    if (!data.Page.pageInfo.hasNextPage) break;
  }
  return rows.filter(row => row.media && !row.media.isAdult).map(item => ({
    airingAt: item.airingAt, timeUntilAiring: item.timeUntilAiring, episode: item.episode, anime: mapMedia(item.media),
  }));
}

export async function getAiredRecently() {
  const now = Math.floor(Date.now() / 1000);
  const data = await graphql<{ Page: { airingSchedules: { airingAt: number; episode: number; media: AniListMedia }[] } }>(
    AIRING_QUERY.replace("sort: TIME", "sort: TIME_DESC"), { page: 1, from: now - 3 * 86400, to: now });
  return data.Page.airingSchedules.filter(item => !(item.media as { isAdult?: boolean }).isAdult).slice(0, 24).map(item => {
    const m = mapMedia(item.media);
    return { anilistId: m.anilistId, title: m.title, poster: m.poster, thumbnail: m.banner, episode: item.episode, sub: false, dub: false, addedAt: new Date(item.airingAt * 1000).toISOString(), runtimeSeconds: m.durationMinutes ? m.durationMinutes * 60 : null };
  });
}
