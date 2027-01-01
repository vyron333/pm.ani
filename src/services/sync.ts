import { DEFAULT_MAL_CLIENT_SECRET } from "../config";
import { fetch as nativeFetch } from "@tauri-apps/plugin-http";
import type { Anime } from "./anipm";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const ANILIST_VIEWER_QUERY = `query { Viewer { id name avatar { large } } }`;
const ANILIST_LIST_QUERY = `
query ($userId: Int!) {
  MediaListCollection(userId: $userId, type: ANIME) {
    lists {
      name
      isCustomList
      status
      entries {
        status
        progress
        score
        updatedAt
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
  }
}`;
const ANILIST_MEDIA_BY_MAL_QUERY = `
query ($ids: [Int]) {
  Page(perPage: 50) {
    media(type: ANIME, idMal_in: $ids) {
      id idMal
      title { romaji english native }
      format status seasonYear averageScore episodes duration genres
      studios(isMain: true) { nodes { name } }
      description(asHtml: false)
      coverImage { extraLarge large }
      bannerImage siteUrl
    }
  }
}`;

type Media = {
  id: number; idMal?: number | null;
  title?: { romaji?: string; english?: string; native?: string };
  format?: string | null; status?: string | null; seasonYear?: number | null;
  averageScore?: number | null; episodes?: number | null; duration?: number | null;
  genres?: string[]; studios?: { nodes?: { name: string }[] };
  description?: string | null; coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string | null; siteUrl?: string;
};

export type ImportedAnime = Anime & {
  userList?: { status: string; progress: number; score: number; source: "AniList" | "MAL"; updatedAt?: number };
};
export type ConnectedProfile = { id: number | string; name: string; avatar?: string | null };

function mapMedia(media: Media): Anime {
  return {
    anilistId: media.id,
    malId: media.idMal,
    title: media.title?.english || media.title?.romaji || media.title?.native || `Anime ${media.id}`,
    nativeTitle: media.title?.native,
    format: media.format,
    status: media.status,
    year: media.seasonYear,
    score: media.averageScore == null ? null : media.averageScore / 10,
    durationMinutes: media.duration,
    episodes: media.episodes ? { total: media.episodes, sub: 0, dub: 0 } : undefined,
    genres: media.genres || [],
    studios: media.studios?.nodes?.map(studio => studio.name) || [],
    synopsis: media.description || "",
    poster: media.coverImage?.extraLarge || media.coverImage?.large || null,
    banner: media.bannerImage || null,
    url: media.siteUrl,
    adult: false,
  };
}

async function anilistRequest<T>(query: string, variables: Record<string, unknown>, token?: string): Promise<T> {
  const response = await nativeFetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.errors?.length) {
    throw new Error(payload?.errors?.[0]?.message || `AniList request failed (${response.status})`);
  }
  if (!payload?.data) throw new Error("AniList returned an empty response. Please try connecting again.");
  return payload.data as T;
}

export async function getAniListProfile(token: string): Promise<ConnectedProfile> {
  const data = await anilistRequest<{ Viewer: { id: number; name: string; avatar?: { large?: string } } }>(ANILIST_VIEWER_QUERY, {}, token);
  if (!data.Viewer) throw new Error("AniList did not return an account profile.");
  return { id: data.Viewer.id, name: data.Viewer.name, avatar: data.Viewer.avatar?.large };
}

export async function importAniListLibrary(token: string): Promise<{ profile: ConnectedProfile; items: ImportedAnime[] }> {
  const profile = await getAniListProfile(token);
  const data = await anilistRequest<{ MediaListCollection: { lists: { entries: { status: string; progress: number; score: number; updatedAt: number; media: Media }[] }[] } }>(ANILIST_LIST_QUERY, { userId: Number(profile.id) }, token);
  const items: ImportedAnime[] = [];
  for (const list of data.MediaListCollection?.lists || []) {
    for (const entry of list.entries || []) {
      const anime = mapMedia(entry.media);
      if (!anime.anilistId) continue;
      items.push({ ...anime, userList: { status: entry.status, progress: entry.progress || 0, score: entry.score > 10 ? Math.round(entry.score / 10) : (entry.score || 0), source: "AniList", updatedAt: entry.updatedAt } });
    }
  }
  const unique = new Map<number, ImportedAnime>();
  for (const item of items) unique.set(item.anilistId, item);
  return { profile, items: [...unique.values()] };
}

export type MalTokens = { access_token: string; refresh_token?: string; expires_in?: number; obtained_at: number };
type MalEntry = {
  node: { id: number; title: string };
  list_status: { status: string; score: number; num_episodes_watched: number; is_rewatching?: boolean; updated_at?: string };
};

export async function exchangeMalCode(clientId: string, redirectUri: string, code: string, verifier: string): Promise<MalTokens> {
  const body = new URLSearchParams({
    ...malSecret(), client_id: clientId,
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
  });
  const response = await nativeFetch("https://myanimelist.net/v1/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.access_token) throw new Error(payload?.message || payload?.error_description || `MAL token exchange failed (${response.status})`);
  return { access_token: payload.access_token, refresh_token: payload.refresh_token, expires_in: payload.expires_in, obtained_at: Date.now() };
}

async function refreshMalToken(clientId: string, token: MalTokens): Promise<MalTokens> {
  if (!token.refresh_token) return token;
  const expired = token.expires_in && Date.now() > token.obtained_at + (token.expires_in - 90) * 1000;
  if (!expired) return token;
  const body = new URLSearchParams({ ...malSecret(), client_id: clientId, grant_type: "refresh_token", refresh_token: token.refresh_token });
  const response = await nativeFetch("https://myanimelist.net/v1/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.access_token) throw new Error(payload?.message || `MAL token refresh failed (${response.status})`);
  return { access_token: payload.access_token, refresh_token: payload.refresh_token || token.refresh_token, expires_in: payload.expires_in, obtained_at: Date.now() };
}

export async function importMalLibrary(clientId: string, initialToken: MalTokens): Promise<{ profile: ConnectedProfile; items: ImportedAnime[]; tokens: MalTokens; unmatchedCount: number }> {
  const tokens = await refreshMalToken(clientId, initialToken);
  const headers = { Authorization: `Bearer ${tokens.access_token}`, "X-MAL-CLIENT-ID": clientId };
  const firstUrl = "https://api.myanimelist.net/v2/users/@me/animelist?fields=list_status&limit=1000&offset=0";
  const response = await nativeFetch(firstUrl, { headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || `MAL library request failed (${response.status})`);
  const entries: MalEntry[] = Array.isArray(payload?.data) ? payload.data : [];
  let next: string | undefined = payload?.paging?.next;
  while (next) {
    const page = await nativeFetch(next, { headers });
    const pageData = await page.json().catch(() => null);
    if (!page.ok) throw new Error(pageData?.message || `MAL library request failed (${page.status})`);
    entries.push(...(pageData?.data || []));
    next = pageData?.paging?.next;
  }
  const ids = [...new Set(entries.map(entry => Number(entry.node?.id)).filter(Number.isFinite))];
  const mapped: Media[] = [];
  for (let index = 0; index < ids.length; index += 50) {
    const chunk = ids.slice(index, index + 50);
    const data = await anilistRequest<{ Page: { media: Media[] } }>(ANILIST_MEDIA_BY_MAL_QUERY, { ids: chunk });
    mapped.push(...(data.Page?.media || []));
  }
  const mediaByMalId = new Map(mapped.filter(media => media.idMal).map(media => [Number(media.idMal), media]));
  const statusMap: Record<string, string> = { watching: "CURRENT", completed: "COMPLETED", on_hold: "PAUSED", dropped: "DROPPED", plan_to_watch: "PLANNING" };
  const items: ImportedAnime[] = [];
  for (const entry of entries) {
    const media = mediaByMalId.get(Number(entry.node.id));
    if (!media) continue;
    const anime = mapMedia(media);
    items.push({ ...anime, userList: { status: entry.list_status.is_rewatching ? "REPEATING" : statusMap[entry.list_status.status] || entry.list_status.status.toUpperCase(), progress: entry.list_status.num_episodes_watched || 0, score: entry.list_status.score || 0, source: "MAL", updatedAt: entry.list_status.updated_at ? Math.floor(new Date(entry.list_status.updated_at).getTime() / 1000) : undefined } });
  }
  return { profile: { id: "@me", name: "MyAnimeList account" }, items, tokens, unmatchedCount: Math.max(0, entries.length - items.length) };
}

const ANILIST_SAVE_PROGRESS = `
mutation ($mediaId: Int!, $progress: Int!, $status: MediaListStatus) {
  SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status) { id status progress updatedAt }
}`;

export async function updateAniListProgress(token: string, anime: Anime, watchedEpisodes: number): Promise<void> {
  const total = anime.episodes?.total || 0;
  const status = total > 0 && watchedEpisodes >= total ? "COMPLETED" : undefined;
  await anilistRequest(ANILIST_SAVE_PROGRESS, { mediaId: anime.anilistId, progress: Math.max(0, watchedEpisodes), status }, token);
}

export async function updateMalProgress(clientId: string, tokens: MalTokens, anime: Anime, watchedEpisodes: number): Promise<MalTokens> {
  if (!anime.malId) throw new Error(`No MyAnimeList ID is linked for ${anime.title}.`);
  const fresh = await refreshMalToken(clientId, tokens);
  const total = anime.episodes?.total || 0;
  const completed = total > 0 && watchedEpisodes >= total;
  const body = new URLSearchParams({ num_watched_episodes: String(Math.max(0, watchedEpisodes)) });
  if (completed) body.set("status", "completed");
  const response = await nativeFetch(`https://api.myanimelist.net/v2/anime/${anime.malId}/my_list_status`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${fresh.access_token}`, "X-MAL-CLIENT-ID": clientId, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || `MAL progress update failed (${response.status})`);
  return fresh;
}

export function readAniListTokenInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const url = new URL(trimmed);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
    const query = new URLSearchParams(url.search);

    return fragment.get("access_token") ||
      query.get("access_token") ||
      trimmed;
  } catch {
    const fragment = new URLSearchParams(trimmed.replace(/^#/, ""));
    return fragment.get("access_token") || trimmed;
  }
}

export function readMalCodeInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try { return new URL(trimmed, "http://localhost:1421").searchParams.get("code") || trimmed; }
  catch { return trimmed; }
}

export function readMalStateInput(value: string): string | null {
  try { return new URL(value.trim(), "http://localhost:1421").searchParams.get("state"); } catch { return null; }
}


const ANILIST_SAVE_ENTRY = `
mutation ($mediaId: Int!, $status: MediaListStatus!, $score: Int, $progress: Int) {
  SaveMediaListEntry(mediaId: $mediaId, status: $status, scoreRaw: $score, progress: $progress) {
    id status score updatedAt
  }
}`;

export async function updateAniListEntry(token: string, anime: Anime, status: string, score: number | null): Promise<void> {
  const statusMap: Record<string, string> = { REWATCHING: "REPEATING",
    WATCHING: "CURRENT", COMPLETED: "COMPLETED", ON_HOLD: "PAUSED",
    DROPPED: "DROPPED", PLAN_TO_WATCH: "PLANNING",
  };
  const apiStatus = statusMap[status];
  if (!apiStatus) throw new Error("Unsupported AniList status.");
  await anilistRequest(ANILIST_SAVE_ENTRY, {
    mediaId: anime.anilistId,
    status: apiStatus,
    score: score == null ? 0 : Math.round(score * 10),
    progress: status === "REWATCHING" ? 0 : undefined,
  }, token);
}

export async function removeAniListEntry(token: string, mediaId: number): Promise<void> {
  const entry = await anilistRequest<{ MediaList: { id: number } | null }>(
    `query ($mediaId: Int!) { MediaList(mediaId: $mediaId) { id } }`,
    { mediaId },
    token,
  );
  if (!entry.MediaList) return;
  const result = await anilistRequest<{ DeleteMediaListEntry: { deleted: boolean } }>(
    `mutation ($id: Int!) { DeleteMediaListEntry(id: $id) { deleted } }`,
    { id: entry.MediaList.id },
    token,
  );
  if (!result.DeleteMediaListEntry?.deleted) throw new Error("AniList did not confirm the list entry removal.");
}

export async function updateMalEntry(clientId: string, tokens: MalTokens, anime: Anime, status: string, score: number | null): Promise<MalTokens> {
  if (!anime.malId) throw new Error(`No MyAnimeList ID is linked for ${anime.title}.`);
  const fresh = await refreshMalToken(clientId, tokens);
  const statusMap: Record<string, string> = { REWATCHING: "watching",
    WATCHING: "watching", COMPLETED: "completed", ON_HOLD: "on_hold",
    DROPPED: "dropped", PLAN_TO_WATCH: "plan_to_watch",
  };
  const body = new URLSearchParams({ status: statusMap[status] || "plan_to_watch" });
  body.set("score", String(score ?? 0));
  body.set("is_rewatching", String(status === "REWATCHING"));
  if (status === "REWATCHING") body.set("num_watched_episodes", "0");
  const response = await nativeFetch(`https://api.myanimelist.net/v2/anime/${anime.malId}/my_list_status`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${fresh.access_token}`, "X-MAL-CLIENT-ID": clientId, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || `MAL list update failed (${response.status})`);
  return fresh;
}

// Only MAL apps that were issued a secret need this.
function malSecret(): Record<string, string> {
  const secret = localStorage.getItem("ani-pm-mal-secret") || (localStorage.getItem("ani-pm-mal-client") ? "" : DEFAULT_MAL_CLIENT_SECRET);
  return secret ? { client_secret: secret } : {};
}
