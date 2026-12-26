// Simkl. Trending lists come from Simkl's public daily data files.
// Watchlists need a Client ID plus a user access token (PIN login on the
// configure page). Create an app at https://simkl.com/settings/developer/
import { fetchJson, memo, PAGE_SIZE } from '../util.js';
import { simklFetch, simklConnected, simklIdentity, simklCanWrite } from '../simkl-auth.js';

const API = 'https://api.simkl.com';
const DATA = 'https://data.simkl.in/discover/trending/anime';
const APP = { 'app-name': 'anime-catalogs', 'app-version': '1.0' };

export const SIMKL_GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Gore', 'Harem', 'Historical',
  'Horror', 'Idol', 'Isekai', 'Josei', 'Kids', 'Magic', 'Martial Arts', 'Mecha', 'Military',
  'Music', 'Mystery', 'Mythology', 'Psychological', 'Reincarnation', 'Romance', 'Samurai',
  'School', 'Sci-Fi', 'Seinen', 'Shoujo', 'Shounen', 'Slice Of Life', 'Space', 'Sports',
  'Super Power', 'Supernatural', 'Thriller', 'Vampire',
];

const img = (kind, path, size) =>
  path ? `https://wsrv.nl/?url=https://simkl.in/${kind}/${path}${size}.webp&q=90` : undefined;

function params(cfg) {
  const p = new URLSearchParams(APP);
  if (cfg.simklClientId) p.set('client_id', cfg.simklClientId);
  return p;
}

function genreSlugs() {
  return memo('simkl:genres', 24 * 3600e3, async () => {
    const list = await fetchJson(`${DATA}/genre/index.json?${new URLSearchParams(APP)}`);
    return new Map(list.map((g) => [g.name.toLowerCase(), g.slug]));
  });
}

function trendingFile(file, cfg) {
  return memo(`simkl:file:${file}`, 3 * 3600e3, () => fetchJson(`${DATA}/${file}?${params(cfg)}`, { timeout: 15000 }));
}

function trendingToItem(x, cfg) {
  return {
    ids: { simkl: x.ids?.simkl_id ?? x.ids?.simkl, mal: x.ids?.mal, imdb: x.ids?.imdb, tvdb: x.ids?.tvdb },
    type: x.anime_type === 'movie' ? 'movie' : 'series',
    name: cfg.titleLang === 'romaji' ? x.title_romaji || x.title : x.title || x.title_romaji,
    poster: img('posters', x.poster, '_m'),
    background: img('fanart', x.fanart, '_medium'),
    description: x.overview,
    genres: x.genres,
    releaseInfo: x.release_date ? x.release_date.slice(-4) : undefined,
    rating: x.ratings?.mal?.rating ?? x.ratings?.simkl?.rating,
  };
}

function adultOk(x, cfg) {
  if (cfg.showAdult) return true;
  return !(x.genres || []).some((g) => /hentai/i.test(g));
}

const EMPTY = { items: [], done: true };

function pageOf(list, page) {
  return { items: list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), done: (page + 1) * PAGE_SIZE >= list.length };
}

// Returns one source page: { items, done }. `page` starts at 0.
export async function simklCatalog(key, { genre }, cfg, page = 0) {
  if (key === 'watching' || key === 'plantowatch') return simklList(key, page, cfg);

  let file;
  let wantMovie = false;
  switch (key) {
    case 'today':
      file = 'today_500.json';
      break;
    case 'week':
      file = 'week_500.json';
      break;
    case 'month':
      file = 'month_500.json';
      break;
    case 'movies':
      file = 'month_500.json';
      wantMovie = true;
      break;
    default:
      return EMPTY;
  }
  if (genre) {
    const slug = (await genreSlugs()).get(genre.toLowerCase());
    if (!slug) return EMPTY;
    file = `genre/${slug}_month_500.json`;
  }
  const all = await trendingFile(file, cfg);
  const list = all.filter((x) => (x.anime_type === 'movie') === wantMovie && adultOk(x, cfg));
  const res = pageOf(list, page);
  return { items: res.items.map((x) => trendingToItem(x, cfg)), done: res.done };
}

async function simklList(status, page, cfg) {
  if (!simklConnected(cfg)) return EMPTY;
  const url = `${API}/sync/all-items/anime/${status}?${params(cfg)}`;
  const json = await memo(`simkl:list:${status}:${simklIdentity(cfg)}`, 10 * 60e3, () =>
    simklFetch(cfg, url, { timeout: 15000 }),
  );
  const res = pageOf(json?.anime || [], page);
  const items = res.items.map((it) => {
    const s = it.show || {};
    return {
      ids: { simkl: s.ids?.simkl, mal: s.ids?.mal, anilist: s.ids?.anilist, imdb: s.ids?.imdb, kitsu: s.ids?.kitsu },
      type: it.anime_type === 'movie' ? 'movie' : 'series',
      name: s.title,
      poster: img('posters', s.poster, '_m'),
      releaseInfo: s.year ? String(s.year) : undefined,
    };
  });
  return { items, done: res.done };
}

// PIN login helpers used by the configure page.
export async function simklPinStart(clientId) {
  return fetchJson(`${API}/oauth/pin?${new URLSearchParams({ client_id: clientId, ...APP })}`);
}

export async function simklPinCheck(clientId, code) {
  return fetchJson(`${API}/oauth/pin/${encodeURIComponent(code)}?${new URLSearchParams({ client_id: clientId, ...APP })}`);
}

// Used by the configure page check line.
export async function verifySimkl(cfg) {
  if (!cfg.simklToken && !cfg.simklRefresh) return { ok: true, message: 'Trending works without an account. Connect to add your watchlists' };
  if (!cfg.simklClientId) return { ok: false, message: 'Missing Simkl app ID' };
  try {
    const json = await simklFetch(cfg, `${API}/users/settings?${params(cfg)}`);
    if (cfg.watchSync && !(await simklCanWrite(cfg))) return { ok: false, message: 'Tap Reconnect Simkl to allow the AIOStreams sync to record what you watch' };
    return { ok: true, message: `Connected as ${json?.user?.name || 'your Simkl account'}` };
  } catch (err) {
    if (err.status === 412) return { ok: false, message: 'Simkl does not recognise this app ID' };
    return { ok: false, message: err.status === 401 ? 'Simkl login expired. Tap Reconnect' : `Simkl did not accept this login (${err.status || err.message})` };
  }
}
