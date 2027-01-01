/** Remembers where each episode was left, using the player's time reports and its `seek` command. */
const KEY = "ani-pm-positions";
type Saved = Record<string, number>;
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
export const readSavedPositions = read;

export function createResume() {
  let current = "", since = 0, restored = false, wrote = 0, last = 0;
  const report = (key: string, time: number, duration: number, seek: (time: number) => void) => {
    const now = Date.now();
    if (key !== current) { current = key; since = now; restored = false; wrote = 0; last = 0; }
    if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return;
    last = time;
    const saved = read()[key] || 0;
    if (!restored) {
      restored = true;
      // Only jump if the player started from the beginning; it may have restored the spot itself.
      if (saved > 30 && saved < duration * .9 && time < 10) { since = now; seek(saved); return; }
    }
    // A short grace period stops the previous episode's last reports being filed under this one.
    if (now - since < 4000 || now - wrote < 5000) return;
    const all = read();
    if (time / duration >= .9) delete all[key];
    else if (time >= 15) { delete all[key]; all[key] = Math.floor(time); }
    else return;
    wrote = now;
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-200)))); } catch { /* optional */ }
  };
  /** Call when the episode changes, so coming back to one restores it again. */
  const reset = () => { current = ""; last = 0; };
  return Object.assign(report, { position: () => last, reset });
}
