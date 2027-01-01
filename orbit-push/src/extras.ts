import { fadeOut } from "./fade";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { nativeFetch } from "./platform";
import type { Anime } from "./services/anipm";
import { resilientFetch } from "./services/resilient";

export function slide(kind: "page" | "hero", direction: number, update: () => void) {
  // Page transitions used to snapshot the entire large React tree synchronously.
  // Keep page navigation responsive; reserve view transitions for the small hero.
  if (kind === "page") return void fadeOut().then(() => flushSync(update));
  if (!document.startViewTransition || document.querySelector(".app.reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches) return update();
  const root = document.documentElement;
  root.dataset.vt = kind; root.dataset.dir = direction < 0 ? "back" : "next";
  void document.startViewTransition(() => flushSync(update)).finished.finally(() => { delete root.dataset.vt; });
}

export function useRanked() {
  const [lists, set] = useState<{ popular: Anime[]; top: Anime[]; loading: boolean; error: string }>({ popular: [], top: [], loading: true, error: "" });
  useEffect(() => {
    const f = "id title{english romaji} format status seasonYear averageScore episodes genres description(asHtml:false) coverImage{extraLarge} bannerImage";
    resilientFetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: `{popular:Page(perPage:12){media(type:ANIME,sort:POPULARITY_DESC,isAdult:false){${f}}} top:Page(perPage:12){media(type:ANIME,sort:SCORE_DESC,isAdult:false){${f}}}}` }) })
      .then(r => r.json()).then(({ data }) => {
        const map = (m: any): Anime => ({ anilistId: m.id, title: m.title.english || m.title.romaji, format: m.format, status: m.status, year: m.seasonYear, score: m.averageScore ? m.averageScore / 10 : null, episodes: m.episodes ? { total: m.episodes, sub: 0, dub: 0 } : undefined, genres: m.genres, synopsis: m.description, poster: m.coverImage.extraLarge, banner: m.bannerImage });
        set({ popular: data.popular.media.map(map), top: data.top.media.map(map), loading: false, error: "" });
      }).catch(e => { console.warn("Ranked lists failed", e); set({ popular: [], top: [], loading: false, error: "AniList is not responding. Restart the app in a minute." }); });
  }, []);
  return lists;
}

const KINDS: Record<string, string> = { "filler": "FILLER", "mixed canon/filler": "MIXED", "anime canon": "ANIME ORIGINAL" };
export function useFiller(title?: string) {
  const [kinds, set] = useState<Record<number, string>>({});
  useEffect(() => {
    let alive = true; set({});
    if (!title) return;
    const slug = title.toLowerCase().replace(/['’:.!?]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    nativeFetch(`https://www.animefillerlist.com/shows/${slug}`).then(async r => {
      if (!r.ok) throw new Error(`Filler source ${r.status}`);
      const html = await r.text();
      try { localStorage.setItem(`pm-ani-filler:${slug}`, html.slice(0, 800000)); } catch { /* optional cache */ }
      const page = new DOMParser().parseFromString(html, "text/html");
      const found: Record<number, string> = {};
      page.querySelectorAll('tr[id^="eps-"]').forEach(row => {
        const kind = KINDS[row.querySelector(".Type")?.textContent?.trim().toLowerCase() || ""];
        if (kind) found[Number(row.querySelector(".Number")?.textContent)] = kind;
      });
      if (alive) set(found);
    }).catch(e => {
      try {
        const saved = localStorage.getItem(`pm-ani-filler:${slug}`);
        if (saved && alive) {
          const page = new DOMParser().parseFromString(saved, "text/html");
          const found: Record<number, string> = {};
          page.querySelectorAll('tr[id^="eps-"]').forEach(row => {
            const kind = KINDS[row.querySelector(".Type")?.textContent?.trim().toLowerCase() || ""];
            if (kind) found[Number(row.querySelector(".Number")?.textContent)] = kind;
          });
          set(found);
        }
      } catch { /* no usable cached filler data */ }
      console.warn("Filler list failed; retained local fallback if available", e);
    });
    return () => { alive = false; };
  }, [title]);
  return kinds;
}
