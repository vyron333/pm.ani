import { resilientFetch } from "./resilient";
import { getAniListCatalogue, getAiredRecently } from "./anilist";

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
  studioLinks?: { id: number; name: string }[];
  adult?: boolean;
  synopsis?: string | null;
  poster?: string | null;
  banner?: string | null;
  trailer?: string | null;
  url?: string;
  embed?: string;
  views?: number;
  relation?: string;
  related?: Anime[];
  recommendations?: Anime[];
  cast?: { name: string; image?: string; role: string; voice?: string }[];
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
  const response = await resilientFetch(`${API}${path}`, {
    headers: { Accept: "application/json" },
  });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    const body = contentType.includes("json") ? await response.json().catch(() => null) : null;
    throw new Error(body?.error?.message || `Catalog service error: ${response.status}`);
  }
  if (!contentType.includes("json")) {
    throw new Error("The catalog returned a non-JSON response. The request may have been blocked.");
  }
  const result = (await response.json()) as ApiEnvelope<T>;
  if (result.error) throw new Error(result.error.message || "Catalog request failed.");
  return result;
}

// AniList stands in whenever the catalog is down or empty.
async function withFallback<T>(path: string, fallback: () => Promise<T[]>): Promise<T[]> {
  try {
    const { data } = await request<T[]>(path);
    if (Array.isArray(data) && data.length) return data;
  } catch (error) { console.warn("Catalog unavailable, using AniList", error); }
  return fallback();
}
export const getTrending = () => withFallback<Anime>("/top?range=week&limit=18&adult=0", async () => (await getAniListCatalogue(1, "", { sort: "TRENDING" })).items.slice(0, 18));
export const getLatest = () => withFallback<RecentEpisode>("/recent?limit=32&adult=0", getAiredRecently);
export async function getSeries(id: number): Promise<SeriesDetails> {
  const result = await request<SeriesDetails>(`/series/${id}?adult=0`);
  if (!result.data) throw new Error("No series details were returned for this title.");
  return result.data;
}
