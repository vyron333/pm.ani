const API = "https://ani.pm/api/partner/v1";

export interface EpisodeCounts {
  total: number;
  sub: number;
  dub: number;
}
export interface Anime {
  anilistId: number;
  malId?: number | null;
  title: string;
  nativeTitle?: string | null;
  format?: string | null;
  status?: string | null;
  year?: number | null;
  season?: string | null;
  score?: number | null;
  rating?: string | null;
  durationMinutes?: number | null;
  episodes?: EpisodeCounts;
  genres?: string[];
  studios?: string[];
  adult?: boolean;
  synopsis?: string | null;
  poster?: string | null;
  banner?: string | null;
  url?: string;
  embed?: string;
  views?: number;
  tags?: { name: string; rank: number; spoiler?: boolean }[];
  streamingEpisodes?: { title: string; thumbnail?: string; url?: string }[];
  userList?: { status: string; progress: number; score: number; source: "AniList" | "MAL" | "Local"; updatedAt?: number };
  userLists?: Partial<Record<"AniList" | "MAL", { status: string; progress: number; score: number; source: "AniList" | "MAL" | "Local"; updatedAt?: number }>>;
}
export interface RecentEpisode {
  anilistId: number;
  title: string;
  poster?: string | null;
  thumbnail?: string | null;
  synopsis?: string | null;
  episode: number;
  episodeTitle?: string | null;
  sub: boolean;
  dub: boolean;
  addedAt?: string;
  runtimeSeconds?: number | null;
  adult?: boolean;
  embed?: string;
}
export interface SeriesEpisode {
  number: number;
  title?: string | null;
  runtimeSeconds?: number | null;
  available?: { sub?: boolean; dub?: boolean };
  embed?: { sub?: string; dub?: string };
  thumbnail?: string | null;
  synopsis?: string | null;
  aired?: string | null;
  filler?: boolean;
  recap?: boolean;
}
export interface SeriesDetails extends Anime {
  episodeList?: SeriesEpisode[];
}
interface ApiEnvelope<T> {
  data?: T;
  page?: number;
  limit?: number;
  total?: number;
  hasMore?: boolean;
  range?: string;
  error?: { message?: string };
}

async function request<T>(path: string): Promise<ApiEnvelope<T>> {
  const response = await fetch(`${API}${path}`, {
    headers: { Accept: "application/json" },
  });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    const body = contentType.includes("json") ? await response.json().catch(() => null) : null;
    throw new Error(body?.error?.message || `ANI.PM API error: ${response.status}`);
  }
  if (!contentType.includes("json")) {
    throw new Error("ANI.PM returned a non-JSON response. The request may have been blocked.");
  }
  const result = (await response.json()) as ApiEnvelope<T>;
  if (result.error) throw new Error(result.error.message || "ANI.PM API request failed.");
  return result;
}

export async function getTrending(): Promise<Anime[]> {
  const result = await request<Anime[]>("/top?range=week&limit=18&adult=0");
  return Array.isArray(result.data) ? result.data : [];
}
export async function getLatest(): Promise<RecentEpisode[]> {
  const result = await request<RecentEpisode[]>("/recent?limit=12&adult=0");
  return Array.isArray(result.data) ? result.data : [];
}
export interface AnimePage {
  items: Anime[];
  page: number;
  hasMore: boolean;
  total: number;
}

// The titles endpoint requires a search query (2–120 characters). Browse uses
// the supported search endpoint rather than issuing an invalid empty query.
export async function getAnimePage(page = 1, query = ""): Promise<AnimePage> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) throw new Error("Search must contain at least 2 characters.");
  const params = new URLSearchParams({ page: String(page), limit: "30", adult: "0" });
  params.set("q", normalizedQuery);
  const result = await request<Anime[]>(`/titles?${params.toString()}`);
  return {
    items: Array.isArray(result.data) ? result.data : [],
    page: typeof result.page === "number" ? result.page : page,
    hasMore: typeof result.hasMore === "boolean" ? result.hasMore : (Array.isArray(result.data) && result.data.length === 30),
    total: typeof result.total === "number" ? result.total : 0,
  };
}

export async function searchAnime(query: string): Promise<Anime[]> {
  if (query.trim().length < 2) return [];
  const result = await getAnimePage(1, query);
  return result.items;
}
export async function getSeries(id: number): Promise<SeriesDetails> {
  const result = await request<SeriesDetails>(`/series/${id}?adult=0`);
  if (!result.data) throw new Error("No series details were returned for this title.");
  return result.data;
}
