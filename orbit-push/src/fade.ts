const still = () => document.querySelector(".app.reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fades the current page out; the next view's fade-in (reveal.ts) takes over from there. */
export function fadeOut(): Promise<unknown> {
  const page = document.querySelector<HTMLElement>(".content");
  if (!page || still()) return Promise.resolve();
  const out = page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-in", fill: "forwards" });
  setTimeout(() => out.cancel(), 700); // never leave the page hidden if the view did not change
  return out.finished.catch(() => undefined);
}

// Every image fades in once its pixels have arrived, so nothing pops in.
document.addEventListener("load", event => {
  const img = event.target;
  if (img instanceof HTMLImageElement && !still()) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease" });
}, true);
