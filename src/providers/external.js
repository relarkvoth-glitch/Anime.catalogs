// Catalogs imported from another Stremio addon (for example an Xperience
// catalog addon). The other addon's catalogs are listed on the configure page,
// and the ones you pick are served through this addon unchanged.
import { fetchJson, memo } from '../util.js';

const PREFIX = 'x~';
const ANIME_HINT = /anime|^mal_|crunchyroll|hidive|ghibli|kitsu|anilist/i;

export function isExternalId(id) {
  return typeof id === 'string' && id.startsWith(PREFIX);
}

export function externalId(type, remoteId) {
  return `${PREFIX}${type}~${remoteId}`;
}

export function parseExternalId(id) {
  const rest = id.slice(PREFIX.length);
  const i = rest.indexOf('~');
  if (i < 0) return null;
  return { type: rest.slice(0, i), remoteId: rest.slice(i + 1) };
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

export function remoteManifest(manifestUrl) {
  return memo(`ext:manifest:${manifestUrl}`, 3600e3, () => fetchJson(manifestUrl, { timeout: 10000 }));
}

// Catalog list for the configure page.
export async function listRemoteCatalogs(manifestUrl) {
  const m = await remoteManifest(manifestUrl);
  return {
    name: m.name || 'Imported addon',
    catalogs: (m.catalogs || [])
      // Filter-only catalogs are served automatically (see keepTiles); they
      // cannot be home rows, so they are not offered as choices.
      .filter((c) => c && c.id && c.type && !isSearchOnly(c) && !isFilterOnly(c))
      .map((c) => ({
        id: externalId(c.type, c.id),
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

function manifestEntry(c) {
  return {
    // Original id and type, so Nuvio collection tiles that were built on the
    // imported addon find the same catalog here.
    id: c.id,
    type: c.type,
    name: displayName(c),
    extra: (c.extra || []).filter((e) => e.name !== 'search'),
    key: externalId(c.type, c.id),
  };
}

// Manifest entries: the catalogs you picked, then (keepTiles) every
// filter-only catalog of the imported addon.
export async function externalManifestCatalogs(manifestUrl, selectedIds, keepTiles) {
  if (!manifestUrl || (!selectedIds.length && !keepTiles)) return [];
  let m;
  try {
    m = await remoteManifest(manifestUrl);
  } catch (err) {
    console.error('imported manifest unavailable:', err.message);
    return [];
  }
  const all = (m.catalogs || []).filter((c) => c && c.id && c.type && !isSearchOnly(c));
  const byKey = new Map(all.map((c) => [externalId(c.type, c.id), c]));
  const out = new Map();
  for (const key of selectedIds) if (byKey.has(key)) out.set(key, manifestEntry(byKey.get(key)));
  if (keepTiles) for (const c of all) if (isFilterOnly(c) && !out.has(externalId(c.type, c.id))) out.set(externalId(c.type, c.id), manifestEntry(c));
  return [...out.values()];
}

// Is this imported catalog served for this config?
export async function findExternal(manifestUrl, type, remoteId, selectedIds, keepTiles) {
  const m = await remoteManifest(manifestUrl);
  const c = (m.catalogs || []).find((x) => x.id === remoteId && x.type === type && !isSearchOnly(x));
  if (!c) return null;
  if (selectedIds.includes(externalId(type, remoteId))) return c;
  return keepTiles && isFilterOnly(c) ? c : null;
}

export async function externalCatalog(manifestUrl, type, remoteId, extraStr) {
  const url =
    `${baseOf(manifestUrl)}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(remoteId)}` +
    `${extraStr ? '/' + extraStr : ''}.json`;
  const json = await memo(`ext:catalog:${url}`, 15 * 60e3, () => fetchJson(url, { timeout: 15000 }));
  return Array.isArray(json?.metas) ? json.metas : [];
}
