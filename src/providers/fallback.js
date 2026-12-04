// Native stand-ins for catalogs imported from another addon. When the
// imported addon fails, a catalog with a known id is answered from AniList,
// MAL or TMDB instead, so rows and Nuvio collection tiles keep working.
// Ids below are the ones Xperience uses; other addons can be added the same way.
import { ANILIST_GENRES } from './anilist.js';

const A = (key) => ({ provider: 'anilist', key });
const M = (key) => ({ provider: 'mal', key });
const T = (key) => ({ provider: 'tmdb', key });

const NATIVE = {
  anime_trending_series: A('trending'),
  anime_trending_movies: A('trending_movies'),
  anime_best_series: A('popular'),
  anime_best_movies: A('movies'),
  anime_ghibli: A('ghibli'),
  anime_airing_series: A('airing'),
  anime_latest_series: A('latest'),
  anime_latest_movies: A('latest_movies'),
  anime_toprated_series: A('top'),
  anime_toprated_movies: A('top_movies'),
  anime_upcoming_series: A('upcoming_all'),
  anime_upcoming_movies: A('upcoming_movies'),
  mal_current_season_series: M('season'),
  mal_current_season_movies: M('season_movies'),
  mal_last_season_series: M('last_season'),
  mal_last_season_movies: M('last_season_movies'),
  mal_next_season_series: M('next_season'),
  mal_next_season_movies: M('next_season_movies'),
};

// Streaming-service catalogs: <prefix>_<service>_<variant>_<movies|series>
// e.g. streaming_prime_series, streaming_disney_toprated_movies,
// snoak_latest_hbo_series, snoak_prime_top10_movies, kb_crunchyroll_top50_series.
const SERVICES = ['prime', 'disney', 'netflix', 'hbo', 'hulu', 'apple', 'paramount', 'peacock', 'crunchyroll', 'hidive', 'shudder', 'discovery', 'mgm'];

function streamingFor(id) {
  const m = id.match(/^(?:streaming|snoak|kb|fp)_(.+)$/);
  if (!m) return null;
  const parts = m[1].split('_');
  const service = parts.find((p) => SERVICES.includes(p));
  if (!service) return null;
  const media = /_movies?$/.test(id) ? 'movie' : 'tv';
  let variant = 'popular';
  if (parts.includes('toprated')) variant = 'toprated';
  else if (parts.includes('latest')) variant = 'latest';
  else if (parts.some((p) => /^top\d+$/.test(p))) variant = 'top10';
  else if (parts.includes('originals')) variant = 'originals';
  return T(`${service}.${variant}.${media}`);
}

export function nativeFor(remoteId) {
  return NATIVE[remoteId] || streamingFor(remoteId);
}

// Extras for the native catalog: keep paging, keep a genre AniList knows.
export function nativeExtra(extra, provider) {
  const out = { skip: extra.skip || 0 };
  if (provider === 'anilist' && extra.genre && ANILIST_GENRES.includes(extra.genre)) out.genre = extra.genre;
  if (provider === 'tmdb' && extra.genre && extra.genre !== 'None') out.genre = extra.genre;
  return out;
}
