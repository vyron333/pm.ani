import { Select } from "./Select";
export type Custom = Record<string, string>;
export const ACCENTS: Record<string, string> = { dark: "#8eb8ff", light: "#3565d6", midnight: "#6ea8ff", oled: "#ffffff", ocean: "#38bdf8", rose: "#fb7185", forest: "#4ade80", sunset: "#fb923c", nord: "#88c0d0", grape: "#a78bfa", mocha: "#d9a066", crimson: "#f0616d", aurora: "#4ade80" };

const STOPS = [[4, 127, 16, 24], [5.5, 180, 58, 22], [6.2, 230, 122, 24], [7, 240, 204, 40], [8, 54, 156, 68], [9, 10, 88, 42]];
export function ratingStyle(score: number) {
  const s = Math.min(9, Math.max(4, score)), i = Math.max(1, STOPS.findIndex(x => x[0] >= s));
  const a = STOPS[i - 1], b = STOPS[i], t = (s - a[0]) / (b[0] - a[0]);
  const [r, g, bl] = [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t));
  return { background: `rgb(${r},${g},${bl})`, color: r * .3 + g * .59 + bl * .11 > 135 ? "#111" : "#fff", padding: "3px 8px", borderRadius: 8 };
}

const COLORS = [["bg", "Background"], ["sidebar", "Top bar"], ["surface", "Cards and panels"], ["text", "Main text"], ["muted", "Secondary text"], ["accent", "Accent"], ["particles", "Particles"], ["glow", "Text glow"]];
const RANGES: [string, string, number, number, number, number][] = [["radius", "Corner roundness", 0, 32, 1, 18], ["count", "Particle amount", 10, 200, 10, 70], ["size", "Particle size", .5, 3, .25, 1], ["speed", "Particle speed", .25, 3, .25, 1], ["browse", "Browse titles per row", 4, 9, 1, 7], ["home", "Home titles per row", 3, 6, 1, 6], ["hero", "Banner slide seconds", 4, 20, 1, 8]];

export function customVars(c: Custom) {
  const v: Record<string, string> = {};
  for (const k of ["bg", "sidebar", "surface", "text", "muted", "glow"]) if (c[k]) v[`--${k}`] = c[k];
  if (c.bg) v.backgroundColor = c.bg;
  if (c.text) v.color = c.text;
  if (c.surface) { v["--surface-2"] = `color-mix(in srgb, ${c.surface} 90%, gray)`; v["--surface-3"] = `color-mix(in srgb, ${c.surface} 80%, gray)`; }
  if (c.radius) v["--radius"] = `${c.radius}px`;
  if (c.browse) v["--browse-cols"] = c.browse;
  if (c.home) v["--home-cols"] = String(Math.min(6, Math.max(3, Number(c.home) || 6)));
  if (c.hero) v["--hero-time"] = `${c.hero}s`;
  if (c.font) v["--font"] = c.font;
  return v;
}

export function Customize({ value, onChange }: { value: Custom; onChange: (v: Custom) => void }) {
  const set = (k: string, x: string) => onChange({ ...value, [k]: x });
  return <>
    <section className="st-card"><header><h2>Colors</h2><p>Override any part of the current theme.</p></header>
      <div className="customize">
        {COLORS.map(([k, label]) => <label key={k}><span>{label}</span><small>{value[k] || "Theme default"}</small><input type="color" value={value[k] || "#808080"} onChange={e => set(k, e.target.value)} /></label>)}
      </div>
    </section>
    <section className="st-card"><header><h2>Layout, font and particles</h2></header>
      <div className="customize">
        {RANGES.map(([k, label, min, max, step, base]) => {
          const rangeValue = k === "home" ? Math.min(6, Math.max(3, Number(value[k]) || base)) : value[k] || base;
          return <label key={k}><span>{label}</span><small>{rangeValue}</small><input type="range" min={min} max={max} step={step} value={rangeValue} onChange={e => set(k, e.target.value)} /></label>;
        })}
        <label><span>Falling shape</span><small /><Select value={value.shape || "dots"} onChange={e => set("shape", e.target.value)}><option value="dots">Dots</option><option value="snow">Snow</option><option value="snowflakes">Snowflakes</option><option value="hearts">Hearts</option><option value="rain">Rain</option></Select></label>
        <label><span>Font</span><small /><Select value={value.font || ""} onChange={e => set("font", e.target.value)}><option value="">Default</option><option value="Georgia, serif">Serif</option><option value="ui-rounded, 'Nunito', system-ui">Rounded</option><option value="ui-monospace, monospace">Monospace</option></Select></label>
      </div>
      <button className="library-button st-reset" onClick={() => onChange({})}>Reset everything to theme defaults</button>
    </section>
  </>;
}
