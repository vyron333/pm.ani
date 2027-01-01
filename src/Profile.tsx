import { useState, type ReactNode } from "react";
import { choose, current, deleteProfile, MAX_PROFILES, profiles, saveProfile, type User } from "./storage";

/** Square-crop and shrink the upload so it stays small in local storage. */
async function shrink(file: File) {
  const image = await createImageBitmap(file), side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 160;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 160, 160);
  return canvas.toDataURL("image/jpeg", .85);
}
export const Face = ({ user }: { user: { name: string; pfp: string } }) => user.pfp ? <img src={user.pfp} alt="" /> : <>{user.name[0]?.toUpperCase()}</>;

function Gate() {
  const [list, setList] = useState(profiles);
  const [draft, setDraft] = useState<User | null>(null);
  const [manage, setManage] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  const edit = (user: User) => { setDraft(user); setSure(false); setError(""); };
  const blank = () => {
    let old: Partial<User> = {};
    if (!list.length) try { old = JSON.parse(localStorage.getItem("ani-pm-profile") || "{}") || {}; } catch { /* none */ }
    edit({ id: Date.now().toString(36), name: old.name || "", pfp: old.pfp || "" });
  };
  const isNew = !!draft && !list.some(u => u.id === draft.id);
  const save = () => {
    const name = draft!.name.trim();
    if (!name) return setError("Enter a name.");
    if (list.some(u => u.id !== draft!.id && u.name.toLowerCase() === name.toLowerCase())) return setError("That name is already taken.");
    saveProfile({ ...draft!, name });
    if (isNew) return choose(draft!.id);
    setList(profiles()); setDraft(null);
  };
  return <main className="gate">
    {draft ? <div className="gate-form">
      <h1>{isNew ? "Create profile" : "Edit profile"}</h1>
      <label className="gate-face" tabIndex={0}>{draft.pfp ? <img src={draft.pfp} alt="Your picture" /> : <small>Add picture</small>}
        <input type="file" accept="image/*" hidden onChange={e => { const file = e.target.files?.[0]; if (file) shrink(file).then(pfp => setDraft(d => d && { ...d, pfp })).catch(() => setError("That image could not be read.")); }} />
      </label>
      <input autoFocus maxLength={24} placeholder="Profile name" aria-label="Profile name" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} onKeyDown={e => { if (e.key === "Enter") save(); }} />
      {error && <p role="alert">{error}</p>}
      <button className="solid" onClick={save}>{isNew ? "Create" : "Save"}</button>
      <button onClick={() => setDraft(null)}>Cancel</button>
      {!isNew && <button onClick={() => { if (!sure) return setSure(true); deleteProfile(draft.id); setList(profiles()); setDraft(null); }}>{sure ? "Confirm: delete this profile and its data" : "Delete profile"}</button>}
    </div> : <>
      <h1>{list.length ? "Who’s watching?" : "Create your profile"}</h1>
      <div className="gate-row">
        {list.map(u => <button key={u.id} onClick={() => manage ? edit(u) : choose(u.id)}><span className="gate-face"><Face user={u} /></span>{manage ? `Edit ${u.name}` : u.name}</button>)}
        {list.length < MAX_PROFILES && <button onClick={blank}><span className="gate-face plus">+</span>Add profile</button>}
      </div>
      {list.length > 0 && <button onClick={() => setManage(v => !v)}>{manage ? "Done" : "Manage profiles"}</button>}
    </>}
  </main>;
}

/** The app only mounts once a profile is picked, so it reads that profile's data. */
export const ProfileGate = ({ children }: { children: ReactNode }) => current() ? <>{children}</> : <Gate />;

export function Profile() {
  const user = current();
  if (!user) return null;
  return <button type="button" className="avatar" title={`${user.name}: switch or manage profiles`} aria-label="Switch or manage profiles" onClick={() => choose(null)}><Face user={user} /></button>;
}
