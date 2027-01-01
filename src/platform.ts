/** Desktop helpers. */
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { openUrl as tauriOpen } from "@tauri-apps/plugin-opener";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Requests go through the desktop shell, so sites without browser access still work. */
export const nativeFetch = (input: string, init?: RequestInit): Promise<Response> => tauriFetch(input, init);

/** Asks the system to leave this window out of screenshots and screen shares. */
export const setHideFromCapture = (on: boolean): Promise<void> => getCurrentWindow().setContentProtected(on);

export const openUrl = (url: string): Promise<void> => tauriOpen(url);
