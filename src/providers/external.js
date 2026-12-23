// Catalogs imported from other Stremio addons (for example an Xperience
// catalog addon). Each imported addon's catalogs are listed on the configure
// page, and the ones you pick are served through this addon unchanged.
//
// A picked catalog is stored as "x.<tag>~<type>~<id>", where the tag is a short
// hash of the addon's link. Old settings used "x~<type>~<id>" for their single
// imported addon; normalizeConfig converts those.
import crypto from 'node:crypto';
import { fetchJson, memo } from '../util.js';
import { backupManifest } from '../backup.js';

const ANIME_HINT = /anime|^mal_|crunchyroll|hidive|ghibli|kitsu|anilist/i;
export const MAX_IMPORTS = 6;

export const addonTag = (manifestUrl) => crypto.createHash('sha256').update(manifestUrl).digest('hex').slice(0, 6);

export function isExternalId(id) {
  return typeof id === 'string' && (id.startsWith('x~') || /^x\.[0-9a-f]{6}~/.test(id));
}

export function externalId(manifestUrl, type, remoteId) {
  return `x.${addonTag(manifestUrl)}~${type}~${remoteId}`;
}

// { tag (null for the old format), type, remoteId }
export function parseExternalId(id) {
  const m = /^x(?:\.([0-9a-f]{6}))?~([^~]+)~(.+)$/.exec(id);
  return m ? { tag: m[1] || null, type: m[2], remoteId: m[3] } : null;
}

export function validManifestUrl(raw) {
  try {
    const u = new URL(String(raw).trim().replace(/^stremio:\/\//i, 'https://'));
    if (u.protocol !== 'https:') return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname) || u.hostname.endsWith('.internal')) return null;
    if (!u.pathname.endsWith('/manifest.json')) return null;
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

function baseOf(manifestUrl) {
  const u = new URL(manifestUrl);
  u.pathname = u.pathname.replace(/\/manifest\.json$/, '');
  u.search = '';
  return u.toString().replace(/\/$/, '');
}

// Tell apart catalogs that share a name ("Trending Anime" for movies and for series).
function displayName(c) {
  const name = c.name || c.id;
  if (c.type === 'movie' || c.type === 'series') return name;
  if (/_movies?$/i.test(c.id)) return `${name} (movies)`;
  if (/_series$/i.test(c.id)) return `${name} (series)`;
  return name;
}

// When the imported addon fails, remember it for 10 minutes so requests go
// straight to the fallbacks instead of each waiting for a timeout.
const downUntil = new Map();
export const isDown = (manifestUrl) => (downUntil.get(manifestUrl) || 0) > Date.now();
export const markDown = (manifestUrl) => downUntil.set(manifestUrl, Date.now() + 10 * 60e3);

function liveManifest(manifestUrl) {
  return memo(`ext:manifest:${manifestUrl}`, 3600e3, () => fetchJson(manifestUrl, { timeout: 8000 }));
}

// Live catalog list, or the last saved copy when the addon is down.
export async function remoteManifest(manifestUrl) {
  if (!isDown(manifestUrl)) {
    try {
      return await liveManifest(manifestUrl);
    } catch (err) {
      markDown(manifestUrl);
      console.error('imported addon down:', err.message);
    }
  }
  const saved = await backupManifest(manifestUrl);
  if (saved) return saved;
  throw new Error('imported addon unavailable and no saved copy');
}

// Catalog list for the configure page.
export async function listRemoteCatalogs(manifestUrl) {
  const m = await remoteManifest(manifestUrl);
  return {
    tag: addonTag(manifestUrl),
    name: m.name || new URL(manifestUrl).hostname,
    catalogs: (m.catalogs || [])
      // Filter-only catalogs are served automatically (see keepTiles); they
      // cannot be home rows, so they are not offered as choices.
      .filter((c) => c && c.id && c.type && !isSearchOnly(c) && !isFilterOnly(c))
      .map((c) => ({
        id: externalId(manifestUrl, c.type, c.id),
        name: displayName(c),
        type: c.type,
        // Search-only copies are dropped above, so this keeps the browsable rows
        // (Xperience lists its anime rows under a custom "Anime" type).
        suggested: ANIME_HINT.test(c.id),
      })),
  };
}

const isSearchOnly = (c) => (c.extra || []).some((e) => e.name === 'search' && e.isRequired);
// Catalogs that need a filter (usually a genre). Apps never show them as home
// rows; Nuvio collection tiles use them.
const isFilterOnly = (c) => !isSearchOnly(c) && (c.extra || []).some((e) => e.isRequired);

// Manifest entries: for each imported addon in order, the catalogs you picked,
// then (keepTiles) its filter-only catalogs. Ids stay the addon's own, so Nuvio
// collection tiles built on that addon find the same catalog here. When two
// addons use the same id and type, the later one gets "<tag>.<id>".
export async function externalManifestCatalogs(manifestUrls, selectedIds, keepTiles) {
  const out = [];
  const used = new Set();
  for (const manifestUrl of manifestUrls || []) {
    const tag = addonTag(manifestUrl);
    const mine = selectedIds.filter((id) => id.startsWith(`x.${tag}~`));
    if (!mine.length && !keepTiles) continue;
    let m;
    try {
      m = await remoteManifest(manifestUrl);
    } catch (err) {
      console.error('imported manifest unavailable:', manifestUrl.slice(0, 60), err.message);
      continue;
    }
    const all = (m.catalogs || []).filter((c) => c && c.id && c.type && !isSearchOnly(c));
    const byKey = new Map(all.map((c) => [externalId(manifestUrl, c.type, c.id), c]));
    const picked = new Map();
    for (const key of mine) if (byKey.has(key)) picked.set(key, byKey.get(key));
    if (keepTiles) {
      for (const c of all) {
        const key = externalId(manifestUrl, c.type, c.id);
        if (isFilterOnly(c) && !picked.has(key)) picked.set(key, c);
      }
    }
    for (const [key, c] of picked) {
      const clash = used.has(`${c.type}|${c.id}`);
      used.add(`${c.type}|${c.id}`);
      out.push({
        id: clash ? `${tag}.${c.id}` : c.id,
        type: c.type,
        name: displayName(c),
        extra: (c.extra || []).filter((e) => e.name !== 'search'),
        key,
      });
    }
  }
  return out;
}

// Is this imported catalog served for this config?
async function findIn(manifestUrl, type, remoteId, selectedIds, keepTiles) {
  const m = await remoteManifest(manifestUrl);
  const c = (m.catalogs || []).find((x) => x.id === remoteId && x.type === type && !isSearchOnly(x));
  if (!c) return null;
  if (selectedIds.includes(externalId(manifestUrl, type, remoteId))) return c;
  return keepTiles && isFilterOnly(c) ? c : null;
}

// Which imported addon serves a requested catalog id. Mirrors the order used
// in externalManifestCatalogs. Returns { manifestUrl, remoteId, cat } or null;
// cat is null when the addon could not be read (callers then try fallbacks).
export async function findExternal(manifestUrls, type, requestedId, selectedIds, keepTiles) {
  const urls = manifestUrls || [];
  const tagged = /^([0-9a-f]{6})\.(.+)$/.exec(requestedId);
  if (tagged) {
    const url = urls.find((u) => addonTag(u) === tagged[1]);
    if (url) {
      try {
        const cat = await findIn(url, type, tagged[2], selectedIds, keepTiles);
        return cat ? { manifestUrl: url, remoteId: tagged[2], cat } : null;
      } catch {
        return { manifestUrl: url, remoteId: tagged[2], cat: null };
      }
    }
  }
  let unreadable = null;
  for (const url of urls) {
    try {
      const cat = await findIn(url, type, requestedId, selectedIds, keepTiles);
      if (cat) return { manifestUrl: url, remoteId: requestedId, cat };
    } catch {
      unreadable = unreadable || { manifestUrl: url, remoteId: requestedId, cat: null };
    }
  }
  return unreadable;
}

export async function externalCatalog(manifestUrl, type, remoteId, extraStr) {
  if (isDown(manifestUrl)) throw new Error('imported addon marked down');
  const url =
    `${baseOf(manifestUrl)}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(remoteId)}` +
    `${extraStr ? '/' + extraStr : ''}.json`;
  try {
    const json = await memo(`ext:catalog:${url}`, 15 * 60e3, () => fetchJson(url, { timeout: 10000 }));
    if (!Array.isArray(json?.metas)) throw new Error('no metas in answer');
    return json.metas;
  } catch (err) {
    if (!(err.status >= 400 && err.status < 500)) markDown(manifestUrl);
    throw err;
  }
}

// For the status card: is the addon answering right now? (cached 5 minutes)
export function addonUp(manifestUrl) {
  return memo(`ext:up:${manifestUrl}`, 5 * 60e3, async () => {
    try {
      const m = await fetchJson(manifestUrl, { timeout: 8000 });
      return { up: true, name: m.name || new URL(manifestUrl).hostname };
    } catch (err) {
      return { up: false, name: new URL(manifestUrl).hostname, error: err.status ? `error ${err.status}` : 'no answer' };
    }
  });
}
