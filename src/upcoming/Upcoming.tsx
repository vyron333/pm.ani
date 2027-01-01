import { useCallback, useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { getAiring, type UpcomingAiring } from "../services/anilist";
import { AudioFilter, AudioNote, clock, dateText, dayStart, onDay, openAiring, until, useAudioFilter, type Audio, type OpenAnime } from "./shared";
import "./upcoming.css";

/** One Earth year takes 35 seconds; every other period follows the real ratio. */
const PLANETS: [string, number][] = [["Mercury", .241], ["Venus", .615], ["Earth", 1], ["Mars", 1.881], ["Jupiter", 11.862], ["Saturn", 29.457], ["Uranus", 84.011]];
const seconds = (i: number) => PLANETS[i][1] * 35;

/** Position i of 7: one step further out and one seventh of a turn further round. */
function orbit(i: number) {
  const radius = 16.5 + i * 4.85;
  const angle = ((-55 + i * (360 / 7)) * Math.PI) / 180;
  return { radius, left: 50 + radius * Math.cos(angle), top: 50 + radius * Math.sin(angle) };
}

export function Upcoming({ open }: { open: OpenAnime }) {
  const [items, setItems] = useState<UpcomingAiring[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const [audio, setAudio] = useState<Audio>("all");
  const [turn, setTurn] = useState(1);
  const { match, checking, unknown } = useAudioFilter(items, audio);

  const load = useCallback(() => {
    setLoading(true); setError("");
    getAiring(dayStart(0), dayStart(8)).then(setItems)
      .catch((e: Error) => setError(e.message || "The schedule could not be loaded."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const days = Array.from({ length: 8 }, (_, offset) => ({ offset, date: dayStart(offset), list: onDay(items, offset).filter(match) }));
  const day = days[selected];
  const pick = (next: number) => { if (next !== selected) { setTurn(next > selected ? 1 : -1); setSelected(next); } };
  const count = (n: number) => loading ? "Loading" : error ? "Unavailable" : `${n} ${n === 1 ? "episode" : "episodes"}`;
  const label = (offset: number, n: number) => `${offset ? dateText(dayStart(offset), { weekday: "long", month: "long", day: "numeric" }) : "Today"}, ${count(n)}`;
  const keys = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const nextDay = (selected + step + 8) % 8;
    pick(nextDay);
    (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`[data-day="${nextDay}"]`)?.focus();
  };

  return <section className="ob-page ob-solar">
    <header className="ob-head">
      <div><h1>The week in orbit</h1><p>Today is the Sun. Each planet is one of the next seven days, moving outward. Times are local.</p></div>
      <AudioFilter value={audio} onChange={setAudio} />
    </header>
    <AudioNote audio={audio} checking={checking} unknown={unknown} />
    <div className="ob-solar-layout">
      <div className="ob-sky" role="group" aria-label="Pick a day" onKeyDown={keys}>
        {days.slice(1).map((d, i) => <i key={d.offset} aria-hidden="true" className={`ob-ring ${selected === d.offset ? "on" : ""}`} style={{ width: `${orbit(i).radius * 2}%`, height: `${orbit(i).radius * 2}%` }} />)}
        <button data-day="0" className="ob-sun" aria-pressed={selected === 0} aria-label={label(0, days[0].list.length)} onClick={() => pick(0)}>
          <small>Today</small><b>{new Date(days[0].date * 1000).getDate()}</b><span>{count(days[0].list.length)}</span>
        </button>
        {days.slice(1).map((d, i) => <div key={d.offset} className="ob-drift" style={{ "--period": `${seconds(i)}s` } as CSSProperties}>
          <button data-day={d.offset} className="ob-planet" aria-pressed={selected === d.offset} aria-label={`${PLANETS[i][0]}: ${label(d.offset, d.list.length)}`} title={`${PLANETS[i][0]} · one orbit every ${seconds(i) < 60 ? `${seconds(i).toFixed(1)} s` : `${(seconds(i) / 60).toFixed(1)} min`}`} onClick={() => pick(d.offset)}
            style={{ left: `${orbit(i).left}%`, top: `${orbit(i).top}%`, "--size": `${Math.min(1, d.list.length / 40)}` } as CSSProperties}>
            <i className={`ob-body p${i}`} aria-hidden="true">{new Date(d.date * 1000).getDate()}</i>
            <span>{dateText(d.date, { weekday: "short" })}<em>{loading || error ? "·" : d.list.length}</em></span>
          </button>
        </div>)}
      </div>

      <div className="ob-days" role="group" aria-label="Pick a day">{days.map(d => <button key={d.offset} aria-pressed={selected === d.offset} onClick={() => pick(d.offset)}>{d.offset ? dateText(d.date, { weekday: "short" }) : "Today"}<b>{new Date(d.date * 1000).getDate()}</b></button>)}</div>

      <aside className="ob-panel" aria-live="polite">
        <div className="ob-swap" key={selected} style={{ "--turn": turn } as CSSProperties}>
        <header>
          <i className={`ob-orb ${selected ? `ob-body p${selected - 1}` : "sunny"}`} aria-hidden="true" />
          <div><small>{selected ? `${PLANETS[selected - 1][0]} · ` : "The Sun · "}{selected === 0 ? "Today" : selected === 1 ? "Tomorrow" : `In ${selected} days`}</small><h2>{dateText(day.date, { weekday: "long", month: "long", day: "numeric" })}</h2></div>
          <b>{count(day.list.length)}</b>
        </header>
        {loading ? <div className="ob-skeletons" role="status" aria-label="Loading schedule"><i /><i /><i /></div>
          : error ? <div className="ob-state" role="alert"><strong>Schedule unavailable</strong><p>{error}</p><button className="ob-btn" onClick={load}>Try again</button></div>
          : !day.list.length ? <div className="ob-state"><strong>{checking ? "Checking availability" : "A quiet orbit"}</strong><p>{checking ? "One moment." : audio === "all" ? "Nothing is scheduled for this day." : "No series on this day match the filter."}</p></div>
          : <ol>{day.list.map(item => <li key={`${item.anime.anilistId}-${item.episode}`}>
            <button onClick={() => openAiring(open, item)}>
              <time>{clock(item.airingAt)}<small>{until(item.airingAt)}</small></time>
              {item.anime.poster ? <img src={item.anime.poster} alt="" loading="lazy" /> : <span className="ob-noart" />}
              <span><strong>{item.anime.title}</strong><small>Episode {item.episode}</small><span className="ob-tags">{item.anime.genres?.slice(0, 2).map(g => <i key={g}>{g}</i>)}</span></span>
            </button>
          </li>)}</ol>}
        </div>
      </aside>
    </div>
  </section>;
}
