import { useEffect, useRef, useState, type ReactNode } from "react";
import { getTitleLogo } from "./services/meta";

// Broken artwork: retry through an image proxy, then show a neutral placeholder. Never touches the player.
const BLANK = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#7c3aed"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs><rect width="16" height="9" fill="url(#g)"/></svg>');
document.addEventListener("error", event => {
  const image = event.target as HTMLImageElement;
  if (image?.tagName !== "IMG" || image.classList.contains("title-logo") || !/^https?:/i.test(image.src)) return;
  if (image.dataset.fallbackTried) image.src = BLANK;
  else { image.dataset.fallbackTried = "1"; image.src = `https://images.weserv.nl/?url=${encodeURIComponent(image.src)}`; }
}, true);

export function ContinueCarousel({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const update = () => setEdges({
      left: element.scrollLeft > 4,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 4,
    });
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    const mutations = typeof MutationObserver !== "undefined" ? new MutationObserver(update) : null;
    observer?.observe(element);
    mutations?.observe(element, { childList: true, subtree: true });
    return () => { element.removeEventListener("scroll", update); observer?.disconnect(); mutations?.disconnect(); };
  }, []);
  const move = (direction: -1 | 1) => {
    const element = row.current;
    const card = element?.querySelector<HTMLElement>(".cw-item");
    if (element && card) element.scrollBy({ left: direction * 2 * (card.offsetWidth + 14), behavior: "smooth" });
  };
  return <div className="cw-wrap">
    {edges.left && <button className="cw-arrow left" aria-label="Previous two items" onClick={() => move(-1)}>‹</button>}
    <div className="cw-row" ref={row}>{children}</div>
    {edges.right && <button className="cw-arrow right" aria-label="Next two items" onClick={() => move(1)}>›</button>}
  </div>;
}

/** Transparent clear-logo art. Renders `fallback` when a series has none. */
export function AnimeTitleLogo({ id, title, fallback = null }: { id: number; title: string; fallback?: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setUrl(null);
    if (id === 21) { setUrl("/anime-logos/one-piece.png"); return; } // bundled One Piece art
    void getTitleLogo(id).then(found => { if (alive) setUrl(found); });
    return () => { alive = false; };
  }, [id]);
  return url ? <img className="title-logo" src={url} alt={title} onError={() => setUrl(null)} /> : <>{fallback}</>;
}

export function SiteLogo({ name }: { name: "AniList" | "MyAnimeList" }) {
  const al = name === "AniList";
  return <svg className="site-logo" viewBox="0 0 28 18" role="img" aria-label={name}>
    <rect width="28" height="18" rx="4" fill={al ? "#0b1622" : "#2e51a2"} />
    <text x="14" y="13" textAnchor="middle" fontSize={al ? 12 : 9} fontWeight="900" fontFamily="system-ui,sans-serif" fill={al ? "#3db4f2" : "#fff"}>{al ? "AL" : "MAL"}</text>
  </svg>;
}

/** Banner art that cross-fades to the trailer only once YouTube reports it is really playing. */
export function Backdrop({ image, trailer, delay = 500, className = "" }: { image?: string | null; trailer?: string | null; delay?: number; className?: string }) {
  const [load, setLoad] = useState(false);
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    if (!host.current) return;
    const watch = new IntersectionObserver(([entry]) => { setSeen(entry.isIntersecting); if (!entry.isIntersecting) setPlaying(false); });
    watch.observe(host.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    setLoad(false); setPlaying(false);
    if (!trailer) return;
    const timer = window.setTimeout(() => setLoad(true), delay);
    let reveal = 0;
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      try {
        const data = JSON.parse(event.data);
        const state = data.event === "onStateChange" ? data.info : data.info?.playerState;
        if (state === 1) reveal ||= window.setTimeout(() => setPlaying(true), 3500);
        if (state === 0 || data.event === "onError") { clearTimeout(reveal); reveal = 0; setPlaying(false); }
      } catch { /* not a player message */ }
    };
    addEventListener("message", listen);
    return () => { clearTimeout(timer); clearTimeout(reveal); removeEventListener("message", listen); };
  }, [trailer, delay]);
  return <div ref={host} className={`backdrop ${playing ? "playing" : ""} ${className}`} aria-hidden="true">
    {load && seen && trailer && <iframe ref={frame} tabIndex={-1} title="Trailer" allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin"
      src={`${trailer}&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`}
      onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "bg" }), "*")} />}
    <div className="backdrop-art" style={{ backgroundImage: image ? `url("${image}")` : undefined }} />
    <div className="backdrop-shade" />
  </div>;
}
