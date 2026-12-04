// TheTVDB API v4. Needs an API key (and the subscriber PIN for user-supported keys).
// Anime are taken from the "Anime" genre, Japanese origin and language.
// Titles and posters are enriched from AniList where an ID mapping exists.
import { fetchJson, memo, forget, HttpError, PAGE_SIZE, mapLimit } from '../util.js';
import { anilistIdForTvdb } from '../mapping.js';
import { anilistByIds, toItem as anilistToItem } from './anilist.js';

const BASE = 'https://api4.thetvdb.com/v4';

function tokenKey(cfg) {
  return `tvdb:token:${cfg.tvdbKey}:${cfg.tvdbPin || ''}`;
}

function login(cfg) {
  return memo(tokenKey(cfg), 20 * 24 * 3600e3, async () => {
    const body = { apikey: cfg.tvdbKey };
    if (cfg.tvdbPin) body.pin = cfg.tvdbPin;
    const json = await fetchJson(`${BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return json.data.token;
  });
}

async function api(path, cfg) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await login(cfg);
    try {
      return await fetchJson(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
    } catch (err) {
      if (err instanceof HttpError && err.status === 401 && attempt === 0) {
        forget(tokenKey(cfg));
        continue;
      }
      throw err;
    }
  }
}

function animeGenreId(cfg) {
  return memo('tvdb:genre:anime', 7 * 24 * 3600e3, async () => {
    const json = await api('/genres', cfg);
    const g = (json.data || []).find((x) => x.slug === 'anime' || /^anime$/i.test(x.name));
    if (!g) throw new Error('TVDB: Anime genre not found');
    return g.id;
  });
}

async function filtered(params, cfg) {
  const genre = await animeGenreId(cfg);
  const qs = new URLSearchParams({ country: 'jpn', lang: 'jpn', genre: String(genre), ...params });
  return memo(`tvdb:filter:${qs}`, 6 * 3600e3, async () => {
    const json = await api(`/series/filter?${qs}`, cfg);
    return json.data || [];
  });
}

// Returns one source page: { items, done }. `page` starts at 0.
export async function tvdbCatalog(key, extra, cfg, page = 0) {
  if (!cfg.tvdbKey) return { items: [], done: true };
  let list;
  switch (key) {
    case 'top':
      list = await filtered({ sort: 'score', sortType: 'desc' }, cfg);
      break;
    case 'airing':
      list = await filtered({ sort: 'score', sortType: 'desc', status: '1' }, cfg);
      break;
    default:
      return { items: [], done: true };
  }
  const window = list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const done = (page + 1) * PAGE_SIZE >= list.length;

  // Enrich with AniList titles/posters (one batched request).
  const anilistIds = await mapLimit(window, 10, (s) => anilistIdForTvdb(s.id));
  let byId = new Map();
  try {
    byId = await anilistByIds(anilistIds, cfg);
  } catch (err) {
    console.error('AniList enrichment failed:', err.message);
  }

  const items = window.map((s, i) => {
    const m = byId.get(anilistIds[i]);
    if (m) {
      const item = anilistToItem(m, cfg);
      item.type = 'series';
      item.ids = { ...item.ids, tvdb: s.id };
      return item;
    }
    return {
      ids: { tvdb: s.id },
      type: 'series',
      name: s.name,
      poster: s.image,
      description: s.overview,
      releaseInfo: s.year ? String(s.year) : undefined,
    };
  });
  return { items, done };
}

// Used by the configure page check line.
export async function verifyTvdb(cfg) {
  if (!cfg.tvdbKey) return { ok: true, message: 'Optional. Add a key for the TVDB catalogs' };
  try {
    forget(tokenKey(cfg));
    await login(cfg);
    const genre = await animeGenreId(cfg);
    return { ok: true, message: `Key works (anime genre #${genre})` };
  } catch (err) {
    return { ok: false, message: err.status === 401 ? 'TVDB rejected this key or PIN' : `TVDB did not answer (${err.status || err.message})` };
  }
}
