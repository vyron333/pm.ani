import { useState, type CSSProperties, type ReactNode } from "react";
import { setHideFromCapture } from "./platform";
import { ACCENTS, Customize, type Custom } from "./custom";
import { DataSettings } from "./Data";
import { SiteLogo } from "./parts";
import { usePref } from "./prefs";

export type Theme = "dark" | "light" | "midnight" | "oled" | "custom" | "ocean" | "rose" | "forest" | "sunset" | "nord" | "grape" | "mocha" | "crimson" | "aurora";
export const VERSION = "0.3.3";
const SECTIONS = ["Appearance", "Playback", "AniList", "MyAnimeList", "Discord", "Local Data", "Application Information"] as const;
export type SettingsTab = typeof SECTIONS[number];
type Set<T> = (value: T | ((old: T) => T)) => void;
type Look = { glass: boolean; glow: boolean };
export type Service = { connected: boolean; name?: string; connect: () => void; disconnect: () => void; importNow: () => void; progress: boolean; setProgress: Set<boolean> };
type Props = {
  tab: SettingsTab; setTab: (tab: SettingsTab) => void;
  appearance: {
    theme: Theme; setTheme: Set<Theme>; custom: Custom; setCustom: (v: Custom) => void; accent: string;
    customBackground: string; setCustomBackground: Set<string>; customAccent: string; setCustomAccent: Set<string>;
    reducedMotion: boolean; setReducedMotion: Set<boolean>; showAnimeLogo: boolean; setShowAnimeLogo: Set<boolean>;
    trailers: boolean; setTrailers: Set<boolean>; look: Look; setLook: Set<Look>; particles: boolean; setParticles: Set<boolean>;
  };
  playback: { blur: boolean; setBlur: Set<boolean>; skipFiller: boolean; setSkipFiller: Set<boolean> };
  anilist: Service; mal: Service; syncBusy: boolean; syncStatus: string;
  discord: { enabled: boolean; setEnabled: Set<boolean>; status: string };
};

const THEMES: [Theme, string, string, string][] = [
  ["dark", "Orbit black", "#000000", "#0e0c14"], ["oled", "Pure OLED", "#000000", "#080808"], ["grape", "Deep purple", "#0e0819", "#1a1030"],
  ["midnight", "Midnight", "#080f1d", "#101e33"], ["light", "Light", "#f3f1f8", "#ffffff"], ["ocean", "Ocean", "#0b1520", "#122334"],
  ["rose", "Rose", "#1b1118", "#2d1b28"], ["forest", "Forest", "#101812", "#1b2b20"], ["sunset", "Sunset", "#1c1412", "#33221c"],
  ["nord", "Nord", "#242933", "#2b303b"], ["mocha", "Mocha", "#17110e", "#241b16"], ["crimson", "Crimson", "#140709", "#220d11"],
  ["aurora", "Aurora", "#06151a", "#0c232a"], ["custom", "Custom", "", ""],
];
const SWATCHES = ["#9b78f5", "#7c4dff", "#c4a7ff", "#ffffff", "#6ea8ff", "#38bdf8", "#4ade80", "#fb7185"];

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="ob-group"><header><h3>{title}</h3>{note && <p>{note}</p>}</header><div>{children}</div></section>;
}
function Row({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <div className="ob-row"><div><strong>{title}</strong>{note && <span>{note}</span>}</div>{children}</div>;
}
function Switch({ title, note, on, set }: { title: string; note?: string; on: boolean; set: (v: boolean) => void }) {
  return <Row title={title} note={note}><button type="button" role="switch" aria-checked={on} aria-label={title} className="ob-switch" onClick={() => set(!on)}><i /></button></Row>;
}
function Choice({ title, note, value, set, options }: { title: string; note?: string; value: string; set: (v: string) => void; options: [string, string][] }) {
  return <Row title={title} note={note}><div className="ob-seg" role="group" aria-label={title}>{options.map(([v, label]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)}>{label}</button>)}</div></Row>;
}
function PrefSwitch({ k, fallback, ...rest }: { k: string; fallback: "true" | "false"; title: string; note?: string }) {
  const [value, set] = usePref(k, fallback);
  return <Switch {...rest} on={value === "true"} set={v => set(String(v))} />;
}

function Account({ site, service: s, busy, status }: { site: "AniList" | "MyAnimeList"; service: Service; busy: boolean; status: string }) {
  const slug = site === "AniList" ? "anilist" : "mal";
  return <>
    <div className={`ob-account ${s.connected ? "on" : ""}`}>
      <SiteLogo name={site} />
      <div><strong>{s.connected ? "Connected" : "Not connected"}</strong><span>{s.connected ? s.name ? `Signed in as @${s.name}` : `${site} access is saved on this device.` : `Sign in on ${site}'s own page. No ORBIT account is needed.`}</span></div>
      {s.connected ? <><button className="ob-btn ghost" onClick={s.connect}>Reconnect</button><button className="ob-btn ghost" onClick={s.disconnect}>Disconnect</button></>
        : <button className="ob-btn" onClick={s.connect}>Connect</button>}
    </div>
    {status && <p className="ob-note" role="status">{status}</p>}
    <Group title="List import" note="Merges your list into the local library. Imported titles stay if you disconnect.">
      <Row title={`Import from ${site}`}><button className="ob-btn" disabled={!s.connected || busy} onClick={s.importNow}>{busy ? "Working…" : "Import now"}</button></Row>
      <PrefSwitch k={`pm-ani-import-launch-${slug}`} fallback="false" title="Import when ORBIT starts" note="Refresh this list each time the app opens." />
    </Group>
    <Group title="Progress synchronization">
      <Switch title={`Send watch progress to ${site}`} note="Updates your list when an episode counts as watched." on={s.progress} set={s.setProgress} />
      <p className="ob-note">Changing a title's status or score by hand is always sent to connected services.</p>
    </Group>
  </>;
}

const size = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`;
const isCache = (k: string) => /^pm-ani-(api-cache|filler):/.test(k) || /synopsis|meta-cache/.test(k);
const GROUPS: [string, (k: string) => boolean][] = [
  ["Library and favorites", k => /^ani-pm-(library|favorites)$/.test(k)],
  ["Progress and history", k => /^ani-pm-(progress|completed|history|positions)$/.test(k)],
  ["Cached catalog data", isCache],
  ["Sign-ins and preferences", () => true],
];

function CaptureSwitch() {
  const [on, set] = useState(() => localStorage.getItem("orbit-hide-capture") === "true");
  const [failed, setFailed] = useState(false);
  const change = (v: boolean) => setHideFromCapture(v)
    .then(() => { localStorage.setItem("orbit-hide-capture", String(v)); set(v); setFailed(false); }, () => setFailed(true));
  return <Switch title="Hide from screen capture" note={failed ? "Could not change this setting." : "Hides the whole window. Does not work with most screen sharing on macOS 15 or later."} on={on} set={v => void change(v)} />;
}

function LocalData() {
  const [, refresh] = useState(0);
  const [confirm, setConfirm] = useState("");
  const keys = Object.keys(localStorage);
  const taken = new Set<string>();
  const usage = GROUPS.map(([label, test]) => {
    const mine = keys.filter(k => !taken.has(k) && test(k));
    mine.forEach(k => taken.add(k));
    return [label, mine.reduce((n, k) => n + (k.length + (localStorage.getItem(k)?.length || 0)) * 2, 0), mine.length] as const;
  });
  const clearCache = () => { keys.filter(isCache).forEach(k => localStorage.removeItem(k)); refresh(n => n + 1); };
  const erase = (id: string, names: string[]) => {
    if (confirm !== id) return setConfirm(id);
    names.forEach(k => localStorage.removeItem(k)); location.reload();
  };
  return <>
    <Group title="Storage">{usage.map(([label, bytes, n]) => <Row key={label} title={label} note={`${n} ${n === 1 ? "item" : "items"}`}><b>{size(bytes)}</b></Row>)}</Group>
    <Group title="Cache"><Row title="Clear cached catalog data" note="It downloads again when needed. Your library is not touched."><button className="ob-btn ghost" onClick={clearCache}>Clear cache</button></Row></Group>
    <Group title="Backup and restore"><DataSettings /></Group>
    <Group title="Erase from this device" note="These cannot be undone. Export a backup first.">
      <Row title="Watch progress and history"><button className="ob-btn danger" onClick={() => erase("progress", ["ani-pm-progress", "ani-pm-completed", "ani-pm-history", "ani-pm-positions"])}>{confirm === "progress" ? "Confirm erase" : "Erase"}</button></Row>
      <Row title="Local library and favorites" note="Lists on AniList and MyAnimeList stay as they are."><button className="ob-btn danger" onClick={() => erase("library", ["ani-pm-library", "ani-pm-favorites"])}>{confirm === "library" ? "Confirm erase" : "Erase"}</button></Row>
    </Group>
  </>;
}

export function Settings({ tab, setTab, appearance: a, playback: p, anilist, mal, syncBusy, syncStatus, discord }: Props) {
  const [audio, setAudio] = usePref("ani-pm-default-audio", "sub");
  const [threshold, setThreshold] = usePref("ani-pm-watched-at", "75");
  return <section className="ob-page ob-settings">
    <header className="ob-head"><div><h1>Settings</h1></div></header>
    <div className="ob-split">
      <nav className="ob-tabs" aria-label="Settings sections">{SECTIONS.map(name => <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)}><span>{name}</span></button>)}</nav>
      <div className="ob-split-body" key={tab}>
        <h2 className="ob-sub">{tab}</h2>
        {tab === "Appearance" && <>
          <Group title="Theme">
            <div className="ob-themes">{THEMES.map(([value, label, bg, surface]) => {
              const style = { "--p-bg": value === "custom" ? a.customBackground : bg, "--p-surface": value === "custom" ? `color-mix(in srgb, ${a.customBackground} 84%, white)` : surface, "--p-accent": value === "custom" ? a.customAccent : ACCENTS[value] } as CSSProperties;
              return <button key={value} aria-pressed={a.theme === value} onClick={() => a.setTheme(value)}><span style={style} aria-hidden="true"><i /><i /><i /></span>{label}</button>;
            })}</div>
            {a.theme === "custom" && <Row title="Custom theme colors"><span className="ob-pickers"><label>Background<input type="color" value={a.customBackground} onChange={e => a.setCustomBackground(e.target.value)} /></label><label>Accent<input type="color" value={a.customAccent} onChange={e => a.setCustomAccent(e.target.value)} /></label></span></Row>}
          </Group>
          <Group title="Accent color">
            <div className="ob-swatches">{SWATCHES.map(c => <button key={c} aria-label={`Accent ${c}`} aria-pressed={a.accent.toLowerCase() === c} style={{ background: c }} onClick={() => a.setCustom({ ...a.custom, accent: c })} />)}
              <input type="color" aria-label="Custom accent" value={/^#[0-9a-f]{6}$/i.test(a.accent) ? a.accent : "#9b78f5"} onChange={e => a.setCustom({ ...a.custom, accent: e.target.value })} />
              <button className="ob-link" onClick={() => { const { accent: _, ...rest } = a.custom; a.setCustom(rest); }}>Use theme accent</button></div>
          </Group>
          <Group title="Interface">
            <Switch title="Official title artwork" note="Show series logos where one is available." on={a.showAnimeLogo} set={a.setShowAnimeLogo} />
            <Switch title="Frosted surfaces" on={a.look.glass} set={v => a.setLook(l => ({ ...l, glass: v }))} />
            <Switch title="Text glow" on={a.look.glow} set={v => a.setLook(l => ({ ...l, glow: v }))} />
          </Group>
          <Group title="Animation">
            <Switch title="Reduce motion" note="Stops transitions, planetary drift and particles." on={a.reducedMotion} set={a.setReducedMotion} />
            <Switch title="Featured trailers" note="Let the home banner play muted trailers." on={a.trailers} set={a.setTrailers} />
            <Switch title="Ambient particles" note="Background particles behind every page." on={a.particles} set={a.setParticles} />
            {a.particles && <Choice title="Particle shape" value={a.custom.shape || "stars"} set={shape => a.setCustom({ ...a.custom, shape })} options={[["dots", "Dots"], ["stars", "Stars"], ["hearts", "Hearts"], ["snowflakes", "Snowflakes"]]} />}
          </Group>
          <details className="ob-advanced"><summary>Advanced colors, layout and fonts</summary><Customize value={a.custom} onChange={a.setCustom} /></details>
        </>}
        {tab === "Playback" && <>
          <Group title="Audio and subtitles">
            <Choice title="Default audio" note="Used when you open a title. Falls back to Sub if the catalog has no dub." value={audio} set={setAudio} options={[["sub", "Japanese (Sub)"], ["dub", "English (Dub)"]]} />
            <p className="ob-note">Subtitle track and styling are chosen inside the video player, which does not let ORBIT set them.</p>
          </Group>
          <Group title="Playback behavior">
            <PrefSwitch k="ani-pm-autonext" fallback="false" title="Autoplay next episode" note="Load the next episode when the current one ends." />
            <PrefSwitch k="ani-pm-resume" fallback="true" title="Resume where you left off" note="Seek to your saved position in an episode." />
            <Switch title="Skip filler episodes" note="Used by next, previous and autoplay." on={p.skipFiller} set={p.setSkipFiller} />
            <Switch title="Blur spoiler images" on={p.blur} set={p.setBlur} />
            <CaptureSwitch />
            <PrefSwitch k="ani-pm-compact" fallback="false" title="Compact player view" />
            <PrefSwitch k="ani-pm-ambient" fallback="false" title="Ambient glow behind the player" />
          </Group>
          <Group title="Progress tracking">
            <Choice title="Count an episode as watched at" value={threshold} set={setThreshold} options={[["70", "70%"], ["75", "75%"], ["85", "85%"], ["90", "90%"]]} />
          </Group>
        </>}
        {tab === "AniList" && <Account site="AniList" service={anilist} busy={syncBusy} status={syncStatus} />}
        {tab === "MyAnimeList" && <Account site="MyAnimeList" service={mal} busy={syncBusy} status={syncStatus} />}
        {tab === "Discord" && <Group title="Discord Rich Presence" note="Discord must already be open on this computer.">
          <Switch title="Show my activity" note="Shows the anime, episode and minutes left on your Discord profile." on={discord.enabled} set={discord.setEnabled} />
          <Row title="Status" note={discord.status}><span /></Row>
        </Group>}
        {tab === "Local Data" && <LocalData />}
        {tab === "Application Information" && <>
          <div className="ob-about"><img src="/orbit-icon.svg" alt="ORBIT logo" /><div><h3>ORBIT</h3><span>Version {VERSION}</span></div></div>
          <Group title="About">
            <Row title="What it is" note="A local-first desktop app for discovering, tracking and watching anime."><b>Desktop</b></Row>
            <Row title="Accounts" note="No ORBIT login or registration. AniList and MyAnimeList are optional."><b>None required</b></Row>
            <Row title="Built with" note="React, TypeScript, Vite and Tauri"><b>2.x</b></Row>
          </Group>
          <Group title="Credits">
            <Row title="Metadata and schedules" note="AniList, MyAnimeList (through Jikan), Kitsu and AniZip"><span /></Row>
            <Row title="Catalog and video player" note="Provided by a third-party service"><span /></Row>
            <Row title="Foundation" note="Developed from the pm.ani project"><span /></Row>
          </Group>
        </>}
      </div>
    </div>
  </section>;
}
