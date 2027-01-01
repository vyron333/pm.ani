import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Anime } from "./services/anipm";
import { getAniListAnime } from "./services/anilist";
import { Backdrop } from "./parts";
import { ratingStyle } from "./custom";
import { ListContext, STATUS, uiStatus } from "./Status";

const FORMATS: Record<string, string> = { TV: "TV Show", MOVIE: "Movie", TV_SHORT: "TV Short", SPECIAL: "Special", MUSIC: "Music" };
const plain = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent || "";

export function HoverPreview({ anime: base, saved, onWatch, onOpen, onSave, children }: { anime: Anime; saved: boolean; onWatch: () => void; onOpen: () => void; onSave: () => void; children: ReactNode }) {
  const list = useContext(ListContext);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const [statusMenu, setStatusMenu] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [leaving, setLeaving] = useState(false);
  const keep = () => { clearTimeout(timer.current); setLeaving(false); };
  const show = () => {
    keep();
    if (spot) return;
    timer.current = window.setTimeout(() => {
      const r = card.current?.getBoundingClientRect();
      if (r) setSpot({ left: r.right + 280 < innerWidth ? r.right + 8 : Math.max(8, r.left - 278), top: Math.max(84, Math.min(r.top - 20, innerHeight - 430)) });
    }, 350);
  };
  const hide = () => { keep(); timer.current = window.setTimeout(() => { setLeaving(true); timer.current = window.setTimeout(() => { setSpot(null); setStatusMenu(false); setLeaving(false); }, 200); }, 180); };
  useEffect(() => keep, []);
  useEffect(() => {
    if (!spot) return;
    const close = (e: Event) => { if (!(e.target as Element).closest?.(".preview")) { keep(); setSpot(null); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { keep(); setSpot(null); } };
    addEventListener("scroll", close, true); addEventListener("keydown", key);
    return () => { keep(); removeEventListener("scroll", close, true); removeEventListener("keydown", key); };
  }, [spot]);
  const [more, setMore] = useState<Anime | null>(null);
  useEffect(() => { if (spot && (!base.synopsis || !base.trailer) && !more) getAniListAnime(base.anilistId).then(setMore).catch(e => console.warn("Preview details failed", e)); }, [spot]);
  const anime: Anime = { ...base, ...more };
  const motion = localStorage.getItem("pm-ani-trailers") !== "false" && localStorage.getItem("pm-ani-reduced-motion") !== "true" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const synopsis = plain(anime.synopsis || "");
  const currentStatus = uiStatus(list.get(anime.anilistId));

  async function pickStatus(status: string) {
    setSavingStatus(true);
    setStatusNote("Saving…");
    try {
      setStatusNote(await list.set(anime, status));
    } catch (error) {
      setStatusNote(`Could not save: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setSavingStatus(false);
    }
  }

  return <div ref={card} className="hover-wrap" onMouseEnter={show} onMouseLeave={hide} onClick={() => { keep(); setSpot(null); }}>
    {children}
    {spot && createPortal(<div className={`preview ${leaving ? "leaving" : ""}`} style={spot} onMouseEnter={keep} onClick={e => e.stopPropagation()}>
      <div className="preview-media"><Backdrop image={anime.banner || anime.poster} trailer={motion ? anime.trailer : null} delay={150} /></div>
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
          <button aria-label="Choose list status" title="Choose list status" aria-pressed={statusMenu} onClick={() => { setStatusMenu(value => !value); setStatusNote(""); }}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
          </button>
        </div>
        {statusMenu && <div className="preview-status-menu" aria-label="Choose list status">
          {STATUS.map(([value, label, icon]) => <button type="button" key={value} aria-pressed={currentStatus === value} disabled={savingStatus} onClick={() => void pickStatus(value)}><i>{icon}</i>{label}</button>)}
          {saved && <button type="button" className="preview-remove" disabled={savingStatus} onClick={onSave}>Remove from library</button>}
          {statusNote && <small role="status">{statusNote}</small>}
        </div>}
      </div>
    </div>, document.querySelector(".app")!)}
  </div>;
}
