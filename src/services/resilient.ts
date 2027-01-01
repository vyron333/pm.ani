/**
 * Read-through cache for catalogue endpoints. If a source is temporarily
 * unavailable, the most recent successful JSON response is returned.
 * Authentication, writes, and player URLs intentionally do not use this.
 */
const PREFIX = "pm-ani-api-cache:";
const MAX_ENTRY = 400_000;

function cacheKey(input: RequestInfo | URL, init?: RequestInit) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method || (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")).toUpperCase();
  const body = init?.body ? String(init.body) : "";
  return PREFIX + method + ":" + url + (body ? ":" + body : "");
}

const RETRY_MS = [2000, 8000, 20000, 40000]; // AniList blocks for about a minute after its limit

export async function resilientFetch(input: RequestInfo | URL, init?: RequestInit, attempt = 0): Promise<Response> {
  const key = cacheKey(input, init);
  const canCache = !init?.signal && (!init?.method || init.method.toUpperCase() === "GET" || Boolean(init.body));
  try {
    const response = await fetch(input, { signal: AbortSignal.timeout(12000), ...init });
    if (response.status >= 500 || response.status === 429) throw new Error(`Source unavailable (${response.status})`);
    if (response.ok && canCache) {
      const store = response.clone();
      setTimeout(async () => {
      const copy = await store.text().catch(() => "");
      if (copy && copy.length <= MAX_ENTRY) {
        try {
          const keys = Object.keys(localStorage).filter(item => item.startsWith(PREFIX));
          if (keys.length >= 40 && !keys.includes(key)) {
            keys.slice(0, Math.max(1, keys.length - 34)).forEach(item => localStorage.removeItem(item));
          }
          localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), body: copy, status: response.status, contentType: response.headers.get("content-type") || "application/json" }));
        } catch { /* storage is optional; live response still succeeds */ }
      }
      }, 200);
    }
    return response;
  } catch (error) {
    if (canCache) {
      try {
        const saved = localStorage.getItem(key);
        if (saved) {
          const cached = JSON.parse(saved) as { body: string; status: number; contentType: string };
          return new Response(cached.body, { status: cached.status || 200, headers: { "Content-Type": cached.contentType || "application/json", "X-AniPM-Cache": "stale-fallback" } });
        }
      } catch { /* ignore invalid or unavailable cache */ }
    }
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https://graphql.anilist.co") && !init?.signal && attempt < RETRY_MS.length) {
      await new Promise(done => setTimeout(done, RETRY_MS[attempt]));
      return resilientFetch(input, init, attempt + 1);
    }
    throw error;
  }
}
