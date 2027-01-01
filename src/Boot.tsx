import { useEffect, useState } from "react";
import { current } from "./storage";
import { Face } from "./Profile";

const STEPS = ["Signing you in", "Cataloging your library", "Downloading assets", "Syncing watch history", "Indexing episodes", "Preparing artwork", "Setting up the player", "Almost there"];

export type Stage = "boot" | "paint" | "text" | "done";
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const load = (src: string) => { const i = new Image(); i.src = src; return i.decode().catch(() => undefined); };

/** boot (loader) -> paint (visuals, no text) -> text (fade in) -> done */
export function useBoot(ready: boolean, images: (string | null | undefined)[]) {
  const [stage, setStage] = useState<Stage>("boot");
  const [duration] = useState(() => 7000 + Math.random() * 7000);
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), duration); return () => clearTimeout(t); }, [duration]);
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 15000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (stage !== "boot" || !waited || (!ready && !late)) return;
    let alive = true;
    const art = Promise.all([document.fonts.ready, ...images.filter(Boolean).map(s => load(s as string))]);
    void Promise.race([art, wait(3000)]).then(() => { if (alive) setStage("paint"); });
    return () => { alive = false; };
  }, [ready, late, waited]);
  useEffect(() => {
    if (stage === "boot" || stage === "done") return;
    const t = setTimeout(() => setStage(stage === "paint" ? "text" : "done"), stage === "paint" ? 800 : 50);
    return () => clearTimeout(t);
  }, [stage]);
  return { stage, duration };
}

export function Loader({ stage, duration }: { stage: Stage; duration: number }) {
  const [step, setStep] = useState(0);
  const user = current();
  useEffect(() => {
    const t = setInterval(() => setStep(n => Math.min(n + 1, STEPS.length - 1)), duration / STEPS.length);
    return () => clearInterval(t);
  }, [duration]);
  if (stage === "text" || stage === "done") return null;
  return <div className={`boot ${stage}`} role="status">
    {user && <span className="boot-face"><Face user={user} /></span>}
    <p key={step}>{STEPS[step]}…</p>
    <small>This typically takes between 5–30 seconds, sometimes minutes.</small>
  </div>;
}
