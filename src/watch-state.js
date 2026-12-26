// AIOStreams "watch_state" (version 2), backed by the connected Simkl account.
//   pull: Continue Watching, watched library, dropped shows and Plan to Watch
//         go from Simkl to AIOStreams.
//   push: playback, watched marks and favourites go from AIOStreams to Simkl.
// Protocol: https://aiostreams.org/reference/addon-protocol/watch-state/
//
// Simkl keeps one entry per anime season, numbered from 1. In IMDb mode the
// addon's videos are "tt…:season:episode", so Simkl's TVDB numbers are used
// both ways. In Kitsu mode they are "kitsu:<id>:<episode>", which matches
// Simkl's own numbering.
import crypto from 'node:crypto';
import { memo, forget } from './util.js';
import { loadMapping } from './mapping.js';
import { simklFetch, simklConnected, simklIdentity } from './simkl-auth.js';

const API = 'https://api.simkl.com';
const APP = { 'app-name': 'anime-catalogs', 'app-version': '1.0' };
const SCHEMA = 1; // bump when the shape of the answer changes, so AIOStreams re-reads it
const FRESH = 10 * 60; // seconds: older events were delayed and are not "watching now"

export const watchSyncOn = (cfg) => !!cfg.watchSync && simklConnected(cfg);

export function watchStateManifest() {
  return {
    resource: { name: 'watch_state', types: ['movie', 'series', 'anime'], idPrefixes: ['tt', 'kitsu:'] },
    watchState: {
      version: 2,
      push: { events: ['start', 'pause', 'stop', 'played', 'unplayed', 'dismissed', 'watchlisted', 'unwatchlisted'], bulk: true },
      pull: { items: true, watched: true, watchlist: true, ttlSeconds: 300 },
    },
  };
}

// ---- Simkl calls -----------------------------------------------------------------

function url(cfg, path, extra = {}) {
  return `${API}${path}?${new URLSearchParams({ client_id: cfg.simklClientId, ...APP, ...extra })}`;
}
const read = (cfg, path, extra, timeout = 12000) => simklFetch(cfg, url(cfg, path, extra), { timeout });
const write = (cfg, path, body, extra) =>
  simklFetch(cfg, url(cfg, path, extra), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeout: 12000,
  });

const activitiesKey = (cfg) => `ws:act:${simklIdentity(cfg)}`;
const activities = (cfg) => memo(activitiesKey(cfg), 20e3, () => read(cfg, '/sync/activities'));

// ---- Ids ---------------------------------------------------------------------------

const seconds = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
};
const isInt = (n) => Number.isInteger(n) && n >= 0;

// Ids of a Simkl title. Same order of preference as the catalogs (resolveId), but
// without live lookups: a failed lookup here would make a title look unwatched.
function titleIds(ids = {}, map) {
  const entry =
    (ids.anilist && map.anilist.get(Number(ids.anilist))) ||
    (ids.mal && map.mal.get(Number(ids.mal))) ||
    (ids.simkl && map.simkl.get(Number(ids.simkl))) ||
    null;
  const imdb = /^tt\d+$/.test(ids.imdb || '') ? ids.imdb : entry?.imdb;
  const kitsuId = ids.kitsu || entry?.kitsu;
  return { entry, imdb, kitsu: kitsuId ? `kitsu:${kitsuId}` : undefined };
}
const primaryId = (t, mode) => (mode === 'kitsu' ? t.kitsu || t.imdb : t.imdb || t.kitsu) || null;

// Season and episode as published by the addon's own detail pages, or null when unknown.
function videoOf(metaId, entry, ep, simklSeason) {
  if (!isInt(ep.number)) return null;
  if (metaId.startsWith('kitsu:')) {
    if (simklSeason === 0) return null; // specials have no number on Kitsu
    return { videoId: `${metaId}:${ep.number}`, season: 1, episode: ep.number };
  }
  let s = ep.tvdb?.season;
  let e = ep.tvdb?.episode;
  if (!(isInt(s) && isInt(e)) && simklSeason !== 0 && isInt(entry?.tvdbSeason)) {
    s = entry.tvdbSeason;
    e = ep.number + (entry.tvdbOffset || 0);
  }
  return isInt(s) && isInt(e) ? { videoId: `${metaId}:${s}:${e}`, season: s, episode: e } : null;
}

// ---- Pull --------------------------------------------------------------------------

// Changes whenever the library does; not when only a pause or a rating changed.
export function versionOf(act, cfg) {
  const a = act?.anime || {};
  const parts = ['watching', 'plantowatch', 'completed', 'hold', 'dropped', 'removed_from_list'].map((k) => a[k] || '');
  return crypto.createHash('sha256').update(JSON.stringify([SCHEMA, cfg.idMode, parts])).digest('hex').slice(0, 16);
}

// The whole anime library. Throws rather than returning a doubtful answer, because
// AIOStreams deletes every title that is missing from it.
function library(cfg, act) {
  return memo(`ws:lib:${simklIdentity(cfg)}:${versionOf(act, cfg)}`, 30 * 60e3, async () => {
    const json = await read(cfg, '/sync/all-items/anime', {
      extended: 'full_anime_seasons', episode_watched_at: 'yes', include_all_episodes: 'yes',
    }, 25000);
    const list = json?.anime || [];
    const a = act?.anime || {};
    const expectSome = ['watching', 'plantowatch', 'completed', 'hold', 'dropped'].some((k) => a[k]);
    if (!list.length && expectSome && !a.removed_from_list) throw new Error('Simkl returned an empty library');
    return list;
  });
}

export function buildLibrary(list, map, idMode) {
  const movies = new Set();
  const episodes = new Set();
  const perShow = new Map(); // meta id -> { watched, last, live, dropped, ids }
  const watchlist = new Map();
  for (const it of list) {
    const show = it.show || it.anime || {};
    const t = titleIds(show.ids, map);
    const metaId = primaryId(t, idMode);
    if (!metaId) continue;
    const isMovie = it.anime_type === 'movie';
    if (it.status === 'plantowatch' && !watchlist.has(metaId)) {
      watchlist.set(metaId, { type: isMovie ? 'movie' : 'series', metaId, at: seconds(it.added_to_watchlist_at) });
    }
    if (isMovie) {
      if (it.status === 'completed') movies.add(metaId);
      continue;
    }
    let s = perShow.get(metaId);
    if (!s) perShow.set(metaId, (s = { watched: 0, last: null, live: false, dropped: false, ids: new Set() }));
    for (const id of [t.imdb, t.kitsu]) if (id) s.ids.add(id);
    if (it.status === 'dropped') s.dropped = true;
    else if (it.status !== 'completed') s.live = true;
    for (const season of it.seasons || []) {
      for (const ep of season.episodes || []) {
        const v = videoOf(metaId, t.entry, ep, season.number);
        if (!v || episodes.has(v.videoId)) continue;
        episodes.add(v.videoId);
        s.watched++;
        if (it.status === 'watching' && v.season > 0) {
          const later = !s.last || v.season > s.last.season || (v.season === s.last.season && v.episode > s.last.episode);
          if (later) s.last = { ...v, at: seconds(it.last_watched_at) };
        }
      }
    }
  }
  const counts = {};
  const nextUp = [];
  const dropped = new Set();
  for (const [metaId, s] of perShow) {
    // The total is left unknown (0): Simkl only counts the seasons on your lists.
    if (s.watched) counts[metaId] = { watched: s.watched, total: 0 };
    if (s.last) {
      const episode = s.last.episode + 1;
      const videoId = metaId.startsWith('kitsu:') ? `${metaId}:${episode}` : `${metaId}:${s.last.season}:${episode}`;
      nextUp.push({ type: 'series', metaId, videoId, season: s.last.season, episode, at: s.last.at });
    }
    // Dropping one season must not hide a show that is still being watched.
    if (s.dropped && !s.live) for (const id of s.ids) dropped.add(id);
  }
  return {
    watched: { movies: [...movies], episodes: [...episodes], counts, nextUp, dropped: [...dropped] },
    watchlist: [...watchlist.values()],
  };
}

const playbackKey = (cfg, act) =>
  `ws:pb:${simklIdentity(cfg)}:${act?.anime?.playback || ''}:${act?.movies?.playback || ''}:${act?.anime?.all || ''}`;
const playbacks = (cfg, act) => memo(playbackKey(cfg, act), 5 * 60e3, () => read(cfg, '/sync/playback'));

export function buildItem(p, map, idMode) {
  const at = seconds(p.paused_at);
  const base = { progressPercent: p.progress, played: false, at };
  const title = p.anime || p.movie;
  if (!title) return null; // ordinary TV shows do not belong here
  const t = titleIds(title.ids, map);
  const metaId = primaryId(t, idMode);
  if (!metaId) return null;
  if (p.movie || title.anime_type === 'movie') {
    if (p.movie && !t.entry && !(t.imdb && map.byImdb.has(t.imdb))) return null; // not an anime film
    return { type: 'movie', metaId, videoId: metaId, ...base };
  }
  const ep = p.episode || {};
  const v = videoOf(metaId, t.entry, { number: ep.number, tvdb: { season: ep.tvdb_season, episode: ep.tvdb_number } }, ep.season);
  return v ? { type: 'series', metaId, ...v, ...base } : null;
}

// Answer to GET /watch_state/pull.json. Throws when nothing safe can be said.
export async function pull(cfg, since) {
  const [act, map] = await Promise.all([activities(cfg), loadMapping()]);
  const version = versionOf(act, cfg);
  const out = { version };
  const items = playbacks(cfg, act)
    .then((list) => {
      out.items = (Array.isArray(list) ? list : [])
        .map((p) => buildItem(p, map, cfg.idMode)).filter(Boolean)
        .sort((a, b) => b.at - a.at).slice(0, 100);
    })
    .catch((err) => console.error('[watch-state] resume points:', err.message)); // left out = no information
  if (since !== version) {
    try {
      Object.assign(out, buildLibrary(await library(cfg, act), map, cfg.idMode));
    } catch (err) {
      // Keep the old version so AIOStreams asks again, and say nothing about the library.
      console.error('[watch-state] library:', err.message);
      if (!since) throw err;
      out.version = since;
    }
  }
  await items;
  return out;
}

// ---- Push --------------------------------------------------------------------------

const KITSU_VIDEO = /^kitsu:(\d+)(?::(\d+))?$/;
const num = (v) => (v == null || v === '' ? null : Number(v));

// Simkl ids for a Kitsu id: only ids of that exact season.
function kitsuIds(kitsu, map) {
  const e = map.byKitsu.get(Number(kitsu));
  const ids = { simkl: e?.simkl, mal: e?.mal, anilist: e?.anilist, kitsu: Number(kitsu) };
  return Object.fromEntries(Object.entries(ids).filter(([, v]) => v));
}
// Ids of a show or film known by its IMDb id.
function showIds(ev) {
  const src = ev.ids || {};
  const imdb = /^tt\d+/.exec(ev.metaId || '')?.[0] || /^tt\d+/.exec(ev.videoId || '')?.[0] || src.imdb;
  const ids = { imdb, tvdb: src.tvdb, tmdb: src.tmdb };
  return Object.fromEntries(Object.entries(ids).filter(([, v]) => v));
}

// What was played: { movie } or { kitsu, number } or { show, season, number }, else null.
export function targetOf(ev, type, map) {
  const id = String(ev.videoId || ev.metaId || '');
  const k = KITSU_VIDEO.exec(id);
  if (ev.scope === 'movie' || (type === 'movie' && ev.scope !== 'episode')) {
    return { movie: k ? kitsuIds(k[1], map) : showIds(ev) };
  }
  if (k) {
    const number = num(k[2]) ?? num(ev.episode);
    return isInt(number) ? { kitsu: k[1], ids: kitsuIds(k[1], map), number } : null;
  }
  const m = /^tt\d+:(\d+):(\d+)$/.exec(id);
  const season = m ? Number(m[1]) : num(ev.season);
  const number = m ? Number(m[2]) : num(ev.episode);
  const show = showIds(ev);
  return Object.keys(show).length && isInt(season) && isInt(number) ? { show, season, number } : null;
}

function scrobbleBody(t, progress) {
  if (t.movie) return { progress, movie: { ids: t.movie } };
  if (t.kitsu) return { progress, anime: { ids: t.ids }, episode: { number: t.number } };
  return { progress, show: { ids: t.show }, episode: { season: t.season, number: t.number } };
}

// One history body for any number of episodes. Every show in it names its episodes:
// a show sent without them would be marked, or removed, as a whole.
export function historyBody(targets, watchedAt) {
  const stamp = watchedAt ? { watched_at: watchedAt } : {};
  const movies = [];
  const anime = new Map();
  const shows = new Map();
  for (const t of targets) {
    if (t.movie) movies.push({ ids: t.movie, ...stamp });
    else if (t.kitsu) {
      if (!anime.has(t.kitsu)) anime.set(t.kitsu, { ids: t.ids, episodes: [] });
      anime.get(t.kitsu).episodes.push({ number: t.number, ...stamp });
    } else {
      const key = JSON.stringify(t.show);
      if (!shows.has(key)) shows.set(key, { ids: t.show, use_tvdb_anime_seasons: true, seasons: [] });
      const { seasons } = shows.get(key);
      let s = seasons.find((x) => x.number === t.season);
      if (!s) seasons.push((s = { number: t.season, episodes: [] }));
      s.episodes.push({ number: t.number, ...stamp });
    }
  }
  const body = {};
  if (movies.length) body.movies = movies;
  if (anime.size) body.anime = [...anime.values()];
  if (shows.size) body.shows = [...shows.values()];
  return body;
}

const missed = (r) => ['movies', 'shows', 'episodes'].reduce((n, k) => n + (r?.not_found?.[k]?.length || 0), 0);

async function addHistory(cfg, targets, at) {
  const r = await write(cfg, '/sync/history', historyBody(targets, new Date(at * 1000).toISOString()));
  if (missed(r)) console.error('[watch-state] Simkl did not find:', JSON.stringify(r.not_found).slice(0, 300));
}

async function scrobble(cfg, action, t, progress, extra) {
  try {
    await write(cfg, `/scrobble/${action}`, scrobbleBody(t, progress), extra);
  } catch (err) {
    if (err.status === 409) return; // already recorded within the last hour
    if (err.status === 404 && t.movie) {
      // Some films are filed as one-episode anime.
      return write(cfg, `/scrobble/${action}`, { progress, anime: { ids: t.movie }, episode: { number: 1 } }, extra);
    }
    throw err;
  }
}

async function dismiss(cfg, ev, map) {
  const list = await read(cfg, '/sync/playback', { hide_watched: 'false' });
  const wanted = new Set([ev.videoId, ev.metaId && !ev.videoId ? ev.metaId : null].filter(Boolean));
  for (const p of Array.isArray(list) ? list : []) {
    const match = ['imdb', 'kitsu'].some((mode) => wanted.has(buildItem(p, map, mode)?.videoId));
    if (!match) continue;
    try {
      await simklFetch(cfg, url(cfg, `/sync/playback/${p.id}`), { method: 'DELETE' });
    } catch (err) {
      if (err.status !== 404) throw err;
    }
  }
}

// Favourites are Plan to Watch. A title already on any Simkl list keeps its place, and
// removing a favourite never touches one that has been started: on Simkl, taking a
// title off the lists also erases its history.
async function changeWatchlist(cfg, ev, type, map) {
  forget(activitiesKey(cfg));
  const list = await library(cfg, await activities(cfg));
  const isMovie = ev.scope === 'movie' || type === 'movie';
  const mine = list.filter((it) => {
    const t = titleIds((it.show || it.anime || {}).ids, map);
    return t.imdb === ev.metaId || t.kitsu === ev.metaId;
  });
  if (ev.event === 'unwatchlisted') {
    const gone = mine.filter((it) => it.status === 'plantowatch' && !it.watched_episodes_count && !it.last_watched_at);
    const anime = gone.map((it) => ({ ids: { simkl: (it.show || it.anime).ids.simkl } })).filter((x) => x.ids.simkl);
    if (anime.length) await write(cfg, '/sync/history/remove', { anime });
    return;
  }
  if (mine.length) return;
  const k = KITSU_VIDEO.exec(ev.metaId || '');
  let ids;
  if (k) ids = kitsuIds(k[1], map);
  else {
    // An IMDb id covers every season: plan the first one.
    const all = (map.byImdb.get(ev.metaId) || []).map((id) => map.anilist.get(id)).filter(Boolean);
    const best = isMovie
      ? all.find((e) => e.type === 'MOVIE')
      : all.find((e) => e.tvdbSeason === 1 && !e.tvdbOffset && e.type === 'TV') || all.find((e) => e.type === 'TV');
    ids = best?.simkl ? { simkl: best.simkl } : showIds(ev);
  }
  if (!Object.keys(ids).length) return;
  await write(cfg, '/sync/add-to-list', { [isMovie ? 'movies' : 'shows']: [{ to: 'plantowatch', ids }] });
}

export async function push(cfg, type, ev, now = Math.floor(Date.now() / 1000)) {
  const map = await loadMapping();
  const at = Number(ev.at) > 0 ? Math.min(Number(ev.at), now) : now;
  try {
    if (ev.event === 'watchlisted' || ev.event === 'unwatchlisted') return await changeWatchlist(cfg, ev, type, map);
    if (ev.event === 'dismissed') return await dismiss(cfg, ev, map);

    if (ev.event === 'played' || ev.event === 'unplayed') {
      const bulk = ev.scope === 'series' || ev.scope === 'season';
      const videos = bulk ? (ev.videos || []).map((v) => ({ ...v, metaId: ev.metaId, ids: ev.ids, scope: 'episode' })) : [ev];
      const targets = videos.map((v) => targetOf(v, bulk ? 'series' : type, map)).filter(Boolean);
      if (!targets.length) return;
      if (ev.event === 'played') return await addHistory(cfg, targets, at);
      await write(cfg, '/sync/history/remove', historyBody(targets));
      return;
    }

    const t = targetOf(ev, type, map);
    if (!t || !['start', 'pause', 'stop'].includes(ev.event)) return;
    const fresh = now - at < FRESH;
    const known = Number(ev.durationMs) > 0 && Number.isFinite(Number(ev.positionMs));
    const progress = known ? Math.max(0, Math.min(100, Math.round((ev.positionMs / ev.durationMs) * 1000) / 10)) : null;
    if (ev.event === 'stop' && ev.played) {
      // Late deliveries are filed under the time they were really watched.
      if (fresh) await scrobble(cfg, 'stop', t, Math.max(progress ?? 0, 95));
      else await addHistory(cfg, [t], at);
      return;
    }
    if (progress == null) return; // unknown is not zero: it would reset the resume point
    if (ev.event === 'start') {
      if (fresh) await scrobble(cfg, 'start', t, progress);
      return;
    }
    if (progress < 1) return;
    // AIOStreams decides what counts as watched, so this stop must stay a resume point.
    if (ev.event === 'stop') await scrobble(cfg, 'stop', t, Math.min(progress, 99), { min_progress: '100' });
    else await scrobble(cfg, 'pause', t, progress);
  } finally {
    forget(activitiesKey(cfg));
  }
}

// HTTP status for AIOStreams: 401/403 = reconnect, 429/503 = try again, 404 = give up.
export function pushStatus(err) {
  if (err.status === 401 || err.status === 403) return err.status;
  if (err.status === 429 || /rate_limit/i.test(err.message)) return 429;
  if (err.status >= 400 && err.status < 500) return 404;
  return 503;
}
