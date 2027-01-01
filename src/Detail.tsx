import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Anime, SeriesDetails } from "./services/anipm";
import { AnimeTitleLogo, Backdrop, SiteLogo } from "./parts";
import { ratingStyle } from "./custom";
import { Episodes, plain } from "./Episodes";
import { STATUS, StatusCircle, uiStatus } from "./Status";
import { Select } from "./Select";

type Props = {
  anime: Anime; details: SeriesDetails | null; loading: boolean; error: string; entry?: Anime; episode: number; continuing: boolean;
  completed: number[]; blur: boolean; setBlur: (v: boolean) => void; trailer: boolean; showLogo: boolean; backLabel: string;
  onBack: () => void; onWatch: () => void; onPlay: (n: number) => void; onComplete: (n: number) => void; onLibrary: () => void;
  onList: (status: string, score: number | null) => void; onBrowse: (name: string) => void; onOpen: (anime: Anime) => void;
};
export function Detail(p: Props) {
  const d = p.details || (p.anime as SeriesDetails);
  const [tab, setTab] = useState("Episodes");
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setTab("Episodes"); setMore(false); window.scrollTo(0, 0); }, [p.anime.anilistId]);

  const all = d.episodeList || [];
  const status = uiStatus(p.entry?.userList?.status);
  const myScore = p.entry?.userList?.score || 0;
  const malId = d.malId || p.anime.malId;
  const poster = d.poster || p.anime.poster || "";
  const banner = d.banner || p.anime.banner || poster;
  const synopsis = plain(d.synopsis || "");
  const title = d.title || p.anime.title;
  const counts = d.episodes;
  const tabs: [string, number?][] = [["Episodes", all.length], ["Details"], ["Cast", d.cast?.length], ["Related", d.related?.length], ["More like this", d.recommendations?.length]];
  const share = () => navigator.clipboard?.writeText(`https://anilist.co/anime/${p.anime.anilistId}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  const posters = (items: Anime[]) => <div className="dx-posters">{items.map(item => <button key={item.anilistId} onClick={() => p.onOpen(item)}>
    <img src={item.poster || ""} alt="" loading="lazy" /><strong>{item.title}</strong><small>{item.relation || [item.year, item.format].filter(Boolean).join(" · ")}</small>
  </button>)}</div>;

  return <section className="dx">
    <Backdrop className="dx-backdrop" image={banner} trailer={p.trailer ? d.trailer : null} />
    <button className="dx-back" aria-label={`Back to ${p.backLabel}`} title={`Back to ${p.backLabel}`} onClick={p.onBack}>←</button>
    <aside className="dx-side">
      {poster && <div className="dx-art"><img className="dx-poster" src={poster} alt={title} /><StatusCircle anime={{ ...p.anime, ...d }} /></div>}
      <div className="dx-card">
        <div className="dx-card-head"><span>Your rating</span><b>{myScore || "–"}/10</b></div>
        <div className="dx-stars">{Array.from({ length: 10 }, (_, i) => i + 1).map(n => <button key={n} aria-label={`Rate ${n} of 10`} className={n <= myScore ? "on" : ""} onClick={() => p.onList(status || "PLAN_TO_WATCH", n === myScore ? null : n)}>★</button>)}</div>
        <Select aria-label="List status" value={status} onChange={e => e.target.value && p.onList(e.target.value, myScore || null)}>
          <option value="">Not in your list</option>{STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <small>Saved here and sent to connected <SiteLogo name="AniList" /><SiteLogo name="MyAnimeList" /></small>
      </div>
      <dl>
        {([["Format", d.format?.replace(/_/g, " ")], ["Status", d.status?.replace(/_/g, " ")], ["Episodes", counts?.total], ["Duration", d.durationMinutes && `${d.durationMinutes} min per episode`], ["Studios", d.studios?.join(", ")], ["Score", d.score != null && `★ ${d.score.toFixed(1)}`]] as const)
          .map(([label, value]) => value ? <div key={label}><dt>{label}</dt><dd>{value}</dd></div> : null)}
      </dl>
    </aside>
    <div className="dx-main">
      {p.showLogo ? <AnimeTitleLogo id={p.anime.anilistId} title={title} fallback={<h1>{title}</h1>} /> : <h1>{title}</h1>}
      <div className="dx-chips">
        {d.score != null && <span style={ratingStyle(d.score)}>★ {d.score.toFixed(1)}</span>}
        {d.year && <span>{d.year}</span>}
        {counts?.total ? <span>{counts.total} Episodes</span> : null}
        {d.format && <span>{d.format.replace(/_/g, " ")}</span>}
        {(d.genres || []).slice(0, 4).map(g => <button key={g} onClick={() => p.onBrowse(g)}>{g}</button>)}
      </div>
      <p className={`dx-synopsis ${more ? "" : "clamp"}`}>{synopsis || (p.loading ? "Loading synopsis…" : "No synopsis available.")}</p>
      {synopsis.length > 200 && <button className="dx-more" onClick={() => setMore(v => !v)}>{more ? "Less" : "More"}</button>}
      <div className="dx-actions">
        <button className="dx-watch" onClick={p.onWatch} disabled={p.loading}>▶ {p.continuing ? `Continue · Episode ${p.episode}` : "Watch now"}</button>
        <div className="dx-pill">
          <button title={p.entry ? "Remove from library" : "Add to library"} aria-pressed={!!p.entry} onClick={p.onLibrary}>{p.entry ? "✓" : "+"}</button>
          <button title="Copy AniList link" onClick={share}>{copied ? "Copied" : "Share"}</button>
          <button title="Open on AniList" onClick={() => void openUrl(`https://anilist.co/anime/${p.anime.anilistId}`)}><SiteLogo name="AniList" /></button>
          {malId && <button title="Open on MyAnimeList" onClick={() => void openUrl(`https://myanimelist.net/anime/${malId}`)}><SiteLogo name="MyAnimeList" /></button>}
        </div>
      </div>
      <div className="dx-tabs" role="tablist">{tabs.map(([name, count]) => (count !== 0 && (count || name === "Details")) || name === "Episodes" ? <button key={name} role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name}{count ? <em>{count}</em> : null}</button> : null)}</div>

      {p.error && <p className="empty">Could not load details: {p.error}</p>}
      {tab === "Details" && <div className="dx-details"><div className="detail-tags">{(d.genres || []).map(g => <button key={g} onClick={() => p.onBrowse(g)}>{g}</button>)}</div>
        {(d.tags || []).length > 0 && <><h3><SiteLogo name="AniList" /> Tag relevance</h3><div className="dx-tags">{d.tags!.slice(0, 14).map(t => <button key={t.name} onClick={() => p.onBrowse(t.name)}><span>{t.name}</span><i><b style={{ width: `${t.rank}%` }} /></i><em>{t.rank}%</em></button>)}</div></>}</div>}
      {tab === "Cast" && <div className="dx-cast">{(d.cast || []).map(c => <div key={c.name}>{c.image && <img src={c.image} alt="" loading="lazy" />}<span><strong>{c.name}</strong><small>{c.role.toLowerCase()}{c.voice ? ` · ${c.voice}` : ""}</small></span></div>)}</div>}
      {tab === "Related" && posters(d.related || [])}
      {tab === "More like this" && posters(d.recommendations || [])}
      {tab === "Episodes" && <Episodes animeId={p.anime.anilistId} episodes={all} counts={counts} malId={malId} current={p.episode} completed={p.completed} blur={p.blur} setBlur={p.setBlur} banner={banner} loading={p.loading} onPlay={p.onPlay} onComplete={p.onComplete} />}
    </div>
  </section>;
}
