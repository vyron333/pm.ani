import { ACCENTS, Customize, customVars, ratingStyle, type Custom } from "./custom";
import { Releases } from "./Releases";
import logo from "./assets/logo.svg";
import { slide, useRanked, useFiller } from "./extras";
import { invoke as runNative } from "@tauri-apps/api/core";
import { HoverPreview } from "./HoverPreview";
import { Particles } from "./Particles";
import { Tools, log } from "./debug";
import { useEffect, useMemo, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { start as startDiscordRpc, stop as stopDiscordRpc, setActivity as setDiscordActivity, clearActivity as clearDiscordActivity } from "tauri-plugin-drpc";
import { Activity, ActivityType, Timestamps } from "tauri-plugin-drpc/activity";
import "./App.css";
import { getTrending, getLatest, getSeries, type Anime, type RecentEpisode, type SeriesDetails } from "./services/anipm";
import { getAniListCatalogue, getAniListAnime, getUpcomingAiring, type UpcomingAiring, type CatalogueFilters } from "./services/anilist";
import { getKitsuEpisodes } from "./services/kitsu";
import { exchangeMalCode, importAniListLibrary, importMalLibrary, readAniListTokenInput, readMalCodeInput, readMalStateInput, updateAniListProgress, updateMalProgress, updateAniListEntry, updateMalEntry, type MalTokens } from "./services/sync";
import {
  DEFAULT_ANILIST_CLIENT_ID,
  DEFAULT_MAL_CLIENT_ID,
  DEFAULT_MAL_REDIRECT_URI
} from "./config";

type Page = "Home" | "Browse" | "Latest" | "Library" | "Settings";
const nav: [Page, string][] = [["Home", "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"], ["Browse", "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5"], ["Latest", "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"], ["Library", "M6 3h12v18l-6-4-6 4z"]];
const DISCORD_APP_ID = "1588090605966458934";

function safePlayerUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "ani.pm") return undefined;
    url.searchParams.set("adult", "0");
    return url.toString();
  } catch { return undefined; }
}
type Progress = { anime: Anime; episode: number; updatedAt: number };

function relativeTime(value?: string | number) {
  if (!value) return "Recently";
  const date = typeof value === "number" ? value : new Date(value).getTime();
  if (!Number.isFinite(date)) return "Recently";
  const mins = Math.max(0, Math.floor((Date.now() - date) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} day${days === 1 ? "" : "s"} ago` : new Date(date).toLocaleDateString();
}

type CompletedMap = Record<string, number[]>;
function readCompleted(): CompletedMap {
  try { const value = JSON.parse(localStorage.getItem("ani-pm-completed") || "{}"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}
function readProgress(): Progress[] {
  try { const value = JSON.parse(localStorage.getItem("ani-pm-progress") || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}

function App() {
  const [active, setActive] = useState<Page>("Home");
  const [query, setQuery] = useState("");
  const [trending, setTrending] = useState<Anime[]>([]);
  const [featured, setFeatured] = useState<Anime[]>([]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [latest, setLatest] = useState<RecentEpisode[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingAiring[]>([]);
  const [latestView, setLatestView] = useState<"recent" | "schedule">("recent");
  const [scheduleError, setScheduleError] = useState("");
  const [results, setResults] = useState<Anime[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState("");
  const [browseGenre, setBrowseGenre] = useState("ALL");
  const [browseSeason, setBrowseSeason] = useState("ALL");
  const [browseYear, setBrowseYear] = useState("ALL");
  const [browseFormat, setBrowseFormat] = useState("ALL");
  const [browseStatus, setBrowseStatus] = useState("ALL");
  const [browseMinimumScore, setBrowseMinimumScore] = useState("0");
  const [browseMinimumPopularity, setBrowseMinimumPopularity] = useState("0");
  const [browseSort, setBrowseSort] = useState("POPULARITY");
  const [theme, setTheme] = useState<"dark" | "light" | "midnight" | "oled" | "custom" | "ocean" | "rose" | "forest" | "sunset" | "nord" | "grape" | "mocha" | "crimson" | "aurora">(() => (localStorage.getItem("ani-pm-theme") as any) || "dark");
  const [customAccent, setCustomAccent] = useState(() => localStorage.getItem("pm-ani-custom-accent") || "#8eb8ff");
  const [customBackground, setCustomBackground] = useState(() => localStorage.getItem("pm-ani-custom-background") || "#101114");
  const ranked = useRanked();
  const [blur, setBlur] = useState(() => localStorage.getItem("pm-ani-blur") === "true");
  useEffect(() => { localStorage.setItem("pm-ani-blur", String(blur)); }, [blur]);
  const [browseTag, setBrowseTag] = useState("");
  const [look, setLook] = useState<{ glass: boolean; glow: boolean; timer: string }>(() => ({ glass: false, glow: false, timer: "remaining", ...JSON.parse(localStorage.getItem("ani-pm-look") || "{}") }));
  useEffect(() => { localStorage.setItem("ani-pm-look", JSON.stringify(look)); }, [look]);
  const [custom, setCustom] = useState<Custom>(() => JSON.parse(localStorage.getItem("ani-pm-custom") || "{}"));
  useEffect(() => { localStorage.setItem("ani-pm-custom", JSON.stringify(custom)); }, [custom]);
  const [autoWatch, setAutoWatch] = useState(0);
  const [particles, setParticles] = useState(() => localStorage.getItem("pm-ani-particles") !== "false");
  useEffect(() => { localStorage.setItem("pm-ani-particles", String(particles)); }, [particles]);
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem("pm-ani-reduced-motion") === "true");
  const [settingsTab, setSettingsTab] = useState<"Appearance" | "Accounts" | "Discord">("Appearance");
  const [selectedScheduleDay, setSelectedScheduleDay] = useState("ALL");
  const discordAppId = DISCORD_APP_ID;
  const [anilistToken, setAnilistToken] = useState(() => localStorage.getItem("pm-ani-anilist-token") || "");
  const [anilistProfile, setAnilistProfile] = useState(() => { try { return JSON.parse(localStorage.getItem("pm-ani-anilist-profile") || "null"); } catch { return null; } });
  const [malCodeInput, setMalCodeInput] = useState("");
  const [malTokens, setMalTokens] = useState<MalTokens | null>(() => { try { return JSON.parse(localStorage.getItem("pm-ani-mal-tokens") || "null"); } catch { return null; } });
  const [malAuthVerifier, setMalAuthVerifier] = useState(() => sessionStorage.getItem("pm-ani-mal-verifier") || "");
  const [syncStatus, setSyncStatus] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncProgressEnabled, setSyncProgressEnabled] = useState(() => localStorage.getItem("pm-ani-sync-progress-v2") !== "false");
  const [discordEnabled, setDiscordEnabled] = useState(() => localStorage.getItem("pm-ani-discord-enabled-v2") !== "false");
  const [discordStatus, setDiscordStatus] = useState("Not connected");
  const [watchStartedAt, setWatchStartedAt] = useState(Date.now());
  const [playbackTime, setPlaybackTime] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [oauthCallbackUrl, setOauthCallbackUrl] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchTotal, setSearchTotal] = useState(0);
  const [moreLoading, setMoreLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Anime | null>(null);
  const [details, setDetails] = useState<SeriesDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [watching, setWatching] = useState(false);
  const [episode, setEpisode] = useState(1);
  const [playerStartEpisode, setPlayerStartEpisode] = useState(1);
  const [language, setLanguage] = useState<"sub" | "dub">("sub");
  const [playerStartLanguage, setPlayerStartLanguage] = useState<"sub" | "dub">("sub");
  const [library, setLibrary] = useState<Anime[]>(() => {
    try { const data = JSON.parse(localStorage.getItem("ani-pm-library") || "[]"); return Array.isArray(data) ? data.filter((x: any) => x && typeof x.anilistId === "number") : []; }
    catch { return []; }
  });
  const [libraryStatusFilter, setLibraryStatusFilter] = useState("ALL");
  const [libraryGenreFilter, setLibraryGenreFilter] = useState("ALL");
  const [libraryYearFilter, setLibraryYearFilter] = useState("ALL");
  const [librarySeasonFilter, setLibrarySeasonFilter] = useState("ALL");
  const [libraryFormatFilter, setLibraryFormatFilter] = useState("ALL");
  const [librarySort, setLibrarySort] = useState("UPDATED");
  const [librarySearch, setLibrarySearch] = useState("");
  const [progress, setProgress] = useState<Progress[]>(readProgress);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const playerFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [completed, setCompleted] = useState<CompletedMap>(readCompleted);
  const searchSentinel = useRef<HTMLDivElement | null>(null);
  const requestLock = useRef(false);
  const browseFilters: CatalogueFilters = {
    genre: browseGenre === "ALL" ? undefined : browseGenre,
    tag: browseTag || undefined,
    season: browseSeason === "ALL" ? undefined : browseSeason,
    year: browseYear === "ALL" ? undefined : browseYear,
    format: browseFormat === "ALL" ? undefined : browseFormat,
    status: browseStatus === "ALL" ? undefined : browseStatus,
    minimumScore: Number(browseMinimumScore) || undefined,
    minimumPopularity: Number(browseMinimumPopularity) || undefined,
    sort: browseSort,
  };
  const resetBrowseFilters = () => {
    setBrowseTag(""); setBrowseGenre("ALL"); setBrowseSeason("ALL"); setBrowseYear("ALL");
    setBrowseFormat("ALL"); setBrowseStatus("ALL"); setBrowseMinimumScore("0"); setBrowseMinimumPopularity("0"); setBrowseSort("POPULARITY");
  };

  useEffect(() => {
    let alive = true;
    Promise.allSettled([getTrending(), getLatest(), getUpcomingAiring(7)]).then(([top, recent, airing]) => {
      if (!alive) return;
      if (top.status === "fulfilled") setTrending(top.value); else setError(top.reason?.message || "Could not load trending titles.");
      if (recent.status === "fulfilled") {
        setLatest(recent.value);
        // ANI.PM series metadata may include episode-specific thumbnails and synopses.
        const recentUnique = [...new Map(recent.value.slice(0, 12).map(item => [item.anilistId, item])).values()];
        void Promise.allSettled(recentUnique.map(item => getSeries(item.anilistId))).then(seriesResults => {
          if (!alive) return;
          const episodeInfo = new Map<number, Map<number, { thumbnail?: string | null; synopsis?: string | null; title?: string | null }>>();
          seriesResults.forEach((result, index) => {
            if (result.status !== "fulfilled") return;
            episodeInfo.set(recentUnique[index].anilistId, new Map((result.value.episodeList || []).map(ep => [ep.number, { thumbnail: ep.thumbnail, synopsis: ep.synopsis, title: ep.title }])));
          });
          setLatest(current => current.map(item => {
            const meta = episodeInfo.get(item.anilistId)?.get(item.episode);
            return meta ? { ...item, thumbnail: (item as any).thumbnail || meta.thumbnail || undefined, synopsis: (item as any).synopsis || meta.synopsis || undefined, episodeTitle: item.episodeTitle || meta.title || undefined } : item;
          }));
        });
      } else setError(recent.reason?.message || "Could not load latest episodes.");
      if (airing.status === "fulfilled") setUpcoming(airing.value);
      else setScheduleError(airing.reason?.message || "Could not load the upcoming schedule.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  // Enrich the leading weekly trending titles with AniList banners, genres and synopsis.
  useEffect(() => {
    let alive = true;
    if (!trending.length) return;
    const picks = trending.slice(0, 4);
    Promise.allSettled(picks.map(item => getAniListAnime(item.anilistId))).then(results => {
      if (!alive) return;
      const enriched = results.map((result, index) => result.status === "fulfilled"
        ? { ...picks[index], ...result.value, title: result.value.title || picks[index].title, poster: result.value.poster || picks[index].poster }
        : picks[index]);
      setFeatured(enriched);
      setFeaturedIndex(0);
    });
    return () => { alive = false; };
  }, [trending]);

  useEffect(() => { localStorage.setItem("ani-pm-library", JSON.stringify(library)); }, [library]);
  useEffect(() => { localStorage.setItem("ani-pm-progress", JSON.stringify(progress)); }, [progress]);
  useEffect(() => { localStorage.setItem("ani-pm-completed", JSON.stringify(completed)); }, [completed]);

  useEffect(() => {
    if (active !== "Browse") return;
    let alive = true;
    setCatalogueLoading(true);
    setCatalogueError("");
    setResults([]);
    setSearchHasMore(false);
    setSearchPage(1);
    getAniListCatalogue(1, query.trim(), browseFilters).then(page => {
      if (alive) {
        setResults(page.items);
        setSearchPage(1);
        setSearchHasMore(page.hasMore);
        setSearchTotal(page.total);
      }
    }).catch((e: Error) => { if (alive) { setCatalogueError(e.message); setResults([]); } })
      .finally(() => { if (alive) setCatalogueLoading(false); });
    return () => { alive = false; };
  }, [browseTag, query, active, browseGenre, browseSeason, browseYear, browseFormat, browseStatus, browseMinimumScore, browseMinimumPopularity, browseSort]);

  useEffect(() => { localStorage.setItem("ani-pm-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("pm-ani-reduced-motion", String(reducedMotion)); }, [reducedMotion]);
  useEffect(() => { localStorage.setItem("pm-ani-custom-accent", customAccent); }, [customAccent]);
  useEffect(() => { localStorage.setItem("pm-ani-custom-background", customBackground); }, [customBackground]);
  useEffect(() => { localStorage.setItem("pm-ani-anilist-token", anilistToken); }, [anilistToken]);
  useEffect(() => { localStorage.setItem("pm-ani-anilist-profile", JSON.stringify(anilistProfile)); }, [anilistProfile]);
  useEffect(() => { localStorage.setItem("pm-ani-mal-tokens", JSON.stringify(malTokens)); }, [malTokens]);
  useEffect(() => { localStorage.setItem("pm-ani-discord-enabled-v2", String(discordEnabled)); }, [discordEnabled]);
  useEffect(() => { localStorage.setItem("pm-ani-sync-progress-v2", String(syncProgressEnabled)); }, [syncProgressEnabled]);

  // Discord Rich Presence connects to an already-running Discord client; it never launches Discord.
  useEffect(() => {
    let alive = true;
    if (!discordEnabled || !/^\d{17,20}$/.test(discordAppId.trim())) {
      setDiscordStatus(discordEnabled ? "Discord Application ID is invalid" : "Not connected");
      return;
    }
    startDiscordRpc(discordAppId.trim())
      .then(() => { if (alive) setDiscordStatus("Connected to Discord"); })
      .catch((error: unknown) => { if (alive) setDiscordStatus(`Could not connect: ${String(error)}`); });
    return () => {
      alive = false;
      void stopDiscordRpc().catch(() => undefined);
    };
  }, [discordEnabled, discordAppId]);

  useEffect(() => {
    if (!discordEnabled || !/^\d{17,20}$/.test(discordAppId.trim()) || discordStatus !== "Connected to Discord") return;
    if (!watching || !selected) {
      void clearDiscordActivity().catch(() => undefined);
      return;
    }
    const now = Date.now();
    const hasDuration = playbackDuration > 0 && Number.isFinite(playbackDuration);
    const current = Math.max(0, Math.min(playbackTime, hasDuration ? playbackDuration : playbackTime));
    const startAt = hasDuration ? now - current * 1000 : watchStartedAt;
    const endAt = hasDuration && look.timer === "remaining" ? now + Math.max(0, playbackDuration - current) * 1000 : undefined;
    const timestamps = new Timestamps(startAt, endAt);
    const activity = new Activity()
      .setDetails((details?.title || selected.title).slice(0, 128))
      .setState(`Episode ${episode}`)
      .setActivity(ActivityType.Watching)
      ;
    if (look.timer !== "off") activity.setTimestamps(timestamps);
    void setDiscordActivity(activity).catch((error: unknown) => setDiscordStatus(`Presence update failed: ${String(error)}`));
  }, [look.timer, discordEnabled, discordAppId, discordStatus, watching, selected, details?.title, episode, watchStartedAt, playbackTime, playbackDuration]);

  // Global shortcuts: Cmd/Ctrl+K focuses search, Escape backs out, Cmd/Ctrl+1..5 navigates.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault(); searchInputRef.current?.focus();
      } else if (event.key === "Escape") {
        if (selected) { event.preventDefault(); if (watching) setWatching(false); else backFromTitle(); }
        else if (document.activeElement === searchInputRef.current) searchInputRef.current?.blur();
      } else if (mod && /^[1-5]$/.test(event.key)) {
        const pages: Page[] = ["Home", "Browse", "Latest", "Library", "Settings"];
        event.preventDefault(); setActive(pages[Number(event.key) - 1]); backFromTitle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, watching]);

  // The ani.pm v1 player SDK reports episode changes and playback time through
  // its documented postMessage protocol. Trust only the active iframe + origin.
  useEffect(() => {
    const onPlayerMessage = (event: MessageEvent) => {
      if (event.origin !== "https://ani.pm" || !playerFrameRef.current || event.source !== playerFrameRef.current.contentWindow) return;
      const message = event.data;
      if (!message || typeof message !== "object") return;

      // Backwards-compatible progress messages documented for older embeds.
      if (message.channel === "megacloud" && message.event === "time") {
        const currentTime = Number(message.time);
        const duration = Number(message.duration);
        if (Number.isFinite(currentTime) && Number.isFinite(duration) && duration > 0) {
          setPlaybackTime(currentTime);
          setPlaybackDuration(duration);
          if (watching && selected && currentTime / duration >= 0.75 && !(completed[String(selected.anilistId)] || []).includes(episode)) {
            const id = String(selected.anilistId);
            setCompleted(old => ({ ...old, [id]: Array.from(new Set([...(old[id] || []), episode])).sort((a, b) => a - b) }));
            const baseProgress = Math.max(0, selected.userList?.progress || 0);
            const marked = new Set([...(completed[id] || []), ...Array.from({ length: baseProgress }, (_, index) => index + 1), episode]);
            let contiguous = 0;
            while (marked.has(contiguous + 1)) contiguous += 1;
            void pushProgressToConnectedAccounts(selected, contiguous);
          }
        }
      } else if (message.type === "watching-log") {
        const currentTime = Number(message.currentTime);
        const duration = Number(message.duration);
        if (Number.isFinite(currentTime) && Number.isFinite(duration) && duration > 0) {
          setPlaybackTime(currentTime);
          setPlaybackDuration(duration);
          if (watching && selected && currentTime / duration >= 0.75 && !(completed[String(selected.anilistId)] || []).includes(episode)) {
            const id = String(selected.anilistId);
            setCompleted(old => ({ ...old, [id]: Array.from(new Set([...(old[id] || []), episode])).sort((a, b) => a - b) }));
            const baseProgress = Math.max(0, selected.userList?.progress || 0);
            const marked = new Set([...(completed[id] || []), ...Array.from({ length: baseProgress }, (_, index) => index + 1), episode]);
            let contiguous = 0;
            while (marked.has(contiguous + 1)) contiguous += 1;
            void pushProgressToConnectedAccounts(selected, contiguous);
          }
        }
      }

      if (message.ns !== "anipm.player" || message.v !== 1) return;
      const state = message.data && typeof message.data === "object" ? message.data : {};
      const currentTime = Number(state.currentTime);
      const duration = Number(state.duration);
      if (Number.isFinite(currentTime) && currentTime >= 0) setPlaybackTime(currentTime);
      if (Number.isFinite(duration) && duration > 0) setPlaybackDuration(duration);
      if ((message.event === "ended" || message.event === "complete" || (message.event === "timeupdate" && duration > 0 && currentTime / duration >= 0.75)) && watching && selected && !(completed[String(selected.anilistId)] || []).includes(episode)) {
        const id = String(selected.anilistId);
        setCompleted(old => ({ ...old, [id]: Array.from(new Set([...(old[id] || []), episode])).sort((a, b) => a - b) }));
        const baseProgress = Math.max(0, selected.userList?.progress || 0);
        const marked = new Set([...(completed[id] || []), ...Array.from({ length: baseProgress }, (_, index) => index + 1), episode]);
        let contiguous = 0;
        while (marked.has(contiguous + 1)) contiguous += 1;
        void pushProgressToConnectedAccounts(selected, contiguous);
      }

      const reportedEpisode = state.episode ?? state.episodeNumber ?? message.episode;
      if (message.event === "episodechange" || message.event === "ready") {
        const nextNumber = Number(reportedEpisode);
        if (Number.isInteger(nextNumber) && nextNumber > 0 && nextNumber !== episode) {
          // A forward jump completes every episode passed over. This covers
          // pressing Next after skipping an outro, even without an `ended` event.
          if (selected && watching && nextNumber > episode) {
            const first = episode;
            const last = nextNumber - 1;
            const id = String(selected.anilistId);
            const newlyCompleted = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
            const baseProgress = Math.max(0, selected.userList?.progress || 0);
            const marked = new Set([...(completed[id] || []), ...Array.from({ length: baseProgress }, (_, index) => index + 1), ...newlyCompleted]);
            setCompleted(old => ({
              ...old,
              [id]: Array.from(new Set([...(old[id] || []), ...newlyCompleted])).sort((a, b) => a - b),
            }));
            let contiguous = 0;
            while (marked.has(contiguous + 1)) contiguous += 1;
            void pushProgressToConnectedAccounts(selected, contiguous);
          }
          chooseEpisode(nextNumber, true);
        }
      }
      if (message.event === "languagechange" && (state.lang === "sub" || state.lang === "dub")) {
        setLanguage(state.lang);
      }
    };
    const onFrameLoad = () => {
      playerFrameRef.current?.contentWindow?.postMessage({ ns: "anipm.player", v: 1, id: 1, cmd: "hello" }, "https://ani.pm");
    };
    const frame = playerFrameRef.current;
    frame?.addEventListener("load", onFrameLoad);
    window.addEventListener("message", onPlayerMessage);
    return () => {
      frame?.removeEventListener("load", onFrameLoad);
      window.removeEventListener("message", onPlayerMessage);
    };
  }, [details, episode, selected, watching, completed, syncProgressEnabled, anilistToken, malTokens]);

  // Listen for the local OAuth callback server. The browser returns directly
  // to this app; neither provider requires the user to copy a code or token.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<{ url: string }>("oauth-callback", event => setOauthCallbackUrl(event.payload.url))
      .then(stop => { unlisten = stop; })
      .catch(error => setSyncStatus(`OAuth callback listener: ${String(error)}`));
    return () => { unlisten?.(); };
  }, []);

  async function loadMoreSearch() {
    const q = query.trim();
    if (requestLock.current || moreLoading || !searchHasMore) return;
    requestLock.current = true; setMoreLoading(true);
    try {
      const page = await getAniListCatalogue(searchPage + 1, q, browseFilters);
      setResults(old => { const ids = new Set(old.map(x => x.anilistId)); return [...old, ...page.items.filter(x => !ids.has(x.anilistId))]; });
      setSearchPage(page.page); setSearchHasMore(page.hasMore); if (page.total) setSearchTotal(page.total);
    } catch (e) { setCatalogueError((e as Error).message); }
    finally { requestLock.current = false; setMoreLoading(false); }
  }

  useEffect(() => {
    const node = searchSentinel.current;
    if (!node || active !== "Browse" || !searchHasMore) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(x => x.isIntersecting)) void loadMoreSearch(); }, { rootMargin: "650px" });
    observer.observe(node); return () => observer.disconnect();
  }, [active, query, searchHasMore, searchPage, moreLoading]);

  async function openAnime(anime: Anime, startEpisode?: number) {
    setSelected(anime); setWatching(false); setDetails(null); setDetailError(""); setDetailLoading(true);
    const saved = progress.find(p => p.anime.anilistId === anime.anilistId);
    const importedResume = (anime.userList?.status === "CURRENT" || anime.userList?.status === "WATCHING") ? Math.max(1, (anime.userList.progress || 0) + 1) : 1;
    const initialEpisode = startEpisode ?? saved?.episode ?? importedResume;
    setEpisode(initialEpisode); setPlayerStartEpisode(initialEpisode); setLanguage("sub"); setPlayerStartLanguage("sub");
    const [aniData, seriesData] = await Promise.allSettled([getAniListAnime(anime.anilistId), getSeries(anime.anilistId)]);
    const catalogueDetails = aniData.status === "fulfilled" ? aniData.value : anime;
    const seriesDetails = seriesData.status === "fulfilled" ? seriesData.value : null;
    let kitsuEpisodes: Awaited<ReturnType<typeof getKitsuEpisodes>> = [];
    try { kitsuEpisodes = await getKitsuEpisodes(anime.anilistId); } catch { /* Kitsu is an optional metadata fallback. */ }
    const streamSamples = catalogueDetails.streamingEpisodes || [];
    const episodeList = (seriesDetails?.episodeList || []).map(ep => {
      const kitsu = kitsuEpisodes.find(item => item.number === ep.number);

      const sample = streamSamples.find(item => {
        const match = item.title.match(/(?:episode|ep\.?|#)\s*(\d+)/i);
        return match ? Number(match[1]) === ep.number : false;
      });
      return {
        ...ep,
        title: ep.title || kitsu?.title || sample?.title?.replace(/^.*?(?:episode|ep\.?|#)\s*\d+\s*[-:：]?\s*/i, "").trim() || null,
        synopsis: ep.synopsis || kitsu?.synopsis || null,
        thumbnail: ep.thumbnail || kitsu?.thumbnail || sample?.thumbnail || null,
        aired: ep.aired || kitsu?.aired || null,
        runtimeSeconds: ep.runtimeSeconds || (kitsu?.runtimeMinutes ? kitsu.runtimeMinutes * 60 : null),
      };
    });
    setDetails({ ...catalogueDetails, ...(seriesDetails || {}), episodeList });
    if (aniData.status === "rejected" && seriesData.status === "rejected") setDetailError((aniData.reason as Error)?.message || "Could not load anime details.");
    const desired = startEpisode ?? saved?.episode ?? importedResume;
    const chosen = desired ? seriesDetails?.episodeList?.find(ep => ep.number === desired) : seriesDetails?.episodeList?.[0];
    const finalEpisode = chosen?.number ?? desired ?? seriesDetails?.episodeList?.[0]?.number ?? 1;
    setEpisode(finalEpisode); setPlayerStartEpisode(finalEpisode);
    setDetailLoading(false);
  }

  function startWatching() {
    if (!selected) return;
    setPlayerStartEpisode(episode); setPlayerStartLanguage(language);
    setWatching(true);
    setWatchStartedAt(Date.now());
    setPlaybackTime(0);
    setPlaybackDuration(0);
    setProgress(old => [{ anime: selected, episode, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
    if (selected.userList?.status !== "CURRENT") void pushProgressToConnectedAccounts(selected, Math.max(0, episode - 1));
  }
  async function pushProgressToConnectedAccounts(anime: Anime, watchedEpisodes: number) {
    if (!syncProgressEnabled) return;
    const tasks: Promise<unknown>[] = [];
    if (anilistToken) tasks.push(updateAniListProgress(anilistToken, anime, watchedEpisodes));
    if (malTokens && DEFAULT_MAL_CLIENT_ID && anime.malId) {
      tasks.push(updateMalProgress(DEFAULT_MAL_CLIENT_ID, malTokens, anime, watchedEpisodes).then(setMalTokens));
    }
    if (!tasks.length) return;
    const results = await Promise.allSettled(tasks);
    const failures = results.filter(result => result.status === "rejected") as PromiseRejectedResult[];
    if (failures.length) setSyncStatus(`Progress sync: ${failures.map(result => String(result.reason?.message || result.reason)).join("; ")}`);
    else setSyncStatus(`Watch progress synced for ${anime.title}.`);
  }

  function chooseEpisode(number: number, fromPlayer = false) {
    if (!fromPlayer && watching && playerFrameRef.current?.contentWindow) {
      playerFrameRef.current.contentWindow.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd: "loadEpisode", args: { episode: number, lang: language } }, "https://ani.pm");
    } else if (!watching) {
      setPlayerStartEpisode(number);
    }
    setEpisode(number);
    setWatchStartedAt(Date.now());
    setPlaybackTime(0);
    setPlaybackDuration(0);
    if (selected) setProgress(old => [{ anime: selected, episode: number, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
  }
  function toggleEpisodeCompleted(number: number) {
    if (!selected) return;
    const id = String(selected.anilistId);
    const alreadyComplete = (completed[id] || []).includes(number);
    const currentList = completed[id] || [];
    const nextList = alreadyComplete ? currentList.filter(n => n !== number) : [...currentList, number].sort((a, b) => a - b);
    setCompleted(old => ({ ...old, [id]: nextList }));
    const importedProgress = Math.max(0, selected.userList?.progress || 0);
    const baseProgress = alreadyComplete ? Math.min(importedProgress, number - 1) : importedProgress;
    const marked = new Set([...nextList, ...Array.from({ length: baseProgress }, (_, index) => index + 1)]);
    let contiguous = 0;
    while (marked.has(contiguous + 1)) contiguous += 1;
    void pushProgressToConnectedAccounts(selected, contiguous);
  }
  function backFromTitle() { setSelected(null); setDetails(null); setWatching(false); }
  function toggleLibrary(anime: Anime) {
    setLibrary(old => old.some(x => x.anilistId === anime.anilistId) ? old.filter(x => x.anilistId !== anime.anilistId) : [...old, anime]);
  }

  async function updateAnimeList(anime: Anime, status: string, score: number | null) {
    const updatedAt = Math.floor(Date.now() / 1000);
    const localEntry = { status, progress: anime.userList?.progress || 0, score: score ?? 0, source: "Local" as const, updatedAt };
    const updated: Anime = { ...anime, userList: localEntry };
    setLibrary(current => {
      const exists = current.some(item => item.anilistId === anime.anilistId);
      return exists
        ? current.map(item => item.anilistId === anime.anilistId ? { ...item, ...updated } : item)
        : [...current, updated];
    });
    setSelected(current => current?.anilistId === anime.anilistId ? updated : current);
    const tasks: Promise<unknown>[] = [];
    if (anilistToken) tasks.push(updateAniListEntry(anilistToken, anime, status, score));
    if (malTokens && DEFAULT_MAL_CLIENT_ID && anime.malId) {
      tasks.push(updateMalEntry(DEFAULT_MAL_CLIENT_ID, malTokens, anime, status, score).then(setMalTokens));
    }
    if (tasks.length) {
      const results = await Promise.allSettled(tasks);
      const failures = results.filter(result => result.status === "rejected") as PromiseRejectedResult[];
      setSyncStatus(failures.length
        ? `Saved locally. ${failures.map(failure => failure.reason?.message || "An account sync failed").join(" · ")}`
        : "Anime status and score saved locally and synced to connected accounts.");
    } else {
      setSyncStatus("Anime status and score saved to your local Library.");
    }
  }

async function connectAniList() {
    const url = `https://anilist.co/api/v2/oauth/authorize?client_id=${DEFAULT_ANILIST_CLIENT_ID}&response_type=token`;
    try { await runNative("anilist_login", { url }); setSyncStatus("Approve ani.pm in the AniList window. Your library imports automatically."); }
    catch (error) { setSyncStatus(`Could not open AniList sign-in: ${String(error)}`); }
  }

  async function saveAniListToken(inputValue: string) {
    const token = readAniListTokenInput(inputValue);
    if (!token) { setSyncStatus("No AniList access token found. Copy the token from the AniList PIN page and paste it here."); return; }
    setSyncBusy(true); setSyncStatus("Checking AniList connection…");
    try {
      const result = await importAniListLibrary(token);
      setAnilistToken(token); setAnilistProfile(result.profile);
      mergeImportedLibrary(result.items);
      setSyncStatus(result.items.length ? `Imported ${result.items.length} anime from @${result.profile.name}.` : `Connected as @${result.profile.name}, but AniList returned 0 list entries. Check that your AniList account has anime in its lists, then try Sync library.`);
      
    } catch (error) { setSyncStatus(`AniList: ${(error as Error).message}`); }
    finally { setSyncBusy(false); }
  }

  function mergeImportedLibrary(items: Anime[]) {
    setLibrary(current => {
      const byId = new Map(current.map(item => [item.anilistId, item]));
      for (const item of items) {
        const previous = byId.get(item.anilistId);
        const previousRemote = previous?.userLists
          ? Object.fromEntries(Object.entries(previous.userLists).filter(([source]) => source === "AniList" || source === "MAL"))
          : previous?.userList && previous.userList.source !== "Local" ? { [previous.userList.source]: previous.userList } : {};
        const incomingRemote = item.userLists
          ? Object.fromEntries(Object.entries(item.userLists).filter(([source]) => source === "AniList" || source === "MAL"))
          : item.userList && item.userList.source !== "Local" ? { [item.userList.source]: item.userList } : {};
        const userLists: NonNullable<Anime["userLists"]> = { ...previousRemote, ...incomingRemote };
        const newestRemote = (Object.values(userLists).filter(Boolean) as NonNullable<Anime["userList"]>[])
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
        const localFallback = previous?.userList?.source === "Local" ? previous.userList : undefined;
        byId.set(item.anilistId, {
          ...previous,
          ...item,
          userLists,
          userList: newestRemote || localFallback || previous?.userList || item.userList,
        });
      }
      return [...byId.values()].sort((a, b) => (b.userList?.updatedAt || 0) - (a.userList?.updatedAt || 0));
    });
  }

  async function beginMalLogin() {
    if (!DEFAULT_MAL_CLIENT_ID || !DEFAULT_MAL_REDIRECT_URI) { setSyncStatus("The built-in MyAnimeList connection settings are unavailable. Please update ani.pm."); return; }
    try { await invoke("start_oauth_callback_server"); }
    catch (error) { setSyncStatus(`Could not start OAuth callback server: ${String(error)}`); return; }
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
    const random = new Uint8Array(64); crypto.getRandomValues(random);
    const verifier = Array.from(random, byte => alphabet[byte % alphabet.length]).join("");
    const stateBytes = new Uint8Array(24); crypto.getRandomValues(stateBytes);
    const state = Array.from(stateBytes, byte => byte.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("pm-ani-mal-state", state);
    sessionStorage.setItem("pm-ani-mal-verifier", verifier);
    setMalAuthVerifier(verifier);
    const url = new URL("https://myanimelist.net/v1/oauth2/authorize");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", DEFAULT_MAL_CLIENT_ID);
    url.searchParams.set("redirect_uri", DEFAULT_MAL_REDIRECT_URI);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", verifier);
    url.searchParams.set("code_challenge_method", "plain");
    await runNative("anilist_login", { url: url.toString() });
    setSyncStatus("Approve access on MyAnimeList. The app will receive the callback and import automatically.");
  }

  async function finishMalLogin(inputValue = malCodeInput) {
    const code = readMalCodeInput(inputValue);
    const verifier = malAuthVerifier || sessionStorage.getItem("pm-ani-mal-verifier") || "";
    const returnedState = readMalStateInput(inputValue);
    const expectedState = sessionStorage.getItem("pm-ani-mal-state") || "";
    if (!returnedState || !expectedState || returnedState !== expectedState) { setSyncStatus("MAL authorization state did not match. Start the authorization process again."); return; }
    if (!code || !verifier || !DEFAULT_MAL_CLIENT_ID || !DEFAULT_MAL_REDIRECT_URI) { setSyncStatus("MAL authorization callback was incomplete. Start authorization again."); return; }
    setSyncBusy(true); setSyncStatus("Connecting to MyAnimeList…");
    try {
      const tokens = await exchangeMalCode(DEFAULT_MAL_CLIENT_ID, DEFAULT_MAL_REDIRECT_URI, code, verifier);
      const result = await importMalLibrary(DEFAULT_MAL_CLIENT_ID, tokens);
      setMalTokens(result.tokens); mergeImportedLibrary(result.items);
      setSyncStatus(`Imported ${result.items.length} matched anime from MyAnimeList${result.unmatchedCount ? `; ${result.unmatchedCount} titles had no AniList match and were skipped` : ""}.`);
      setMalCodeInput(""); sessionStorage.removeItem("pm-ani-mal-verifier"); sessionStorage.removeItem("pm-ani-mal-state"); setMalAuthVerifier("");
    } catch (error) { setSyncStatus(`MyAnimeList: ${(error as Error).message}`); }
    finally { setSyncBusy(false); }
  }

  useEffect(() => {
    if (!oauthCallbackUrl) return;
    const callback = new URL(oauthCallbackUrl, "http://localhost:1421");
    const provider = callback.searchParams.get("provider") || (callback.pathname === "/callback" ? "mal" : "");
    if (provider === "anilist") void saveAniListToken(`http://localhost:1421${oauthCallbackUrl}`);
    if (provider === "mal") {
      void finishMalLogin(oauthCallbackUrl);
    }
    setOauthCallbackUrl("");
  }, [oauthCallbackUrl]);

  async function syncAniListNow() {
    if (!anilistToken) return;
    setSyncBusy(true); setSyncStatus("Refreshing your AniList library…");
    try { const result = await importAniListLibrary(anilistToken); setAnilistProfile(result.profile); mergeImportedLibrary(result.items); setSyncStatus(result.items.length ? `Updated ${result.items.length} anime from AniList.` : `Connected as @${result.profile.name}, but AniList returned 0 list entries. Check your AniList lists and try again.`); }
    catch (error) { setSyncStatus(`AniList: ${(error as Error).message}`); }
    finally { setSyncBusy(false); }
  }

  async function syncMalNow() {
    if (!malTokens || !DEFAULT_MAL_CLIENT_ID) return;
    setSyncBusy(true); setSyncStatus("Refreshing your MyAnimeList library…");
    try { const result = await importMalLibrary(DEFAULT_MAL_CLIENT_ID, malTokens); setMalTokens(result.tokens); mergeImportedLibrary(result.items); setSyncStatus(`Updated ${result.items.length} matched anime from MyAnimeList${result.unmatchedCount ? `; ${result.unmatchedCount} unmatched titles skipped` : ""}.`); }
    catch (error) { setSyncStatus(`MyAnimeList: ${(error as Error).message}`); }
    finally { setSyncBusy(false); }
  }

  function disconnectAniList() {
    setAnilistToken(""); setAnilistProfile(null); 
    sessionStorage.removeItem("pm-ani-anilist-state");
    localStorage.removeItem("pm-ani-anilist-token"); localStorage.removeItem("pm-ani-anilist-profile");
    setSyncStatus("AniList disconnected. Its saved credentials were cleared; imported titles remain in your local library.");
  }
  function disconnectMal() {
    setMalTokens(null); setMalCodeInput(""); setMalAuthVerifier("");
    sessionStorage.removeItem("pm-ani-mal-state"); sessionStorage.removeItem("pm-ani-mal-verifier");
    localStorage.removeItem("pm-ani-mal-tokens");
    setSyncStatus("MyAnimeList disconnected. Its saved credentials were cleared; imported titles remain in your local library.");
  }

  const currentEpisode = details?.episodeList?.find(ep => ep.number === episode);
  const scheduleDays = useMemo(() => {
    const dayMap = new Map<string, { key: string; label: string; date: string; count: number }>();
    for (const item of upcoming) {
      const date = new Date(item.airingAt * 1000);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const existing = dayMap.get(key);
      if (existing) existing.count += 1;
      else dayMap.set(key, { key, label: date.toLocaleDateString([], { weekday: "short" }), date: date.toLocaleDateString([], { month: "short", day: "numeric" }), count: 1 });
    }
    return [...dayMap.values()];
  }, [upcoming]);
  const visibleUpcoming = useMemo(() => upcoming.filter(item => {
    const d = new Date(item.airingAt * 1000);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    return selectedScheduleDay === "ALL" || key === selectedScheduleDay;
  }), [upcoming, selectedScheduleDay]);
  const formatScheduleDate = (timestamp: number) => new Date(timestamp * 1000).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const initialPlayerEpisode = details?.episodeList?.find(ep => ep.number === playerStartEpisode);
  const playerUrl = safePlayerUrl(initialPlayerEpisode?.embed?.[playerStartLanguage] || (details?.anilistId ? `https://ani.pm/embed/ani/${details.anilistId}/${playerStartEpisode}/${playerStartLanguage}` : selected?.embed));
  const statusForUi = (value?: string) => ({ CURRENT: "WATCHING", COMPLETED: "COMPLETED", PAUSED: "ON_HOLD", DROPPED: "DROPPED", PLANNING: "PLAN_TO_WATCH" } as Record<string, string>)[value || ""] || value || "";
  const savedAnime = useMemo(() => library, [library]);
  const libraryGenres = useMemo(() => [...new Set(library.flatMap(item => item.genres || []))].sort((a, b) => a.localeCompare(b)), [library]);
  const libraryYears = useMemo(() => [...new Set(library.map(item => item.year).filter((year): year is number => typeof year === "number"))].sort((a, b) => b - a), [library]);
  const librarySeasons = useMemo(() => [...new Set(library.map(item => item.season).filter((season): season is string => Boolean(season)))].sort(), [library]);
  const libraryFormats = useMemo(() => [...new Set(library.map(item => item.format).filter((format): format is string => Boolean(format)))].sort(), [library]);
  const filteredLibrary = useMemo(() => {
    const normalizedSearch = librarySearch.trim().toLowerCase();
    const statusAliases: Record<string, string[]> = {
      WATCHING: ["CURRENT", "WATCHING"], COMPLETED: ["COMPLETED"], ON_HOLD: ["PAUSED", "ON_HOLD"],
      DROPPED: ["DROPPED"], PLAN_TO_WATCH: ["PLANNING", "PLAN_TO_WATCH"],
    };
    const items = library.filter(item => {
      const status = String(item.userList?.status || "").toUpperCase();
      const matchesStatus = libraryStatusFilter === "ALL" || (libraryStatusFilter === "UNASSIGNED" ? !status : (statusAliases[libraryStatusFilter] || [libraryStatusFilter]).includes(status));
      const matchesSearch = !normalizedSearch || `${item.title} ${item.nativeTitle || ""} ${(item.genres || []).join(" ")}`.toLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesSearch
        && (libraryGenreFilter === "ALL" || (item.genres || []).includes(libraryGenreFilter))
        && (libraryYearFilter === "ALL" || String(item.year || "") === libraryYearFilter)
        && (librarySeasonFilter === "ALL" || String(item.season || "").toUpperCase() === librarySeasonFilter)
        && (libraryFormatFilter === "ALL" || String(item.format || "").toUpperCase() === libraryFormatFilter);
    });
    return items.sort((a, b) => {
      if (librarySort === "TITLE") return a.title.localeCompare(b.title);
      if (librarySort === "SCORE") return (b.userList?.score || b.score || 0) - (a.userList?.score || a.score || 0);
      if (librarySort === "YEAR") return (b.year || 0) - (a.year || 0);
      return (b.userList?.updatedAt || 0) - (a.userList?.updatedAt || 0);
    });
  }, [library, libraryStatusFilter, libraryGenreFilter, libraryYearFilter, librarySeasonFilter, libraryFormatFilter, librarySort, librarySearch]);
  const libraryStatusCounts = useMemo(() => {
    const aliases: Record<string, string[]> = { WATCHING: ["CURRENT", "WATCHING"], COMPLETED: ["COMPLETED"], ON_HOLD: ["PAUSED", "ON_HOLD"], DROPPED: ["DROPPED"], PLAN_TO_WATCH: ["PLANNING", "PLAN_TO_WATCH"] };
    return Object.fromEntries(Object.entries(aliases).map(([key, values]) => [key, library.filter(item => values.includes(String(item.userList?.status || "").toUpperCase())).length]));
  }, [library]);

  const browseBy = (name: string) => slide("page", 1, () => {
    resetBrowseFilters(); setQuery(""); backFromTitle(); setActive("Browse");
    const genres = ["Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror", "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"];
    if (genres.includes(name)) setBrowseGenre(name); else setBrowseTag(name);
  });

  const renderAnime = (items: Anime[], preview = false) => <div className="anime-grid browse-poster-grid">{items.map(item => { const card = <button className="anime-card" key={item.anilistId} onClick={() => openAnime(item)}>
    <div className="poster">{item.poster && <img src={item.poster} alt={item.title} loading="lazy" onError={e => { e.currentTarget.style.display = "none"; }} />}<span className="poster-genre">{item.format || "ANIME"}</span><span className="poster-title">{item.title}</span><span className="poster-open">↗</span>{item.score != null && <span className="poster-rating" style={ratingStyle(item.score)}>★ {item.score.toFixed(1)}</span>}</div>
    <div className="card-info"><h3>{item.title}</h3><p>{item.userList ? `${statusForUi(item.userList.status).replace(/_/g, " ")} · ${item.userList.progress}${item.episodes?.total ? `/${item.episodes.total}` : ""} eps${item.userList.score ? ` · My score ${item.userList.score}` : ""}` : item.year || "Anime"}</p></div>
  </button>; return preview ? <HoverPreview key={item.anilistId} anime={item} saved={library.some(x => x.anilistId === item.anilistId)} onOpen={() => openAnime(item)} onWatch={() => { setAutoWatch(item.anilistId); openAnime(item); }} onSave={() => toggleLibrary(item)}>{card}</HoverPreview> : card; })}</div>;

  const renderLatest = (items: RecentEpisode[]) => <div className="latest-list">{items.map((ep, i) => <button className="latest-card" key={`${ep.anilistId}-${ep.episode}-${i}`} onClick={() => openAnime({ anilistId: ep.anilistId, title: ep.title, poster: ep.poster, embed: ep.embed }, ep.episode)}>
    <span className="latest-art-wrap"><span className="latest-art-fallback">EP {ep.episode}</span>{ep.thumbnail || ep.poster ? <img src={ep.thumbnail || ep.poster || ""} alt="" className="latest-art" onError={e => { e.currentTarget.style.display = "none"; }} /> : null}<b>EP {ep.episode}</b></span><div className="latest-info"><span className="new-tag">NEW EPISODE</span><h3>{ep.title}</h3><p>Episode {ep.episode}{ep.episodeTitle ? ` · ${ep.episodeTitle}` : ""} · {ep.sub ? "SUB" : ""}{ep.sub && ep.dub ? " / " : ""}{ep.dub ? "DUB" : ""}</p>{(ep.synopsis || (ep as any).description) && <p className="latest-description">{ep.synopsis || (ep as any).description}</p>}</div><span className="latest-time">{relativeTime(ep.addedAt)}</span>
  </button>)}</div>;

  const filler = useFiller(watching ? selected?.title : undefined);

  useEffect(() => {
    if (!autoWatch || detailLoading) return;
    if (selected?.anilistId === autoWatch && !detailError) startWatching();
    setAutoWatch(0);
  }, [autoWatch, selected, detailLoading, detailError]);

  useEffect(() => {
    for (const message of [error, catalogueError, scheduleError, detailError]) if (message) log("app", message);
  }, [error, catalogueError, scheduleError, detailError]);

  const accent = custom.accent || (theme === "custom" ? customAccent : ACCENTS[theme]);

  return <div className={`app theme-${theme}${look.glass ? " liquid" : ""}${look.glow ? " text-glow" : ""}${reducedMotion ? " reduce-motion" : ""}`} style={{ ["--accent" as any]: accent, ["--accent-strong" as any]: accent, ["--custom-bg" as any]: customBackground, ...customVars(custom) }}>
    {particles && !reducedMotion && !watching && <Particles color={custom.particles || accent} count={Number(custom.count) || 70} size={Number(custom.size) || 1} speed={Number(custom.speed) || 1} />}
    <Tools page={active} saved={library.length} />
    <main className="main"><header className="topbar dock"><label className="search"><span>⌕</span><input ref={searchInputRef} value={query} onFocus={() => { setActive("Browse"); backFromTitle(); }} onChange={e => { setQuery(e.target.value); setActive("Browse"); backFromTitle(); }} placeholder="Search titles..." /><kbd>⌘ K</kbd></label><nav>{nav.slice(0, 2).map(([name, icon]) => <button key={name} title={name} className={`nav-item ${active === name ? "active" : ""}`} onClick={() => slide("page", nav.findIndex(n => n[0] === name) - nav.findIndex(n => n[0] === active), () => { setActive(name); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span className="nav-text">{name}</span></button>)}</nav><button className="brand-home" onClick={() => slide("page", -1, () => { setActive("Home"); setQuery(""); backFromTitle(); })}><img src={logo} alt="ANI.PM" /></button><nav>{nav.slice(2).map(([name, icon]) => <button key={name} title={name} className={`nav-item ${active === name ? "active" : ""}`} onClick={() => slide("page", nav.findIndex(n => n[0] === name) - nav.findIndex(n => n[0] === active), () => { setActive(name); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span className="nav-text">{name}</span></button>)}</nav><button title="Settings" aria-label="Settings" className={`nav-item dock-settings ${active === "Settings" ? "active" : ""}`} onClick={() => slide("page", 1, () => { setActive("Settings"); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6"/></svg></button></header>
    <div className="content">
      {selected ? watching ? <section className="watch-page"><button className="back-button" onClick={() => setWatching(false)}>← Back to anime details</button><div className="watch-player-wrap"><div className="watch-player-top"><span>{selected.title}</span><div className="player-controls"><button className={language === "sub" ? "selected" : ""} onClick={() => { setLanguage("sub"); if (playerFrameRef.current?.contentWindow) playerFrameRef.current.contentWindow.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd: "setLanguage", args: { lang: "sub" } }, "https://ani.pm"); else setPlayerStartLanguage("sub"); }}>SUB</button><button className={language === "dub" ? "selected" : ""} onClick={() => { setLanguage("dub"); if (playerFrameRef.current?.contentWindow) playerFrameRef.current.contentWindow.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd: "setLanguage", args: { lang: "dub" } }, "https://ani.pm"); else setPlayerStartLanguage("dub"); }}>DUB</button></div></div>{playerUrl ? <iframe ref={playerFrameRef} className="video-player" src={playerUrl} title={`${selected.title} episode ${episode}`} allowFullScreen allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock" /> : <div className="empty">No player URL is available for this episode.</div>}</div>
        <div className="watch-lower"><section className="watch-about"><div className="watch-anime-identity">{(details?.poster || selected.poster) && <img className="watch-anime-poster" src={details?.poster || selected.poster || ""} alt={`${details?.title || selected.title} poster`} />}<div className="watch-anime-heading"><span className="section-overline">NOW WATCHING</span><h1>{details?.title || selected.title}</h1><h2>Episode {episode}{currentEpisode?.title ? ` · ${currentEpisode.title}` : ""}</h2><div className="watch-stats">{details?.score != null && <span style={ratingStyle(details.score!)}>★ {details.score.toFixed(2)}</span>}{(details?.views ?? selected.views) != null && <span>{Number(details?.views ?? selected.views).toLocaleString()} views</span>}{details?.year && <span>{details.year}</span>}</div></div></div><p>{details?.synopsis || "Anime description is not available."}</p><div className="detail-tags">{(details?.genres || []).map(g => <button key={g} onClick={() => browseBy(g)}>{g}</button>)}</div>{(details?.tags || []).length > 0 && <div className="ranked-tags"><span className="section-overline">ANILIST TAGS</span><div className="detail-tags">{(details?.tags || []).slice(0, 12).map(tag => <button key={tag.name} onClick={() => browseBy(tag.name)}>{tag.name} {tag.rank}%</button>)}</div></div>}<div className="external-links"><span className="section-overline">OPEN ON</span><div>{selected.anilistId > 0 && <button onClick={() => void openUrl(`https://anilist.co/anime/${selected.anilistId}`)}>AniList ↗</button>}{(details?.malId || selected.malId) && <button onClick={() => void openUrl(`https://myanimelist.net/anime/${details?.malId || selected.malId}`)}>MyAnimeList ↗</button>}</div></div><button className="watch-button" onClick={() => { if (selected) toggleLibrary(selected); }}>{library.some(x => x.anilistId === selected.anilistId) ? "✓ In your library" : "+ Add to library"}</button></section>
        <aside className={`watch-episodes ${blur ? "blur-spoilers" : ""}`}><div className="episode-panel-heading"><div><span className="section-overline">EPISODE LIST</span><h2>{details?.episodeList?.length || 0} episodes</h2></div><button className="library-button" aria-pressed={blur} onClick={() => setBlur(v => !v)}>{blur ? "Show spoilers" : "Blur spoilers"}</button></div><div className="episode-scroll">{(details?.episodeList || []).map(ep => { const isComplete = (completed[String(selected.anilistId)] || []).includes(ep.number); const kind = filler[ep.number] || (ep.filler ? "FILLER" : ep.recap ? "NON-CANON RECAP" : ""); return <div key={ep.number} className={`episode-row ${episode === ep.number ? "chosen" : ""}`}><button className="episode-select" onClick={() => chooseEpisode(ep.number)}><div className="episode-thumb">{ep.thumbnail ? <img src={ep.thumbnail} alt="" loading="lazy" onError={e => { e.currentTarget.removeAttribute("src"); }} /> : null}<span className="episode-fallback">EP {ep.number}</span><span className="episode-number">Episode {ep.number}</span></div><div className="episode-row-copy"><strong>{ep.title || `Episode ${ep.number}`}</strong><p>{ep.synopsis || "No description available."}</p><small>{ep.runtimeSeconds ? `${Math.floor(ep.runtimeSeconds / 60)} min` : ""}{ep.aired ? ` · ${new Date(ep.aired).toLocaleDateString()}` : ""}{(ep as any).views != null ? ` · ${(ep as any).views} views` : ""}</small>{kind && <span className="episode-kind">{kind}</span>}</div></button><button className={`episode-complete ${isComplete ? "is-complete" : ""}`} title={isComplete ? "Mark as unwatched" : "Mark as watched"} onClick={() => toggleEpisodeCompleted(ep.number)}>{isComplete ? "✓" : "○"}</button></div>; })}</div></aside></div></section> : <section className="detail-page"><button className="back-button" onClick={backFromTitle}>← Back to {active === "Browse" ? "Browse titles" : active}</button><div className="detail-hero">{selected.poster && <img className="detail-poster" src={details?.poster || selected.poster} alt={selected.title} />}<div className="detail-copy"><span className="section-overline">ANIME DETAILS</span><h1>{details?.title || selected.title}</h1><p className="detail-meta">{[details?.year, details?.format, details?.status, details?.rating].filter(Boolean).join(" · ")}{details?.score != null ? <> · <span style={ratingStyle(details.score!)}>★ {details.score.toFixed(2)}</span></> : ""}</p><p className="detail-synopsis">{details?.synopsis || (detailLoading ? "Loading synopsis…" : "No synopsis available.")}</p><div className="detail-tags">{(details?.genres || []).map(g => <button key={g} onClick={() => browseBy(g)}>{g}</button>)}</div>{(details?.tags || []).length > 0 && <div className="ranked-tags"><span className="section-overline">ANILIST COMMUNITY TAG RELEVANCE</span><div className="tag-relevance-list">{(details?.tags || []).filter(tag => tag.rank >= 20).slice(0, 8).map(tag => <button className="tag-relevance" key={tag.name} onClick={() => browseBy(tag.name)}><span>{tag.name}</span><span className="tag-relevance-track"><i style={{ width: `${Math.max(0, Math.min(100, tag.rank))}%` }} /></span><strong>{tag.rank}%</strong></button>)}</div><p className="tag-relevance-note">Percentages are AniList tag relevance rankings, not genre percentages. AniList provides genre names but does not expose a per-anime percentage for each genre.</p></div>}<div className="list-editor">
          <span className="section-overline">YOUR LIST</span>
          <label className="list-editor-field"><span>Watching status</span><select value={statusForUi(library.find(item => item.anilistId === selected.anilistId)?.userList?.status)} onChange={event => { const value = event.target.value; if (value) void updateAnimeList(selected, value, Number((library.find(item => item.anilistId === selected.anilistId)?.userList?.score || 0)) || null); }}><option value="">Not in your list</option><option value="WATCHING">Watching</option><option value="COMPLETED">Completed</option><option value="ON_HOLD">On Hold</option><option value="DROPPED">Dropped</option><option value="PLAN_TO_WATCH">Plan to Watch</option></select></label>
          <label className="list-editor-field"><span>Your score</span><select value={String(library.find(item => item.anilistId === selected.anilistId)?.userList?.score || "")} onChange={event => { const value = event.target.value; const currentStatus = statusForUi(library.find(item => item.anilistId === selected.anilistId)?.userList?.status) || "PLAN_TO_WATCH"; void updateAnimeList(selected, currentStatus, value ? Number(value) : null); }}><option value="">Not rated</option>{Array.from({length:10}, (_, index) => index + 1).map(value => <option key={value} value={value}>{value} / 10</option>)}</select></label>
          <p className="list-editor-note">Your changes are saved in ani.pm and synced to connected AniList and MAL accounts.</p>
        </div>
        <div className="external-links detail-external-links"><span className="section-overline">OPEN ON</span><div>{selected.anilistId > 0 && <button onClick={() => void openUrl(`https://anilist.co/anime/${selected.anilistId}`)}>AniList ↗</button>}{(details?.malId || selected.malId) && <button onClick={() => void openUrl(`https://myanimelist.net/anime/${details?.malId || selected.malId}`)}>MyAnimeList ↗</button>}</div></div>
        <div className="detail-actions"><button className="watch-button" onClick={startWatching} disabled={detailLoading}>{progress.some(p => p.anime.anilistId === selected.anilistId) || (selected.userList?.status === "CURRENT" || selected.userList?.status === "WATCHING") ? `Continue watching · Episode ${episode}` : "Watch now"}</button><button className="library-button" onClick={() => toggleLibrary(selected)}>{library.some(x => x.anilistId === selected.anilistId) ? "✓ In library" : "+ Add to library"}</button></div></div></div>{detailLoading ? <p className="empty">Loading anime details and episodes…</p> : detailError ? <p className="empty">Could not load details: {detailError}</p> : <div className="detail-extra"><span className="section-overline">SERIES INFORMATION</span><p>{details?.studios?.length ? `Studios: ${details.studios.join(", ")}` : "Studio information unavailable."}</p><p>{details?.episodes?.total ? `${details.episodes.total} episodes` : `${details?.episodeList?.length || 0} episodes available on ANI.PM`}</p></div>}</section>
      : active === "Browse" ? <section className="browse-section"><div className="section-heading browse-results-heading"><div><span className="section-overline">ANILIST CATALOGUE</span><h1>{query.trim() ? `Results for “${query.trim()}”` : "Explore anime"}</h1><p className="browse-hint">Filter the catalogue by genre, season, year, format, release status and score.</p></div><span className="result-count">{searchTotal ? `${searchTotal.toLocaleString()} TITLES` : "POPULAR PICKS"}</span></div>{browseTag && <button className="tag-chip" onClick={() => setBrowseTag("")}>Tag: {browseTag} ✕</button>}<div className="browse-filter-panel"><div className="browse-filter-heading"><strong>Filters</strong><button className="library-reset" onClick={resetBrowseFilters}>Clear filters</button></div><div className="browse-filter-grid"><label><span>Genre</span><select value={browseGenre} onChange={e => setBrowseGenre(e.target.value)}><option value="ALL">All genres</option>{["Action","Adventure","Comedy","Drama","Ecchi","Fantasy","Hentai","Horror","Mahou Shoujo","Mecha","Music","Mystery","Psychological","Romance","Sci-Fi","Slice of Life","Sports","Supernatural","Thriller"].filter(g => g !== "Hentai").map(g => <option key={g} value={g}>{g}</option>)}</select></label><label><span>Season</span><select value={browseSeason} onChange={e => setBrowseSeason(e.target.value)}><option value="ALL">Any season</option><option value="WINTER">Winter</option><option value="SPRING">Spring</option><option value="SUMMER">Summer</option><option value="FALL">Fall</option></select></label><label><span>Year</span><select value={browseYear} onChange={e => setBrowseYear(e.target.value)}><option value="ALL">Any year</option>{Array.from({length: 36}, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={String(y)}>{y}</option>)}</select></label><label><span>Format</span><select value={browseFormat} onChange={e => setBrowseFormat(e.target.value)}><option value="ALL">All formats</option><option value="TV">TV</option><option value="TV_SHORT">TV Short</option><option value="MOVIE">Movie</option><option value="SPECIAL">Special</option><option value="OVA">OVA</option><option value="ONA">ONA</option><option value="MUSIC">Music</option></select></label><label><span>Release status</span><select value={browseStatus} onChange={e => setBrowseStatus(e.target.value)}><option value="ALL">Any status</option><option value="RELEASING">Releasing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Not yet released</option><option value="HIATUS">Hiatus</option><option value="CANCELLED">Cancelled</option></select></label><label><span>Minimum score</span><select value={browseMinimumScore} onChange={e => setBrowseMinimumScore(e.target.value)}><option value="0">Any score</option><option value="5">5+</option><option value="6">6+</option><option value="7">7+</option><option value="8">8+</option><option value="9">9+</option></select></label><label><span>Minimum popularity</span><select value={browseMinimumPopularity} onChange={e => setBrowseMinimumPopularity(e.target.value)}><option value="0">Any popularity</option><option value="1000">1,000+</option><option value="10000">10,000+</option><option value="50000">50,000+</option><option value="100000">100,000+</option></select></label><label><span>Sort by</span><select value={browseSort} onChange={e => setBrowseSort(e.target.value)}><option value="POPULARITY">Most popular</option><option value="SCORE">Highest rated</option><option value="TRENDING">Trending</option><option value="NEWEST">Newest</option><option value="TITLE">Title A–Z</option></select></label></div></div>{catalogueLoading && !results.length ? <p className="empty">Loading the AniList catalogue…</p> : catalogueError ? <p className="empty">Could not load catalogue: {catalogueError}</p> : results.length ? <>{renderAnime(results, true)}<div ref={searchSentinel} className="catalogue-loader">{moreLoading ? "Loading more titles…" : searchHasMore ? "Scroll to load more titles" : `Showing ${results.length} titles`}</div></> : <p className="empty">No matching titles. Try changing your filters.</p>}</section>
       : active === "Home" ? <><section className="featured-section">
        {loading || !featured.length ? <div className="featured-loading">{loading ? "Finding this week's trending anime…" : "Loading featured artwork…"}</div> : <><article className="featured-hero" style={{ backgroundImage: `url("${featured[featuredIndex]?.banner || featured[featuredIndex]?.poster || ""}")` }}>
          <div className="featured-copy" key={featuredIndex}><h2>{featured[featuredIndex]?.title}</h2><div className="featured-meta">{featured[featuredIndex]?.score != null && <span className="featured-score" style={ratingStyle(featured[featuredIndex].score!)}>★ {featured[featuredIndex].score!.toFixed(1)}</span>}{featured[featuredIndex]?.year && <span>{featured[featuredIndex].year}</span>}{featured[featuredIndex]?.format && <span>{featured[featuredIndex].format}</span>}{featured[featuredIndex]?.episodes?.total && <span>{featured[featuredIndex].episodes.total} episodes</span>}</div>
            <div className="featured-genres"><div>{(featured[featuredIndex]?.genres || []).slice(0,4).map(genre => { const share = Math.round(featured.filter(item => (item.genres || []).includes(genre)).length / featured.length * 100); return <span className="featured-genre" key={genre} title={`${share}% of featured titles include ${genre}`}>{genre}<b>{share}%</b></span>; })}</div></div>
            <p>{(featured[featuredIndex]?.synopsis || "Discover a series from this week's trending selection.").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").slice(0, 260)}{(featured[featuredIndex]?.synopsis || "").length > 260 ? "…" : ""}</p>
            <div className="featured-actions"><button className="watch-button" onClick={() => openAnime(featured[featuredIndex])}>▶ View anime</button><button className="featured-secondary" onClick={() => toggleLibrary(featured[featuredIndex])}>{library.some(item => item.anilistId === featured[featuredIndex].anilistId) ? "✓ In library" : "+ Add to library"}</button></div>
          </div><div className="featured-arrows"><button aria-label="Previous featured anime" onClick={() => slide("hero", -1, () => setFeaturedIndex(index => (index - 1 + featured.length) % featured.length))}>‹</button><button aria-label="Next featured anime" onClick={() => slide("hero", 1, () => setFeaturedIndex(index => (index + 1) % featured.length))}>›</button></div>
        </article><div className="hero-dots">{featured.map((item, index) => <button key={item.anilistId} aria-label={`Show ${item.title}`} title={item.title} className={index === featuredIndex ? "selected" : ""} onClick={() => slide("hero", 1, () => setFeaturedIndex(index))}>{index === featuredIndex && <i onAnimationEnd={() => slide("hero", 1, () => setFeaturedIndex((index + 1) % featured.length))} />}</button>)}</div></>}
        </section>
        <div className="home-cols"><div className="home-main"><section className="section"><div className="section-heading"><div><span className="section-overline">WHAT PEOPLE ARE WATCHING</span><h2>Trending now</h2></div><button className="view-all" onClick={() => setActive("Browse")}>Browse titles →</button></div>{loading ? <p className="empty">Loading trending anime…</p> : error ? <p className="empty">{error}</p> : renderAnime(trending.slice(4, 16), true)}</section><section className="section"><div className="section-heading"><h2>All time popular</h2></div>{renderAnime(ranked.popular, true)}</section><section className="section"><div className="section-heading"><h2>Top rated</h2></div>{renderAnime(ranked.top, true)}</section><section className="section latest-section"><div className="section-heading"><div><span className="section-overline">RECENTLY ADDED</span><h2>Latest episodes</h2></div><button className="view-all" onClick={() => setActive("Latest")}>View all →</button></div>{latest.length ? renderLatest(latest.slice(0,6)) : <p className="empty">{loading ? "Loading latest episodes…" : "No latest episodes available."}</p>}</section>{upcoming.length > 0 && <section className="section upcoming-home"><div className="section-heading"><div><span className="section-overline">COMING UP</span><h2>Upcoming releases</h2></div><button className="view-all" onClick={() => { setActive("Latest"); setLatestView("schedule"); }}>View schedule →</button></div><div className="upcoming-strip">{upcoming.slice(0,5).map((item, i) => <button className="upcoming-mini" key={`${item.anime.anilistId}-${item.episode}-${i}`} onClick={() => openAnime(item.anime, item.episode)}>{item.anime.poster && <img src={item.anime.poster} alt="" />}<div><strong>{item.anime.title}</strong><span>Episode {item.episode}</span><small>{formatScheduleDate(item.airingAt)}</small></div></button>)}</div></section>}</div><aside className="top-rail"><h2>Top trending</h2>{trending.slice(0,10).map((item, i) => <button key={item.anilistId} style={{ animationDelay: `${i * 60}ms` }} onClick={() => openAnime(item)}><b>{i + 1}</b>{item.poster && <img src={item.poster} alt="" loading="lazy" />}<span><strong>{item.title}</strong><small>{item.score != null && <em style={ratingStyle(item.score)}>★ {item.score.toFixed(1)}</em>} {item.format}</small></span></button>)}{!trending.length && <p className="empty">{loading ? "Loading…" : error || "Nothing to show yet."}</p>}</aside></div></>
      : active === "Latest" ? <Releases view={latestView} setView={setLatestView} latest={latest} upcoming={visibleUpcoming} days={scheduleDays} day={selectedScheduleDay} setDay={setSelectedScheduleDay} open={openAnime} loading={loading} error={error} scheduleError={scheduleError} />
      : active === "Library" ? <section className="section library-page"><div className="section-heading"><div><span className="section-overline">YOUR COLLECTION</span><h2>My library</h2><p className="browse-hint">{filteredLibrary.length} of {savedAnime.length} titles · synced from your connected accounts</p></div></div>{savedAnime.length ? <><div className="library-status-tabs"><button className={libraryStatusFilter === "ALL" ? "selected" : ""} onClick={() => setLibraryStatusFilter("ALL")}>All <span>{savedAnime.length}</span></button><button className={libraryStatusFilter === "WATCHING" ? "selected" : ""} onClick={() => setLibraryStatusFilter("WATCHING")}>Watching <span>{libraryStatusCounts.WATCHING || 0}</span></button><button className={libraryStatusFilter === "COMPLETED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("COMPLETED")}>Completed <span>{libraryStatusCounts.COMPLETED || 0}</span></button><button className={libraryStatusFilter === "ON_HOLD" ? "selected" : ""} onClick={() => setLibraryStatusFilter("ON_HOLD")}>On hold <span>{libraryStatusCounts.ON_HOLD || 0}</span></button><button className={libraryStatusFilter === "DROPPED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("DROPPED")}>Dropped <span>{libraryStatusCounts.DROPPED || 0}</span></button><button className={libraryStatusFilter === "PLAN_TO_WATCH" ? "selected" : ""} onClick={() => setLibraryStatusFilter("PLAN_TO_WATCH")}>Plan to watch <span>{libraryStatusCounts.PLAN_TO_WATCH || 0}</span></button><button className={libraryStatusFilter === "UNASSIGNED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("UNASSIGNED")}>Unassigned</button></div><div className="library-filters"><input aria-label="Search your library" value={librarySearch} onChange={e => setLibrarySearch(e.target.value)} placeholder="Search your library…"/><select aria-label="Filter by genre" value={libraryGenreFilter} onChange={e => setLibraryGenreFilter(e.target.value)}><option value="ALL">All genres</option>{libraryGenres.map(genre => <option key={genre} value={genre}>{genre}</option>)}</select><select aria-label="Filter by year" value={libraryYearFilter} onChange={e => setLibraryYearFilter(e.target.value)}><option value="ALL">All years</option>{libraryYears.map(year => <option key={year} value={String(year)}>{year}</option>)}</select><select aria-label="Filter by season" value={librarySeasonFilter} onChange={e => setLibrarySeasonFilter(e.target.value)}><option value="ALL">All seasons</option>{librarySeasons.map(season => <option key={season} value={season.toUpperCase()}>{season}</option>)}</select><select aria-label="Filter by format" value={libraryFormatFilter} onChange={e => setLibraryFormatFilter(e.target.value)}><option value="ALL">All formats</option>{libraryFormats.map(format => <option key={format} value={format.toUpperCase()}>{format}</option>)}</select><select aria-label="Sort library" value={librarySort} onChange={e => setLibrarySort(e.target.value)}><option value="UPDATED">Recently updated</option><option value="TITLE">Title A–Z</option><option value="SCORE">Highest score</option><option value="YEAR">Newest year</option></select><button className="library-reset" onClick={() => { setLibraryStatusFilter("ALL"); setLibraryGenreFilter("ALL"); setLibraryYearFilter("ALL"); setLibrarySeasonFilter("ALL"); setLibraryFormatFilter("ALL"); setLibrarySort("UPDATED"); setLibrarySearch(""); }}>Reset filters</button></div>{filteredLibrary.length ? renderAnime(filteredLibrary, true) : <p className="empty">No titles match these filters. Try changing or resetting them.</p>}</> : <p className="empty">Your library is empty. Connect AniList or MyAnimeList in Settings, or add anime manually from Browse.</p>}</section>
      : <section className="other-page settings-page"><span className="section-overline">PREFERENCES</span><h1>Settings</h1><p>Make ani.pm feel right on your desktop.</p>
        <div className="settings-tabs">{(["Appearance", "Accounts", "Discord"] as const).map(tab => <button key={tab} className={settingsTab === tab ? "selected" : ""} onClick={() => setSettingsTab(tab)}>{tab}</button>)}</div>
        {settingsTab === "Appearance" && <div className="settings-tab-content"><h2 className="settings-subtitle">Appearance</h2><p className="settings-description">Choose a preset or personalize the accent color.</p><div className="project-link-row"><div><strong>ani.pm on GitHub</strong><span>Source code, releases, changelog and project updates.</span></div><div className="project-link-actions"><button className="library-button" onClick={() => void openUrl("https://github.com/vyron333/pm.ani")}>Open GitHub ↗</button><button className="library-button" onClick={() => void openUrl("https://github.com/vyron333/pm.ani/releases")}>View releases ↗</button></div></div><Customize value={custom} onChange={setCustom} /><div className="theme-presets">{([ ["dark","Graphite"], ["light","Light"], ["midnight","Midnight blue"], ["oled","OLED black"], ["ocean","Ocean"], ["rose","Rose"], ["forest","Forest"], ["sunset","Sunset"], ["nord","Nord"], ["grape","Grape"], ["mocha","Mocha"], ["crimson","Crimson"], ["aurora","Aurora"], ["custom","Custom"] ] as const).map(([value,label]) => <button key={value} className={`theme-preset ${theme === value ? "selected" : ""}`} onClick={() => setTheme(value as any)}><span className={`theme-swatch swatch-${value}`} /><strong>{label}</strong></button>)}</div><div className="setting-row"><div><strong>Custom colors</strong><span>Choose your own dark background and accent color.</span></div><div className="custom-color-pickers"><label>Background<input className="accent-picker" type="color" value={customBackground} onChange={e => { setCustomBackground(e.target.value); setTheme("custom"); }} aria-label="Custom background color" /></label><label>Accent<input className="accent-picker" type="color" value={customAccent} onChange={e => { setCustomAccent(e.target.value); setTheme("custom"); }} aria-label="Custom accent color" /></label></div></div><div className="setting-row"><div><strong>Reduce motion</strong><span>Limit animated transitions and movement throughout the interface.</span></div><button className={`presence-toggle ${reducedMotion ? "enabled" : ""}`} onClick={() => setReducedMotion(value => !value)}>{reducedMotion ? "Enabled" : "Disabled"}</button></div><div className="setting-row"><div><strong>Liquid glass</strong><span>Frosted, glossy panels.</span></div><button className={`presence-toggle ${look.glass ? "enabled" : ""}`} aria-pressed={look.glass} onClick={() => setLook(v => ({ ...v, glass: !v.glass }))}>{look.glass ? "Enabled" : "Disabled"}</button></div><div className="setting-row"><div><strong>Text glow</strong><span>A soft glow on titles and their ratings.</span></div><button className={`presence-toggle ${look.glow ? "enabled" : ""}`} aria-pressed={look.glow} onClick={() => setLook(v => ({ ...v, glow: !v.glow }))}>{look.glow ? "Enabled" : "Disabled"}</button></div><div className="setting-row"><div><strong>Falling particles</strong><span>Drifting dots behind the interface. Off while watching or when motion is reduced.</span></div><button className={`presence-toggle ${particles ? "enabled" : ""}`} aria-pressed={particles} onClick={() => setParticles(value => !value)}>{particles ? "Enabled" : "Disabled"}</button></div></div>}
        {settingsTab === "Accounts" && <div className="settings-tab-content"><h2 className="settings-subtitle">Account connections</h2><p className="settings-description">Connect your anime lists. Imported titles stay in your local library if you disconnect.</p><div className="setting-row account-sync-toggle"><div><strong>Sync progress with your accounts</strong><span>Update connected AniList and MAL lists when episodes are completed or skipped.</span></div><button className={`presence-toggle ${syncProgressEnabled ? "enabled" : ""}`} onClick={() => setSyncProgressEnabled(value => !value)}>{syncProgressEnabled ? "Enabled" : "Disabled"}</button></div><div className="sync-panel"><div className="account-heading"><strong>AniList</strong><span>{anilistProfile ? `Connected as @${anilistProfile.name}` : "Not connected"}</span></div><p className="settings-description">Sign in once in the AniList window and your library imports automatically. Nothing to copy or paste.</p><div className="sync-actions"><button className="library-button" onClick={() => void connectAniList()}>Connect AniList</button>{anilistToken && <button className="text-button" onClick={disconnectAniList}>Disconnect</button>}{anilistToken && <button className="library-button" disabled={syncBusy} onClick={() => void syncAniListNow()}>Sync library</button>}</div></div><div className="sync-panel"><div className="account-heading"><strong>MyAnimeList</strong><span>{malTokens ? "Connected on this device" : "Not connected"}</span></div><p className="settings-description">Continue using MyAnimeList OAuth. The app uses its built-in public Client ID and callback settings, so you don't need to enter either one.</p><div className="sync-actions"><button className="library-button" onClick={() => void beginMalLogin()}>Authorize MyAnimeList ↗</button>{malTokens && <button className="watch-button" disabled={syncBusy} onClick={() => void syncMalNow()}>{syncBusy ? "Syncing…" : "Sync library"}</button>}{malTokens && <button className="text-button" onClick={disconnectMal}>Disconnect</button>}</div></div>{syncStatus && <p className="settings-footnote sync-status">{syncStatus}</p>}</div>}
        {settingsTab === "Discord" && <div className="settings-tab-content"><div className="setting-row"><div><strong>Discord timer</strong><span>What your status counts while you watch.</span></div><select value={look.timer} onChange={e => setLook(v => ({ ...v, timer: e.target.value }))}><option value="remaining">Time remaining</option><option value="elapsed">Time elapsed</option><option value="off">No timer</option></select></div><h2 className="settings-subtitle">Discord Rich Presence</h2><p className="settings-description">Show what you're watching on your Discord profile. Discord Desktop must already be running; ani.pm will not open it.</p><div className="setting-row discord-setting"><div><strong>Discord Rich Presence</strong><span>Displays anime title, episode, and playback timestamps where supported.</span></div><button className={`presence-toggle ${discordEnabled ? "enabled" : ""}`} onClick={() => setDiscordEnabled(v => !v)}>{discordEnabled ? "Disable" : "Enable"}</button></div><p className="settings-footnote">Status: {discordStatus}. Presence is cleared when you stop watching or disable the integration.</p></div>}
      </section>}
      <footer className="footer"><span>ANI.PM</span><span>Your personal anime library and player</span><span>Media provided by ANI.PM · Unofficial third-party client</span></footer>
    </div></main></div>;
}
export default App;
