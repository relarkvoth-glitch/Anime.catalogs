// MyAnimeList API v2. Needs a Client ID (header X-MAL-CLIENT-ID).
// Create one at https://myanimelist.net/apiconfig (App Type: "other").
import { fetchJson, memo, currentSeason, PAGE_SIZE } from '../util.js';

const BASE = 'https://api.myanimelist.net/v2';
const FIELDS = 'id,title,main_picture,alternative_titles,synopsis,genres,mean,media_type,start_season,start_date,nsfw';
const SERIES_TYPES = new Set(['tv', 'ona', 'ova', 'special', 'tv_special', 'unknown']);

function get(path, params, cfg, ttl) {
  const qs = new URLSearchParams({ fields: FIELDS, ...params });
  if (cfg.showAdult) qs.set('nsfw', 'true');
  const url = `${BASE}${path}?${qs}`;
  return memo(`mal:${url}`, ttl, () =>
    fetchJson(url, { headers: { 'X-MAL-CLIENT-ID': cfg.malClientId } }),
  );
}

function toItem(node, cfg) {
  const en = node.alternative_titles?.en;
  return {
    ids: { mal: node.id },
    type: node.media_type === 'movie' ? 'movie' : 'series',
    name: cfg.titleLang === 'romaji' ? node.title : en || node.title,
    poster: node.main_picture?.large || node.main_picture?.medium,
    description: node.synopsis,
    genres: node.genres?.map((g) => g.name),
    releaseInfo: String(node.start_season?.year || node.start_date?.slice(0, 4) || ''),
    rating: node.mean,
  };
}

const EMPTY = { items: [], done: true };

// Returns one source page: { items, done }. `pageNo` starts at 0.
export async function malCatalog(key, { search }, cfg, pageNo = 0) {
  if (!cfg.malClientId) return EMPTY;
  const page = { limit: String(PAGE_SIZE), offset: String(pageNo * PAGE_SIZE) };
  let json;
  let keepTypes = SERIES_TYPES;
  switch (key) {
    case 'airing':
      json = await get('/anime/ranking', { ranking_type: 'airing', ...page }, cfg, 3600e3);
      break;
    case 'top':
      json = await get('/anime/ranking', { ranking_type: 'tv', ...page }, cfg, 6 * 3600e3);
      break;
    case 'popular':
      json = await get('/anime/ranking', { ranking_type: 'bypopularity', ...page }, cfg, 6 * 3600e3);
      break;
    case 'upcoming':
      json = await get('/anime/ranking', { ranking_type: 'upcoming', ...page }, cfg, 3600e3);
      break;
    case 'movies':
      json = await get('/anime/ranking', { ranking_type: 'movie', ...page }, cfg, 6 * 3600e3);
      keepTypes = new Set(['movie']);
      break;
    case 'season': {
      const s = currentSeason();
      json = await get(`/anime/season/${s.year}/${s.season.toLowerCase()}`, { sort: 'anime_num_list_users', ...page }, cfg, 3600e3);
      break;
    }
    case 'search_series':
    case 'search_movie':
      if (!search || search.trim().length < 3) return EMPTY;
      json = await get('/anime', { q: search.trim().slice(0, 64), ...page }, cfg, 3600e3);
      if (key === 'search_movie') keepTypes = new Set(['movie']);
      break;
    case 'watching':
    case 'plan_to_watch': {
      if (!cfg.malUser) return EMPTY;
      json = await get(
        `/users/${encodeURIComponent(cfg.malUser)}/animelist`,
        { status: key, sort: 'list_updated_at', ...page },
        cfg,
        5 * 60e3,
      );
      keepTypes = null; // user lists: keep everything
      break;
    }
    default:
      return EMPTY;
  }
  const items = (json.data || [])
    .map((d) => d.node)
    .filter((n) => !keepTypes || keepTypes.has(n.media_type))
    .map((n) => toItem(n, cfg));
  return { items, done: !json.paging?.next };
}
