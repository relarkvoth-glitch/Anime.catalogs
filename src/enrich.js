// Posters, titles and descriptions for items that only come with IMDb/TMDB ids
// (WeTrakr, MDBList). Anime are filled from AniList through the id mapping;
// anything else from TMDB (server key), falling back to the source's own data.
import { fetchJson, memo, mapLimit } from './util.js';
import { loadMapping } from './mapping.js';

const IMG = 'https://image.tmdb.org/t/p';

// AniList id for an IMDb id, preferring the entry that stands for the whole show.
export async function anilistForImdb(imdb) {
  if (!imdb) return null;
  try {
    const map = await loadMapping();
    const ids = map.byImdb?.get(imdb) || [];
    if (!ids.length) return null;
    const entries = ids.map((id) => map.anilist.get(id)).filter(Boolean);
    const best = entries.find((e) => e.tvdbSeason === 1 && e.type === 'TV') || entries.find((e) => e.type === 'TV') || entries.find((e) => e.type === 'MOVIE') || entries[0];
    return best?.anilist || ids[0];
  } catch {
    return null;
  }
}

export async function isAnimeImdb(imdb) {
  return !!(await anilistForImdb(imdb));
}

function tmdbHeaders(key) {
  return key.startsWith('eyJ') ? { headers: { Authorization: `Bearer ${key}` }, q: '' } : { headers: {}, q: `api_key=${key}&` };
}

async function tmdbArt(type, tmdbId, imdb) {
  const key = process.env.TMDB_API_KEY;
  if (!key || (!tmdbId && !imdb)) return null;
  const media = type === 'movie' ? 'movie' : 'tv';
  return memo(`enrich:tmdb:${media}:${tmdbId || imdb}`, 30 * 24 * 3600e3, async () => {
    const a = tmdbHeaders(key);
    try {
      let d;
      if (tmdbId) d = await fetchJson(`https://api.themoviedb.org/3/${media}/${tmdbId}?${a.q}language=en-US`, { headers: a.headers });
      else {
        const f = await fetchJson(`https://api.themoviedb.org/3/find/${imdb}?${a.q}external_source=imdb_id`, { headers: a.headers });
        d = (f.tv_results || [])[0] || (f.movie_results || [])[0];
      }
      if (!d) return null;
      return {
        poster: d.poster_path ? `${IMG}/w500${d.poster_path}` : undefined,
        background: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : undefined,
        description: d.overview || undefined,
      };
    } catch {
      return null;
    }
  });
}

/**
 * items: [{ imdb, tmdb, type, title, year, description, rating, genres }]
 * Returns catalog items ({ ids, type, name, poster, ... }) in the same order.
 * animeOnly drops items that are not anime (not in the anime id mapping and no "anime" genre).
 */
export async function enrichItems(items, cfg, { animeOnly = true } = {}) {
  const alIds = await mapLimit(items, 10, (it) => anilistForImdb(it.imdb));
  const kept = items
    .map((it, i) => ({ it, al: alIds[i] }))
    .filter(({ it, al }) => !animeOnly || al || (it.genres || []).some((g) => /anime/i.test(g)));

  const { anilistByIds, toItem } = await import('./providers/anilist.js');
  let byId = new Map();
  const ids = kept.map((k) => k.al).filter(Boolean);
  for (let i = 0; i < ids.length; i += 50) {
    try {
      const part = await anilistByIds(ids.slice(i, i + 50), cfg);
      for (const [k, v] of part) byId.set(k, v);
    } catch (err) {
      console.error('AniList enrichment failed:', err.message);
    }
  }

  return mapLimit(kept, 8, async ({ it, al }) => {
    const m = al && byId.get(al);
    if (m) {
      const item = toItem(m, cfg);
      item.type = it.type || item.type;
      item.ids = { ...item.ids, imdb: it.imdb || undefined };
      return item;
    }
    const art = await tmdbArt(it.type, it.tmdb, it.imdb);
    return {
      ids: { imdb: it.imdb, anilist: al || undefined },
      type: it.type,
      name: it.title,
      poster: art?.poster,
      background: art?.background,
      description: it.description || art?.description,
      genres: it.genres,
      releaseInfo: it.year ? String(it.year) : undefined,
      rating: it.rating,
    };
  });
}
