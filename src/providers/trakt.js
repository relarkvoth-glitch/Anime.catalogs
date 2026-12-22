// Trakt: public anime rows (trending, popular), your watchlist, recently watched,
// recommendations, and history for "Because you watched".
// Needs TRAKT_CLIENT_ID and TRAKT_CLIENT_SECRET (a Trakt API app) on the server.
//
// Sign-in uses Trakt's device flow. Access tokens last 24 hours and refresh
// tokens can change on every renewal, so the tokens live in private Blob
// storage under a random connection id; the addon link only carries that id.
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { fetchJson, memo, forget, HttpError, UA, PAGE_SIZE } from '../util.js';
import { enrichItems } from '../enrich.js';

const API = 'https://api.trakt.tv';
const clientId = () => process.env.TRAKT_CLIENT_ID || '';
const clientSecret = () => process.env.TRAKT_CLIENT_SECRET || '';
export const traktAvailable = () => !!(clientId() && clientSecret());

const baseHeaders = () => ({ 'Content-Type': 'application/json', 'trakt-api-version': '2', 'trakt-api-key': clientId(), 'User-Agent': UA });

// ---- device sign-in (configure page) ------------------------------------------------

function sealKey() {
  return crypto.createHash('sha256').update(`trakt-device:${process.env.CONFIG_SECRET || 'dev'}`).digest();
}
const seal = (t) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', sealKey(), iv);
  const enc = Buffer.concat([c.update(t), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
};
const unseal = (h) => {
  const b = Buffer.from(h, 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString();
};

async function postJson(path, body) {
  const res = await fetch(`${API}${path}`, { method: 'POST', headers: baseHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

export async function traktDeviceStart() {
  if (!traktAvailable()) throw new HttpError(400, 'Trakt is not set up on this server yet');
  const { status, json } = await postJson('/oauth/device/code', { client_id: clientId() });
  if (status !== 200 || !json.device_code) throw new HttpError(status, `Trakt error ${status}`);
  return { user_code: json.user_code, verification_url: json.verification_url, expires_in: json.expires_in, interval: json.interval, handle: seal(json.device_code) };
}

// Trakt answers 400 while waiting, 429 to slow down, 410 expired, 418 denied, 409 already used.
export async function traktDevicePoll(handle) {
  const { status, json } = await postJson('/oauth/device/token', { code: unseal(handle), client_id: clientId(), client_secret: clientSecret() });
  if (status === 200 && json.access_token) {
    const conn = crypto.randomBytes(24).toString('base64url');
    await saveTokens(conn, json);
    return { state: 'ok', conn };
  }
  if (status === 400) return { state: 'pending' };
  if (status === 429) return { state: 'slow_down' };
  if (status === 410 || status === 404) return { state: 'expired' };
  if (status === 418) return { state: 'denied' };
  if (status === 409) return { state: 'expired' };
  throw new HttpError(status, `Trakt error ${status}`);
}

// ---- shared tokens ---------------------------------------------------------------------

const pathFor = (conn) => `trakt-tokens/${crypto.createHash('sha256').update(conn).digest('hex').slice(0, 32)}.json`;

async function saveTokens(conn, t) {
  const record = {
    access: t.access_token,
    refresh: t.refresh_token,
    expiresAt: ((t.created_at || Math.floor(Date.now() / 1000)) + (t.expires_in || 86400)) * 1000,
  };
  await put(pathFor(conn), JSON.stringify(record), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
  forget(`trakt:tok:${conn}`);
  memo(`trakt:tok:${conn}`, 10 * 60e3, () => record);
  return record;
}

async function readTokens(conn) {
  const res = await get(pathFor(conn), { access: 'private', useCache: false }).catch(() => null);
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  return JSON.parse(await new Response(res.stream).text());
}

async function refreshTokens(conn, record) {
  const { status, json } = await postJson('/oauth/token', {
    refresh_token: record.refresh,
    client_id: clientId(),
    client_secret: clientSecret(),
    redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
    grant_type: 'refresh_token',
  });
  if (status === 200 && json.access_token) return saveTokens(conn, json);
  // Another instance may just have renewed with the same refresh token.
  const latest = await readTokens(conn);
  if (latest && latest.refresh !== record.refresh) return latest;
  throw new HttpError(401, 'Trakt sign-in expired. Tap Connect Trakt again');
}

async function accessFor(conn) {
  const record = await memo(`trakt:tok:${conn}`, 10 * 60e3, async () => {
    const r = await readTokens(conn);
    if (!r) throw new HttpError(401, 'Trakt not connected');
    return r;
  });
  if (record.expiresAt - Date.now() > 2 * 3600e3) return record.access;
  return (await refreshTokens(conn, record)).access;
}

async function authed(cfg, path) {
  const token = await accessFor(cfg.traktConn);
  try {
    return await fetchJson(`${API}${path}`, { headers: { ...baseHeaders(), Authorization: `Bearer ${token}` }, timeout: 15000 });
  } catch (err) {
    if (err.status !== 401) throw err;
    forget(`trakt:tok:${cfg.traktConn}`);
    const fresh = await readTokens(cfg.traktConn);
    const t = fresh && fresh.access !== token ? fresh.access : (await refreshTokens(cfg.traktConn, fresh || {})).access;
    return fetchJson(`${API}${path}`, { headers: { ...baseHeaders(), Authorization: `Bearer ${t}` }, timeout: 15000 });
  }
}

const pub = (path) => fetchJson(`${API}${path}`, { headers: baseHeaders(), timeout: 15000 });

// ---- items ------------------------------------------------------------------------------

function raw(entry, kind) {
  const m = entry?.show || entry?.movie || entry;
  const isMovie = kind === 'movie' || !!entry?.movie;
  return {
    imdb: m?.ids?.imdb || undefined,
    tmdb: m?.ids?.tmdb || undefined,
    type: isMovie ? 'movie' : 'series',
    title: m?.title,
    year: m?.year,
    description: m?.overview,
    rating: m?.rating,
    genres: m?.genres,
  };
}

const ANIME = 'genres=anime&extended=full';

// key: trending | popular | trending_movies | watchlist | recent | recommended
export async function traktCatalog(key, extra, cfg, page = 0) {
  if (!traktAvailable()) return { items: [], done: true };
  const p = `page=${page + 1}&limit=${PAGE_SIZE}`;
  let entries;
  let kind = 'show';
  let done = false;
  switch (key) {
    case 'trending':
      entries = await memo(`trakt:pub:trending:${page}`, 3600e3, () => pub(`/shows/trending?${ANIME}&${p}`));
      break;
    case 'popular':
      entries = await memo(`trakt:pub:popular:${page}`, 6 * 3600e3, () => pub(`/shows/popular?${ANIME}&${p}`));
      break;
    case 'trending_movies':
      entries = await memo(`trakt:pub:tmovies:${page}`, 3600e3, () => pub(`/movies/trending?${ANIME}&${p}`));
      kind = 'movie';
      break;
    case 'watchlist': {
      if (!cfg.traktConn) return { items: [], done: true };
      const all = await memo(`trakt:wl:${cfg.traktConn}`, 5 * 60e3, () => authed(cfg, '/sync/watchlist?extended=full&sort_by=added&sort_how=desc'));
      entries = (all || []).filter((e) => e.show || e.movie).slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      done = (page + 1) * PAGE_SIZE >= (all || []).length;
      kind = 'mixed';
      break;
    }
    case 'recent': {
      if (!cfg.traktConn) return { items: [], done: true };
      const hist = await recentShows(cfg);
      entries = hist.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      done = (page + 1) * PAGE_SIZE >= hist.length;
      kind = 'mixed';
      break;
    }
    case 'recommended':
      if (!cfg.traktConn || page > 0) return { items: [], done: true };
      entries = await memo(`trakt:rec:${cfg.traktConn}`, 3600e3, () => authed(cfg, '/recommendations/shows?ignore_collected=true&ignore_watchlisted=true&limit=100&extended=full'));
      done = true;
      break;
    default:
      return { items: [], done: true };
  }
  const list = (entries || []).map((e) => raw(e, kind === 'mixed' ? undefined : kind)).filter((r) => r.imdb);
  const items = await enrichItems(list, cfg, { animeOnly: true });
  return { items, done: done || (entries || []).length < PAGE_SIZE };
}

// Recently watched shows/films, newest first, one entry each.
export function recentShows(cfg) {
  return memo(`trakt:recent:${cfg.traktConn}`, 10 * 60e3, async () => {
    const hist = await authed(cfg, '/sync/history?limit=100&extended=full');
    const seen = new Set();
    const out = [];
    for (const h of hist || []) {
      const m = h.show || h.movie;
      const k = m?.ids?.trakt;
      if (!m || seen.has(k)) continue;
      seen.add(k);
      out.push({ ...(h.show ? { show: m } : { movie: m }), watched_at: h.watched_at });
    }
    return out;
  });
}

export async function verifyTrakt(cfg) {
  if (!traktAvailable()) return { ok: false, message: 'Trakt is not set up on this server yet' };
  if (!cfg.traktConn) return { ok: true, message: 'Trending and popular anime work without an account. Connect to add your watchlist and history' };
  try {
    const s = await authed(cfg, '/users/settings');
    return { ok: true, message: `Connected as ${s?.user?.username || 'your Trakt account'}` };
  } catch (err) {
    return { ok: false, message: err.status === 401 ? 'Trakt sign-in expired. Tap Connect Trakt again' : `Trakt did not answer (${err.status || err.message})` };
  }
}
