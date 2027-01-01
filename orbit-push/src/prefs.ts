import { useState } from "react";

/** Small device preferences, read at the moment they are needed. */
export const pref = (key: string, fallback: string) => localStorage.getItem(key) ?? fallback;

export function usePref(key: string, fallback: string) {
  const [value, setValue] = useState(() => pref(key, fallback));
  return [value, (next: string) => { localStorage.setItem(key, next); setValue(next); }] as const;
}
