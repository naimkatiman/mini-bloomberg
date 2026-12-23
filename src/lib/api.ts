// Talks to the local proxy (server/index.mjs). Every call degrades to demo data on failure,
// and reports where the data came from so the UI can show it honestly.
declare const __DEMO_ONLY__: boolean;
export const DEMO_ONLY = typeof __DEMO_ONLY__ !== 'undefined' && __DEMO_ONLY__;

export type ApiResult<T> = { data: T; src: string; note?: string; stale?: number; fresh?: string[] };

let proxyDown = DEMO_ONLY;
export const isProxyDown = () => proxyDown;

/** Sends JSON to the local server (only ever this machine's own server). */
export async function post<T>(path: string, body: unknown): Promise<T | null> {
  if (proxyDown) return null;
  try {
    const res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json();
    return j?.ok ? (j.data as T) : null;
  } catch { return null; }
}

export async function api<T>(path: string, timeoutMs = 12000): Promise<ApiResult<T> | null> {
  if (proxyDown) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`/api/${path}`, { signal: ctl.signal });
    if (res.status === 404 && !res.headers.get('content-type')?.includes('json')) { proxyDown = true; return null; }
    const body = await res.json();
    if (!body?.ok) return null;
    return { data: body.data as T, src: body.src, note: body.note, stale: typeof body.stale === 'number' ? body.stale : undefined, fresh: Array.isArray(body.fresh) ? body.fresh : undefined };
  } catch {
    // A static host (no proxy) answers with HTML or nothing at all.
    if (path === 'health') proxyDown = true;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
