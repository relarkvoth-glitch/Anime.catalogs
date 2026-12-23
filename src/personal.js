// What the user is watching and has already seen, from every connected list
// (Simkl, WeTrakr, AniList, MAL), as AniList ids. Used by:
//   - the "New episodes" and "Coming this week" rows (AniList airing schedule)
//   - the row filters (hide completed or dropped titles, minimum score, kids' shows)
import { fetchJson, memo, PAGE_SIZE } from './util.js';
import { loadMapping } from './mapping.js';
import { publicList } from './providers/mal.js';
import { toItem } from './providers/anilist.js';
import { simklFetch, simklConnected, simklIdentity } from './simkl-auth.js';
import { wetrakrLists, wetrakrAvailable } from './providers/wetrakr.js';

const ANILIST = 'https://graphql.anilist.co';
const SIMKL = 'https://api.simkl.com';
const APP = { 'app-name': 'anime-catalogs', 'app-version': '1.0' };

async function gql(query, variables, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const json = await fetchJson(ANILIST, { method: 'POST', headers, body: JSON.stringify({ query, variables }), timeout: 15000 });
  if (json.errors?.length) throw new Error(`AniList: ${json.errors[0].message}`);
  return json.data;
}

// AniList id(s) for any set of ids ({ anilist, mal, simkl, tvdb, imdb, kitsu }).
export function anilistIdsOf(ids, map) {
  if (!ids) return [];
  if (ids.anilist) return [Number(ids.anilist)];
  const one =
    (ids.mal && map.mal.get(Number(ids.mal))) ||
    (ids.simkl && map.simkl.get(Number(ids.simkl))) ||
    (ids.kitsu && map.byKitsu.get(Number(ids.kitsu))) ||
    (ids.tvdb && map.tvdb.get(Number(ids.tvdb))) ||
    null;
  if (one?.anilist) return [one.anilist];
  if (ids.imdb && map.byImdb.has(ids.imdb)) return map.byImdb.get(ids.imdb);
  return [];
}

// Stremio meta id ("tt…" or "kitsu:…") to ids.
export function idsOfMetaId(id) {
  if (typeof id !== 'string') return null;
  if (id.startsWith('tt')) return { imdb: id.split(':')[0] };
  const k = /^kitsu:(\d+)/.exec(id);
  return k ? { kitsu: Number(k[1]) } : null;
}

const ANILIST_LISTS = `
query ($user: String, $userId: Int) {
  MediaListCollection(userName: $user, userId: $userId, type: ANIME) {
    lists { entries { status media { id } } }
  }
}`;

async function fromAnilist(cfg) {
  let vars;
  if (cfg.anilistUser) vars = { user: cfg.anilistUser };
  else {
    const v = await gql('query { Viewer { id } }', {}, cfg.anilistToken);
    vars = { userId: v.Viewer.id };
  }
  const data = await gql(ANILIST_LISTS, vars, cfg.anilistToken);
  const out = [];
  for (const l of data.MediaListCollection?.lists || []) {
    for (const e of l.entries) out.push({ ids: { anilist: e.media.id }, status: { CURRENT: 'watching', REPEATING: 'watching', COMPLETED: 'completed', DROPPED: 'dropped', PAUSED: 'hold', PLANNING: 'planning' }[e.status] });
  }
  return out;
}

async function fromMal(cfg) {
  const all = await publicList(cfg.malUser, 7);
  const status = { 1: 'watching', 2: 'completed', 3: 'hold', 4: 'dropped', 6: 'planning' };
  return all.map((x) => ({ ids: { mal: x.anime_id }, status: status[x.status] }));
}

async function fromSimkl(cfg) {
  const p = new URLSearchParams({ client_id: cfg.simklClientId, ...APP });
  const json = await simklFetch(cfg, `${SIMKL}/sync/all-items/anime?${p}`, { timeout: 15000 });
  const status = { watching: 'watching', completed: 'completed', dropped: 'dropped', hold: 'hold', plantowatch: 'planning' };
  return (json?.anime || []).map((it) => {
    const s = it.show?.ids || {};
    return { ids: { simkl: s.simkl, mal: s.mal, anilist: s.anilist, imdb: s.imdb }, status: status[it.status] };
  });
}

async function fromWetrakr(cfg) {
  const lists = await wetrakrLists(cfg, ['watching', 'watched', 'dropped', 'hold']);
  const status = { watching: 'watching', watched: 'completed', dropped: 'dropped', hold: 'hold' };
  return lists.map(({ status: st, media }) => ({ ids: { imdb: media?.ids?.imdb }, status: status[st] }));
}

// { watching: Set<anilistId>, seen: Set<anilistId> (completed or dropped), any: boolean }
export function userAnime(cfg) {
  const key = `mine:${simklIdentity(cfg)}:${cfg.wetrakrConn ? cfg.wetrakrConn.slice(-8) : ''}:${cfg.anilistUser || ''}:${cfg.anilistToken ? cfg.anilistToken.slice(-6) : ''}:${cfg.malUser || ''}`;
  return memo(key, 15 * 60e3, async () => {
    const sources = [];
    if (simklConnected(cfg)) sources.push(fromSimkl);
    if (cfg.wetrakrConn && wetrakrAvailable()) sources.push(fromWetrakr);
    if (cfg.anilistUser || cfg.anilistToken) sources.push(fromAnilist);
    if (cfg.malUser) sources.push(fromMal);
    const map = await loadMapping();
    const watching = new Set();
    const seen = new Set();
    const results = await Promise.all(sources.map((src) => src(cfg).catch((err) => { console.error('list source failed:', err.message); return []; })));
    for (const list of results) {
      for (const { ids, status } of list) {
        for (const al of anilistIdsOf(ids, map)) {
          if (status === 'watching') watching.add(al);
          if (status === 'completed' || status === 'dropped') seen.add(al);
        }
      }
    }
    // Something you are watching again is not "seen".
    for (const al of watching) seen.delete(al);
    return { watching, seen, any: sources.length > 0 };
  });
}

// ---- New episodes / Coming this week -------------------------------------------

const AIRING = `
query ($ids: [Int], $from: Int, $to: Int, $page: Int, $sort: [AiringSort]) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(mediaId_in: $ids, airingAt_greater: $from, airingAt_lesser: $to, sort: $sort) {
      episode airingAt
      media { id idMal format status episodes seasonYear startDate { year } title { romaji english }
              coverImage { extraLarge large } bannerImage description(asHtml: false) genres averageScore isAdult }
    }
  }
}`;

function when(ts, future, fr) {
  const days = Math.round(Math.abs(ts * 1000 - Date.now()) / 86400e3);
  const date = new Date(ts * 1000).toLocaleDateString(fr ? 'fr-BE' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Brussels' });
  if (fr) {
    if (future) return days <= 0 ? `aujourd'hui (${date})` : days === 1 ? `demain (${date})` : `${date}`;
    return days <= 0 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${days} jours`;
  }
  if (future) return days <= 0 ? `today (${date})` : days === 1 ? `tomorrow (${date})` : `${date}`;
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

// key: 'new' (aired in the last 14 days, newest first) or 'soon' (next 7 days, soonest first)
export async function mineCatalog(key, extra, cfg, page = 0) {
  const { watching } = await userAnime(cfg);
  if (!watching.size) return { items: [], done: true };
  const now = Math.floor(Date.now() / 1000);
  const future = key === 'soon';
  const vars = future
    ? { from: now, to: now + 7 * 86400, sort: ['TIME'] }
    : { from: now - 14 * 86400, to: now, sort: ['TIME_DESC'] };
  const ids = [...watching].sort((a, b) => a - b);
  const schedules = await memo(`airing:${key}:${ids.join(',').slice(0, 400)}:${ids.length}:${Math.floor(now / 1800)}`, 30 * 60e3, async () => {
    const all = [];
    for (let i = 0; i < ids.length; i += 100) {
      for (let p = 1; p <= 4; p++) {
        const data = await gql(AIRING, { ...vars, ids: ids.slice(i, i + 100), page: p });
        all.push(...data.Page.airingSchedules);
        if (!data.Page.pageInfo.hasNextPage) break;
      }
    }
    all.sort((a, b) => (future ? a.airingAt - b.airingAt : b.airingAt - a.airingAt));
    return all;
  });
  // One entry per show: the latest aired (or the next upcoming) episode.
  const byShow = new Map();
  for (const s of schedules) if (!byShow.has(s.media.id)) byShow.set(s.media.id, s);
  const list = [...byShow.values()].filter((s) => cfg.showAdult || !s.media.isAdult);
  const slice = list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const items = slice.map((s) => {
    const it = toItem(s.media, cfg);
    const fr = cfg.metaLang === 'fr';
    const total = s.media.episodes ? (fr ? ` sur ${s.media.episodes}` : ` of ${s.media.episodes}`) : '';
    const w = when(s.airingAt, future, fr);
    const label = fr
      ? (future ? `Épisode ${s.episode}${total} : ${w}` : `Épisode ${s.episode}${total} sorti ${w}`)
      : (future ? `Episode ${s.episode}${total} airs ${w}` : `Episode ${s.episode}${total} aired ${w}`);
    it.description = `${label}.${it.description ? '\n\n' + it.description : ''}`;
    it.releaseInfo = `${fr ? 'Ép.' : 'Ep'} ${s.episode} · ${w}`;
    return it;
  });
  return { items, done: (page + 1) * PAGE_SIZE >= list.length };
}

// ---- Filters ---------------------------------------------------------------------

const FACTS = `query ($ids: [Int]) { Page(page: 1, perPage: 50) { media(id_in: $ids) { id averageScore genres tags { name rank } } } }`;
const factCache = new Map(); // anilist id -> { score, kids, exp }

async function facts(ids) {
  const now = Date.now();
  const missing = ids.filter((id) => !(factCache.get(id)?.exp > now));
  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50);
    try {
      const data = await gql(FACTS, { ids: chunk });
      for (const m of data.Page.media) {
        const kids = (m.tags || []).some((t) => t.name === 'Kids' && t.rank >= 50);
        factCache.set(m.id, { score: m.averageScore || null, kids, exp: now + 24 * 3600e3 });
      }
      for (const id of chunk) if (!factCache.has(id)) factCache.set(id, { score: null, kids: false, exp: now + 6 * 3600e3 });
    } catch (err) {
      console.error('filter facts failed:', err.message);
    }
  }
  if (factCache.size > 20000) for (const [k, v] of factCache) if (v.exp < now) factCache.delete(k);
  return factCache;
}

export const filtersOn = (cfg) => !!(cfg.hideSeen || cfg.minScore || cfg.hideKids);

// For each item ({ ids, genres? }), true to keep it.
export async function filterMask(items, cfg) {
  if (!filtersOn(cfg) || !items.length) return items.map(() => true);
  let map;
  try {
    map = await loadMapping();
  } catch {
    return items.map(() => true);
  }
  const alIds = items.map((it) => anilistIdsOf(it.ids, map));
  const seen = cfg.hideSeen ? (await userAnime(cfg).catch(() => ({ seen: new Set() }))).seen : null;
  const need = cfg.minScore || cfg.hideKids ? [...new Set(alIds.flat())] : [];
  const f = need.length ? await facts(need) : null;
  return items.map((it, i) => {
    const ids = alIds[i];
    if (seen && ids.some((id) => seen.has(id))) return false;
    if (cfg.hideKids && (it.genres || []).some((g) => /^kids$/i.test(g))) return false;
    if (f && ids.length) {
      const x = f.get(ids[0]);
      if (x) {
        if (cfg.hideKids && x.kids) return false;
        if (cfg.minScore && x.score != null && x.score < cfg.minScore * 10) return false;
      }
    }
    return true;
  });
}
