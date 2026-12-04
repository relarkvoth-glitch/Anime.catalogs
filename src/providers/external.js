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
      .filter((c) => c && c.id && c.type && !(c.extra || []).some((e) => e.name === 'search' && e.isRequired))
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

// Manifest entries for the selected imported catalogs.
export async function externalManifestCatalogs(manifestUrl, selectedIds) {
  if (!manifestUrl || !selectedIds.length) return [];
  let m;
  try {
    m = await remoteManifest(manifestUrl);
  } catch (err) {
    console.error('imported manifest unavailable:', err.message);
    return [];
  }
  const byId = new Map((m.catalogs || []).map((c) => [externalId(c.type, c.id), c]));
  return selectedIds
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((c) => ({
      id: externalId(c.type, c.id),
      type: c.type,
      name: displayName(c),
      extra: (c.extra || []).filter((e) => e.name !== 'search'),
    }));
}

export async function externalCatalog(manifestUrl, id, extraStr) {
  const parsed = parseExternalId(id);
  if (!parsed) return [];
  const url =
    `${baseOf(manifestUrl)}/catalog/${encodeURIComponent(parsed.type)}/${encodeURIComponent(parsed.remoteId)}` +
    `${extraStr ? '/' + extraStr : ''}.json`;
  const json = await memo(`ext:catalog:${url}`, 15 * 60e3, () => fetchJson(url, { timeout: 15000 }));
  return Array.isArray(json?.metas) ? json.metas : [];
}
