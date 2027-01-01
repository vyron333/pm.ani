import { useLayoutEffect } from "react";

const BLOCKS = ".dock,.featured-hero>.backdrop,.featured-copy>*,.featured-arrows,.hero-dots,.section-heading,.lc-home>header,.lc,.sc-wrap,.cw-wrap,.home-side>*,.dx-side>*,.dx-main>:not(.dx-episodes),.dx-episodes>*,.releases>header,.cal-day,.library-status-tabs,.settings-page>*,.st-card,.browse-filter-panel,.browse-results-heading,.wp-grid>*>*";

/** Reveals the page from the top down: each visual row fades and settles in after the one above it. */
export function useTextReveal(view: string, ready: boolean) {
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>(".content");
    if (!ready || !root) return;
    root.getAnimations().forEach(a => a.cancel()); // end the previous page's fade-out
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".app.reduce-motion")) return;
    const seen = new WeakSet<Element>();
    const run = () => {
      const found = Array.from(document.querySelectorAll<HTMLElement>(BLOCKS));
      const blocks = (found.some(el => root.contains(el)) ? found : found.concat(Array.from(root.children) as HTMLElement[]))
        .filter(el => !seen.has(el) && !found.some(other => other !== el && other.contains(el)))
        .map(el => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.height && box.top < innerHeight && box.bottom > 0)
        .sort((a, b) => a.box.top - b.box.top);
      let row = 0, top = blocks[0]?.box.top ?? 0;
      for (const { el, box } of blocks) {
        if (box.top - top > 24) { row++; top = box.top; }
        seen.add(el);
        const move = el.querySelector("iframe") ? {} : { translate: "0 -18px" };
        el.animate([{ opacity: 0, ...move }, { opacity: 1, ...(move.translate ? { translate: "0 0" } : {}) }],
          { duration: 600, delay: Math.min(row * 130, 1400), easing: "cubic-bezier(.22,.8,.24,1)", fill: "backwards" });
      }
    };
    run();
    const watcher = new MutationObserver(run); // data that arrives just after the switch
    watcher.observe(root, { childList: true, subtree: true });
    const stop = setTimeout(() => watcher.disconnect(), 2500);
    return () => { watcher.disconnect(); clearTimeout(stop); };
  }, [view, ready]);
}
