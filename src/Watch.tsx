import { useEffect, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Anime, SeriesDetails } from "./services/anipm";
import { Episodes, plain, useSynopsis } from "./Episodes";
import { StatusCircle } from "./Status";
import { SiteLogo, AnimeTitleLogo } from "./parts";

type Props = {
  anime: Anime; details: SeriesDetails | null; episode: number; language: "sub" | "dub"; player: ReactNode; inLibrary: boolean;
  completed: number[]; blur: boolean; setBlur: (v: boolean) => void; skipFiller: boolean; setSkipFiller: (v: boolean) => void; kinds: Record<number, string>;
  onBack: () => void; onPlay: (n: number) => void; onStep: (direction: 1 | -1) => void; onLanguage: (l: "sub" | "dub") => void;
  onComplete: (n: number) => void; onLibrary: () => void; onBrowse: (name: string) => void; onFullscreen: () => void;
  showLogo: boolean; nextEpisode: number; onCommand: (cmd: string, args?: Record<string, unknown>) => void; position: () => number;
};
const ICONS = {
  back: "M15 5l-7 7 7 7", prev: "M18 6l-8 6 8 6zM6 6v12", next: "M6 6l8 6-8 6zM18 6v12", compact: "M4 7h16v10H4z",
  moon: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z", glow: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  skip: "M5 6l7 6-7 6zM13 6l7 6-7 6z", full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5", flag: "M5 21V4h13l-2.5 4L18 12H5", add: "M12 5v14M5 12h14", done: "M5 12l5 5 9-10",
};
const words = (value?: string | null) => value ? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, c => c.toUpperCase()) : "";
function useFlag(name: string) {
  const [on, set] = useState(() => localStorage.getItem(`ani-pm-${name}`) === "true");
  useEffect(() => { localStorage.setItem(`ani-pm-${name}`, String(on)); }, [on]);
  return [on, () => set(v => !v)] as const;
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg className="wp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

export function Watch(p: Props) {
  const d = p.details || (p.anime as SeriesDetails);
  const [compact, toggleCompact] = useFlag("compact");
  const [ambient, toggleAmbient] = useFlag("ambient");
  const [dark, setDark] = useState(false);
  const [allTags, setAllTags] = useState(false);
  const list = d.episodeList || [];
  const ep = list.find(item => item.number === p.episode);
  const malId = d.malId || p.anime.malId;
  const { ref, text } = useSynopsis(malId, p.episode, ep?.synopsis, p.anime.anilistId);
  const poster = d.poster || p.anime.poster || "";
  const banner = d.banner || p.anime.banner || poster;
  const title = d.title || p.anime.title;
  const last = list.length ? list[list.length - 1].number : p.episode;
  const tags = d.tags || [];
  const next = list.find(item => item.number === p.nextEpisode);
  useEffect(() => {
    // The top bar stays visible at the top of the player, and tucks away once you scroll.
    const root = document.documentElement;
    const scrolled = () => root.classList.toggle("wp-scrolled", window.scrollY > 40);
    window.scrollTo(0, 0); scrolled();
    addEventListener("scroll", scrolled, { passive: true });
    return () => { removeEventListener("scroll", scrolled); root.classList.remove("wp-scrolled"); };
  }, []);
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || (event.target as Element).closest?.("input,textarea,button,select,[role=combobox]")) return;
      const k = event.key.toLowerCase();
      if (k === "k" || k === " ") p.onCommand("togglePlay");
      else if ((k === "j" || k === "l") && p.position() > 0) p.onCommand("seek", { time: Math.max(0, p.position() + (k === "l" ? 10 : -10)) });
      else if (k === "n" && p.episode < last) p.onStep(1);
      else if (k === "p" && p.episode > 1) p.onStep(-1);
      else if (k === "f") p.onFullscreen();
      else return;
      event.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  const rows: [string, string | undefined][] = [["Status", words(d.status)], ["Season", [words(d.season), d.year].filter(Boolean).join(" ")], ["Studio", d.studios?.join(", ")], ["Rated", d.rating || undefined]];

  return <section className={`wp ${compact ? "compact" : ""}`}>
    {dark && <button className="wp-dim" aria-label="Turn lights on" onClick={() => setDark(false)} />}
    <header className="wp-head">
      <button className="wp-back" onClick={p.onBack} aria-label="Back to details" title="Back to details"><Icon name="back" /></button>
      <div className="wp-title">{p.showLogo ? <AnimeTitleLogo id={p.anime.anilistId} title={title} fallback={<h1>{title}</h1>} /> : <h1>{title}</h1>}</div>
      <span className="wp-now">Episode {p.episode}{list.length ? ` of ${last}` : ""}</span>
    </header>
    <div className={`wp-stage ${dark ? "lit" : ""}`}>
      {ambient && <div className="wp-glow" style={{ backgroundImage: `url("${ep?.thumbnail || banner}")` }} />}
      {p.player}
    </div>
    <div className="wp-grid">
      <div className="wp-main">
        <div className="wp-deck">
          <div className="wp-bar">
            <button disabled={p.episode <= 1} onClick={() => p.onStep(-1)} title="Previous episode (P)"><Icon name="prev" />Previous</button>
            <button className="wp-primary" disabled={p.episode >= last} onClick={() => p.onStep(1)} title="Next episode (N)">Next<Icon name="next" /></button>
            <div className="wp-seg" role="group" aria-label="Audio language">{(["sub", "dub"] as const).map(l => <button key={l} aria-pressed={p.language === l} onClick={() => p.onLanguage(l)}>{l.toUpperCase()}</button>)}</div>
            <span />
            <button onClick={p.onFullscreen} title="Fullscreen (F)"><Icon name="full" />Fullscreen</button>
          </div>
          <div className="wp-bar">
            <button aria-pressed={compact} onClick={toggleCompact}><Icon name="compact" />Compact view</button>
            <button aria-pressed={dark} onClick={() => setDark(v => !v)}><Icon name="moon" />Lights off</button>
            <button aria-pressed={ambient} onClick={toggleAmbient}><Icon name="glow" />Ambient mode</button>
            <button aria-pressed={p.skipFiller} onClick={() => p.setSkipFiller(!p.skipFiller)}><Icon name="skip" />Skip fillers</button>
            <span />
            <button onClick={() => void openUrl("https://github.com/vyron333/pm.ani/issues")}><Icon name="flag" />Report a problem</button>
          </div>
        </div>
        <h2>{p.episode}. {ep?.title || `Episode ${p.episode}`}</h2>
        <p className="wp-text"><span ref={ref}>{text || "No source has published a description for this episode yet."}</span></p>
        <p className="wp-keys">Keys, when the video itself is not focused: <kbd>K</kbd> play or pause, <kbd>J</kbd> <kbd>L</kbd> back or forward 10 s, <kbd>P</kbd> <kbd>N</kbd> previous or next, <kbd>F</kbd> fullscreen. Your place in each episode is saved.</p>

        <div className="wp-about">
          <div className="wp-poster">{poster && <img src={poster} alt={title} />}{d.score != null && <b>★ {d.score.toFixed(1)}</b>}<StatusCircle anime={{ ...p.anime, ...d }} /></div>
          <div className="wp-info">
            <h3><button type="button" className="wp-info-title" onClick={p.onBack} aria-label={`Back to ${title} details`} title="View anime details">{title}</button></h3>
            {d.nativeTitle && <small>{d.nativeTitle}</small>}
            <p>{[d.views != null && `▷ ${d.views.toLocaleString()} views`, d.format?.replace(/_/g, " "), d.year, d.episodes?.total && `${d.episodes.total} episodes`].filter(Boolean).join(" · ")}</p>
            <div className="wp-bar"><button aria-pressed={p.inLibrary} onClick={p.onLibrary}><Icon name={p.inLibrary ? "done" : "add"} />{p.inLibrary ? "In library" : "Add to library"}</button></div>
            <p className="wp-text">{plain(d.synopsis || "") || "No source has a description for this series yet."}</p>
            <div className="wp-tags">
              {(d.genres || []).map(g => <button key={g} onClick={() => p.onBrowse(g)}>{g}</button>)}
              {tags.slice(0, allTags ? 30 : 5).map(t => <button key={t.name} onClick={() => p.onBrowse(t.name)}>{t.name} <em>{t.rank}%</em></button>)}
              {tags.length > 5 && <button onClick={() => setAllTags(v => !v)}>{allTags ? "Show less" : `+${tags.length - 5} more`}</button>}
            </div>
          </div>
          <dl>
            {rows.map(([label, value]) => value ? <div key={label}><dt>{label}</dt><dd>{value}</dd></div> : null)}
            <div><dt>Links</dt><dd>
              <button title="AniList" onClick={() => void openUrl(`https://anilist.co/anime/${p.anime.anilistId}`)}><SiteLogo name="AniList" /></button>
              {malId && <button title="MyAnimeList" onClick={() => void openUrl(`https://myanimelist.net/anime/${malId}`)}><SiteLogo name="MyAnimeList" /></button>}
            </dd></div>
          </dl>
        </div>
      </div>
      <aside className="wp-side">
        {next && next.number !== p.episode && <button className={`wp-next ${p.blur ? "blur" : ""}`} onClick={() => p.onStep(1)}>
          <img src={next.thumbnail || banner} alt="" />
          <span><small>Up next, episode {next.number}</small><strong>{p.blur ? "Title hidden" : next.title || `Episode ${next.number}`}</strong></span>
          <Icon name="next" />
        </button>}
        <Episodes animeId={p.anime.anilistId} playing episodes={list} counts={d.episodes} malId={malId} current={p.episode} completed={p.completed} blur={p.blur} setBlur={p.setBlur} banner={banner} loading={!p.details} kinds={p.kinds} onPlay={p.onPlay} onComplete={p.onComplete} />
      </aside>
    </div>
  </section>;
}
