// Public OAuth application identifiers used by the ani.pm desktop client.
// Never put OAuth client secrets or user access tokens in this file.
export const DEFAULT_ANILIST_CLIENT_ID = "62617";
export const DEFAULT_MAL_CLIENT_ID = "cdb7f5a2217957c3f29efe127d1282da";
// Register this exact callback URL in your MAL developer application.
// Comes from .env.local (not committed) or the MAL_CLIENT_SECRET repository secret.
export const DEFAULT_MAL_CLIENT_SECRET: string = import.meta.env.VITE_MAL_CLIENT_SECRET || "";
export const DEFAULT_MAL_REDIRECT_URI = "http://localhost:1421/callback";
