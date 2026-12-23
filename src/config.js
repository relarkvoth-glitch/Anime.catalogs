import crypto from 'node:crypto';
import { ANILIST_GENRES, BUILDER_TAGS } from './providers/anilist.js';
import { SIMKL_GENRES } from './providers/simkl.js';
import { isExternalId, validManifestUrl, externalManifestCatalogs, addonTag, MAX_IMPORTS } from './providers/external.js';
import { META_ID_PREFIXES } from './providers/meta.js';
import { bywNames } from './providers/byw.js';

export const VERSION = '1.0.0';

const skip = { name: 'skip', isRequired: false };
const search = { name: 'search', isRequired: true };
const genre = (options) => ({ name: 'genre', isRequired: false, options });

// `needs`: list of alternatives; each alternative is a list of config fields
// that must all be filled in. Example: [['a'], ['b', 'c']] = a OR (b AND c).
const MAL_USER = [['malUser']];
const ANILIST_USER = [['anilistUser'], ['anilistToken']];
const SIMKL_USER = [['simklToken', 'simklClientId'], ['simklRefresh', 'simklClientId']];
const TVDB = [['tvdbKey']];
const TORBOX = [['torboxKey']];
const WT_PUBLIC = [['wetrakrServer']];
const WT_USER = [['wetrakrServer', 'wetrakrConn']];
const MDBLIST = [['mdblistKey']];
const ANY_HISTORY = [['anilistUser'], ['anilistToken'], ['malUser'], ['simklToken', 'simklClientId'], ['simklRefresh', 'simklClientId'], ['wetrakrServer', 'wetrakrConn']];

// Keys set once on the server (Vercel environment variables). They are used
// when the addon URL does not carry its own, and never shown on the page.
export function serverKeys() {
  return {
    malClientId: process.env.MAL_CLIENT_ID || '',
    simklClientId: process.env.SIMKL_CLIENT_ID || '',
    tvdbKey: process.env.TVDB_API_KEY || '',
    tvdbPin: process.env.TVDB_PIN || '',
    wetrakrServer: process.env.WETRAKR_CLIENT_ID ? '1' : '',
  };
}

export function serverKeyFlags() {
  return Object.fromEntries(Object.entries(serverKeys()).map(([k, v]) => [k, !!v]));
}

export function effectiveConfig(cfg) {
  const out = { ...cfg };
  const server = serverKeys();
  for (const [k, v] of Object.entries(server)) if (!out[k] && v) out[k] = v;
  // A TVDB PIN belongs to a key: only borrow the server PIN with the server key.
  if (cfg.tvdbKey && !cfg.tvdbPin) delete out.tvdbPin;
  return out;
}

export function meetsNeeds(cat, cfg) {
  return !cat.needs || cat.needs.some((alt) => alt.every((f) => !!cfg[f]));
}

// Every catalog the addon can expose. `on` = enabled by default.
export const CATALOGS = [
  { id: 'mine.new', provider: 'mine', key: 'new', type: 'series', name: 'New episodes', extra: [skip], on: true, needs: ANY_HISTORY },
  { id: 'mine.soon', provider: 'mine', key: 'soon', type: 'series', name: 'Coming this week', extra: [skip], on: false, needs: ANY_HISTORY },
  { id: 'byw.1', provider: 'byw', key: '1', type: 'series', name: 'Because you watched (1)', extra: [skip], on: true, needs: ANY_HISTORY },
  { id: 'byw.2', provider: 'byw', key: '2', type: 'series', name: 'Because you watched (2)', extra: [skip], on: true, needs: ANY_HISTORY },
  { id: 'byw.3', provider: 'byw', key: '3', type: 'series', name: 'Because you watched (3)', extra: [skip], on: true, needs: ANY_HISTORY },
  { id: 'anilist.trending', provider: 'anilist', key: 'trending', type: 'series', name: 'AniList Trending', extra: [genre(ANILIST_GENRES), skip], on: true },
  { id: 'anilist.season', provider: 'anilist', key: 'season', type: 'series', name: 'AniList This Season', extra: [genre(ANILIST_GENRES), skip], on: true },
  { id: 'anilist.upcoming', provider: 'anilist', key: 'upcoming', type: 'series', name: 'AniList Next Season', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.popular', provider: 'anilist', key: 'popular', type: 'series', name: 'AniList All-Time Popular', extra: [genre(ANILIST_GENRES), skip], on: true },
  { id: 'anilist.top', provider: 'anilist', key: 'top', type: 'series', name: 'AniList Top Rated', extra: [genre(ANILIST_GENRES), skip], on: true },
  { id: 'anilist.movies', provider: 'anilist', key: 'movies', type: 'movie', name: 'AniList Popular Movies', extra: [genre(ANILIST_GENRES), skip], on: true },
  { id: 'anilist.ghibli', provider: 'anilist', key: 'ghibli', type: 'movie', name: 'Studio Ghibli', extra: [skip], on: true },
  { id: 'anilist.airing', provider: 'anilist', key: 'airing', type: 'series', name: 'AniList Airing Now', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.latest', provider: 'anilist', key: 'latest', type: 'series', name: 'AniList Latest Series', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.latest_movies', provider: 'anilist', key: 'latest_movies', type: 'movie', name: 'AniList Latest Movies', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.trending_movies', provider: 'anilist', key: 'trending_movies', type: 'movie', name: 'AniList Trending Movies', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.top_movies', provider: 'anilist', key: 'top_movies', type: 'movie', name: 'AniList Top Rated Movies', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.upcoming_all', provider: 'anilist', key: 'upcoming_all', type: 'series', name: 'AniList Upcoming Series', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.upcoming_movies', provider: 'anilist', key: 'upcoming_movies', type: 'movie', name: 'AniList Upcoming Movies', extra: [genre(ANILIST_GENRES), skip], on: false },
  { id: 'anilist.watching', provider: 'anilist', key: 'watching', type: 'series', name: 'AniList Watching', extra: [skip], on: true, needs: ANILIST_USER },
  { id: 'anilist.planning', provider: 'anilist', key: 'planning', type: 'series', name: 'AniList Planning', extra: [skip], on: true, needs: ANILIST_USER },

  { id: 'mal.airing', provider: 'mal', key: 'airing', type: 'series', name: 'MAL Top Airing', extra: [skip], on: true },
  { id: 'mal.season', provider: 'mal', key: 'season', type: 'series', name: 'MAL This Season', extra: [skip], on: false },
  { id: 'mal.last_season', provider: 'mal', key: 'last_season', type: 'series', name: 'MAL Last Season', extra: [skip], on: false },
  { id: 'mal.next_season', provider: 'mal', key: 'next_season', type: 'series', name: 'MAL Next Season', extra: [skip], on: false },
  { id: 'mal.season_movies', provider: 'mal', key: 'season_movies', type: 'movie', name: 'MAL This Season Movies', extra: [skip], on: false },
  { id: 'mal.top', provider: 'mal', key: 'top', type: 'series', name: 'MAL Top Series', extra: [skip], on: true },
  { id: 'mal.popular', provider: 'mal', key: 'popular', type: 'series', name: 'MAL Most Popular', extra: [skip], on: false },
  { id: 'mal.upcoming', provider: 'mal', key: 'upcoming', type: 'series', name: 'MAL Most Anticipated', extra: [skip], on: false },
  { id: 'mal.movies', provider: 'mal', key: 'movies', type: 'movie', name: 'MAL Top Movies', extra: [skip], on: false },
  { id: 'mal.watching', provider: 'mal', key: 'watching', type: 'series', name: 'MAL Watching', extra: [skip], on: true, needs: MAL_USER },
  { id: 'mal.plan', provider: 'mal', key: 'plan_to_watch', type: 'series', name: 'MAL Plan to Watch', extra: [skip], on: true, needs: MAL_USER },

  { id: 'simkl.today', provider: 'simkl', key: 'today', type: 'series', name: 'Simkl Trending Today', extra: [skip], on: false },
  { id: 'simkl.week', provider: 'simkl', key: 'week', type: 'series', name: 'Simkl Trending This Week', extra: [skip], on: true },
  { id: 'simkl.month', provider: 'simkl', key: 'month', type: 'series', name: 'Simkl Trending This Month', extra: [genre(SIMKL_GENRES), skip], on: false },
  { id: 'simkl.movies', provider: 'simkl', key: 'movies', type: 'movie', name: 'Simkl Trending Movies', extra: [skip], on: false },
  { id: 'simkl.watching', provider: 'simkl', key: 'watching', type: 'series', name: 'Simkl Watching', extra: [skip], on: true, needs: SIMKL_USER },
  { id: 'simkl.plan', provider: 'simkl', key: 'plantowatch', type: 'series', name: 'Simkl Plan to Watch', extra: [skip], on: true, needs: SIMKL_USER },

  { id: 'tvdb.top', provider: 'tvdb', key: 'top', type: 'series', name: 'TVDB Top Anime', extra: [skip], on: true, needs: TVDB },
  { id: 'tvdb.airing', provider: 'tvdb', key: 'airing', type: 'series', name: 'TVDB Continuing Anime', extra: [skip], on: false, needs: TVDB },

  { id: 'wetrakr.popular', provider: 'wetrakr', key: 'popular', type: 'series', name: 'WeTrakr Popular Anime', extra: [skip], on: true, needs: WT_PUBLIC },
  { id: 'wetrakr.toprated', provider: 'wetrakr', key: 'toprated', type: 'series', name: 'WeTrakr Top Rated Anime', extra: [skip], on: false, needs: WT_PUBLIC },
  { id: 'wetrakr.mostwatched', provider: 'wetrakr', key: 'mostwatched', type: 'series', name: 'WeTrakr Most Watched Anime', extra: [skip], on: false, needs: WT_PUBLIC },
  { id: 'wetrakr.popular_movies', provider: 'wetrakr', key: 'popular_movies', type: 'movie', name: 'WeTrakr Popular Anime Movies', extra: [skip], on: false, needs: WT_PUBLIC },
  { id: 'wetrakr.watching', provider: 'wetrakr', key: 'watching', type: 'series', name: 'WeTrakr Watching', extra: [skip], on: true, needs: WT_USER },
  { id: 'wetrakr.planning', provider: 'wetrakr', key: 'planning', type: 'series', name: 'WeTrakr Plan to Watch', extra: [skip], on: true, needs: WT_USER },
  { id: 'wetrakr.recent', provider: 'wetrakr', key: 'recent', type: 'series', name: 'WeTrakr Recently Watched', extra: [skip], on: true, needs: WT_USER },
  { id: 'wetrakr.hold', provider: 'wetrakr', key: 'hold', type: 'series', name: 'WeTrakr On Hold', extra: [skip], on: false, needs: WT_USER },

  { id: 'mdblist.watchlist', provider: 'mdblist', key: 'watchlist', type: 'series', name: 'MDBList Watchlist', extra: [skip], on: true, needs: MDBLIST },

  { id: 'torbox.library', provider: 'torbox', key: 'library', type: 'series', name: 'In my TorBox', extra: [], on: true, needs: TORBOX },

  { id: 'search.series', provider: 'anilist', key: 'search_series', type: 'series', name: 'Anime Search', extra: [search, skip], on: true },
  { id: 'search.movie', provider: 'anilist', key: 'search_movie', type: 'movie', name: 'Anime Search', extra: [search, skip], on: true },
];

export const DEFAULT_CONFIG = {
  catalogs: CATALOGS.filter((c) => c.on).map((c) => c.id),
  idMode: 'imdb',
  titleLang: 'english',
  showAdult: false,
  provideMeta: true,
};

const SECRET_FIELDS = ['anilistUser', 'anilistToken', 'malClientId', 'malUser', 'simklClientId', 'simklToken', 'simklRefresh', 'tvdbKey', 'tvdbPin', 'torboxKey', 'wetrakrConn', 'mdblistKey'];

export function normalizeConfig(raw = {}) {
  const cfg = { ...DEFAULT_CONFIG };
  if (Array.isArray(raw.mdblistLists)) {
    cfg.mdblistLists = raw.mdblistLists
      .filter((l) => l && /^(\d+|[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/.test(String(l.ref || '')))
      .slice(0, 40)
      .map((l) => ({ ref: String(l.ref), name: String(l.name || l.ref).slice(0, 80), media: l.media === 'movie' ? 'movie' : l.media === 'show' ? 'show' : 'mixed' }));
  }
  const mdbRefs = new Set((cfg.mdblistLists || []).map((l) => `mdb~${l.ref}`));
  // Rows made with the row builder.
  if (Array.isArray(raw.customRows)) {
    const rows = [];
    for (const r of raw.customRows.slice(0, 30)) {
      if (!r || !/^cr~[a-z0-9]{6,12}$/.test(String(r.id || ''))) continue;
      const year = Number(r.year);
      rows.push({
        id: r.id,
        name: String(r.name || 'My row').slice(0, 60),
        type: r.type === 'movie' ? 'movie' : 'series',
        genre: ANILIST_GENRES.includes(r.genre) ? r.genre : undefined,
        tag: BUILDER_TAGS.includes(r.tag) ? r.tag : undefined,
        sort: ['trending', 'popular', 'score', 'newest'].includes(r.sort) ? r.sort : 'trending',
        when: ['any', 'season', 'next', 'year'].includes(r.when) ? r.when : 'any',
        year: r.when === 'year' && year >= 1960 && year <= 2100 ? year : undefined,
      });
    }
    if (rows.length) cfg.customRows = rows;
  }
  const customIds = new Set((cfg.customRows || []).map((r) => r.id));
  // Imported addons: a list (older settings had a single extUrl).
  const extUrls = [];
  for (const u of [raw.extUrl, ...(Array.isArray(raw.extUrls) ? raw.extUrls : [])]) {
    const v = u ? validManifestUrl(u) : null;
    if (v && !extUrls.includes(v) && extUrls.length < MAX_IMPORTS) extUrls.push(v);
  }
  if (extUrls.length) cfg.extUrls = extUrls;
  const tags = new Set(extUrls.map(addonTag));
  if (Array.isArray(raw.catalogs)) {
    const known = new Set(CATALOGS.map((c) => c.id));
    cfg.catalogs = raw.catalogs
      .filter((id) => typeof id === 'string')
      // Old single-import ids ("x~type~id") belong to the first imported addon.
      .map((id) => (id.startsWith('x~') && extUrls[0] ? `x.${addonTag(extUrls[0])}~${id.slice(2)}` : id))
      .filter((id) => known.has(id) || (isExternalId(id) && tags.has(id.slice(2, 8))) || mdbRefs.has(id) || customIds.has(id))
      .slice(0, 300);
  }
  if (raw.idMode === 'kitsu') cfg.idMode = 'kitsu';
  if (raw.titleLang === 'romaji') cfg.titleLang = 'romaji';
  cfg.showAdult = raw.showAdult === true;
  cfg.provideMeta = raw.provideMeta !== false;
  cfg.extTiles = raw.extTiles !== false;
  cfg.torboxStreams = raw.torboxStreams !== false;
  cfg.mdblistAnimeOnly = raw.mdblistAnimeOnly !== false;
  // Row filters (discovery rows only; your own lists are never filtered).
  cfg.hideSeen = raw.hideSeen === true;
  cfg.hideKids = raw.hideKids === true;
  const minScore = Number(raw.minScore);
  cfg.minScore = minScore >= 1 && minScore <= 9 ? Math.round(minScore * 2) / 2 : 0;
  for (const f of SECRET_FIELDS) {
    if (typeof raw[f] === 'string' && raw[f].trim()) cfg[f] = raw[f].trim().slice(0, 2000);
  }
  return cfg;
}

// --- Config <-> URL segment ------------------------------------------------
// Plain: base64url(JSON). If CONFIG_SECRET is set on the server, configs are
// AES-256-GCM encrypted so your keys are not readable from the addon URL.

function secretKey() {
  const s = process.env.CONFIG_SECRET;
  return s ? crypto.createHash('sha256').update(s).digest() : null;
}

export function encodeConfig(cfg) {
  const json = Buffer.from(JSON.stringify(cfg));
  const key = secretKey();
  if (!key) return json.toString('base64url');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(json), cipher.final()]);
  return 'e.' + Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

export function decodeConfig(segment) {
  if (!segment) return normalizeConfig({});
  let json;
  if (segment.startsWith('e.')) {
    const key = secretKey();
    if (!key) throw new Error('Encrypted config but CONFIG_SECRET is not set');
    const buf = Buffer.from(segment.slice(2), 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    json = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString();
  } else {
    json = Buffer.from(segment, 'base64url').toString();
  }
  return normalizeConfig(JSON.parse(json));
}

// Catalogs that are switched on and have the keys they need.
export function activeCatalogs(cfg) {
  const byId = new Map(CATALOGS.map((c) => [c.id, c]));
  return cfg.catalogs
    .map((id) => byId.get(id))
    .filter((c) => c && meetsNeeds(c, cfg));
}

export async function buildManifest(cfg, baseUrl) {
  const active = activeCatalogs(cfg);
  const names = active.some((c) => c.provider === 'byw') ? await bywNames(cfg) : [];
  const builtIn = new Map(
    active.map((c) => [
      c.id,
      { id: c.id, type: c.type, name: c.provider === 'byw' ? names[Number(c.key) - 1] : c.name, extra: c.extra },
    ]),
  );
  const external = await externalManifestCatalogs(cfg.extUrls, cfg.catalogs.filter(isExternalId), cfg.extTiles);
  const extByKey = new Map(external.map(({ key, ...c }) => [key, c]));
  const mdbById = new Map(
    (cfg.mdblistKey ? cfg.mdblistLists || [] : []).map((l) => [
      `mdb~${l.ref}`,
      { id: `mdb~${l.ref}`, type: l.media === 'movie' ? 'movie' : 'series', name: l.name, extra: [{ name: 'skip', isRequired: false }] },
    ]),
  );
  const customById = new Map((cfg.customRows || []).map((r) => [r.id, { id: r.id, type: r.type, name: r.name, extra: [{ name: 'skip', isRequired: false }] }]));
  const catalogs = cfg.catalogs.map((id) => builtIn.get(id) || extByKey.get(id) || mdbById.get(id) || customById.get(id)).filter(Boolean);
  // Filter-only catalogs kept for collection tiles go last (never shown as rows).
  for (const [key, c] of extByKey) if (!cfg.catalogs.includes(key)) catalogs.push(c);
  const types = [...new Set(['series', 'movie', ...catalogs.map((c) => c.type)])];
  return {
    id: 'community.anime.catalogs',
    version: VERSION,
    name: 'Anime Catalogs',
    description:
      'Anime-only catalogs from AniList, MyAnimeList, Simkl and TVDB, with your own API keys, ' +
      'plus catalogs imported from another addon if you add one. ' +
      'Items use IMDb or Kitsu IDs so your usual stream addons work.',
    logo: `${baseUrl}/logo.svg`,
    resources: [
      'catalog',
      ...(cfg.provideMeta ? [{ name: 'meta', types, idPrefixes: META_ID_PREFIXES }] : []),
      // Playback of files already in your TorBox library.
      ...(cfg.torboxKey && cfg.torboxStreams ? [{ name: 'stream', types: ['series', 'movie'], idPrefixes: ['tt', 'kitsu:'] }] : []),
    ],
    types,
    catalogs,
    behaviorHints: { configurable: true, configurationRequired: false },
  };
}
