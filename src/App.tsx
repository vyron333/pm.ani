import { Select } from "./Select";
import { ACCENTS, customVars, ratingStyle, type Custom } from "./custom";
import { Releases } from "./Releases";
import { ContinueCard, streamingSamples } from "./ContinueCard";
import { Settings, type SettingsTab, type Theme } from "./Settings";
import { ContinueCarousel, SiteLogo, AnimeTitleLogo, Backdrop } from "./parts";
import { Detail } from "./Detail";
import { Watch } from "./Watch";
import { createResume, readSavedPositions } from "./resume";
import { ListContext, StatusCircle, uiStatus } from "./Status";
import { LatestGrid, UpcomingAgenda } from "./Releases";
import { getEpisodeMeta } from "./services/meta";
import logo from "./assets/logo.svg";
import { slide, useRanked, useFiller } from "./extras";
import { invoke as runNative } from "@tauri-apps/api/core";
import { HoverPreview } from "./HoverPreview";
import { Particles } from "./Particles";
import { Tools, log } from "./debug";
import { useEffect, useMemo, useRef, useState, startTransition } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { start as startDiscordRpc, stop as stopDiscordRpc } from "tauri-plugin-drpc";
import { Activity, ActivityType, Button, Timestamps } from "tauri-plugin-drpc/activity";
import "./App.css";
import { Loader, useBoot } from "./Boot";
import { Profile } from "./Profile";
import { fadeOut } from "./fade";
import { useTextReveal } from "./reveal";
import { getTrending, getLatest, getSeries, type Anime, type RecentEpisode, type SeriesDetails } from "./services/anipm";
import { getAniListCatalogue, getAniListAnime, getUpcomingAiring, type UpcomingAiring, type CatalogueFilters } from "./services/anilist";
import { getKitsuAnimeMetadata } from "./services/kitsu";
import { exchangeMalCode, importAniListLibrary, importMalLibrary, readAniListTokenInput, readMalCodeInput, readMalStateInput, updateAniListProgress, updateMalProgress, updateAniListEntry, removeAniListEntry, updateMalEntry, type MalTokens } from "./services/sync";
import {
  DEFAULT_ANILIST_CLIENT_ID,
  DEFAULT_MAL_CLIENT_ID,
  DEFAULT_MAL_REDIRECT_URI
} from "./config";

type Page = "Home" | "Browse" | "Latest" | "Library" | "Settings";
const nav: [Page, string][] = [["Home", "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"], ["Browse", "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5"], ["Latest", "M12 3a9 9 0 100 18 9 9 0 000-18zM10 8.5l6 3.5-6 3.5z"], ["Library", "M6 3h12v18l-6-4-6 4z"]];
const DISCORD_APP_ID = "1588090605966458934";
const ANIPM_PLAYER_ORIGIN = "https://anipm.pk";
const ANIPM_PLAYER_ORIGINS = new Set([ANIPM_PLAYER_ORIGIN, "https://ani.pm"]);

function safePlayerUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !ANIPM_PLAYER_ORIGINS.has(url.origin)) return undefined;
    url.hostname = "anipm.pk";
    url.searchParams.set("adult", "0");
    return url.toString();
  } catch { return undefined; }
}
function serializeDiscordActivity(activity: Activity): string {
  const parsed: unknown = JSON.parse(activity.toString());
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Discord activity payload must be an object.");
  }
  const payload = parsed as Record<string, unknown>;
  // Rust deserializes the enum by variant name, then serializes its numeric Discord value.
  if (typeof payload.activity_type === "number") {
    const typeNames: Record<number, string> = {
      [ActivityType.Playing]: "Playing",
      [ActivityType.Listening]: "Listening",
      [ActivityType.Watching]: "Watching",
      [ActivityType.Competing]: "Competing",
    };
    const typeName = typeNames[payload.activity_type];
    if (!typeName) throw new Error(`Unsupported Discord activity type: ${payload.activity_type}`);
    payload.type = typeName;
    delete payload.activity_type;
  }
  return JSON.stringify(payload);
}
type Progress = { anime: Anime; episode: number; currentTime?: number; durationSeconds?: number; updatedAt: number };


type CompletedMap = Record<string, number[]>;
function readCompleted(): CompletedMap {
  try { const value = JSON.parse(localStorage.getItem("ani-pm-completed") || "{}"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}
function readProgress(): Progress[] {
  try {
    const value = JSON.parse(localStorage.getItem("ani-pm-progress") || "[]");
    if (!Array.isArray(value)) return [];
    const positions = readSavedPositions();
    return value.map(item => ({
      ...item,
      currentTime: Number.isFinite(item.currentTime) ? item.currentTime : positions[`${item.anime.anilistId}:${item.episode}`] || 0,
    }));
  }
  catch { return []; }
}

function App() {
  const [active, setActive] = useState<Page>("Home");
  const navigatePage = (page: Page) => startTransition(() => setActive(page));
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
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("ani-pm-theme") as Theme) || "dark");
  const [customAccent, setCustomAccent] = useState(() => localStorage.getItem("pm-ani-custom-accent") || "#8eb8ff");
  const [customBackground, setCustomBackground] = useState(() => localStorage.getItem("pm-ani-custom-background") || "#101114");
  const ranked = useRanked();
  const [blur, setBlur] = useState(() => localStorage.getItem("pm-ani-blur") === "true");
  useEffect(() => { localStorage.setItem("pm-ani-blur", String(blur)); }, [blur]);
  const [browseTag, setBrowseTag] = useState("");
  const [look, setLook] = useState<{ glass: boolean; glow: boolean }>(() => ({ glass: false, glow: false, ...JSON.parse(localStorage.getItem("ani-pm-look") || "{}") }));
  useEffect(() => { localStorage.setItem("ani-pm-look", JSON.stringify(look)); }, [look]);
  const [custom, setCustom] = useState<Custom>(() => JSON.parse(localStorage.getItem("ani-pm-custom") || "{}"));
  useEffect(() => { localStorage.setItem("ani-pm-custom", JSON.stringify(custom)); }, [custom]);
  const fillers = useRef(new Set<string>());
  const [skipFiller, setSkipFiller] = useState(() => localStorage.getItem("ani-pm-skip-filler") === "true");
  useEffect(() => { localStorage.setItem("ani-pm-skip-filler", String(skipFiller)); }, [skipFiller]);
  const [autoWatch, setAutoWatch] = useState(0);
  const [particles, setParticles] = useState(() => localStorage.getItem("pm-ani-particles") !== "false");
  useEffect(() => { localStorage.setItem("pm-ani-particles", String(particles)); }, [particles]);
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem("pm-ani-reduced-motion") === "true");
  const [showAnimeLogo, setShowAnimeLogo] = useState(() => localStorage.getItem("pm-ani-show-anime-logo") !== "false");
    useEffect(() => { localStorage.setItem("pm-ani-show-anime-logo", String(showAnimeLogo)); }, [showAnimeLogo]);
  const [trailers, setTrailers] = useState(() => localStorage.getItem("pm-ani-trailers") !== "false");
  useEffect(() => { localStorage.setItem("pm-ani-trailers", String(trailers)); }, [trailers]);

  const [settingsTab, setSettingsTab] = useState<SettingsTab>("Appearance");
  const [selectedScheduleDay, setSelectedScheduleDay] = useState("ALL");
  const discordAppId = DISCORD_APP_ID;
  const [anilistToken, setAnilistToken] = useState(() => localStorage.getItem("pm-ani-anilist-token") || "");
  const [anilistProfile, setAnilistProfile] = useState(() => { try { return JSON.parse(localStorage.getItem("pm-ani-anilist-profile") || "null"); } catch { return null; } });
  const [malCodeInput, setMalCodeInput] = useState("");
  const [malTokens, setMalTokens] = useState<MalTokens | null>(() => { try { return JSON.parse(localStorage.getItem("pm-ani-mal-tokens") || "null"); } catch { return null; } });
  const [malAuthVerifier, setMalAuthVerifier] = useState(() => sessionStorage.getItem("pm-ani-mal-verifier") || "");
  const [syncStatus, setSyncStatus] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [aniPmConnected, setAniPmConnected] = useState(false);
  const [aniPmLoginBusy, setAniPmLoginBusy] = useState(false);
  const [aniPmLoginStatus, setAniPmLoginStatus] = useState("");
  const [syncProgressEnabled, setSyncProgressEnabled] = useState(() => localStorage.getItem("pm-ani-sync-progress-v2") !== "false");
  const [discordEnabled, setDiscordEnabled] = useState(() => localStorage.getItem("pm-ani-discord-enabled-v2") !== "false");
  const [discordStatus, setDiscordStatus] = useState("Not connected");
  const [discordReady, setDiscordReady] = useState(false);
  const discordConnectPromise = useRef<Promise<void> | null>(null);
  const lastDiscordActivity = useRef("");
  const discordActivityStartedAt = useRef<number | null>(null);
  const openRequest = useRef(0);
  const catalogueKey = useRef("");
  const [playbackTime, setPlaybackTime] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [playbackPaused, setPlaybackPaused] = useState(false);
  const lastPresenceTick = useRef(0);
  const playbackAnchor = useRef({ time: 0, duration: 0, updatedAt: 0, paused: false });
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
  const resume = useRef(createResume());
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
      if (recent.status === "fulfilled") setLatest(recent.value);
      else setError(recent.reason?.message || "Could not load latest episodes.");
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
    const key = JSON.stringify([query.trim(), browseFilters]);
    if (key === catalogueKey.current) return;
    let alive = true;
    setCatalogueLoading(true);
    setCatalogueError("");
    const timer = window.setTimeout(() => getAniListCatalogue(1, query.trim(), browseFilters).then(page => {
      if (!alive) return;
      catalogueKey.current = key;
      setResults(page.items); setSearchPage(1); setSearchHasMore(page.hasMore); setSearchTotal(page.total);
    }).catch((e: Error) => { if (alive) { setCatalogueError(e.message); setResults([]); } })
      .finally(() => { if (alive) setCatalogueLoading(false); }), query ? 350 : 0);
    return () => { alive = false; clearTimeout(timer); };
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
    if (!discordEnabled) { setDiscordStatus("Not connected"); return; }
    if (discordReady) return;
    let alive = true;
    const connect = () => {
      const attempt = discordConnectPromise.current || startDiscordRpc(discordAppId);
      discordConnectPromise.current = attempt;
      void attempt
        .then(() => { if (alive) { lastDiscordActivity.current = ""; setDiscordReady(true); setDiscordStatus("Connected to Discord"); } })
        .catch((error: unknown) => { if (alive) setDiscordStatus(`Waiting for Discord: ${String(error)}`); })
        .finally(() => { if (discordConnectPromise.current === attempt) discordConnectPromise.current = null; });
    };
    void connect();
    const retry = window.setInterval(connect, 15000);
    return () => { alive = false; clearInterval(retry); };
  }, [discordEnabled, discordReady]);

  useEffect(() => {
    if (discordEnabled) return;
    lastDiscordActivity.current = "";
    discordActivityStartedAt.current = null;
    setDiscordReady(false);
    void stopDiscordRpc().catch(() => undefined);
  }, [discordEnabled]);

  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => {
      const anchor = playbackAnchor.current;
      if (!anchor.updatedAt || anchor.paused) return;
      const now = Date.now();
      const current = Math.min(anchor.duration, anchor.time + (now - anchor.updatedAt) / 1000);
      setPlaybackTime(Math.floor(current));
      if (now - lastPresenceTick.current >= 15000 && selected) {
        lastPresenceTick.current = now;
        setProgress(old => [{
          anime: selected, episode, currentTime: current,
          durationSeconds: anchor.duration, updatedAt: now,
        }, ...old.filter(item => item.anime.anilistId !== selected.anilistId)]);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [watching, selected, episode]);

  useEffect(() => {
    if (!discordEnabled || !discordReady) return;
    const pageLabel: Record<Page, string> = { Home: "On the home page", Browse: "Browsing anime", Latest: "Checking new releases", Library: "Looking through their library", Settings: "Browsing settings" };
    const activity = new Activity();
    activity.setButton([
      new Button("Watch Anime", "https://github.com/vyron333/pm.ani"),
      new Button("Discord", "https://discord.gg/CtAYFVPmya"),
    ]);
    if (watching && selected) {
      discordActivityStartedAt.current ??= Date.now();
      const timed = playbackDuration > 0 && Number.isFinite(playbackDuration);
      const current = Math.max(0, Math.min(playbackTime, timed ? playbackDuration : playbackTime));
      const remainingMinutes = timed ? Math.ceil(Math.max(0, playbackDuration - current) / 60) : null;
      const remaining = remainingMinutes === null
        ? "-- min left"
        : `${remainingMinutes} min${remainingMinutes === 1 ? "" : "s"} left`;
      activity.setDetails((details?.title || selected.title).slice(0, 128))
        .setState(`${playbackPaused ? "Paused · " : ""}Episode ${episode} · ${remaining}`)
        .setActivity(ActivityType.Watching);
      activity.setTimestamps(new Timestamps(discordActivityStartedAt.current));
    } else {
      discordActivityStartedAt.current = null;
      activity.setDetails(selected ? "Looking at an anime" : pageLabel[active]).setState((selected ? details?.title || selected.title : "ani.pm").slice(0, 128)).setActivity(ActivityType.Playing);
    }
    // A failed update (Discord restarted) drops back to reconnecting instead of staying dead.
    const activityJson = serializeDiscordActivity(activity);
    if (activityJson === lastDiscordActivity.current) return;
    lastDiscordActivity.current = activityJson;
    void runNative("plugin:drpc|set_activity", { activityJson }).catch((error: unknown) => {
      lastDiscordActivity.current = "";
      setDiscordStatus(`Discord connection lost: ${String(error)}`);
      setDiscordReady(false);
    });
  }, [active, discordEnabled, discordReady, watching, selected, details?.title, episode, playbackTime, playbackDuration, playbackPaused]);

  // The floating dock appears when the pointer gets near it; no invisible layer blocks clicks.
  useEffect(() => {
    const move = (event: MouseEvent) => {
      const dock = document.querySelector(".dock");
      if (!dock) return;
      const r = dock.getBoundingClientRect();
      dock.classList.toggle("near", event.clientX > r.left - 90 && event.clientX < r.right + 90 && event.clientY < r.bottom + 90);
    };
    window.addEventListener("mousemove", move, { passive: true });
    return () => window.removeEventListener("mousemove", move);
  }, []);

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
        event.preventDefault(); navigatePage(pages[Number(event.key) - 1]); backFromTitle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, watching]);

  // The ani.pm v1 player SDK reports episode changes and playback time through
  // its documented postMessage protocol. Trust only the active iframe + origin.
  useEffect(() => {
    const onPlayerMessage = (event: MessageEvent) => {
      if (!ANIPM_PLAYER_ORIGINS.has(event.origin) || !playerFrameRef.current || event.source !== playerFrameRef.current.contentWindow) return;
      const message = event.data;
      if (!message || typeof message !== "object") return;

      const markWatched = (numbers: number[]) => {
        if (!watching || !selected) return;
        const id = String(selected.anilistId);
        const done = completed[id] || [];
        if (numbers.every(n => done.includes(n))) return;
        setCompleted(old => ({ ...old, [id]: Array.from(new Set([...(old[id] || []), ...numbers])).sort((a, b) => a - b) }));
        const base = Math.max(0, selected.userList?.progress || 0);
        const marked = new Set([...done, ...Array.from({ length: base }, (_, index) => index + 1), ...numbers]);
        let contiguous = 0;
        while (marked.has(contiguous + 1)) contiguous += 1;
        void pushProgressToConnectedAccounts({ ...selected, malId: selected.malId || details?.malId }, contiguous, true);
      };
      const track = (time: number, duration: number, paused?: boolean) => {
        if (typeof paused === "boolean") {
          playbackAnchor.current.paused = paused;
          setPlaybackPaused(paused);
        }
        if (Number.isFinite(time) && time >= 0 && Number.isFinite(duration) && duration > 0) {
          const now = Date.now();
          playbackAnchor.current = {
            time, duration, updatedAt: now,
            paused: typeof paused === "boolean" ? paused : playbackAnchor.current.paused,
          };
          setPlaybackDuration(duration);
          setPlaybackTime(Math.floor(Math.min(time, duration)));
          if (watching && selected && (paused === true || now - lastPresenceTick.current >= 15000)) {
            lastPresenceTick.current = now;
            setProgress(old => [{
              anime: selected, episode, currentTime: Math.min(time, duration),
              durationSeconds: duration, updatedAt: now,
            }, ...old.filter(item => item.anime.anilistId !== selected.anilistId)]);
          }
          if (time / duration >= 0.75) markWatched([episode]);
        }
      };

      // Progress messages from older embeds.
      if (message.channel === "megacloud" && message.event === "time") track(Number(message.time), Number(message.duration));
      else if (message.type === "watching-log") track(Number(message.currentTime), Number(message.duration));

      if (message.ns !== "anipm.player" || message.v !== 1) return;
      const state = message.data && typeof message.data === "object" ? message.data : {};
      const paused = typeof state.paused === "boolean"
        ? state.paused
        : message.event === "pause" ? true : message.event === "play" ? false : undefined;
      track(Number(state.currentTime), Number(state.duration), paused);
      if (message.event === "ended" || message.event === "complete") markWatched([episode]);

      const reportedEpisode = state.episode ?? state.episodeNumber ?? message.episode;
      if (watching && selected && (reportedEpisode == null || Number(reportedEpisode) === episode)) {
        resume.current(`${selected.anilistId}:${episode}`, Number(state.currentTime), Number(state.duration), time => sendPlayer("seek", { time }));
      }
      if (message.event === "episodechange" || message.event === "ready") {
        const nextNumber = Number(reportedEpisode);
        if (Number.isInteger(nextNumber) && nextNumber > 0 && nextNumber !== episode) {
          // A forward jump completes every episode passed over (Next pressed during the outro).
          if (nextNumber > episode) markWatched(Array.from({ length: nextNumber - episode }, (_, index) => episode + index));
          chooseEpisode(nextNumber, true);
        }
      }
      if (message.event === "languagechange" && (state.lang === "sub" || state.lang === "dub")) {
        setLanguage(state.lang);
      }
    };
    const onFrameLoad = () => {
      playerFrameRef.current?.contentWindow?.postMessage({ ns: "anipm.player", v: 1, id: 1, cmd: "hello" }, ANIPM_PLAYER_ORIGIN);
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

  async function openAnime(opened: Anime, startEpisode?: number) {
    await fadeOut();
    // Cards from "Latest" carry no list data; without it, sync could think nothing was watched.
    const owned = library.find(item => item.anilistId === opened.anilistId);
    const anime: Anime = { ...opened, malId: opened.malId || owned?.malId, userList: owned?.userList || opened.userList };
    const request = ++openRequest.current;
    const stale = () => request !== openRequest.current;
    setSelected(anime); setWatching(false); setDetails(null); setDetailError(""); setDetailLoading(true);
    const saved = progress.find(p => p.anime.anilistId === anime.anilistId);
    const resume = (["WATCHING", "REWATCHING"].includes(uiStatus(anime.userList?.status))) ? (anime.userList?.progress || 0) + 1 : 1;
    const start = startEpisode ?? saved?.episode ?? resume;
    setEpisode(start); setPlayerStartEpisode(start); setLanguage("sub"); setPlayerStartLanguage("sub");

    const [aniData, seriesData] = await Promise.allSettled([getAniListAnime(anime.anilistId), getSeries(anime.anilistId)]);
    if (stale()) return;
    const series = seriesData.status === "fulfilled" ? seriesData.value : null;
    const info: Anime = aniData.status === "fulfilled" ? aniData.value : { ...anime, ...series };
    const count = info.episodes?.total || anime.episodes?.total || 0;
    const listed: NonNullable<SeriesDetails["episodeList"]> = series?.episodeList?.length ? series.episodeList : Array.from({ length: Math.min(count, 2000) }, (_, index) => ({ number: index + 1 }));
    const samples = streamingSamples(info);
    const base: SeriesDetails = {
      ...series, ...info,
      // AniList is the source of truth; ANI.PM supplies what only it knows.
      episodes: { total: count || listed.length, sub: series?.episodes?.sub || 0, dub: series?.episodes?.dub || 0 },
      views: series?.views,
      synopsis: info.synopsis?.trim() || series?.synopsis || anime.synopsis || "",
      banner: info.banner || series?.banner || anime.banner || null,
      poster: info.poster || series?.poster || anime.poster || null,
      episodeList: listed.map(ep => ({ ...ep, title: ep.title || samples.get(ep.number)?.title || null, thumbnail: ep.thumbnail || samples.get(ep.number)?.thumbnail || null })),
    };
    setDetails(base); setDetailLoading(false);
    if (aniData.status === "rejected" && seriesData.status === "rejected") setDetailError((aniData.reason as Error)?.message || "Could not load anime details.");

    void getEpisodeMeta(anime.anilistId, listed.map(ep => ep.number), info.malId || anime.malId).then(meta => {
      if (stale()) return;
      setDetails(current => current && { ...current, episodeList: current.episodeList?.map(ep => {
        const extra = meta.get(ep.number);
        const generic = !ep.title || /^episode \d+$/i.test(ep.title);
        return { ...ep, title: (generic && extra?.title) || ep.title, synopsis: ep.synopsis || extra?.synopsis, thumbnail: ep.thumbnail || extra?.thumbnail, aired: ep.aired || extra?.aired };
      }) });
    });
    // Series description and art: Kitsu first, then MyAnimeList.
    const malId = info.malId || anime.malId || series?.malId;
    if (!base.synopsis || !base.banner) void getKitsuAnimeMetadata(anime.anilistId, malId).then(async extra => {
      let synopsis = extra?.synopsis;
      if (!base.synopsis && !synopsis && malId) synopsis = await fetch(`https://api.jikan.moe/v4/anime/${malId}`).then(r => r.json()).then(r => r?.data?.synopsis).catch(() => null);
      if (!stale()) setDetails(current => current && { ...current, synopsis: current.synopsis || synopsis, banner: current.banner || extra?.banner || null, poster: current.poster || extra?.poster || null });
    });
  }

  function startWatching() {
    if (!selected) return;
    setPlayerStartEpisode(episode); setPlayerStartLanguage(language);
    setWatching(true);
    setPlaybackTime(0);
    setPlaybackDuration(0);
    setPlaybackPaused(false);
    lastPresenceTick.current = 0;
    playbackAnchor.current = { time: 0, duration: 0, updatedAt: 0, paused: false };
    setProgress(old => [{ anime: selected, episode, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
    if (!selected.userList) void pushProgressToConnectedAccounts({ ...selected, malId: selected.malId || details?.malId }, episode - 1, true);
  }
  async function pushProgressToConnectedAccounts(anime: Anime, watchedEpisodes: number, forwardOnly = false) {
    if (!syncProgressEnabled) return;
    const known = library.find(item => item.anilistId === anime.anilistId)?.userList || anime.userList;
    // Automatic syncing never lowers a count; unticking an episode is the only way to do that.
    if (forwardOnly && (watchedEpisodes <= 0 || watchedEpisodes <= (known?.progress || 0))) return;
    setLibrary(current => current.map(item => item.anilistId === anime.anilistId && item.userList ? { ...item, userList: { ...item.userList, progress: watchedEpisodes } } : item));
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
    // Only the player's own next, previous and autoplay skip; picking from the list always plays that episode.
    if (fromPlayer && selected && localStorage.getItem("ani-pm-skip-filler") === "true") {
      const step = number >= episode ? 1 : -1, id = String(selected.anilistId), skipped: number[] = [];
      while (fillers.current.has(`${id}:${number}`) && number + step > 0) { skipped.push(number); number += step; }
      if (skipped.length) {
        fromPlayer = false;
        if (step > 0) setCompleted(old => ({ ...old, [id]: Array.from(new Set([...(old[id] || []), ...skipped])).sort((a, b) => a - b) }));
      }
    }
    if (!fromPlayer && watching && playerFrameRef.current?.contentWindow) {
      playerFrameRef.current.contentWindow.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd: "loadEpisode", args: { episode: number, lang: language } }, ANIPM_PLAYER_ORIGIN);
    } else if (!watching) {
      setPlayerStartEpisode(number);
    }
    setEpisode(number);
    setPlaybackTime(0);
    setPlaybackDuration(0);
    setPlaybackPaused(false);
    lastPresenceTick.current = 0;
    playbackAnchor.current = { time: 0, duration: 0, updatedAt: 0, paused: false };
    if (selected) setProgress(old => [{ anime: selected, episode: number, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
  }
  function neighbourEpisode(direction: 1 | -1) {
    let number = episode + direction;
    while (skipFiller && filler[number] === "FILLER" && number + direction > 0) number += direction;
    return number;
  }
  function stepEpisode(direction: 1 | -1) { chooseEpisode(neighbourEpisode(direction)); }
  function sendPlayer(cmd: string, args?: Record<string, unknown>) {
    playerFrameRef.current?.contentWindow?.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd, args }, ANIPM_PLAYER_ORIGIN);
  }
  function changeLanguage(lang: "sub" | "dub") {
    setLanguage(lang);
    if (playerFrameRef.current?.contentWindow) playerFrameRef.current.contentWindow.postMessage({ ns: "anipm.player", v: 1, id: Date.now(), cmd: "setLanguage", args: { lang } }, ANIPM_PLAYER_ORIGIN);
    else setPlayerStartLanguage(lang);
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
    void pushProgressToConnectedAccounts(selected, contiguous, !alreadyComplete);
  }
  function backFromTitle() { openRequest.current++; setSelected(null); setDetails(null); setWatching(false); }
  function toggleLibrary(anime: Anime) {
    setLibrary(old => old.some(x => x.anilistId === anime.anilistId) ? old.filter(x => x.anilistId !== anime.anilistId) : [...old, anime]);
  }

  async function updateAnimeList(anime: Anime, status: string, score: number | null): Promise<string> {
    const owned = library.find(item => item.anilistId === anime.anilistId);
    if (malTokens && !anime.malId) anime = { ...anime, malId: owned?.malId || (await getAniListAnime(anime.anilistId).catch(() => null))?.malId };
    const updatedAt = Math.floor(Date.now() / 1000);
    const localEntry = { status, progress: status === "REWATCHING" ? 0 : owned?.userList?.progress || anime.userList?.progress || 0, score: score ?? 0, source: "Local" as const, updatedAt };
    const updated: Anime = { ...owned, ...anime, userList: localEntry };
    if (status === "REWATCHING") setCompleted(old => ({ ...old, [String(anime.anilistId)]: [] }));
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
      const message = failures.length
        ? `Saved locally. ${failures.map(failure => failure.reason?.message || "An account sync failed").join(" · ")}`
        : "Saved and synced.";
      setSyncStatus(message);
      return message;
    }
    const message = "Saved locally. Connect an account to sync.";
    setSyncStatus(message);
    return message;
  }

  async function removeAnimeFromLibrary(anime: Anime): Promise<string> {
    setLibrary(current => current.filter(item => item.anilistId !== anime.anilistId));
    if (!anilistToken) {
      const message = "Removed locally. Connect AniList to sync removals.";
      setSyncStatus(message);
      return message;
    }
    try {
      await removeAniListEntry(anilistToken, anime.anilistId);
      const message = "Removed locally and synced with AniList.";
      setSyncStatus(message);
      return message;
    } catch (error) {
      const message = `Removed locally, but AniList removal failed: ${error instanceof Error ? error.message : String(error)}`;
      setSyncStatus(message);
      return message;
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

  async function connectAniPm(identifier: string, password: string) {
    setAniPmLoginBusy(true);
    setAniPmLoginStatus("Connecting to ANI.PM…");
    try {
      await invoke("anipm_login", { identifier, password });
      setAniPmConnected(true);
      setAniPmLoginStatus("ANI.PM accepted the sign-in. This status lasts until the app closes; no credentials or session cookie are saved.");
    } catch (error) {
      setAniPmConnected(false);
      setAniPmLoginStatus(`Could not connect to ANI.PM: ${String(error)}`);
    } finally {
      setAniPmLoginBusy(false);
    }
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

  const initialPlayerEpisode = details?.episodeList?.find(ep => ep.number === playerStartEpisode);
  const playerUrl = safePlayerUrl(initialPlayerEpisode?.embed?.[playerStartLanguage] || (details?.anilistId ? `${ANIPM_PLAYER_ORIGIN}/embed/ani/${details.anilistId}/${playerStartEpisode}/${playerStartLanguage}` : selected?.embed));
  const statusForUi = uiStatus;
  const savedAnime = useMemo(() => library, [library]);
  const libraryGenres = useMemo(() => [...new Set(library.flatMap(item => item.genres || []))].sort((a, b) => a.localeCompare(b)), [library]);
  const libraryYears = useMemo(() => [...new Set(library.map(item => item.year).filter((year): year is number => typeof year === "number"))].sort((a, b) => b - a), [library]);
  const librarySeasons = useMemo(() => [...new Set(library.map(item => item.season).filter((season): season is string => Boolean(season)))].sort(), [library]);
  const libraryFormats = useMemo(() => [...new Set(library.map(item => item.format).filter((format): format is string => Boolean(format)))].sort(), [library]);
  const filteredLibrary = useMemo(() => {
    const normalizedSearch = librarySearch.trim().toLowerCase();
    const statusAliases: Record<string, string[]> = {
      WATCHING: ["CURRENT", "WATCHING", "REPEATING", "REWATCHING"], COMPLETED: ["COMPLETED"], ON_HOLD: ["PAUSED", "ON_HOLD"],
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
    const aliases: Record<string, string[]> = { WATCHING: ["CURRENT", "WATCHING", "REPEATING", "REWATCHING"], COMPLETED: ["COMPLETED"], ON_HOLD: ["PAUSED", "ON_HOLD"], DROPPED: ["DROPPED"], PLAN_TO_WATCH: ["PLANNING", "PLAN_TO_WATCH"] };
    return Object.fromEntries(Object.entries(aliases).map(([key, values]) => [key, library.filter(item => values.includes(String(item.userList?.status || "").toUpperCase())).length]));
  }, [library]);

  const browseBy = (name: string) => slide("page", 1, () => {
    resetBrowseFilters(); setQuery(""); backFromTitle(); navigatePage("Browse");
    const genres = ["Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror", "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"];
    if (genres.includes(name)) setBrowseGenre(name); else setBrowseTag(name);
  });

  const playEpisode = (number: number) => {
    if (!selected) return;
    setEpisode(number); setPlayerStartEpisode(number); setPlayerStartLanguage(language); setWatching(true);
    setPlaybackTime(0); setPlaybackDuration(0); setPlaybackPaused(false); lastPresenceTick.current = 0;
    playbackAnchor.current = { time: 0, duration: 0, updatedAt: 0, paused: false };
    setProgress(old => [{ anime: selected, episode: number, updatedAt: Date.now() }, ...old.filter(item => item.anime.anilistId !== selected.anilistId)]);
    window.scrollTo(0, 0);
  };

  const renderAnime = (items: Anime[], preview = false) => <div className="anime-grid browse-poster-grid">{items.map(item => { const card = <button className="anime-card" key={item.anilistId} onClick={() => openAnime(item)}>
    <div className="poster">{item.poster && <img src={item.poster} alt={item.title} loading="lazy" />}<span className="poster-genre">{item.format || "ANIME"}</span>{item.year && <span className="poster-year">{item.year}</span>}<span className="poster-open">↗</span>{item.score != null && <span className="poster-rating" style={ratingStyle(item.score)}>★ {item.score.toFixed(1)}</span>}</div>
    <div className="card-info"><h3>{item.title}</h3>{item.userList && <p>{item.userList.source !== "Local" && <SiteLogo name={item.userList.source === "MAL" ? "MyAnimeList" : "AniList"} />}{`${statusForUi(item.userList.status).replace(/_/g, " ")} · ${item.userList.progress}${item.episodes?.total ? `/${item.episodes.total}` : ""} eps${item.userList.score ? ` · My score ${item.userList.score}` : ""}`}</p>}</div>
  </button>; const tile = <div className="sc-wrap" key={item.anilistId}>{card}<StatusCircle anime={item} /></div>; return preview ? <HoverPreview key={item.anilistId} anime={item} saved={library.some(x => x.anilistId === item.anilistId)} onOpen={() => openAnime(item)} onWatch={() => { setAutoWatch(item.anilistId); openAnime(item); }} onSave={() => toggleLibrary(item)}>{tile}</HoverPreview> : tile; })}</div>;

  useEffect(() => { resume.current.reset(); }, [selected?.anilistId, episode, watching]);

  const filler = useFiller(watching ? selected?.title : undefined);
  useEffect(() => {
    if (selected) for (const [number, kind] of Object.entries(filler)) if (kind === "FILLER") fillers.current.add(`${selected.anilistId}:${number}`);
  }, [filler, selected?.anilistId]);

  useEffect(() => {
    if (!autoWatch || detailLoading) return;
    if (selected?.anilistId === autoWatch && !detailError) startWatching();
    setAutoWatch(0);
  }, [autoWatch, selected, detailLoading, detailError]);

  useEffect(() => {
    for (const message of [error, catalogueError, scheduleError, detailError]) if (message) log("app", message);
  }, [error, catalogueError, scheduleError, detailError]);

  const accent = custom.accent || (theme === "custom" ? customAccent : ACCENTS[theme]);
  const { stage, duration } = useBoot(!loading && (featured.length > 0 || !trending.length),
    [...featured.map(f => f.banner || f.poster), ...latest.slice(0, 12).map(f => f.poster)]);
  useTextReveal(`${active}|${latestView}|${settingsTab}|${selected?.anilistId ?? ""}|${watching}`, stage !== "boot");
  // Watching something that has no list status files it under Watching; any existing status is left alone.
  useEffect(() => {
    if (!watching || !selected) return;
    const owned = library.find(item => item.anilistId === selected.anilistId);
    if (!(owned?.userList?.status || selected.userList?.status)) void updateAnimeList(selected, "WATCHING", null);
  }, [watching, selected?.anilistId]);
  const [first, setFirst] = useState(true);
  const opened = useRef("");
  useEffect(() => {
    const view = `${active}|${selected?.anilistId ?? ""}|${watching}`;
    if (stage !== "done" || !opened.current) opened.current = view; else if (opened.current !== view) setFirst(false);
  }, [stage, active, selected, watching]);

  // The embed's documented `color` option (hex without #) keeps the player on the app's accent.
  const themedPlayerUrl = playerUrl && /^#[0-9a-f]{6}$/i.test(accent) ? `${playerUrl}&color=${accent.slice(1)}` : playerUrl;

  return <ListContext.Provider value={{
    get: id => library.find(item => item.anilistId === id)?.userList?.status || "",
    has: id => library.some(item => item.anilistId === id),
    set: (anime, status) => updateAnimeList(anime, status, library.find(item => item.anilistId === anime.anilistId)?.userList?.score || null),
    remove: removeAnimeFromLibrary,
  }}><Loader stage={stage} duration={duration} /><div inert={stage === "boot" || stage === "paint"} className={`app stage-${stage}${first ? " first" : ""} theme-${theme}${look.glass ? " liquid" : ""}${look.glow ? " text-glow" : ""}${reducedMotion ? " reduce-motion" : ""}`} style={{ ["--accent" as any]: accent, ["--accent-strong" as any]: accent, ["--custom-bg" as any]: customBackground, ...customVars(custom) }}>
    {particles && !reducedMotion && !watching && active === "Home" && <Particles shape={custom.shape || "dots"} color={custom.particles || accent} count={Number(custom.count) || 70} size={Number(custom.size) || 1} speed={Number(custom.speed) || 1} />}
    <Tools page={active} saved={library.length} />
    <main className="main"><header className="topbar dock"><button className="brand-home" onClickCapture={e => { if (!reducedMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches) e.currentTarget.querySelector(".spark")?.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 700, easing: "cubic-bezier(.22,.8,.24,1)" }); }} onClick={() => slide("page", -1, () => { navigatePage("Home"); setQuery(""); backFromTitle(); })}><svg className="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" /></svg><img src={logo} alt="ANI.PM" /></button><nav>{nav.slice(0, 2).map(([name, icon]) => <button key={name} title={name} aria-label={name} className={`nav-item ${active === name ? "active" : ""}`} onClick={() => slide("page", nav.findIndex(n => n[0] === name) - nav.findIndex(n => n[0] === active), () => { navigatePage(name); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span className="nav-text">{name}</span></button>)}</nav><nav>{nav.slice(2, 3).map(([name, icon]) => <button key={name} title={name} aria-label={name} className={`nav-item ${active === name && latestView === "recent" ? "active" : ""}`} onClick={() => slide("page", nav.findIndex(n => n[0] === name) - nav.findIndex(n => n[0] === active), () => { navigatePage(name); setLatestView("recent"); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span className="nav-text">{name}</span></button>)}<button title="Upcoming" aria-label="Upcoming" className={`nav-item ${active === "Latest" && latestView === "schedule" ? "active" : ""}`} onClick={() => slide("page", 1, () => { navigatePage("Latest"); setLatestView("schedule"); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/></svg><span className="nav-text">Upcoming</span></button>{nav.slice(3).map(([name, icon]) => <button key={name} title={name} aria-label={name} className={`nav-item ${active === name ? "active" : ""}`} onClick={() => slide("page", nav.findIndex(n => n[0] === name) - nav.findIndex(n => n[0] === active), () => { navigatePage(name); setQuery(""); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span className="nav-text">{name}</span></button>)}</nav><button title="Settings" aria-label="Settings" className={`nav-item dock-settings ${active === "Settings" ? "active" : ""}`} onClick={() => slide("page", 1, () => { navigatePage("Settings"); backFromTitle(); })}><svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6"/></svg></button><label className="search"><span>⌕</span><input ref={searchInputRef} value={query} onFocus={() => { navigatePage("Browse"); backFromTitle(); }} onChange={e => { setQuery(e.target.value); navigatePage("Browse"); backFromTitle(); }} placeholder="Search titles..." /><kbd>⌘ K</kbd></label><Profile /></header>
    <div className="content">
      {selected ? watching ? <Watch anime={selected} details={details} episode={episode} language={language} inLibrary={library.some(x => x.anilistId === selected.anilistId)}
          player={playerUrl ? <iframe ref={playerFrameRef} className="video-player" src={themedPlayerUrl} title={`${selected.title} episode ${episode}`} allowFullScreen allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock" /> : <div className="empty">No player URL is available for this episode.</div>}
          completed={completed[String(selected.anilistId)] || []} blur={blur} setBlur={setBlur} skipFiller={skipFiller} setSkipFiller={setSkipFiller} kinds={filler} showLogo={showAnimeLogo}
          onBack={() => setWatching(false)} onPlay={chooseEpisode} onStep={stepEpisode} nextEpisode={neighbourEpisode(1)} onCommand={sendPlayer} position={() => resume.current.position()} onLanguage={changeLanguage} onComplete={toggleEpisodeCompleted} onLibrary={() => toggleLibrary(selected)} onBrowse={browseBy}
          onFullscreen={() => { const frame = playerFrameRef.current as any; void (frame?.requestFullscreen || frame?.webkitRequestFullscreen)?.call(frame); }} /> : <Detail anime={selected} details={details} loading={detailLoading} error={detailError} entry={library.find(x => x.anilistId === selected.anilistId)} episode={episode}
          continuing={progress.some(p => p.anime.anilistId === selected.anilistId) || selected.userList?.status === "CURRENT" || selected.userList?.status === "WATCHING"}
          completed={completed[String(selected.anilistId)] || []} blur={blur} setBlur={setBlur} trailer={trailers && !reducedMotion} showLogo={showAnimeLogo}
          backLabel={active} onBack={backFromTitle} onWatch={startWatching} onPlay={playEpisode} onComplete={toggleEpisodeCompleted} onLibrary={() => toggleLibrary(selected)}
          onList={(status, score) => void updateAnimeList(selected, status, score)} onBrowse={browseBy} onOpen={item => void openAnime(item)} />
      : active === "Browse" ? <section className="browse-section"><div className="section-heading browse-results-heading"><div><span className="section-overline"><SiteLogo name="AniList" />ANILIST CATALOGUE</span><h1>{query.trim() ? `Results for “${query.trim()}”` : "Explore anime"}</h1><p className="browse-hint">Filter the catalogue by genre, season, year, format, release status and score.</p></div><span className="result-count">{searchTotal ? `${searchTotal.toLocaleString()} TITLES` : "POPULAR PICKS"}</span></div>{browseTag && <button className="tag-chip" onClick={() => setBrowseTag("")}>Tag: {browseTag} ✕</button>}<div className="browse-filter-panel"><div className="browse-filter-heading"><strong>Filters</strong><button className="library-reset" onClick={resetBrowseFilters}>Clear filters</button></div><div className="browse-filter-grid"><label><span>Genre</span><Select value={browseGenre} onChange={e => setBrowseGenre(e.target.value)}><option value="ALL">All genres</option>{["Action","Adventure","Comedy","Drama","Ecchi","Fantasy","Hentai","Horror","Mahou Shoujo","Mecha","Music","Mystery","Psychological","Romance","Sci-Fi","Slice of Life","Sports","Supernatural","Thriller"].filter(g => g !== "Hentai").map(g => <option key={g} value={g}>{g}</option>)}</Select></label><label><span>Season</span><Select value={browseSeason} onChange={e => setBrowseSeason(e.target.value)}><option value="ALL">Any season</option><option value="WINTER">Winter</option><option value="SPRING">Spring</option><option value="SUMMER">Summer</option><option value="FALL">Fall</option></Select></label><label><span>Year</span><Select value={browseYear} onChange={e => setBrowseYear(e.target.value)}><option value="ALL">Any year</option>{Array.from({length: 36}, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={String(y)}>{y}</option>)}</Select></label><label><span>Format</span><Select value={browseFormat} onChange={e => setBrowseFormat(e.target.value)}><option value="ALL">All formats</option><option value="TV">TV</option><option value="TV_SHORT">TV Short</option><option value="MOVIE">Movie</option><option value="SPECIAL">Special</option><option value="OVA">OVA</option><option value="ONA">ONA</option><option value="MUSIC">Music</option></Select></label><label><span>Release status</span><Select value={browseStatus} onChange={e => setBrowseStatus(e.target.value)}><option value="ALL">Any status</option><option value="RELEASING">Releasing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Not yet released</option><option value="HIATUS">Hiatus</option><option value="CANCELLED">Cancelled</option></Select></label><label><span>Minimum score</span><Select value={browseMinimumScore} onChange={e => setBrowseMinimumScore(e.target.value)}><option value="0">Any score</option><option value="5">5+</option><option value="6">6+</option><option value="7">7+</option><option value="8">8+</option><option value="9">9+</option></Select></label><label><span>Minimum popularity</span><Select value={browseMinimumPopularity} onChange={e => setBrowseMinimumPopularity(e.target.value)}><option value="0">Any popularity</option><option value="1000">1,000+</option><option value="10000">10,000+</option><option value="50000">50,000+</option><option value="100000">100,000+</option></Select></label><label><span>Sort by</span><Select value={browseSort} onChange={e => setBrowseSort(e.target.value)}><option value="POPULARITY">Most popular</option><option value="SCORE">Highest rated</option><option value="TRENDING">Trending</option><option value="NEWEST">Newest</option><option value="TITLE">Title A–Z</option></Select></label></div></div>{catalogueLoading && !results.length ? <p className="empty">Loading the AniList catalogue…</p> : catalogueError ? <p className="empty">Could not load catalogue: {catalogueError}</p> : results.length ? <>{renderAnime(results, true)}<div ref={searchSentinel} className="catalogue-loader">{moreLoading ? "Loading more titles…" : searchHasMore ? "Scroll to load more titles" : `Showing ${results.length} titles`}</div></> : <p className="empty">No matching titles. Try changing your filters.</p>}</section>
       : active === "Home" ? <><section className="featured-section">
        {loading || !featured.length ? <div className="featured-loading">{loading ? "Finding this week's trending anime…" : trending.length ? "Loading featured artwork…" : error ? `Could not load: ${error}. Check your connection and restart the app.` : "No featured titles right now."}</div> : <><article className="featured-hero">
          <Backdrop image={featured[featuredIndex]?.banner || featured[featuredIndex]?.poster} trailer={trailers && !reducedMotion ? featured[featuredIndex]?.trailer : null} />
          <div className="featured-copy" key={featuredIndex}><AnimeTitleLogo id={featured[featuredIndex].anilistId} title={featured[featuredIndex].title} fallback={<h2>{featured[featuredIndex].title}</h2>} /><div className="featured-meta">{featured[featuredIndex]?.score != null && <span className="featured-score" style={ratingStyle(featured[featuredIndex].score!)}>★ {featured[featuredIndex].score!.toFixed(1)}</span>}<span><SiteLogo name="AniList" />AniList</span>{featured[featuredIndex]?.year && <span>{featured[featuredIndex].year}</span>}{featured[featuredIndex]?.format && <span>{featured[featuredIndex].format}</span>}{featured[featuredIndex]?.episodes?.total && <span>{featured[featuredIndex].episodes.total} episodes</span>}</div>
            <div className="featured-genres"><div>{(featured[featuredIndex]?.genres || []).slice(0,4).map(genre => <button className="featured-genre" key={genre} onClick={() => browseBy(genre)}>{genre}</button>)}</div></div>
            <p>{(featured[featuredIndex]?.synopsis || "Discover a series from this week's trending selection.").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").slice(0, 260)}{(featured[featuredIndex]?.synopsis || "").length > 260 ? "…" : ""}</p>
            <div className="featured-actions"><button className="watch-button" onClick={() => openAnime(featured[featuredIndex])}>▶ View anime</button><StatusCircle anime={featured[featuredIndex]} variant="button" className="featured-secondary" /></div>
          </div><div className="featured-arrows"><button aria-label="Previous featured anime" onClick={() => slide("hero", -1, () => setFeaturedIndex(index => (index - 1 + featured.length) % featured.length))}>‹</button><button aria-label="Next featured anime" onClick={() => slide("hero", 1, () => setFeaturedIndex(index => (index + 1) % featured.length))}>›</button></div>
        </article><div className="hero-dots">{featured.map((item, index) => <button key={item.anilistId} aria-label={`Show ${item.title}`} title={item.title} className={index === featuredIndex ? "selected" : ""} onClick={() => slide("hero", 1, () => setFeaturedIndex(index))}>{index === featuredIndex && <i onAnimationEnd={() => slide("hero", 1, () => setFeaturedIndex((index + 1) % featured.length))} />}</button>)}</div></>}
        </section>
        <div className="home-cols"><div className="home-main">{progress.length > 0 && <section className="section"><div className="section-heading"><h2>Continue watching</h2></div><ContinueCarousel>{progress.slice(0, 12).map(p => <ContinueCard key={p.anime.anilistId} anime={p.anime} episode={p.episode} currentTime={p.currentTime} durationSeconds={p.durationSeconds} blur={blur} onPlay={() => { setAutoWatch(p.anime.anilistId); openAnime(p.anime, p.episode); }} onRemove={() => setProgress(old => old.filter(x => x.anime.anilistId !== p.anime.anilistId))} />)}</ContinueCarousel></section>}<section className="section"><div className="section-heading"><div><span className="section-overline">WHAT PEOPLE ARE WATCHING</span><h2>Trending now</h2></div><button className="view-all" onClick={() => navigatePage("Browse")}>Browse titles</button></div>{loading ? <p className="empty">Loading trending anime…</p> : error ? <p className="empty">{error}</p> : renderAnime(trending.slice(4, 16), true)}</section><section className="section"><div className="section-heading"><h2>All time popular</h2></div>{renderAnime(ranked.popular, true)}</section><section className="section"><div className="section-heading"><h2>Top rated</h2></div>{renderAnime(ranked.top, true)}</section></div><div className="home-side"><aside className="top-rail"><h2>Top trending</h2>{trending.slice(0,10).map((item, i) => <button key={item.anilistId} style={{ animationDelay: `${i * 60}ms` }} onClick={() => openAnime(item)}><b>{i + 1}</b>{item.poster && <img src={item.poster} alt="" loading="lazy" />}<span><strong>{item.title}</strong><small>{item.score != null && <em style={ratingStyle(item.score)}>★ {item.score.toFixed(1)}</em>} {item.format && <span className="type-chip">{item.format.replace("_", " ")}</span>}</small></span></button>)}{!trending.length && <p className="empty">{loading ? "Loading…" : error || "Nothing to show yet."}</p>}</aside><aside className="top-rail up-rail"><header><h2>Upcoming releases</h2><button className="view-all" onClick={() => { navigatePage("Latest"); setLatestView("schedule"); }}>View all</button></header><UpcomingAgenda items={upcoming.slice(0, 6)} open={openAnime} />{!upcoming.length && <p className="empty">{loading ? "Loading…" : scheduleError || "Nothing scheduled."}</p>}</aside></div></div>
        <section className="lc-home"><header><h2>Latest Episodes</h2><button className="view-all" onClick={() => { navigatePage("Latest"); setLatestView("recent"); }}>View All ›</button></header><LatestGrid latest={latest} open={openAnime} max={12} />{!latest.length && <p className="empty">{loading ? "Loading…" : error || "No episodes found."}</p>}</section></>
      : active === "Latest" ? <Releases view={latestView} setView={setLatestView} latest={latest} upcoming={visibleUpcoming} days={scheduleDays} day={selectedScheduleDay} setDay={setSelectedScheduleDay} open={openAnime} loading={loading} error={error} scheduleError={scheduleError} />
      : active === "Library" ? <section className="section library-page"><div className="section-heading"><div><span className="section-overline">YOUR COLLECTION</span><h2>My library</h2><p className="browse-hint">{filteredLibrary.length} of {savedAnime.length} titles · synced from your connected accounts</p></div></div>{savedAnime.length ? <><div className="library-status-tabs"><button className={libraryStatusFilter === "ALL" ? "selected" : ""} onClick={() => setLibraryStatusFilter("ALL")}>All <span>{savedAnime.length}</span></button><button className={libraryStatusFilter === "WATCHING" ? "selected" : ""} onClick={() => setLibraryStatusFilter("WATCHING")}>Watching <span>{libraryStatusCounts.WATCHING || 0}</span></button><button className={libraryStatusFilter === "COMPLETED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("COMPLETED")}>Completed <span>{libraryStatusCounts.COMPLETED || 0}</span></button><button className={libraryStatusFilter === "ON_HOLD" ? "selected" : ""} onClick={() => setLibraryStatusFilter("ON_HOLD")}>On hold <span>{libraryStatusCounts.ON_HOLD || 0}</span></button><button className={libraryStatusFilter === "DROPPED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("DROPPED")}>Dropped <span>{libraryStatusCounts.DROPPED || 0}</span></button><button className={libraryStatusFilter === "PLAN_TO_WATCH" ? "selected" : ""} onClick={() => setLibraryStatusFilter("PLAN_TO_WATCH")}>Plan to watch <span>{libraryStatusCounts.PLAN_TO_WATCH || 0}</span></button><button className={libraryStatusFilter === "UNASSIGNED" ? "selected" : ""} onClick={() => setLibraryStatusFilter("UNASSIGNED")}>Unassigned</button></div><div className="library-filters"><input aria-label="Search your library" value={librarySearch} onChange={e => setLibrarySearch(e.target.value)} placeholder="Search your library…"/><Select aria-label="Filter by genre" value={libraryGenreFilter} onChange={e => setLibraryGenreFilter(e.target.value)}><option value="ALL">All genres</option>{libraryGenres.map(genre => <option key={genre} value={genre}>{genre}</option>)}</Select><Select aria-label="Filter by year" value={libraryYearFilter} onChange={e => setLibraryYearFilter(e.target.value)}><option value="ALL">All years</option>{libraryYears.map(year => <option key={year} value={String(year)}>{year}</option>)}</Select><Select aria-label="Filter by season" value={librarySeasonFilter} onChange={e => setLibrarySeasonFilter(e.target.value)}><option value="ALL">All seasons</option>{librarySeasons.map(season => <option key={season} value={season.toUpperCase()}>{season}</option>)}</Select><Select aria-label="Filter by format" value={libraryFormatFilter} onChange={e => setLibraryFormatFilter(e.target.value)}><option value="ALL">All formats</option>{libraryFormats.map(format => <option key={format} value={format.toUpperCase()}>{format}</option>)}</Select><Select aria-label="Sort library" value={librarySort} onChange={e => setLibrarySort(e.target.value)}><option value="UPDATED">Recently updated</option><option value="TITLE">Title A–Z</option><option value="SCORE">Highest score</option><option value="YEAR">Newest year</option></Select><button className="library-reset" onClick={() => { setLibraryStatusFilter("ALL"); setLibraryGenreFilter("ALL"); setLibraryYearFilter("ALL"); setLibrarySeasonFilter("ALL"); setLibraryFormatFilter("ALL"); setLibrarySort("UPDATED"); setLibrarySearch(""); }}>Reset filters</button></div>{filteredLibrary.length ? renderAnime(filteredLibrary, true) : <p className="empty">No titles match these filters. Try changing or resetting them.</p>}</> : <p className="empty">Your library is empty. Connect AniList or MyAnimeList in Settings, or add anime manually from Browse.</p>}</section>
      : <Settings tab={settingsTab} setTab={setSettingsTab}
          appearance={{ theme, setTheme, custom, setCustom, customBackground, setCustomBackground, customAccent, setCustomAccent, reducedMotion, setReducedMotion, showAnimeLogo, setShowAnimeLogo, trailers, setTrailers, look, setLook, particles, setParticles }}
          accounts={{ syncProgressEnabled, setSyncProgressEnabled, syncBusy, syncStatus, anilistConnected: Boolean(anilistToken), anilistName: anilistProfile?.name, connectAniList, disconnectAniList, syncAniListNow, malConnected: Boolean(malTokens), beginMalLogin, disconnectMal, syncMalNow, aniPmConnected, aniPmLoginBusy, aniPmLoginStatus, connectAniPm }}
          discord={{ enabled: discordEnabled, setEnabled: setDiscordEnabled, connected: discordEnabled && discordReady, status: discordStatus }} />}
      <footer className="footer"><span>ANI.PM</span><button className="footer-link" onClick={() => void openUrl("https://github.com/vyron333/pm.ani")}>github.com/vyron333/pm.ani</button><span>Media provided by ANI.PM · Unofficial third-party client</span></footer>
    </div></main></div></ListContext.Provider>;
}
export default App;
