// Streaming-service catalogs from TMDB (what is on Prime Video, Disney+ ...).
// Used as live stand-ins for imported streaming catalogs. Switched on by
// TMDB_API_KEY (v3 key or v4 read access token) on the server.
// TMDB_REGION sets the country whose streaming offer is used (default US).
import { fetchJson, memo, mapLimit } from '../util.js';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';

// TMDB watch-provider ids, and TV network ids for "originals".
const SERVICES = {
  netflix: { provider: '8', network: '213' },
  prime: { provider: '9|119', network: '1024' },
  disney: { provider: '337', network: '2739' },
  hbo: { provider: '1899|384', network: '3186|49' },
  hulu: { provider: '15', network: '453' },
  apple: { provider: '350', network: '2552' },
  paramount: { provider: '531', network: '4330' },
  peacock: { provider: '386|387', network: '3353' },
  crunchyroll: { provider: '283', network: '1112' },
  hidive: { provider: '430', network: '2384' },
  shudder: { provider: '99', network: '1371' },
  discovery: { provider: '520', network: '4883' },
  mgm: { provider: '34', network: '6219' },
};

function auth(key) {
  // v4 read access tokens are JWTs; v3 keys are 32 hex characters.
  return key.startsWith('eyJ') ? { headers: { Authorization: `Bearer ${key}` }, params: {} } : { headers: {}, params: { api_key: key } };
}

function call(path, params, key, ttl) {
  const a = auth(key);
  const qs = new URLSearchParams({ ...a.params, ...params });
  const url = `${API}${path}?${qs}`;
  return memo(`tmdb:${path}?${new URLSearchParams(params)}`, ttl, () => fetchJson(url, { headers: a.headers, timeout: 10000 }));
}

function imdbFor(media, id, key) {
  return memo(`tmdb:imdb:${media}:${id}`, 30 * 24 * 3600e3, async () => {
    try {
      const ext = await call(`/${media}/${id}/external_ids`, {}, key, 30 * 24 * 3600e3);
      return ext.imdb_id || null;
    } catch {
      return null;
    }
  });
}

const today = () => new Date().toISOString().slice(0, 10);

// key: "<service>.<variant>.<movie|tv>", variant: popular | toprated | latest | top10 | originals
export async function tmdbCatalog(key, extra, cfg, page = 0) {
  const apiKey = cfg.tmdbKey || process.env.TMDB_API_KEY;
  if (!apiKey) return { items: [], done: true };
  const [service, variant, media] = key.split('.');
  const svc = SERVICES[service];
  if (!svc || !['movie', 'tv'].includes(media)) return { items: [], done: true };
  const region = (process.env.TMDB_REGION || 'US').toUpperCase();
  const dateField = media === 'movie' ? 'primary_release_date' : 'first_air_date';

  const params = { page: String(page + 1), include_adult: 'false', language: 'en-US' };
  if (variant === 'originals' && media === 'tv') {
    params.with_networks = svc.network;
    params.sort_by = 'popularity.desc';
  } else {
    params.with_watch_providers = svc.provider;
    params.watch_region = region;
    params.with_watch_monetization_types = 'flatrate';
    params.sort_by = 'popularity.desc';
  }
  if (variant === 'toprated') {
    params.sort_by = 'vote_average.desc';
    params['vote_count.gte'] = '300';
  }
  if (variant === 'latest') {
    params.sort_by = `${dateField}.desc`;
    params[`${dateField}.lte`] = today();
    params['vote_count.gte'] = '5';
  }

  const json = await call(`/discover/${media}`, params, apiKey, 3 * 3600e3);
  let results = json.results || [];
  let done = page + 1 >= Math.min(json.total_pages || 1, 25);
  if (variant === 'top10') {
    if (page > 0) return { items: [], done: true };
    results = results.slice(0, 10);
    done = true;
  }
  const imdb = await mapLimit(results, 10, (r) => imdbFor(media, r.id, apiKey));
  const items = results
    .map((r, i) => ({
      ids: { imdb: imdb[i] },
      type: media === 'movie' ? 'movie' : 'series',
      name: r.title || r.name,
      poster: r.poster_path ? `${IMG}/w500${r.poster_path}` : undefined,
      background: r.backdrop_path ? `${IMG}/w1280${r.backdrop_path}` : undefined,
      description: r.overview,
      releaseInfo: (r.release_date || r.first_air_date || '').slice(0, 4),
      rating: r.vote_average,
    }))
    .filter((it) => it.ids.imdb);
  return { items, done };
}

// Used to check a key before it is saved.
export async function verifyTmdb(apiKey) {
  try {
    const a = auth(apiKey);
    await fetchJson(`${API}/configuration?${new URLSearchParams(a.params)}`, { headers: a.headers });
    return { ok: true, message: 'TMDB key works' };
  } catch (err) {
    return { ok: false, message: err.status === 401 ? 'TMDB rejected this key' : `TMDB did not answer (${err.status || err.message})` };
  }
}
