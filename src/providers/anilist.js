// AniList GraphQL. Public data needs no key. An access token (optional)
// unlocks private lists and the logged-in user's lists without a username.
import { fetchJson, memo, stripHtml, currentSeason, nextSeason, PAGE_SIZE } from '../util.js';

const ENDPOINT = 'https://graphql.anilist.co';

export const ANILIST_GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo',
  'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life',
  'Sports', 'Supernatural', 'Thriller',
];

const SERIES_FORMATS = ['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL'];
const MOVIE_FORMATS = ['MOVIE'];

const FIELDS = `
  id idMal format status episodes seasonYear startDate { year }
  title { romaji english }
  coverImage { extraLarge large }
  bannerImage description(asHtml: false) genres averageScore isAdult
`;

const PAGE_QUERY = `
query ($page: Int, $perPage: Int, $sort: [MediaSort], $season: MediaSeason, $seasonYear: Int,
       $status: MediaStatus, $formats: [MediaFormat], $genre: String, $search: String,
       $isAdult: Boolean, $ids: [Int], $startBefore: FuzzyDateInt, $minPopularity: Int, $tags: [String]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage }
    media(type: ANIME, sort: $sort, season: $season, seasonYear: $seasonYear, status: $status,
          format_in: $formats, genre: $genre, search: $search, isAdult: $isAdult, id_in: $ids,
          startDate_lesser: $startBefore, popularity_greater: $minPopularity, tag_in: $tags) {
      ${FIELDS}
    }
  }
}`;

const LIST_QUERY = `
query ($user: String, $userId: Int, $status: MediaListStatus) {
  MediaListCollection(userName: $user, userId: $userId, type: ANIME, status: $status,
                      sort: UPDATED_TIME_DESC) {
    lists { entries { media { ${FIELDS} } } }
  }
}`;

async function gql(query, variables, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const json = await fetchJson(ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });
  if (json.errors?.length) throw new Error(`AniList: ${json.errors[0].message}`);
  return json.data;
}

function fetchPage(vars, page, token) {
  const key = `al:page:${JSON.stringify(vars)}:${page}:${token ? 't' : ''}`;
  return memo(key, 30 * 60e3, async () => {
    const data = await gql(PAGE_QUERY, { ...vars, page, perPage: PAGE_SIZE }, token);
    return data.Page.media;
  });
}

function todayFuzzy() {
  const d = new Date();
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

function studioPage(studioId, page, token) {
  return memo(`al:studio:${studioId}:${page}`, 24 * 3600e3, async () => {
    const data = await gql(
      `query ($id: Int, $page: Int) { Studio(id: $id) {
        media(sort: [POPULARITY_DESC], isMain: true, page: $page, perPage: 50) {
          pageInfo { hasNextPage } nodes { ${FIELDS} } } } }`,
      { id: studioId, page: page + 1 },
      token,
    );
    const m = data.Studio?.media;
    return { media: (m?.nodes || []).filter((x) => !x.isAdult), hasNext: !!m?.pageInfo?.hasNextPage };
  });
}

export function toItem(m, cfg) {
  const english = m.title?.english;
  const romaji = m.title?.romaji;
  return {
    ids: { anilist: m.id, mal: m.idMal },
    type: m.format === 'MOVIE' ? 'movie' : 'series',
    name: cfg.titleLang === 'romaji' ? romaji || english : english || romaji,
    poster: m.coverImage?.extraLarge || m.coverImage?.large,
    background: m.bannerImage || undefined,
    description: stripHtml(m.description),
    genres: m.genres,
    releaseInfo: String(m.seasonYear || m.startDate?.year || ''),
    rating: m.averageScore ? m.averageScore / 10 : undefined,
  };
}

async function viewerId(token) {
  return memo(`al:viewer:${token}`, 3600e3, async () => {
    const data = await gql('query { Viewer { id } }', {}, token);
    return data.Viewer.id;
  });
}

async function userList(status, cfg, page) {
  const token = cfg.anilistToken;
  const vars = { status };
  if (cfg.anilistUser) vars.user = cfg.anilistUser;
  else if (token) vars.userId = await viewerId(token);
  else return { items: [], done: true };
  const key = `al:list:${JSON.stringify(vars)}:${token ? token.slice(-8) : ''}`;
  const media = await memo(key, 5 * 60e3, async () => {
    const data = await gql(LIST_QUERY, vars, token);
    return (data.MediaListCollection?.lists || []).flatMap((l) => l.entries.map((e) => e.media));
  });
  const items = media.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return { items, done: (page + 1) * PAGE_SIZE >= media.length };
}

// Returns one source page: { items, done }. `page` starts at 0.
export async function anilistCatalog(key, { genre, search }, cfg, page = 0) {
  const token = cfg.anilistToken;
  const base = cfg.showAdult ? {} : { isAdult: false };
  if (genre) base.genre = genre;
  let media;
  let done;
  const window = async (vars) => {
    const res = await fetchPage(vars, page + 1, token);
    done = res.length < PAGE_SIZE;
    return res;
  };
  switch (key) {
    case 'trending':
      media = await window({ ...base, sort: ['TRENDING_DESC', 'POPULARITY_DESC'], formats: SERIES_FORMATS });
      break;
    case 'season': {
      const s = currentSeason();
      media = await window({ ...base, sort: ['POPULARITY_DESC'], season: s.season, seasonYear: s.year, formats: SERIES_FORMATS });
      break;
    }
    case 'upcoming': {
      const s = nextSeason();
      media = await window({ ...base, sort: ['POPULARITY_DESC'], season: s.season, seasonYear: s.year, formats: SERIES_FORMATS });
      break;
    }
    case 'popular':
      media = await window({ ...base, sort: ['POPULARITY_DESC'], formats: SERIES_FORMATS });
      break;
    case 'top':
      media = await window({ ...base, sort: ['SCORE_DESC'], formats: SERIES_FORMATS });
      break;
    case 'trending_movies':
      media = await window({ ...base, sort: ['TRENDING_DESC', 'POPULARITY_DESC'], formats: MOVIE_FORMATS });
      break;
    case 'top_movies':
      media = await window({ ...base, sort: ['SCORE_DESC'], formats: MOVIE_FORMATS, minPopularity: 5000 });
      break;
    case 'airing':
      media = await window({ ...base, sort: ['POPULARITY_DESC'], status: 'RELEASING', formats: SERIES_FORMATS });
      break;
    case 'latest':
    case 'latest_movies':
      media = await window({
        ...base,
        sort: ['START_DATE_DESC'],
        startBefore: todayFuzzy(),
        minPopularity: key === 'latest' ? 3000 : 1500,
        formats: key === 'latest' ? SERIES_FORMATS : MOVIE_FORMATS,
      });
      break;
    case 'upcoming_all':
    case 'upcoming_movies':
      media = await window({
        ...base,
        sort: ['POPULARITY_DESC'],
        status: 'NOT_YET_RELEASED',
        formats: key === 'upcoming_all' ? SERIES_FORMATS : MOVIE_FORMATS,
      });
      break;
    case 'ghibli': {
      const res = await studioPage(21, page, token); // AniList studio 21 = Studio Ghibli
      return { items: res.media.map((m) => toItem(m, cfg)), done: !res.hasNext };
    }
    case 'movies':
      media = await window({ ...base, sort: ['POPULARITY_DESC'], formats: MOVIE_FORMATS });
      break;
    case 'search_series':
    case 'search_movie':
      if (!search) return { items: [], done: true };
      media = await window({
        ...base,
        search,
        sort: ['SEARCH_MATCH'],
        formats: key === 'search_movie' ? MOVIE_FORMATS : SERIES_FORMATS,
      });
      break;
    case 'watching':
    case 'planning': {
      const res = await userList(key === 'watching' ? 'CURRENT' : 'PLANNING', cfg, page);
      return { items: res.items.map((m) => toItem(m, cfg)), done: res.done };
    }
    default:
      return { items: [], done: true };
  }
  return { items: media.map((m) => toItem(m, cfg)), done };
}

// Rows made with the row builder. spec: { type, genre, tag, sort, when, year }
export const BUILDER_TAGS = [
  'Isekai', 'Reincarnation', 'Time Travel', 'Iyashikei', 'Cute Girls Doing Cute Things', 'School', 'Super Power',
  'Magic', 'Shounen', 'Seinen', 'Shoujo', 'Josei', 'Martial Arts', 'Military', 'Survival', 'Vampire', 'Villainess',
  'Love Triangle', 'Harem', 'Female Protagonist', 'Anti-Hero', 'Revenge', 'Tragedy', 'Gore', 'Cyberpunk', 'Space',
  'Post-Apocalyptic', 'Dungeon', 'Video Games', 'Idol', 'Band', 'Cooking', 'Workplace', 'Detective', 'Samurai',
  'Ninja', 'Mythology', 'Historical', 'Kaiju', 'Ghost', 'Demons', 'Gods', 'Primarily Adult Cast', 'Coming of Age',
];
export async function anilistCustom(spec, cfg, page = 0) {
  const vars = cfg.showAdult ? {} : { isAdult: false };
  vars.formats = spec.type === 'movie' ? MOVIE_FORMATS : SERIES_FORMATS;
  if (spec.genre) vars.genre = spec.genre;
  if (spec.tag) vars.tags = [spec.tag];
  const s = spec.when === 'season' ? currentSeason() : spec.when === 'next' ? nextSeason() : null;
  if (s) { vars.season = s.season; vars.seasonYear = s.year; }
  if (spec.when === 'year' && spec.year) vars.seasonYear = spec.year;
  if (spec.sort === 'popular') vars.sort = ['POPULARITY_DESC'];
  else if (spec.sort === 'score') { vars.sort = ['SCORE_DESC']; if (!s && spec.when !== 'year') vars.minPopularity = 3000; }
  else if (spec.sort === 'newest') { vars.sort = ['START_DATE_DESC']; vars.startBefore = todayFuzzy(); if (!s) vars.minPopularity = 500; }
  else vars.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
  const media = await fetchPage(vars, page + 1, cfg.anilistToken);
  return { items: media.map((m) => toItem(m, cfg)), done: media.length < PAGE_SIZE };
}

// Batch metadata lookup by AniList IDs (used to enrich TVDB results).
export async function anilistByIds(ids, cfg) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const key = `al:ids:${unique.join(',')}`;
  const media = await memo(key, 6 * 3600e3, async () => {
    const data = await gql(PAGE_QUERY, { ids: unique, page: 1, perPage: 50 }, cfg.anilistToken);
    return data.Page.media;
  });
  return new Map(media.map((m) => [m.id, m]));
}

// Used by the configure page check line.
export async function verifyAnilist(cfg) {
  try {
    if (cfg.anilistToken) {
      const data = await gql('query { Viewer { name } }', {}, cfg.anilistToken);
      return { ok: true, message: `Connected as ${data.Viewer.name}` };
    }
    if (!cfg.anilistUser) return { ok: true, message: 'Public catalogs work without an account. Add your username for your lists' };
    const data = await gql(
      `query ($u: String) { User(name: $u) { name statistics { anime { count } } } }`,
      { u: cfg.anilistUser },
    );
    const user = data.User;
    try {
      await gql(
        `query ($u: String) { MediaListCollection(userName: $u, type: ANIME, status: CURRENT) { lists { name } } }`,
        { u: cfg.anilistUser },
      );
    } catch {
      return { ok: false, message: `Found ${user.name}, but the list is private. Make it public in AniList settings` };
    }
    return { ok: true, message: `Found ${user.name}: ${user.statistics?.anime?.count ?? 0} anime on the list` };
  } catch (err) {
    if (/not found/i.test(err.message)) return { ok: false, message: `No AniList user called "${cfg.anilistUser}"` };
    if (/invalid token/i.test(err.message) || err.status === 400 || err.status === 401) return { ok: false, message: 'This AniList token was rejected' };
    return { ok: false, message: `AniList did not answer (${err.status || err.message})` };
  }
}

// Batch lookup by MyAnimeList IDs, used to give MAL results English titles
// and full-size posters. Returns Map(malId -> AniList media).
export async function anilistByMalIds(malIds, cfg) {
  const unique = [...new Set(malIds.filter(Boolean))].slice(0, 50);
  if (!unique.length) return new Map();
  const media = await memo(`al:malids:${unique.join(',')}`, 6 * 3600e3, async () => {
    const data = await gql(
      `query ($ids: [Int]) { Page(page: 1, perPage: 50) { media(type: ANIME, idMal_in: $ids) { ${FIELDS} } } }`,
      { ids: unique },
      cfg.anilistToken,
    );
    return data.Page.media;
  });
  return new Map(media.map((m) => [m.idMal, m]));
}
