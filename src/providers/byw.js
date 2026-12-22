// "Because you watched …" rows.
// History comes from the first connected source: Simkl (which Nuvio syncs
// your watch history to), then your AniList list, then your MAL list.
// Recommendations come from AniList's community recommendations.
import { fetchJson, memo, PAGE_SIZE } from '../util.js';
import { publicList } from './mal.js';
import { toItem as anilistToItem } from './anilist.js';
import { loadMapping } from '../mapping.js';
import { simklFetch, simklConnected, simklIdentity } from '../simkl-auth.js';
import { recentShows, traktAvailable } from './trakt.js';
import { anilistForImdb } from '../enrich.js';

export const BYW_SLOTS = 3;
const ANILIST = 'https://graphql.anilist.co';
const SIMKL = 'https://api.simkl.com';
const APP = { 'app-name': 'anime-catalogs', 'app-version': '1.0' };

const FIELDS = `
  id idMal format status episodes seasonYear startDate { year }
  title { romaji english }
  coverImage { extraLarge large }
  bannerImage description(asHtml: false) genres averageScore isAdult
`;

async function gql(query, variables, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const json = await fetchJson(ANILIST, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });
  if (json.errors?.length) throw new Error(`AniList: ${json.errors[0].message}`);
  return json.data;
}

// ---- history ----------------------------------------------------------------
// Each source returns { recent: [{ anilist?, mal?, title }], seen: Set of keys }

async function fromSimkl(cfg) {
  const p = new URLSearchParams({ client_id: cfg.simklClientId, ...APP });
  const json = await simklFetch(cfg, `${SIMKL}/sync/all-items/anime?${p}`, { timeout: 15000 });
  const items = (json?.anime || []).filter((it) => it.last_watched_at && it.status !== 'plantowatch');
  items.sort((a, b) => String(b.last_watched_at).localeCompare(String(a.last_watched_at)));
  const seen = new Set();
  for (const it of json?.anime || []) {
    if (it.show?.ids?.mal) seen.add(`mal:${it.show.ids.mal}`);
    if (it.show?.ids?.anilist) seen.add(`al:${it.show.ids.anilist}`);
  }
  return {
    recent: items.map((it) => ({ anilist: Number(it.show?.ids?.anilist) || undefined, mal: Number(it.show?.ids?.mal) || undefined, title: it.show?.title })),
    seen,
  };
}

async function fromTrakt(cfg) {
  const recent = await recentShows(cfg);
  const rows = [];
  const seen = new Set();
  for (const r of recent) {
    const m = r.show || r.movie;
    const imdb = m?.ids?.imdb;
    const anilist = imdb ? await anilistForImdb(imdb) : null;
    if (!anilist) continue; // not an anime
    seen.add(`al:${anilist}`);
    rows.push({ anilist, title: m.title });
  }
  return { recent: rows, seen };
}

async function fromAnilist(cfg) {
  const vars = { statuses: ['CURRENT', 'COMPLETED', 'REPEATING'] };
  let query;
  if (cfg.anilistUser) {
    vars.user = cfg.anilistUser;
    query = `query ($user: String, $statuses: [MediaListStatus]) {
      MediaListCollection(userName: $user, type: ANIME, status_in: $statuses) {
        lists { entries { updatedAt media { id idMal title { romaji english } } } } } }`;
  } else {
    const viewer = await gql('query { Viewer { id } }', {}, cfg.anilistToken);
    vars.userId = viewer.Viewer.id;
    query = `query ($userId: Int, $statuses: [MediaListStatus]) {
      MediaListCollection(userId: $userId, type: ANIME, status_in: $statuses) {
        lists { entries { updatedAt media { id idMal title { romaji english } } } } } }`;
  }
  const data = await gql(query, vars, cfg.anilistToken);
  const entries = (data.MediaListCollection?.lists || []).flatMap((l) => l.entries);
  entries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const seen = new Set();
  for (const e of entries) {
    seen.add(`al:${e.media.id}`);
    if (e.media.idMal) seen.add(`mal:${e.media.idMal}`);
  }
  return {
    recent: entries.map((e) => ({ anilist: e.media.id, mal: e.media.idMal, title: e.media.title.english || e.media.title.romaji })),
    seen,
  };
}

async function fromMal(cfg) {
  const all = await publicList(cfg.malUser, 7);
  const recent = all.filter((x) => x.status === 1 || x.status === 2);
  recent.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
  return {
    recent: recent.map((x) => ({ mal: x.anime_id, title: x.anime_title_eng || x.anime_title })),
    seen: new Set(all.map((x) => `mal:${x.anime_id}`)),
  };
}

export function history(cfg) {
  const key = `byw:hist:${simklIdentity(cfg)}:${cfg.traktConn ? cfg.traktConn.slice(-8) : ''}:${cfg.anilistUser || ''}:${cfg.anilistToken ? 't' : ''}:${cfg.malUser || ''}`;
  return memo(key, 10 * 60e3, async () => {
    const sources = [];
    if (simklConnected(cfg)) sources.push(fromSimkl);
    if (cfg.traktConn && traktAvailable()) sources.push(fromTrakt);
    if (cfg.anilistUser || cfg.anilistToken) sources.push(fromAnilist);
    if (cfg.malUser) sources.push(fromMal);
    for (const src of sources) {
      try {
        const h = await src(cfg);
        if (h.recent.length) return h;
      } catch (err) {
        console.error('history source failed:', err.message);
      }
    }
    return { recent: [], seen: new Set() };
  });
}

// The titles the rows are based on: the most recent ones, one per show
// (seasons of the same show share an IMDb id and count once).
async function seeds(cfg) {
  const h = await history(cfg);
  let map = null;
  try {
    map = await loadMapping();
  } catch {
    // mapping optional here
  }
  const out = [];
  const used = new Set();
  for (const r of h.recent) {
    const entry = (r.anilist && map?.anilist.get(Number(r.anilist))) || (r.mal && map?.mal.get(Number(r.mal))) || null;
    const anilist = r.anilist || entry?.anilist;
    const show = entry?.imdb || (anilist ? `al:${anilist}` : r.mal ? `mal:${r.mal}` : null);
    if (!show || used.has(show)) continue;
    used.add(show);
    out.push({ ...r, anilist });
    if (out.length >= BYW_SLOTS) break;
  }
  await localiseTitles(out, cfg);
  return { list: out, seen: h.seen };
}

// Row names in the title language chosen on the configure page.
async function localiseTitles(list, cfg) {
  const ids = list.map((s) => s.anilist).filter(Boolean);
  if (!ids.length) return;
  try {
    const titles = await memo(`byw:titles:${ids.join(',')}`, 24 * 3600e3, async () => {
      const data = await gql(
        `query ($ids: [Int]) { Page(perPage: 10) { media(id_in: $ids, type: ANIME) { id title { romaji english } } } }`,
        { ids },
        cfg.anilistToken,
      );
      return Object.fromEntries(data.Page.media.map((m) => [m.id, m.title]));
    });
    for (const s of list) {
      const t = titles[s.anilist];
      if (t) s.title = cfg.titleLang === 'romaji' ? t.romaji || t.english : t.english || t.romaji;
    }
  } catch {
    // keep the source's own titles
  }
}

export async function bywNames(cfg) {
  try {
    const { list } = await seeds(cfg);
    return Array.from({ length: BYW_SLOTS }, (_, i) =>
      list[i]?.title ? `Because you watched ${list[i].title}` : 'Because you watched',
    );
  } catch {
    return Array.from({ length: BYW_SLOTS }, () => 'Because you watched');
  }
}

function recommendations(seed, cfg) {
  const byAnilist = !!seed.anilist;
  return memo(`byw:recs:${seed.anilist || 'm' + seed.mal}`, 12 * 3600e3, async () => {
    const data = await gql(
      `query (${byAnilist ? '$id: Int' : '$idMal: Int'}) {
        Media(${byAnilist ? 'id: $id' : 'idMal: $idMal'}, type: ANIME) {
          recommendations(sort: RATING_DESC, perPage: 50) {
            nodes { rating mediaRecommendation { ${FIELDS} } } } } }`,
      byAnilist ? { id: seed.anilist } : { idMal: seed.mal },
      cfg.anilistToken,
    );
    return (data.Media?.recommendations?.nodes || [])
      .filter((n) => n.mediaRecommendation && n.rating > 0)
      .map((n) => n.mediaRecommendation);
  });
}

// slot: 1..BYW_SLOTS
export async function bywCatalog(slot, cfg, page = 0) {
  const { list, seen } = await seeds(cfg);
  const seed = list[slot - 1];
  if (!seed) return { items: [], done: true };
  const keep = (m) => (cfg.showAdult || !m.isAdult) && !seen.has(`al:${m.id}`) && !(m.idMal && seen.has(`mal:${m.idMal}`));
  // A title already recommended in an earlier row is not repeated.
  const earlier = new Set();
  for (const prev of list.slice(0, slot - 1)) {
    for (const m of (await recommendations(prev, cfg)).filter(keep)) earlier.add(m.id);
  }
  const recs = (await recommendations(seed, cfg)).filter((m) => keep(m) && !earlier.has(m.id));
  const items = recs.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((m) => anilistToItem(m, cfg));
  return { items, done: (page + 1) * PAGE_SIZE >= recs.length };
}

// For the configure page check line.
export async function bywStatus(cfg) {
  const { list } = await seeds(cfg);
  return list.map((s) => s.title);
}
