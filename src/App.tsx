import { useEffect, useMemo, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { start as startDiscordRpc, stop as stopDiscordRpc, setActivity as setDiscordActivity, clearActivity as clearDiscordActivity } from "tauri-plugin-drpc";
import { Activity, Timestamps } from "tauri-plugin-drpc/activity";
import "./App.css";
import { getTrending, getLatest, getSeries, type Anime, type RecentEpisode, type SeriesDetails } from "./services/anipm";
import { getAniListCatalogue, getAniListAnime, getUpcomingAiring, type UpcomingAiring } from "./services/anilist";
import { getKitsuEpisodes } from "./services/kitsu";

type Page = "Home" | "Browse" | "Latest" | "Library" | "Settings";
const nav: [Page, string][] = [["Home", "⌂"], ["Browse", "◫"], ["Latest", "◷"], ["Library", "▤"]];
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
  const [latest, setLatest] = useState<RecentEpisode[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingAiring[]>([]);
  const [latestView, setLatestView] = useState<"recent" | "schedule">("recent");
  const [scheduleError, setScheduleError] = useState("");
  const [results, setResults] = useState<Anime[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">(() => localStorage.getItem("ani-pm-theme") === "light" ? "light" : "dark");
  const [discordAppId, setDiscordAppId] = useState(() => localStorage.getItem("pm-ani-discord-app-id") || "");
  const [discordEnabled, setDiscordEnabled] = useState(() => localStorage.getItem("pm-ani-discord-enabled") === "true");
  const [discordStatus, setDiscordStatus] = useState("Not connected");
  const [watchStartedAt, setWatchStartedAt] = useState(Date.now());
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
  const [language, setLanguage] = useState<"sub" | "dub">("sub");
  const [library, setLibrary] = useState<Anime[]>(() => {
    try { const data = JSON.parse(localStorage.getItem("ani-pm-library") || "[]"); return Array.isArray(data) ? data.filter((x: any) => x && typeof x.anilistId === "number") : []; }
    catch { return []; }
  });
  const [progress, setProgress] = useState<Progress[]>(readProgress);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const playerFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [completed, setCompleted] = useState<CompletedMap>(readCompleted);
  const searchSentinel = useRef<HTMLDivElement | null>(null);
  const requestLock = useRef(false);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([getTrending(), getLatest(), getUpcomingAiring(7)]).then(([top, recent, airing]) => {
      if (!alive) return;
      if (top.status === "fulfilled") setTrending(top.value); else setError(top.reason?.message || "Could not load trending titles.");
      if (recent.status === "fulfilled") setLatest(recent.value); else setError(recent.reason?.message || "Could not load latest episodes.");
      if (airing.status === "fulfilled") setUpcoming(airing.value);
      else setScheduleError(airing.reason?.message || "Could not load the upcoming schedule.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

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
    getAniListCatalogue(1, query.trim()).then(page => {
      if (alive) {
        setResults(page.items);
        setSearchPage(1);
        setSearchHasMore(page.hasMore);
        setSearchTotal(page.total);
      }
    }).catch((e: Error) => { if (alive) { setCatalogueError(e.message); setResults([]); } })
      .finally(() => { if (alive) setCatalogueLoading(false); });
    return () => { alive = false; };
  }, [query, active]);

  useEffect(() => { localStorage.setItem("ani-pm-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("pm-ani-discord-app-id", discordAppId); }, [discordAppId]);
  useEffect(() => { localStorage.setItem("pm-ani-discord-enabled", String(discordEnabled)); }, [discordEnabled]);

  // Discord Rich Presence is optional and only runs when the user supplies an app ID.
  useEffect(() => {
    let alive = true;
    if (!discordEnabled || !/^\\d{17,20}$/.test(discordAppId.trim())) {
      setDiscordStatus(discordEnabled ? "Enter a valid Discord Application ID" : "Not connected");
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
    if (!discordEnabled || !/^\\d{17,20}$/.test(discordAppId.trim()) || discordStatus !== "Connected to Discord") return;
    if (!watching || !selected) {
      void clearDiscordActivity().catch(() => undefined);
      return;
    }
    const activity = new Activity()
      .setState(`Watching ${selected.title} · Episode ${episode}`)
      .setTimestamps(new Timestamps(watchStartedAt));
    void setDiscordActivity(activity).catch((error: unknown) => setDiscordStatus(`Presence update failed: ${String(error)}`));
  }, [discordEnabled, discordAppId, discordStatus, watching, selected, episode, watchStartedAt]);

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

  // Some embed providers emit postMessage events when autoplay advances. Listen only
  // to messages sent by our active iframe; unsupported providers safely fall back to
  // the in-app episode controls.
  useEffect(() => {
    const onPlayerMessage = (event: MessageEvent) => {
      if (!playerFrameRef.current || event.source !== playerFrameRef.current.contentWindow) return;
      let payload: any = event.data;
      if (typeof payload === "string") { try { payload = JSON.parse(payload); } catch { payload = { type: payload }; } }
      const signal = typeof payload === "string" ? payload : [payload?.type, payload?.event, payload?.action, payload?.name].filter(Boolean).join(" ");
      if (!/ended|episode.?end|next.?episode|autoplay.?next|playnext/i.test(String(signal))) return;
      const next = Number(payload?.episode ?? payload?.episodeNumber ?? payload?.number);
      const ordered = details?.episodeList?.map(ep => ep.number) || [];
      const nextNumber = Number.isFinite(next) && next > episode ? next : ordered[ordered.indexOf(episode) + 1];
      if (nextNumber) chooseEpisode(nextNumber);
    };
    window.addEventListener("message", onPlayerMessage);
    return () => window.removeEventListener("message", onPlayerMessage);
  }, [details, episode, selected]);

  async function loadMoreSearch() {
    const q = query.trim();
    if (requestLock.current || moreLoading || !searchHasMore) return;
    requestLock.current = true; setMoreLoading(true);
    try {
      const page = await getAniListCatalogue(searchPage + 1, q);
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
    setEpisode(startEpisode ?? saved?.episode ?? 1); setLanguage("sub");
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
        title: ep.title || kitsu?.title || sample?.title?.replace(/^.*?(?:episode|ep\\.?|#)\\s*\\d+\\s*[-:：]?\\s*/i, "").trim() || null,
        synopsis: ep.synopsis || kitsu?.synopsis || null,
        thumbnail: ep.thumbnail || kitsu?.thumbnail || sample?.thumbnail || null,
        aired: ep.aired || kitsu?.aired || null,
        runtimeSeconds: ep.runtimeSeconds || (kitsu?.runtimeMinutes ? kitsu.runtimeMinutes * 60 : null),
      };
    });
    setDetails({ ...catalogueDetails, ...(seriesDetails || {}), episodeList });
    if (aniData.status === "rejected" && seriesData.status === "rejected") setDetailError((aniData.reason as Error)?.message || "Could not load anime details.");
    const desired = startEpisode ?? saved?.episode;
    const chosen = desired ? seriesDetails?.episodeList?.find(ep => ep.number === desired) : seriesDetails?.episodeList?.[0];
    setEpisode(chosen?.number ?? desired ?? seriesDetails?.episodeList?.[0]?.number ?? 1);
    setDetailLoading(false);
  }

  function startWatching() {
    if (!selected) return;
    setWatching(true);
    setWatchStartedAt(Date.now());
    setProgress(old => [{ anime: selected, episode, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
  }
  function chooseEpisode(number: number) {
    if (selected && number > episode) {
      setCompleted(old => ({ ...old, [String(selected.anilistId)]: Array.from(new Set([...(old[String(selected.anilistId)] || []), episode])) }));
    }
    setEpisode(number);
    setWatchStartedAt(Date.now());
    if (selected) setProgress(old => [{ anime: selected, episode: number, updatedAt: Date.now() }, ...old.filter(p => p.anime.anilistId !== selected.anilistId)]);
  }
  function toggleEpisodeCompleted(number: number) {
    if (!selected) return;
    const id = String(selected.anilistId);
    setCompleted(old => {
      const list = old[id] || [];
      return { ...old, [id]: list.includes(number) ? list.filter(n => n !== number) : [...list, number].sort((a,b) => a-b) };
    });
  }
  function backFromTitle() { setSelected(null); setDetails(null); setWatching(false); }
  function removeFromContinue(anilistId: number) { setProgress(old => old.filter(item => item.anime.anilistId !== anilistId)); }
  function toggleLibrary(anime: Anime) {
    setLibrary(old => old.some(x => x.anilistId === anime.anilistId) ? old.filter(x => x.anilistId !== anime.anilistId) : [...old, anime]);
  }

  const currentEpisode = details?.episodeList?.find(ep => ep.number === episode);
  const visibleUpcoming = upcoming;
  const formatScheduleDate = (timestamp: number) => new Date(timestamp * 1000).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const playerUrl = currentEpisode?.embed?.[language] || (details?.anilistId ? `https://ani.pm/embed/ani/${details.anilistId}/${episode}/${language}` : selected?.embed);
  const savedAnime = useMemo(() => library, [library]);

  const ratingTone = (score?: number | null) => score == null ? "" : score >= 7.5 ? "rating-great" : score >= 6.5 ? "rating-good" : score >= 5.5 ? "rating-mid" : score >= 4.5 ? "rating-low" : "rating-poor";
  const renderAnime = (items: Anime[]) => <div className="anime-grid browse-poster-grid">{items.map(item => <button className="anime-card" key={item.anilistId} onClick={() => openAnime(item)}>
    <div className="poster">{item.poster && <img src={item.poster} alt={item.title} loading="lazy" onError={e => { e.currentTarget.style.display = "none"; }} />}<span className="poster-genre">{item.format || "ANIME"}</span><span className="poster-title">{item.title}</span><span className="poster-open">↗</span>{item.score != null && <span className={`poster-rating ${ratingTone(item.score)}`}>★ {item.score.toFixed(1)}</span>}</div>
    <div className="card-info"><h3>{item.title}</h3><p>{item.year || "Anime"}</p></div>
  </button>)}</div>;

  const renderLatest = (items: RecentEpisode[]) => <div className="latest-list">{items.map((ep, i) => <button className="latest-card" key={`${ep.anilistId}-${ep.episode}-${i}`} onClick={() => openAnime({ anilistId: ep.anilistId, title: ep.title, poster: ep.poster, embed: ep.embed }, ep.episode)}>
    {ep.poster ? <img src={ep.poster} alt="" className="latest-art" /> : <div className="latest-art">A</div>}<div className="latest-info"><span className="new-tag">NEW EPISODE</span><h3>{ep.title}</h3><p>Episode {ep.episode}{ep.episodeTitle ? ` · ${ep.episodeTitle}` : ""} · {ep.sub ? "SUB" : ""}{ep.sub && ep.dub ? " / " : ""}{ep.dub ? "DUB" : ""}</p></div><span className="latest-time">{relativeTime(ep.addedAt)}</span>
  </button>)}</div>;

  return <div className={`app theme-${theme}`}>
    <aside className="sidebar"><div className="brand"><div className="brand-icon">p</div><span>pm<span className="brand-dot">.</span>ani</span></div><div className="nav-label">MENU</div><nav>{nav.map(([name, icon]) => <button key={name} className={`nav-item ${active === name ? "active" : ""}`} onClick={() => { setActive(name); setQuery(""); backFromTitle(); }}><span className="nav-icon">{icon}</span>{name === "Browse" ? "Browse titles" : name}</button>)}</nav><div className="sidebar-bottom"><button className={`nav-item ${active === "Settings" ? "active" : ""}`} onClick={() => { setActive("Settings"); backFromTitle(); }}><span className="nav-icon">⚙</span>Settings</button><div className="unofficial">Unofficial third-party client</div></div></aside>
    <main className="main"><header className="topbar"><div className="breadcrumb"><span>pm.ani</span><span>/</span><strong>{selected ? (watching ? "Watching" : "Anime details") : active === "Browse" ? "Browse titles" : active}</strong></div><div className="top-actions"><label className="search"><span>⌕</span><input ref={searchInputRef} value={query} onFocus={() => { setActive("Browse"); backFromTitle(); }} onChange={e => { setQuery(e.target.value); setActive("Browse"); backFromTitle(); }} placeholder="Search titles..." /><kbd>⌘ K</kbd></label></div></header>
    <div className="content">
      {selected ? watching ? <section className="watch-page"><button className="back-button" onClick={() => setWatching(false)}>← Back to anime details</button><div className="watch-player-wrap"><div className="watch-player-top"><span>{selected.title}</span><div className="player-controls"><button className={language === "sub" ? "selected" : ""} onClick={() => setLanguage("sub")}>SUB</button><button className={language === "dub" ? "selected" : ""} onClick={() => setLanguage("dub")}>DUB</button></div></div>{playerUrl ? <iframe ref={playerFrameRef} className="video-player" src={playerUrl} title={`${selected.title} episode ${episode}`} allowFullScreen allow="autoplay; fullscreen; picture-in-picture" /> : <div className="empty">No player URL is available for this episode.</div>}</div>
        <div className="watch-lower"><section className="watch-about"><div className="watch-anime-identity">{(details?.poster || selected.poster) && <img className="watch-anime-poster" src={details?.poster || selected.poster || ""} alt={`${details?.title || selected.title} poster`} />}<div className="watch-anime-heading"><span className="section-overline">NOW WATCHING</span><h1>{details?.title || selected.title}</h1><h2>Episode {episode}{currentEpisode?.title ? ` · ${currentEpisode.title}` : ""}</h2><div className="watch-stats">{details?.score != null && <span className={`rating-text ${ratingTone(details.score)}`}>★ {details.score.toFixed(2)}</span>}{(details?.views ?? selected.views) != null && <span>{Number(details?.views ?? selected.views).toLocaleString()} views</span>}{details?.year && <span>{details.year}</span>}</div></div></div><p>{details?.synopsis || "Anime description is not available."}</p><div className="detail-tags">{(details?.genres || []).map(g => <span key={g}>{g}</span>)}</div>{(details?.tags || []).length > 0 && <div className="ranked-tags"><span className="section-overline">ANILIST TAGS</span><div className="detail-tags">{(details?.tags || []).slice(0, 12).map(tag => <span key={tag.name}>{tag.name} {tag.rank}%</span>)}</div></div>}<div className="external-links"><span className="section-overline">OPEN ON</span><div>{selected.anilistId > 0 && <button onClick={() => void openUrl(`https://anilist.co/anime/${selected.anilistId}`)}>AniList ↗</button>}{(details?.malId || selected.malId) && <button onClick={() => void openUrl(`https://myanimelist.net/anime/${details?.malId || selected.malId}`)}>MyAnimeList ↗</button>}</div></div><button className="watch-button" onClick={() => { if (selected) toggleLibrary(selected); }}>{library.some(x => x.anilistId === selected.anilistId) ? "✓ In your library" : "+ Add to library"}</button></section>
        <aside className="watch-episodes"><div className="episode-panel-heading"><div><span className="section-overline">EPISODE LIST</span><h2>{details?.episodeList?.length || 0} episodes</h2></div></div><div className="episode-scroll">{(details?.episodeList || []).map(ep => { const isComplete = (completed[String(selected.anilistId)] || []).includes(ep.number); const kind = ep.filler ? "FILLER" : ep.recap ? "RECAP" : ""; return <div key={ep.number} className={`episode-row ${episode === ep.number ? "chosen" : ""}`}><button className="episode-select" onClick={() => chooseEpisode(ep.number)}><div className="episode-thumb">{ep.thumbnail ? <img src={ep.thumbnail} alt="" loading="lazy" onError={e => { e.currentTarget.removeAttribute("src"); }} /> : null}<span className="episode-fallback">EP {ep.number}</span><span className="episode-number">Episode {ep.number}</span></div><div className="episode-row-copy"><strong>{ep.title || `Episode ${ep.number}`}</strong><p>{ep.synopsis || (ep.title ? `Episode ${ep.number} · ${ep.title}` : `Episode ${ep.number}`)}</p><small>{ep.runtimeSeconds ? `${Math.floor(ep.runtimeSeconds / 60)} min` : ""}{ep.aired ? ` · ${new Date(ep.aired).toLocaleDateString()}` : ""}{(ep as any).views != null ? ` · ${(ep as any).views} views` : ""}</small>{kind && <span className="episode-kind">{kind}</span>}</div></button><button className={`episode-complete ${isComplete ? "is-complete" : ""}`} title={isComplete ? "Mark as unwatched" : "Mark as watched"} onClick={() => toggleEpisodeCompleted(ep.number)}>{isComplete ? "✓" : "○"}</button></div>; })}</div></aside></div></section> : <section className="detail-page"><button className="back-button" onClick={backFromTitle}>← Back to {active === "Browse" ? "Browse titles" : active}</button><div className="detail-hero">{selected.poster && <img className="detail-poster" src={details?.poster || selected.poster} alt={selected.title} />}<div className="detail-copy"><span className="section-overline">ANIME DETAILS</span><h1>{details?.title || selected.title}</h1><p className="detail-meta">{[details?.year, details?.format, details?.status, details?.rating].filter(Boolean).join(" · ")}{details?.score != null ? <> · <span className={ratingTone(details.score)}>★ {details.score.toFixed(2)}</span></> : ""}</p><p className="detail-synopsis">{details?.synopsis || (detailLoading ? "Loading synopsis…" : "No synopsis available.")}</p><div className="detail-tags">{(details?.genres || []).map(g => <span key={g}>{g}</span>)}</div><div className="detail-actions"><button className="watch-button" onClick={startWatching} disabled={detailLoading}>{progress.some(p => p.anime.anilistId === selected.anilistId) ? `Continue watching · Episode ${progress.find(p => p.anime.anilistId === selected.anilistId)?.episode}` : "Watch now"}</button><button className="library-button" onClick={() => toggleLibrary(selected)}>{library.some(x => x.anilistId === selected.anilistId) ? "✓ In library" : "+ Add to library"}</button></div></div></div>{detailLoading ? <p className="empty">Loading anime details and episodes…</p> : detailError ? <p className="empty">Could not load details: {detailError}</p> : <div className="detail-extra"><span className="section-overline">SERIES INFORMATION</span><p>{details?.studios?.length ? `Studios: ${details.studios.join(", ")}` : "Studio information unavailable."}</p><p>{details?.episodes?.total ? `${details.episodes.total} episodes` : `${details?.episodeList?.length || 0} episodes available on ANI.PM`}</p></div>}</section>
      : active === "Browse" ? <section className="browse-section"><div className="section-heading browse-results-heading"><div><span className="section-overline">ANILIST CATALOGUE</span><h1>{query.trim() ? `Results for “${query.trim()}”` : "Explore anime"}</h1><p className="browse-hint">Browse the catalogue, or search for something specific.</p></div><span className="result-count">{searchTotal ? `${searchTotal.toLocaleString()} TITLES` : "POPULAR PICKS"}</span></div>{catalogueLoading && !results.length ? <p className="empty">Loading the AniList catalogue…</p> : catalogueError ? <p className="empty">Could not load catalogue: {catalogueError}</p> : results.length ? <>{renderAnime(results)}<div ref={searchSentinel} className="catalogue-loader">{moreLoading ? "Loading more titles…" : searchHasMore ? "Scroll to load more titles" : `Showing ${results.length} titles`}</div></> : <p className="empty">No matching titles. Try another search.</p>}</section>
      : active === "Home" ? <><section className="hero"><div className="hero-content"><div className="eyebrow"><span className="live-dot" /> YOUR ANIME LIBRARY</div><div className="hero-kicker">YOUR NEXT ANIME ADVENTURE</div><h1>DISCOVER<br/><span>ANIME.</span></h1><p>Explore anime titles, keep track of your episodes, and find your next favorite series.</p><div className="hero-meta"><span>Real catalogue</span><i/><span>Sub & Dub</span><i/><span>Local progress</span></div><button className="watch-button" onClick={() => setActive("Browse")}>Browse titles →</button></div><div className="hero-art"><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="art-character">影</div><div className="art-caption">DISCOVER.</div></div></section>
        {progress.length > 0 && <section className="section"><div className="section-heading"><div><span className="section-overline">PICK UP WHERE YOU LEFT OFF</span><h2>Continue watching</h2></div></div><div className="continue-grid">{progress.slice(0,6).map(p => <div className="continue-card-wrap" key={p.anime.anilistId}><button className="continue-card" onClick={() => openAnime(p.anime, p.episode)}>{p.anime.poster && <img src={p.anime.poster} alt="" />}<div><strong>{p.anime.title}</strong><span>Continue · Episode {p.episode}</span><small>{relativeTime(p.updatedAt)}</small></div></button><button className="continue-remove" title="Remove from Continue Watching" aria-label={`Remove ${p.anime.title} from Continue Watching`} onClick={() => removeFromContinue(p.anime.anilistId)}>×</button></div>)}</div></section>}
        <section className="section"><div className="section-heading"><div><span className="section-overline">WHAT PEOPLE ARE WATCHING</span><h2>Trending now</h2></div><button className="view-all" onClick={() => setActive("Browse")}>Browse titles →</button></div>{loading ? <p className="empty">Loading trending anime…</p> : error ? <p className="empty">{error}</p> : renderAnime(trending)}</section><section className="section latest-section"><div className="section-heading"><div><span className="section-overline">RECENTLY ADDED</span><h2>Latest episodes</h2></div><button className="view-all" onClick={() => setActive("Latest")}>View all →</button></div>{latest.length ? renderLatest(latest.slice(0,6)) : <p className="empty">{loading ? "Loading latest episodes…" : "No latest episodes available."}</p>}</section>{upcoming.length > 0 && <section className="section upcoming-home"><div className="section-heading"><div><span className="section-overline">COMING UP</span><h2>Upcoming releases</h2></div><button className="view-all" onClick={() => { setActive("Latest"); setLatestView("schedule"); }}>View schedule →</button></div><div className="upcoming-strip">{upcoming.slice(0,5).map((item, i) => <button className="upcoming-mini" key={`${item.anime.anilistId}-${item.episode}-${i}`} onClick={() => openAnime(item.anime, item.episode)}>{item.anime.poster && <img src={item.anime.poster} alt="" />}<div><strong>{item.anime.title}</strong><span>Episode {item.episode}</span><small>{formatScheduleDate(item.airingAt)}</small></div></button>)}</div></section>}</>
      : active === "Latest" ? <section className="section latest-page"><div className="section-heading"><div><span className="section-overline">RELEASE TRACKER</span><h2>Episode releases</h2><p className="browse-hint">Recently released episodes and upcoming broadcasts.</p></div><div className="latest-tabs"><button className={latestView === "recent" ? "selected" : ""} onClick={() => setLatestView("recent")}>Latest episodes</button><button className={latestView === "schedule" ? "selected" : ""} onClick={() => setLatestView("schedule")}>Upcoming schedule</button></div></div>{latestView === "recent" ? (latest.length ? renderLatest(latest) : <p className="empty">{loading ? "Loading…" : error || "No episodes found."}</p>) : <><div className="schedule-toolbar"><span>Next 7 days · original broadcast times</span></div>{scheduleError ? <p className="empty">Upcoming schedule unavailable: {scheduleError}</p> : visibleUpcoming.length ? <div className="schedule-grid">{visibleUpcoming.map((item, i) => <button className="schedule-card" key={`${item.anime.anilistId}-${item.episode}-${i}`} onClick={() => openAnime(item.anime, item.episode)}>{item.anime.poster ? <img src={item.anime.poster} alt="" /> : <div className="schedule-art"/>}<div className="schedule-copy"><span className="schedule-time">{formatScheduleDate(item.airingAt)}</span><strong>{item.anime.title}</strong><span>Episode {item.episode}</span><small>{item.anime.format || "Anime"}{item.anime.score ? ` · ★ ${item.anime.score.toFixed(2)}` : ""}</small></div></button>)}</div> : <p className="empty">{loading ? "Loading upcoming releases…" : "No upcoming releases found for these filters."}</p>}</>}</section>
      : active === "Library" ? <section className="section"><div className="section-heading"><div><span className="section-overline">YOUR COLLECTION</span><h2>My library</h2></div></div>{savedAnime.length ? renderAnime(savedAnime) : <p className="empty">Your library is empty. Open an anime and add it to your library.</p>}</section>
      : <section className="other-page settings-page"><span className="section-overline">PREFERENCES</span><h1>Settings</h1><p>Personalize the appearance of pm.ani.</p><div className="setting-row"><div><strong>Appearance</strong><span>Switch between dark and light mode.</span></div><div className="theme-switch"><button className={theme === "light" ? "selected" : ""} onClick={() => setTheme("light")}>Light</button><button className={theme === "dark" ? "selected" : ""} onClick={() => setTheme("dark")}>Dark</button></div></div><p className="settings-footnote">Your preference is saved on this computer.</p>
        <div className="settings-divider" />
        <span className="section-overline">INTEGRATIONS</span>
        <h2 className="settings-subtitle">Discord Rich Presence</h2>
        <p className="settings-description">Show what you are watching on your Discord profile while pm.ani is playing an episode.</p>
        <div className="setting-row discord-setting">
          <div><strong>Discord Application ID</strong><span>Create an application in the Discord Developer Portal and paste its Application ID here.</span><input className="discord-id-input" value={discordAppId} onChange={e => setDiscordAppId(e.target.value.replace(/\\D/g, "").slice(0, 20))} placeholder="Application ID" inputMode="numeric" /></div>
          <button className={`presence-toggle ${discordEnabled ? "enabled" : ""}`} onClick={() => setDiscordEnabled(v => !v)}>{discordEnabled ? "Disable" : "Enable"}</button>
        </div>
        <p className="settings-footnote">Status: {discordStatus}. Discord desktop must be open. Presence is cleared when you stop watching or disable the integration.</p>
      </section>}
      <footer className="footer"><span>PM.ANI</span><span>Your personal anime library and player</span></footer>
    </div></main></div>;
}
export default App;
