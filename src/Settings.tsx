import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ACCENTS, Customize, type Custom } from "./custom";
import { DataSettings } from "./Data";
import { SiteLogo } from "./parts";

export type Theme = "dark" | "light" | "midnight" | "oled" | "custom" | "ocean" | "rose" | "forest" | "sunset" | "nord" | "grape" | "mocha" | "crimson" | "aurora";
export type SettingsTab = "Appearance" | "Accounts" | "Discord";
type Look = { glass: boolean; glow: boolean };
type Set<T> = (value: T | ((old: T) => T)) => void;

type Props = {
  tab: SettingsTab; setTab: (tab: SettingsTab) => void;
  appearance: {
    theme: Theme; setTheme: Set<Theme>; custom: Custom; setCustom: (v: Custom) => void;
    customBackground: string; setCustomBackground: Set<string>; customAccent: string; setCustomAccent: Set<string>;
    reducedMotion: boolean; setReducedMotion: Set<boolean>; showAnimeLogo: boolean; setShowAnimeLogo: Set<boolean>;
    trailers: boolean; setTrailers: Set<boolean>; look: Look; setLook: Set<Look>; particles: boolean; setParticles: Set<boolean>;
  };
  accounts: {
    syncProgressEnabled: boolean; setSyncProgressEnabled: Set<boolean>; syncBusy: boolean; syncStatus: string;
    anilistConnected: boolean; anilistName?: string; connectAniList: () => void; disconnectAniList: () => void; syncAniListNow: () => void;
    malConnected: boolean; beginMalLogin: () => void; disconnectMal: () => void; syncMalNow: () => void;
    aniPmConnected: boolean; aniPmLoginBusy: boolean; aniPmLoginStatus: string;
    connectAniPm: (identifier: string, password: string) => Promise<void>;
  };
  discord: { enabled: boolean; setEnabled: Set<boolean>; connected: boolean; status: string };
};

// Background and panel colour of each preset, as defined in the theme stylesheets.
const PRESETS: [Theme, string, string, string][] = [
  ["dark", "Graphite", "#0b0d12", "#1b1f2a"], ["light", "Light", "#eef2f8", "#ffffff"], ["midnight", "Midnight blue", "#080f1d", "#101e33"],
  ["oled", "OLED black", "#000000", "#121212"], ["ocean", "Ocean", "#0b1520", "#122334"], ["rose", "Rose", "#1b1118", "#2d1b28"],
  ["forest", "Forest", "#101812", "#1b2b20"], ["sunset", "Sunset", "#1c1412", "#33221c"], ["nord", "Nord", "#242933", "#2b303b"],
  ["grape", "Grape", "#140d22", "#1e1433"], ["mocha", "Mocha", "#17110e", "#241b16"], ["crimson", "Crimson", "#140709", "#220d11"],
  ["aurora", "Aurora", "#06151a", "#0c232a"], ["custom", "Custom", "", ""],
];

const ICONS: Record<SettingsTab, string> = {
  Appearance: "M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2.5 1.5-2.5h2.5A3.5 3.5 0 0021 13c0-5.5-4-10-9-10zM7.5 11.5h.01M10.5 7.5h.01M15 8h.01",
  Accounts: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  Discord: "M4 6h16v11H9l-5 4z",
};

export function DiscordMark() {
  return <svg className="discord-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19.7 5.2a18.4 18.4 0 0 0-4.5-1.4l-.6 1.2a16.8 16.8 0 0 0-5.2 0l-.6-1.2a18.4 18.4 0 0 0-4.5 1.4C1.5 9.4.7 13.5 1.1 17.5a18.2 18.2 0 0 0 5.5 2.8l1.2-2a11.8 11.8 0 0 1-1.9-.9l.5-.4a13 13 0 0 0 11.2 0l.5.4a11.8 11.8 0 0 1-1.9.9l1.2 2a18.2 18.2 0 0 0 5.5-2.8c.5-4.7-.8-8.8-3.2-12.3ZM8.8 14.9c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.4 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" /></svg>;
}

function Card({ title, note, children, className = "" }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return <section className={`st-card ${className}`}><header><h2>{title}</h2>{note && <p>{note}</p>}</header>{children}</section>;
}
function Row({ title, note, children }: { title: ReactNode; note: string; children: ReactNode }) {
  return <div className="st-row"><div><strong>{title}</strong><span>{note}</span></div>{children}</div>;
}
function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="st-switch" onClick={onChange}><i /></button>;
}
const Badge = ({ on }: { on: boolean }) => <span className={`st-badge ${on ? "on" : ""}`}>{on ? "Connected" : "Not connected"}</span>;

export function Settings({ tab, setTab, appearance: a, accounts: c, discord: d }: Props) {
  const [aniPmEmail, setAniPmEmail] = useState("");
  const [aniPmPassword, setAniPmPassword] = useState("");

  async function submitAniPmLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await c.connectAniPm(aniPmEmail, aniPmPassword);
    setAniPmPassword("");
  }

  return <section className="other-page settings-page">
    <h1>Settings</h1>
    <div className="st-layout">
      <nav className="st-nav" aria-label="Settings sections">
        {(["Appearance", "Accounts", "Discord"] as const).map(name => <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>{name}
        </button>)}
      </nav>
      <div className="st-body">
        {tab === "Appearance" && <>
          <Card title="Theme" note="Pick a preset.">
            <div className="st-themes">{PRESETS.map(([value, label, bg, surface]) => {
              const custom = value === "custom";
              const colors: CSSProperties & { "--p-bg": string; "--p-surface": string; "--p-accent": string } = { "--p-bg": custom ? a.customBackground : bg, "--p-surface": custom ? `color-mix(in srgb, ${a.customBackground} 84%, white)` : surface, "--p-accent": custom ? a.customAccent : ACCENTS[value] };
              return <button key={value} className="st-theme" aria-pressed={a.theme === value} onClick={() => a.setTheme(value)}>
                <span className="st-preview" style={colors} aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <strong>{label}</strong>
              </button>;
            })}</div>
            <Row title="Custom colors" note="Choose your own background and accent color.">
              <div className="st-pickers">
                <label>Background<input type="color" value={a.customBackground} onChange={e => { a.setCustomBackground(e.target.value); a.setTheme("custom"); }} aria-label="Custom background color" /></label>
                <label>Accent<input type="color" value={a.customAccent} onChange={e => { a.setCustomAccent(e.target.value); a.setTheme("custom"); }} aria-label="Custom accent color" /></label>
              </div>
            </Row>
          </Card>
          <Card title="Display and motion">
            <Row title="Reduce motion" note="Limit animated transitions and movement throughout the interface."><Toggle label="Reduce motion" on={a.reducedMotion} onChange={() => a.setReducedMotion(v => !v)} /></Row>
            <Row title={<>Anime title logo <span className="beta-tag">BETA</span></>} note="Show the series' transparent logo on banners and above the player. Not every series has one."><Toggle label="Anime title logo" on={a.showAnimeLogo} onChange={() => a.setShowAnimeLogo(v => !v)} /></Row>
            <Row title="Banner trailers" note="Fade the artwork into the trailer after 0.5 seconds, muted."><Toggle label="Banner trailers" on={a.trailers} onChange={() => a.setTrailers(v => !v)} /></Row>
            <Row title="Liquid glass" note="Frosted, glossy panels."><Toggle label="Liquid glass" on={a.look.glass} onChange={() => a.setLook(v => ({ ...v, glass: !v.glass }))} /></Row>
            <Row title="Text glow" note="A soft glow on titles and their ratings."><Toggle label="Text glow" on={a.look.glow} onChange={() => a.setLook(v => ({ ...v, glow: !v.glow }))} /></Row>
            <Row title="Falling particles" note="Drifting dots behind the interface. Off while watching or when motion is reduced."><Toggle label="Falling particles" on={a.particles} onChange={() => a.setParticles(v => !v)} /></Row>
          </Card>
          <Customize value={a.custom} onChange={a.setCustom} />
          <Card title="About">
            <Row title="ani.pm on GitHub" note="Source code, releases, changelog and project updates.">
              <div className="st-actions"><button className="library-button" onClick={() => void openUrl("https://github.com/vyron333/pm.ani")}>Open GitHub ↗</button><button className="library-button" onClick={() => void openUrl("https://github.com/vyron333/pm.ani/releases")}>View releases ↗</button></div>
            </Row>
          </Card>
        </>}
        {tab === "Accounts" && <>
          <Card title="Account connections" note="Connect your anime lists. Imported titles stay in your local library if you disconnect.">
            <div className="st-account">
              <div className="st-service"><span className="st-anipm-logo" aria-hidden="true">ani.pm</span><div><strong>ANI.PM</strong><span>Sign-in is verified for this app session only. Your password and session cookie are not saved.</span></div><Badge on={c.aniPmConnected} /></div>
              <form className="st-auth-form" onSubmit={submitAniPmLogin}>
                <label className="st-auth-field">Email<input type="email" autoComplete="username" value={aniPmEmail} onChange={event => setAniPmEmail(event.target.value)} required /></label>
                <label className="st-auth-field">Password<input type="password" autoComplete="current-password" value={aniPmPassword} onChange={event => setAniPmPassword(event.target.value)} required /></label>
                <div className="st-actions"><button className="library-button" type="submit" disabled={c.aniPmLoginBusy}>{c.aniPmLoginBusy ? "Connecting…" : "Connect ANI.PM"}</button></div>
              </form>
              {c.aniPmLoginStatus && <p className="st-status" role="status">{c.aniPmLoginStatus}</p>}
            </div>
            <div className="st-account">
              <div className="st-service"><SiteLogo name="AniList" /><div><strong>AniList</strong><span>{c.anilistName ? `Signed in as @${c.anilistName}` : "Sign in once in the AniList window and your library imports automatically."}</span></div><Badge on={c.anilistConnected} /></div>
              <div className="st-actions"><button className="library-button" onClick={c.connectAniList}>Connect AniList</button>{c.anilistConnected && <button className="library-button" disabled={c.syncBusy} onClick={c.syncAniListNow}>Sync library</button>}{c.anilistConnected && <button className="text-button" onClick={c.disconnectAniList}>Disconnect</button>}</div>
            </div>
            <div className="st-account">
              <div className="st-service"><SiteLogo name="MyAnimeList" /><div><strong>MyAnimeList</strong><span>Uses MyAnimeList's sign-in page. You don't need to enter a Client ID or callback.</span></div><Badge on={c.malConnected} /></div>
              <div className="st-actions"><button className="library-button" onClick={c.beginMalLogin}>Authorize MyAnimeList ↗</button>{c.malConnected && <button className="library-button" disabled={c.syncBusy} onClick={c.syncMalNow}>{c.syncBusy ? "Syncing…" : "Sync library"}</button>}{c.malConnected && <button className="text-button" onClick={c.disconnectMal}>Disconnect</button>}</div>
            </div>
            {c.syncStatus && <p className="st-status" role="status">{c.syncStatus}</p>}
          </Card>
          <Card title="Syncing">
            <Row title="Sync progress with your accounts" note="Update connected AniList and MAL lists when episodes are completed or skipped."><Toggle label="Sync progress with your accounts" on={c.syncProgressEnabled} onChange={() => c.setSyncProgressEnabled(v => !v)} /></Row>
          </Card>
          <Card title="Backup & restore"><DataSettings /></Card>
        </>}
        {tab === "Discord" && <>
          <Card title="Discord Rich Presence" note="Show the anime title, episode, and minutes left from the embedded player, with Discord's elapsed activity timer. Discord Desktop must already be running; ani.pm will not open it.">
            <div className="st-account">
              <div className="st-service"><span className="st-discord-logo"><DiscordMark /></span><div><strong>Discord</strong><span>{d.status}</span></div><Badge on={d.connected} /></div>
            </div>
            <Row title="Show my activity" note="Displays anime title, current episode, and rounded-up minutes left. The green elapsed timer tracks when this activity started. Cleared when you turn this off."><Toggle label="Discord Rich Presence" on={d.enabled} onChange={() => d.setEnabled(v => !v)} /></Row>
          </Card>
        </>}
      </div>
    </div>
  </section>;
}
