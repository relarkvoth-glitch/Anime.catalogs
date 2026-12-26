// Cross-site anime ID mapping.
// Source: Fribb/anime-lists (AniDB, AniList, MAL, Kitsu, Simkl, TVDB, IMDb ...).
// Stremio stream addons understand IMDb ("tt...") and Kitsu ("kitsu:...") IDs,
// so every catalog item is converted to one of those.
import { fetchJson, memo } from './util.js';

const MAPPING_URL =
  process.env.MAPPING_URL ||
  'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';
const KITSU_API = 'https://kitsu.io/api/edge';

function firstImdb(v) {
  if (!v) return undefined;
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === 'string' && s.startsWith('tt') ? s : undefined;
}

export function loadMapping() {
  return memo('mapping', 12 * 3600e3, async () => {
    const list = await fetchJson(MAPPING_URL, { timeout: 25000 });
    const anilist = new Map();
    const mal = new Map();
    const simkl = new Map();
    const tvdb = new Map();
    const byImdb = new Map(); // imdb -> [anilist ids]
    const byKitsu = new Map();
    for (const e of list) {
      const entry = {
        anilist: e.anilist_id,
        mal: e.mal_id,
        kitsu: e.kitsu_id,
        imdb: firstImdb(e.imdb_id),
        tvdb: e.tvdb_id,
        tvdbSeason: e.season?.tvdb,
        tvdbOffset: e.episode_offset?.tvdb,
        simkl: e.simkl_id,
        type: e.type,
      };
      if (entry.anilist) anilist.set(entry.anilist, entry);
      if (entry.imdb && entry.anilist) {
        if (!byImdb.has(entry.imdb)) byImdb.set(entry.imdb, []);
        byImdb.get(entry.imdb).push(entry.anilist);
      }
      if (entry.kitsu) byKitsu.set(entry.kitsu, entry);
      if (entry.mal) mal.set(entry.mal, entry);
      if (e.simkl_id) simkl.set(e.simkl_id, entry);
      if (entry.tvdb) {
        // Keep the entry that best represents the whole show (season 1, TV).
        const cur = tvdb.get(entry.tvdb);
        const score = (x) => (x.tvdbSeason === 1 ? 2 : 0) + (x.type === 'TV' ? 1 : 0);
        if (!cur || score(entry) > score(cur)) tvdb.set(entry.tvdb, entry);
      }
    }
    return { anilist, mal, simkl, tvdb, byImdb, byKitsu, size: list.length };
  });
}

function kitsuLookup(site, id) {
  return memo(`kitsu:${site}:${id}`, 24 * 3600e3, async () => {
    const url =
      `${KITSU_API}/mappings?filter[externalSite]=${encodeURIComponent(site)}` +
      `&filter[externalId]=${encodeURIComponent(id)}&include=item&fields[anime]=id`;
    try {
      const json = await fetchJson(url, {
        headers: { Accept: 'application/vnd.api+json' },
        timeout: 6000,
      });
      const item = json?.data?.[0]?.relationships?.item?.data;
      return item?.type === 'anime' ? Number(item.id) : null;
    } catch {
      return null;
    }
  });
}

/**
 * ids: any of { anilist, mal, simkl, tvdb, imdb, kitsu }
 * mode: 'imdb' (prefer tt IDs, fall back to kitsu:) or 'kitsu' (prefer kitsu:)
 * Returns a Stremio ID string, or null when nothing usable is known.
 */
export async function resolveId(ids, mode = 'imdb') {
  let map = null;
  try {
    map = await loadMapping();
  } catch (err) {
    console.error('mapping unavailable:', err.message);
  }
  let entry = null;
  if (map) {
    entry =
      (ids.anilist && map.anilist.get(Number(ids.anilist))) ||
      (ids.mal && map.mal.get(Number(ids.mal))) ||
      (ids.simkl && map.simkl.get(Number(ids.simkl))) ||
      (ids.tvdb && map.tvdb.get(Number(ids.tvdb))) ||
      null;
  }
  const imdb = firstImdb(ids.imdb) || entry?.imdb;
  let kitsu = ids.kitsu || entry?.kitsu;
  const anilist = ids.anilist || entry?.anilist;
  const mal = ids.mal || entry?.mal;

  const needKitsu = !kitsu && (mode === 'kitsu' || !imdb);
  if (needKitsu) {
    if (anilist) kitsu = await kitsuLookup('anilist/anime', anilist);
    if (!kitsu && mal) kitsu = await kitsuLookup('myanimelist/anime', mal);
  }

  if (mode === 'kitsu') return kitsu ? `kitsu:${kitsu}` : imdb || null;
  return imdb || (kitsu ? `kitsu:${kitsu}` : null);
}

// Reverse lookup used to enrich TVDB results with AniList metadata.
export async function anilistIdForTvdb(tvdbId) {
  try {
    const map = await loadMapping();
    return map.tvdb.get(Number(tvdbId))?.anilist || null;
  } catch {
    return null;
  }
}
