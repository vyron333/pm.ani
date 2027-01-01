/**
 * One local ORBIT library, without an in-app profile system.
 * Older builds stored each local profile under u:<profile-id>:<key>. On first
 * launch, migrate the active profile first, then any remaining profile keys
 * that do not conflict, preserving the existing device data.
 */

// Cached catalogue data can fill the storage limit. It downloads again, so drop it first.
const CACHE = "pm-ani-api-cache:";
const clearCache = () => Object.keys(localStorage).filter(k => k.startsWith(CACHE)).forEach(k => localStorage.removeItem(k));

// A full store must never crash the app: make room and try once more.
const write = Storage.prototype.setItem;
Storage.prototype.setItem = function (key: string, value: string) {
  try { write.call(this, key, value); }
  catch {
    clearCache();
    try { write.call(this, key, value); } catch (error) { console.warn("Could not save", key, error); }
  }
};

/** Moves one value without needing room for two copies. Keeps the old one if it cannot. */
function move(from: string, to: string) {
  const value = localStorage.getItem(from);
  if (value === null) return;
  localStorage.removeItem(from);
  try { write.call(localStorage, to, value); }
  catch { write.call(localStorage, from, value); }
}

function migrateLegacyProfiles() {
  const active = sessionStorage.getItem("anipm-active");
  let ids: string[] = [];
  try {
    const saved = JSON.parse(localStorage.getItem("anipm-profiles") || "[]");
    if (Array.isArray(saved)) ids = saved.map((item: { id?: unknown }) => typeof item?.id === "string" ? item.id : "").filter(Boolean);
  } catch { /* malformed legacy profile index */ }
  const order = [...new Set([...(active ? [active] : []), ...ids])];
  const legacyKeys = Object.keys(localStorage).filter(key => key.startsWith("u:"));
  if (legacyKeys.length) clearCache();
  for (const id of order) {
    const prefix = `u:${id}:`;
    for (const oldKey of legacyKeys.filter(key => key.startsWith(prefix))) {
      const key = oldKey.slice(prefix.length);
      if (key && localStorage.getItem(key) === null) move(oldKey, key);
    }
  }
  // Retire extra profile copies, but never one that still has nowhere to go.
  for (const oldKey of legacyKeys) {
    const key = oldKey.replace(/^u:[^:]*:/, "");
    if (localStorage.getItem(key) !== null) localStorage.removeItem(oldKey);
  }
  localStorage.removeItem("anipm-profiles");
  sessionStorage.removeItem("anipm-active");
}

try { migrateLegacyProfiles(); }
catch (error) { console.warn("Could not move old profile data", error); }

/** All local keys, used by the backup exporter. */
export const ownKeys = () => Object.keys(localStorage);
