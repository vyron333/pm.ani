import { getSeries } from "./anipm";

export type Availability = { sub: boolean; dub: boolean };
const cache = new Map<number, Promise<Availability | null>>();
const queue: (() => void)[] = [];
let running = 0;

function next() {
  while (running < 4 && queue.length) { running++; queue.shift()!(); }
}

/** Which audio versions the catalog currently holds for a series; null when it cannot say. */
export function getAvailability(id: number): Promise<Availability | null> {
  let hit = cache.get(id);
  if (!hit) {
    hit = new Promise(resolve => {
      queue.push(() => {
        getSeries(id).then(series => {
          const list = series.episodeList || [];
          resolve({
            sub: Boolean(series.episodes?.sub) || list.some(ep => ep.available?.sub),
            dub: Boolean(series.episodes?.dub) || list.some(ep => ep.available?.dub),
          });
        }).catch(() => { cache.delete(id); resolve(null); }).finally(() => { running--; next(); });
      });
      next();
    });
    cache.set(id, hit);
  }
  return hit;
}
