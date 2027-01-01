// Public OAuth application identifiers used by the ani.pm desktop client.
// Never put OAuth client secrets or user access tokens in this file.
export const DEFAULT_ANILIST_CLIENT_ID = "62450";
export const DEFAULT_MAL_CLIENT_ID = localStorage.getItem("ani-pm-mal-client") || "b35514000d2f336ae24ac82938fd43b6";
// Register this exact callback URL in your MAL developer application.
// Comes from .env.local (not committed) or the MAL_CLIENT_SECRET repository secret.
export const DEFAULT_MAL_CLIENT_SECRET: string = import.meta.env.VITE_MAL_CLIENT_SECRET || "";
export const DEFAULT_MAL_REDIRECT_URI = "http://localhost:1421/callback";
