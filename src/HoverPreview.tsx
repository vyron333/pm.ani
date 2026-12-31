import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Anime } from "./services/anipm";
import { getAniListAnime } from "./services/anilist";
import { ratingStyle } from "./custom";

const FORMATS: Record<string, string> = { TV: "TV Show", MOVIE: "Movie", TV_SHORT: "TV Short", SPECIAL: "Special", MUSIC: "Music" };
const plain = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent || "";

export function HoverPreview({ anime: base, saved, onWatch, onOpen, onSave, children }: { anime: Anime; saved: boolean; onWatch: () => void; onOpen: () => void; onSave: () => void; children: ReactNode }) {
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const keep = () => clearTimeout(timer.current);
  const show = () => {
    keep();
    if (spot) return;
    timer.current = window.setTimeout(() => {
      const r = card.current?.getBoundingClientRect();
      if (r) setSpot({ left: r.right + 280 < innerWidth ? r.right + 8 : Math.max(8, r.left - 278), top: Math.max(84, Math.min(r.top - 20, innerHeight - 430)) });
    }, 350);
  };
  const hide = () => { keep(); timer.current = window.setTimeout(() => setSpot(null), 180); };
  useEffect(() => {
    const close = (e: Event) => { if (!(e.target as Element).closest?.(".preview")) { keep(); setSpot(null); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { keep(); setSpot(null); } };
    addEventListener("scroll", close, true); addEventListener("keydown", key);
    return () => { keep(); removeEventListener("scroll", close, true); removeEventListener("keydown", key); };
  }, []);
  const [more, setMore] = useState<Anime | null>(null);
  useEffect(() => { if (spot && !base.synopsis && !more) getAniListAnime(base.anilistId).then(setMore).catch(e => console.warn("Preview details failed", e)); }, [spot]);
  const anime: Anime = { ...base, ...more };
  const synopsis = plain(anime.synopsis || "");

  return <div ref={card} className="hover-wrap" onMouseEnter={show} onMouseLeave={hide} onClick={() => { keep(); setSpot(null); }}>
    {children}
    {spot && createPortal(<div className="preview" style={spot} onMouseEnter={keep} onClick={e => e.stopPropagation()}>
      {(anime.banner || anime.poster) && <img src={anime.banner || anime.poster || ""} alt="" />}
      <div className="preview-body">
        <h3>{anime.title}</h3>
        <div className="preview-chips">
          {anime.format && <span>{FORMATS[anime.format] || anime.format}</span>}
          {anime.status && <span className={anime.status === "RELEASING" ? "airing" : ""}>{anime.status === "RELEASING" ? "AIRING" : anime.status.replace(/_/g, " ")}</span>}
          {(anime.genres || []).slice(0, 2).map(g => <span key={g}>{g}</span>)}
        </div>
        <p className="preview-stats">{anime.score != null && <span style={ratingStyle(anime.score)}>☆ {Math.round(anime.score * 10)}%</span>}{anime.episodes?.total ? <span>▢ {anime.episodes.total} episodes</span> : null}</p>
        <p className="preview-text">{synopsis || "No synopsis yet."}</p>
        <div className="preview-actions">
          <button className="preview-watch" onClick={anime.status === "NOT_YET_RELEASED" ? onOpen : onWatch}>{anime.status === "NOT_YET_RELEASED" ? "View details" : "▶ Watch now"}</button>
          <button aria-label={saved ? "Remove from library" : "Add to library"} title={saved ? "Remove from library" : "Add to library"} aria-pressed={saved} onClick={onSave}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
          </button>
        </div>
      </div>
    </div>, document.querySelector(".app")!)}
  </div>;
}
