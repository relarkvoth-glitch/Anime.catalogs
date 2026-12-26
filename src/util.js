export const UA = 'anime-catalogs/1.0 (+https://github.com)';
export const PAGE_SIZE = 50;

// Small in-memory promise cache. Survives between requests while the
// serverless instance stays warm; the CDN cache does the heavy lifting.
const cache = new Map();
const MAX_ENTRIES = 1000;

export function memo(key, ttlMs, fn) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.exp > now) return hit.promise;
  const promise = Promise.resolve()
    .then(fn)
    .catch((err) => {
      cache.delete(key);
      throw err;
    });
  cache.set(key, { promise, exp: now + ttlMs });
  if (cache.size > MAX_ENTRIES) {
    for (const [k, v] of cache) {
      if (v.exp <= now || cache.size > MAX_ENTRIES) cache.delete(k);
      if (cache.size <= MAX_ENTRIES * 0.8) break;
    }
  }
  return promise;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function fetchJson(url, { method = 'GET', headers = {}, body, timeout = 10000 } = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
    body,
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HttpError(res.status, `${method} ${new URL(url).host} -> ${res.status} ${text.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
}

// Run async mapper over items with limited concurrency.
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

export function stripHtml(s) {
  if (!s) return undefined;
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function currentSeason(date = new Date()) {
  const m = date.getUTCMonth();
  const seasons = ['WINTER', 'WINTER', 'WINTER', 'SPRING', 'SPRING', 'SPRING', 'SUMMER', 'SUMMER', 'SUMMER', 'FALL', 'FALL', 'FALL'];
  return { season: seasons[m], year: date.getUTCFullYear() };
}

export function nextSeason(date = new Date()) {
  const { season, year } = currentSeason(date);
  const order = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
  const idx = order.indexOf(season);
  return idx === 3 ? { season: 'WINTER', year: year + 1 } : { season: order[idx + 1], year };
}

export function rating10(x) {
  if (x == null || Number.isNaN(Number(x))) return undefined;
  return Number(x).toFixed(1);
}

export function forget(key) {
  cache.delete(key);
}
