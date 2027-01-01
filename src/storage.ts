// Each profile gets its own copy of the app's saved data (library, progress, settings, sign-ins).
export type User = { id: string; name: string; pfp: string };
export const MAX_PROFILES = 5;
const LIST = "anipm-profiles", ACTIVE = "anipm-active";
const CACHES = ["pm-ani-api-cache:", "pm-ani-filler:", "pm-ani-synopsis:"];
const SHARED = ["ani-pm-profile", "ani-pm-mal-client", "ani-pm-mal-secret"];
const personal = (k: string) => /^(ani-pm|pm-ani)-/.test(k) && !SHARED.includes(k) && !CACHES.some(p => k.startsWith(p));

const { getItem: read, setItem: write, removeItem: drop } = Storage.prototype;
const active = sessionStorage.getItem(ACTIVE);
const scoped = (store: Storage, k: string) => active && store === localStorage && personal(k) ? `u:${active}:${k}` : k;

// A full localStorage must never crash the app: drop re-downloadable caches, then retry.
function safeWrite(store: Storage, key: string, value: string) {
  try { write.call(store, key, value); return; } catch { /* full */ }
  for (const k of Object.keys(store)) if (CACHES.some(p => k.startsWith(p))) drop.call(store, k);
  try { write.call(store, key, value); } catch (error) { console.warn(`Could not save ${key}`, String(error)); }
}
Storage.prototype.getItem = function (k) { return read.call(this, scoped(this, k)); };
Storage.prototype.setItem = function (k, v) { safeWrite(this, scoped(this, k), v); };
Storage.prototype.removeItem = function (k) { drop.call(this, scoped(this, k)); };

export const profiles = (): User[] => { try { return JSON.parse(localStorage.getItem(LIST) || "[]"); } catch { return []; } };
export const current = () => profiles().find(u => u.id === active);
/** The active profile's keys under their normal names (used by backup). */
export const ownKeys = () => Object.keys(localStorage).filter(k => k.startsWith(`u:${active}:`)).map(k => k.slice(`u:${active}:`.length));
export function choose(id: string | null) {
  if (id) sessionStorage.setItem(ACTIVE, id); else sessionStorage.removeItem(ACTIVE);
  location.reload();
}
export function saveProfile(user: User) {
  const list = profiles(), exists = list.some(u => u.id === user.id);
  if (!exists && !list.length) // the first profile inherits everything saved before profiles existed
    for (const k of Object.keys(localStorage).filter(personal)) {
      const value = read.call(localStorage, k)!;
      drop.call(localStorage, k); safeWrite(localStorage, `u:${user.id}:${k}`, value);
    }
  localStorage.setItem(LIST, JSON.stringify(exists ? list.map(u => u.id === user.id ? user : u) : [...list, user].slice(0, MAX_PROFILES)));
}
export function deleteProfile(id: string) {
  for (const k of Object.keys(localStorage)) if (k.startsWith(`u:${id}:`)) drop.call(localStorage, k);
  localStorage.setItem(LIST, JSON.stringify(profiles().filter(u => u.id !== id)));
}
