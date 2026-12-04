// MyAnimeList. Works without any key:
//  - rankings and the season list are read from MAL's public pages
//  - your lists come from MAL's public list feed (your list must be public)
// If a MAL Client ID is configured (yours or the server's), the official
// API is used instead, with the keyless routes as a fallback.
import { fetchJson, memo, currentSeason, PAGE_SIZE } from '../util.js';
import { anilistByMalIds, toItem as anilistToItem } from './anilist.js';

const OFFICIAL = 'https://api.myanimelist.net/v2';
const FIELDS = 'id,title,main_picture,alternative_titles,synopsis,genres,mean,media_type,start_season,start_date,nsfw';
const SERIES_TYPES = new Set(['tv', 'ona', 'ova', 'special', 'tv_special', 'unknown']);
const BROWSER_UA = 'Mozilla/5.0 (compatible; anime-catalogs/1.0)';
const EMPTY = { items: [], done: true };

const LIST_STATUS = { watching: 1, plan_to_watch: 6 };

// ---------- official API ----------------------------------------------------

function official(path, params, cfg, ttl) {
  const qs = new URLSearchParams({ fields: FIELDS, ...params });
  if (cfg.showAdult) qs.set('nsfw', 'true');
  const url = `${OFFICIAL}${path}?${qs}`;
  return memo(`mal:${url}`, ttl, () => fetchJson(url, { headers: { 'X-MAL-CLIENT-ID': cfg.malClientId } }));
}

function officialToItem(node, cfg) {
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

async function officialCatalog(key, cfg, pageNo) {
  const page = { limit: String(PAGE_SIZE), offset: String(pageNo * PAGE_SIZE) };
  let json;
  let keep = SERIES_TYPES;
  switch (key) {
    case 'airing':
      json = await official('/anime/ranking', { ranking_type: 'airing', ...page }, cfg, 3600e3);
      break;
    case 'top':
      json = await official('/anime/ranking', { ranking_type: 'tv', ...page }, cfg, 6 * 3600e3);
      break;
    case 'popular':
      json = await official('/anime/ranking', { ranking_type: 'bypopularity', ...page }, cfg, 6 * 3600e3);
      break;
    case 'upcoming':
      json = await official('/anime/ranking', { ranking_type: 'upcoming', ...page }, cfg, 3600e3);
      break;
    case 'movies':
      json = await official('/anime/ranking', { ranking_type: 'movie', ...page }, cfg, 6 * 3600e3);
      keep = new Set(['movie']);
      break;
    case 'season': {
      const s = currentSeason();
      json = await official(`/anime/season/${s.year}/${s.season.toLowerCase()}`, { sort: 'anime_num_list_users', ...page }, cfg, 3600e3);
      break;
    }
    case 'watching':
    case 'plan_to_watch':
      json = await official(
        `/users/${encodeURIComponent(cfg.malUser)}/animelist`,
        { status: key, sort: 'list_updated_at', ...page },
        cfg,
        5 * 60e3,
      );
      keep = null;
      break;
    default:
      return EMPTY;
  }
  const items = (json.data || [])
    .map((d) => d.node)
    .filter((n) => !keep || keep.has(n.media_type))
    .map((n) => officialToItem(n, cfg));
  return { items, done: !json.paging?.next };
}

// ---------- MAL website (no key) -------------------------------------------
// Rankings and the season page are read from MAL's public pages. Titles and
// posters are then filled in from AniList (one batched request per page).

const RANK_TYPES = { airing: 'airing', top: 'tv', popular: 'bypopularity', upcoming: 'upcoming', movies: 'movie' };
const NON_SERIES = /^(Movie|Music|PV|CM)$/i;

function page(url) {
  return memo(`malweb:${url}`, 3 * 3600e3, async () => {
    const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`myanimelist.net -> ${res.status}`);
    return res.text();
  });
}

const decode = (t) =>
  t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function parseRanking(html) {
  const rows = html.match(/<tr class="ranking-list">[\s\S]*?<\/tr>/g) || [];
  return rows
    .map((r) => ({
      mal: Number(r.match(/myanimelist\.net\/anime\/(\d+)\//)?.[1]),
      title: decode(r.match(/anime_ranking_h3[^"]*"><a[^>]*>([^<]+)<\/a>/)?.[1] || ''),
      thumb: r.match(/data-src="([^"]+)"/)?.[1],
      kind: r.match(/\b(TV|Movie|ONA|OVA|Special|TV Special|Music|PV|CM)\s*\(/)?.[1] || '',
      score: parseFloat(r.match(/score-label[^>]*>([\d.]+)</)?.[1]) || undefined,
    }))
    .filter((x) => x.mal);
}

// section: 'TV (New)' or 'Movie'. Ordered by MAL members like the official API.
function parseSeason(html, section = 'TV (New)') {
  const start = html.indexOf(`<div class="anime-header">${section}</div>`);
  if (start < 0) return [];
  const next = html.indexOf('<div class="anime-header">', start + 30);
  const part = html.slice(start, next > 0 ? next : undefined);
  return part
    .split('js-seasonal-anime ')
    .slice(1)
    .map((b) => ({
      mal: Number(b.match(/myanimelist\.net\/anime\/(\d+)\//)?.[1]),
      title: decode(b.match(/class="link-title">([^<]+)</)?.[1] || ''),
      thumb: b.match(/(?:data-src|src)="(https:\/\/cdn\.myanimelist\.net\/[^"]+\/images\/anime\/[^"]+)"/)?.[1],
      members: Number(b.match(/js-members">(\d+)</)?.[1] || 0),
      score: parseFloat(b.match(/js-score">([\d.]+)</)?.[1]) || undefined,
      kind: section === 'Movie' ? 'Movie' : 'TV',
    }))
    .filter((x) => x.mal)
    .sort((a, b) => b.members - a.members);
}

function shiftSeason({ season, year }, by) {
  const order = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
  let i = order.indexOf(season) + by;
  let y = year;
  if (i < 0) { i += 4; y -= 1; }
  if (i > 3) { i -= 4; y += 1; }
  return { season: order[i], year: y };
}

async function enrich(rows, cfg) {
  let byMal = new Map();
  try {
    byMal = await anilistByMalIds(rows.map((r) => r.mal), cfg);
  } catch (err) {
    console.error('AniList enrichment failed:', err.message);
  }
  return rows.map((r) => {
    const m = byMal.get(r.mal);
    if (m) {
      const item = anilistToItem(m, cfg);
      item.type = NON_SERIES.test(r.kind) && /movie/i.test(r.kind) ? 'movie' : item.type;
      if (r.score) item.rating = r.score;
      return item;
    }
    return {
      ids: { mal: r.mal },
      type: /movie/i.test(r.kind) ? 'movie' : 'series',
      name: r.title,
      poster: largeImage(r.thumb),
      rating: r.score,
    };
  });
}

async function webCatalog(key, cfg, pageNo) {
  let rows;
  let done;
  const seasonKey = key.match(/^(season|last_season|next_season)(_movies)?$/);
  if (seasonKey) {
    const offset = { season: 0, last_season: -1, next_season: 1 }[seasonKey[1]];
    const s = shiftSeason(currentSeason(), offset);
    const url = `https://myanimelist.net/anime/season/${s.year}/${s.season.toLowerCase()}`;
    const all = parseSeason(await page(url), seasonKey[2] ? 'Movie' : 'TV (New)');
    rows = all.slice(pageNo * PAGE_SIZE, (pageNo + 1) * PAGE_SIZE);
    done = (pageNo + 1) * PAGE_SIZE >= all.length;
  } else {
    const type = RANK_TYPES[key];
    if (!type) return EMPTY;
    rows = parseRanking(await page(`https://myanimelist.net/topanime.php?type=${type}&limit=${pageNo * 50}`));
    done = rows.length < 50;
    rows = key === 'movies' ? rows.filter((r) => /movie/i.test(r.kind)) : rows.filter((r) => !NON_SERIES.test(r.kind));
  }
  return { items: await enrich(rows, cfg), done };
}

// ---------- public list feed (no key) ---------------------------------------

function largeImage(path) {
  // https://cdn.myanimelist.net/r/192x272/images/anime/1244/138851.jpg?s=... -> .../138851l.jpg
  if (!path) return undefined;
  return path.replace(/\/r\/\d+x\d+\//, '/').replace(/\?.*$/, '').replace(/\.(jpg|webp)$/, 'l.$1');
}

export function publicList(user, status) {
  return memo(`malfeed:${user.toLowerCase()}:${status}`, 5 * 60e3, async () => {
    const all = [];
    for (let offset = 0; offset < 3000; offset += 300) {
      const url = `https://myanimelist.net/animelist/${encodeURIComponent(user)}/load.json?status=${status}&offset=${offset}`;
      const chunk = await fetchJson(url, { headers: { 'User-Agent': BROWSER_UA }, timeout: 12000 });
      if (!Array.isArray(chunk)) break;
      all.push(...chunk);
      if (chunk.length < 300) break;
    }
    return all;
  });
}

async function feedCatalog(key, cfg, pageNo) {
  const list = await publicList(cfg.malUser, LIST_STATUS[key]);
  const slice = list.slice(pageNo * PAGE_SIZE, (pageNo + 1) * PAGE_SIZE);
  return {
    items: slice.map((x) => ({
      ids: { mal: x.anime_id },
      type: x.anime_media_type_string === 'Movie' ? 'movie' : 'series',
      name: cfg.titleLang === 'romaji' ? x.anime_title : x.anime_title_eng || x.anime_title,
      poster: largeImage(x.anime_image_path),
      genres: (x.genres || []).map((g) => g.name),
      rating: x.anime_score_val || undefined,
    })),
    done: (pageNo + 1) * PAGE_SIZE >= list.length,
  };
}

// ---------- entry point -----------------------------------------------------

// Returns one source page: { items, done }. `pageNo` starts at 0.
export async function malCatalog(key, extra, cfg, pageNo = 0) {
  const isList = key in LIST_STATUS;
  if (isList && !cfg.malUser) return EMPTY;
  if (cfg.malClientId && !/^(last_season|next_season)|_movies$/.test(key)) {
    try {
      return await officialCatalog(key, cfg, pageNo);
    } catch (err) {
      console.error(`MAL official API failed (${key}), using keyless route:`, err.message);
    }
  }
  return isList ? feedCatalog(key, cfg, pageNo) : webCatalog(key, cfg, pageNo);
}

// Used by the configure page check line.
export async function verifyMal(cfg) {
  const out = [];
  if (cfg.malClientId) {
    try {
      await fetchJson(`${OFFICIAL}/anime/ranking?ranking_type=all&limit=1`, { headers: { 'X-MAL-CLIENT-ID': cfg.malClientId } });
      out.push('API key works');
    } catch (err) {
      return { ok: false, message: [400, 401, 403].includes(err.status) ? 'MyAnimeList rejected this Client ID' : `MyAnimeList error ${err.status || err.message}` };
    }
  }
  if (cfg.malUser) {
    try {
      const watching = await publicList(cfg.malUser, 1);
      const planned = await publicList(cfg.malUser, 6);
      out.unshift(`Found ${cfg.malUser}: ${watching.length} watching, ${planned.length} planned`);
    } catch (err) {
      return {
        ok: false,
        message: err.status === 400 || err.status === 404
          ? `No public list for "${cfg.malUser}". Check the username, and that your list is public in MAL settings`
          : `MyAnimeList did not answer (${err.status || err.message})`,
      };
    }
  }
  if (!out.length) return { ok: true, message: 'Rankings work without a key. Add your username for your lists' };
  return { ok: true, message: out.join(' · ') };
}
