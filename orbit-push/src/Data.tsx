import { useState } from "react";
import { ownKeys } from "./storage";
import { invoke } from "@tauri-apps/api/core";

// Sign-in tokens and app keys never go into a backup.
const safe = (k: string) => /^(ani-pm|pm-ani)-/.test(k) && !/api-cache|filler:|token|secret|client|verifier|state|oauth|profile/i.test(k);

export function DataSettings() {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState<[string, string][]>([]);

  async function save() {
    const data = Object.fromEntries(ownKeys().filter(safe).map(k => [k, localStorage.getItem(k)]));
    const contents = JSON.stringify({ app: "ORBIT", version: 1, data }, null, 2);
    try { setStatus(`Saved to ${await invoke<string>("save_backup", { contents })}`); }
    catch (e) {
      if ("__TAURI_INTERNALS__" in window) return setStatus(`Export failed: ${e}`);
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([contents])); a.download = "orbit-backup.json"; a.click(); setStatus("Backup downloaded.");
    }
  }
  async function read(file?: File) {
    setPending([]);
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.app !== "ani.pm" && parsed.app !== "ORBIT") throw new Error("This backup file is not compatible with ORBIT.");
      const entries = Object.entries(parsed.data).filter(([k, v]) => safe(k) && typeof v === "string") as [string, string][];
      for (const [k, v] of entries) if (/library|progress|completed|custom$|look/.test(k) && /^\s*[[{]/.test(v)) JSON.parse(v);
      if (!entries.length) throw new Error("The backup is empty.");
      setPending(entries); setStatus(`Ready to restore ${entries.length} items. This replaces what is saved now.`);
    } catch (e) { setStatus(`Import failed: ${e instanceof Error ? e.message : e}`); }
  }
  const restore = () => { pending.forEach(([k, v]) => localStorage.setItem(k, v)); location.reload(); };

  return <div className="data-settings">
    <p>Export your library, progress and settings to a file, or restore from one. Sign-ins are not included.</p>
    <button className="library-button" onClick={() => void save()}>Export to file</button>
    <label className="library-button">Import from file<input type="file" accept=".json,application/json" hidden onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label>
    {pending.length > 0 && <button className="library-button" onClick={restore}>Replace my data</button>}
    {status && <p role="status">{status}</p>}
  </div>;
}
