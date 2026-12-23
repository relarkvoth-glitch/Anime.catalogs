// Title details ("meta") so Nuvio and Stremio can open every item in our
// catalogs even when no other details addon is installed.
// Order: the imported addon (if it offers details for this ID), then
// Cinemeta for IMDb IDs, then the Anime Kitsu addon for Kitsu IDs.
import { fetchJson, memo } from '../util.js';
import { remoteManifest } from './external.js';

const CINEMETA = 'https://v3-cinemeta.strem.io';
const KITSU_ADDON = 'https://anime-kitsu.strem.fun';

export const META_ID_PREFIXES = ['tt', 'kitsu:'];

function baseOf(manifestUrl) {
  const u = new URL(manifestUrl);
  u.pathname = u.pathname.replace(/\/manifest\.json$/, '');
  u.search = '';
  return u.toString().replace(/\/$/, '');
}

function manifestOffersMeta(m, type, id) {
  const topTypes = m.types || [];
  const topPrefixes = m.idPrefixes || [];
  return (m.resources || []).some((r) => {
    const name = typeof r === 'string' ? r : r?.name;
    if (name !== 'meta') return false;
    const types = (typeof r === 'object' && r.types?.length ? r.types : topTypes) || [];
    const prefixes = (typeof r === 'object' && r.idPrefixes?.length ? r.idPrefixes : topPrefixes) || [];
    return types.includes(type) && (!prefixes.length || prefixes.some((p) => id.startsWith(p)));
  });
}

async function tryFetch(base, type, id) {
  const url = `${base}/meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
  try {
    const json = await memo(`meta:${url}`, 6 * 3600e3, () => fetchJson(url, { timeout: 8000 }));
    return json?.meta && json.meta.id ? json.meta : null;
  } catch {
    return null;
  }
}

export async function getMeta(type, id, cfg) {
  const other = type === 'movie' ? 'series' : 'movie';
  const sources = [];

  for (const extUrl of cfg.extUrls || []) {
    try {
      const m = await remoteManifest(extUrl);
      if (manifestOffersMeta(m, type, id)) sources.push([baseOf(extUrl), [type]]);
    } catch {
      // imported addon unavailable: fall through to the next one and the public sources
    }
  }
  if (id.startsWith('tt')) sources.push([CINEMETA, [type, other]]);
  if (id.startsWith('kitsu:')) sources.push([KITSU_ADDON, [type, 'anime', other]]);

  for (const [base, types] of sources) {
    for (const t of types) {
      const meta = await tryFetch(base, t, id);
      if (meta) return meta;
    }
  }
  return null;
}
