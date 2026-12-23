// WeTrakr: public anime rows (popular, top rated, most watched: Japanese
// animation), your tracking lists (watching, planning, recently watched, on hold),
// and history for "Because you watched".
// Needs WETRAKR_CLIENT_ID and WETRAKR_CLIENT_SECRET (a WeTrakr API app) on the server.
//
// Sign-in: device flow. Access tokens last 7 days; refresh tokens last 180 days
// and rotate on every renewal, so tokens live in private Blob storage under a
// random connection id; the addon link only carries that id.
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { fetchJson, memo, forget, HttpError, UA, PAGE_SIZE } from '../util.js';
import { enrichItems } from '../enrich.js';

const API = 'https://api.wetrakr.com';
const clientId = () => process.env.WETRAKR_CLIENT_ID || '';
const clientSecret = () => process.env.WETRAKR_CLIENT_SECRET || '';
export const wetrakrAvailable = () => !!clientId();

const baseHeaders = () => ({ 'Content-Type': 'application/json', 'wetrakr-api-version': '1', 'wetrakr-api-key': clientId(), 'User-Agent': UA });

// ---- device sign-in (configure page) -------------------------------------------------

const sealKey = () => crypto.createHash('sha256').update(`wetrakr-device:${process.env.CONFIG_SECRET || 'dev'}`).digest();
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

export async function wetrakrDeviceStart() {
  if (!wetrakrAvailable()) throw new HttpError(400, 'WeTrakr is not set up on this server yet');
  const { status, json } = await postJson('/oauth/device/code', { client_id: clientId() });
  if (status !== 200 || !json.device_code) throw new HttpError(status, json.message || json.error || `WeTrakr error ${status}`);
  return { user_code: json.user_code, verification_url: json.verification_url, expires_in: json.expires_in, interval: json.interval, handle: seal(json.device_code) };
}

export async function wetrakrDevicePoll(handle) {
  const body = { code: unseal(handle), client_id: clientId() };
  if (clientSecret()) body.client_secret = clientSecret();
  const { status, json } = await postJson('/oauth/device/token', body);
  if (status === 200 && json.access_token) {
    const conn = crypto.randomBytes(24).toString('base64url');
    await saveTokens(conn, json);
    return { state: 'ok', conn };
  }
  const err = String(json.error || '');
  if (err === 'authorization_pending') return { state: 'pending' };
  if (err === 'slow_down' || status === 429) return { state: 'slow_down' };
  if (/expired/i.test(err) || status === 410) return { state: 'expired' };
  if (/denied/i.test(err) || status === 418) return { state: 'denied' };
  throw new HttpError(status, json.message || err || `WeTrakr error ${status}`);
}

// ---- shared tokens -----------------------------------------------------------------------

const pathFor = (conn) => `wetrakr-tokens/${crypto.createHash('sha256').update(conn).digest('hex').slice(0, 32)}.json`;

async function saveTokens(conn, t) {
  const record = {
    access: t.access_token,
    refresh: t.new_refresh_token || t.refresh_token,
    expiresAt: Date.now() + (Number(t.expires_in) || 7 * 86400) * 1000,
  };
  await put(pathFor(conn), JSON.stringify(record), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
  forget(`wt:tok:${conn}`);
  memo(`wt:tok:${conn}`, 10 * 60e3, () => record);
  return record;
}

async function readTokens(conn) {
  const res = await get(pathFor(conn), { access: 'private', useCache: false }).catch(() => null);
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  return JSON.parse(await new Response(res.stream).text());
}

async function refreshTokens(conn, record) {
  const { status, json } = await postJson('/oauth/token/refresh', { refresh_token: record.refresh });
  if (status === 200 && json.access_token) return saveTokens(conn, json);
  // Another instance may just have renewed (the old token keeps a short grace window).
  const latest = await readTokens(conn);
  if (latest && latest.refresh !== record.refresh) return latest;
  throw new HttpError(401, 'WeTrakr sign-in expired. Tap Connect WeTrakr again');
}

async function accessFor(conn) {
  const record = await memo(`wt:tok:${conn}`, 10 * 60e3, async () => {
    const r = await readTokens(conn);
    if (!r) throw new HttpError(401, 'WeTrakr not connected');
    return r;
  });
  if (record.expiresAt - Date.now() > 24 * 3600e3) return record.access;
  return (await refreshTokens(conn, record)).access;
}

async function authed(cfg, path) {
  const token = await accessFor(cfg.wetrakrConn);
  try {
    return await fetchJson(`${API}${path}`, { headers: { ...baseHeaders(), Authorization: `Bearer ${token}` }, timeout: 15000 });
  } catch (err) {
    if (err.status !== 401) throw err;
    forget(`wt:tok:${cfg.wetrakrConn}`);
    const fresh = await readTokens(cfg.wetrakrConn);
    const t = fresh && fresh.access !== token ? fresh.access : (await refreshTokens(cfg.wetrakrConn, fresh || {})).access;
    return fetchJson(`${API}${path}`, { headers: { ...baseHeaders(), Authorization: `Bearer ${t}` }, timeout: 15000 });
  }
}

const pub = (path) => fetchJson(`${API}${path}`, { headers: baseHeaders(), timeout: 15000 });

// ---- items -------------------------------------------------------------------------------

function raw(m) {
  const date = m.first_air_date || m.release_date || '';
  return {
    imdb: m.ids?.imdb || undefined,
    tmdb: m.ids?.tmdb || undefined,
    type: m.type === 'movie' ? 'movie' : 'series',
    title: m.title || m.name,
    year: date ? Number(String(date).slice(0, 4)) : undefined,
    description: m.overview,
    rating: m.rating,
    genres: m.genres,
  };
}

// Japanese animation, the closest WeTrakr filter to "anime".
const ANIME = 'genres_in=Animation&origin_country_in=JP';
const LISTS = { watching: ['watching', 'shows', 'added'], planning: ['planning', 'all', 'added'], recent: ['watched', 'all', 'my_last_watched'], hold: ['hold', 'shows', 'added'] };

// key: popular | toprated | mostwatched | popular_movies | watching | planning | recent | hold
export async function wetrakrCatalog(key, extra, cfg, page = 0) {
  if (!wetrakrAvailable()) return { items: [], done: true };
  const p = `page=${page + 1}&limit=${PAGE_SIZE}`;
  let entries;
  if (['popular', 'toprated', 'mostwatched', 'popular_movies'].includes(key)) {
    const route = { popular: 'popular', toprated: 'toprated', mostwatched: 'watched', popular_movies: 'popular' }[key];
    const type = key === 'popular_movies' ? 'movie' : 'show';
    // Popular shows: last two years only, otherwise decades-long kids' series fill the top.
    const since = key === 'popular' ? `&release_from=${new Date().getFullYear() - 2}-01-01` : '';
    entries = await memo(`wt:pub:${key}:${page}`, 3 * 3600e3, () => pub(`/discover/${route}?filter_type=${type}&${ANIME}${since}&${p}`));
  } else if (LISTS[key]) {
    if (!cfg.wetrakrConn) return { items: [], done: true };
    const [status, target, sort] = LISTS[key];
    entries = await memo(`wt:list:${cfg.wetrakrConn.slice(-10)}:${key}:${page}`, 5 * 60e3, () =>
      authed(cfg, `/sync/tracking/${status}/${target}?${p}&sort_by=${sort}&sort_dir=desc`),
    );
  } else {
    return { items: [], done: true };
  }
  const arr = Array.isArray(entries) ? entries : [...(entries?.shows || []), ...(entries?.movies || [])];
  const list = arr.map((e) => raw(e.show || e.movie || e)).filter((r) => r.imdb);
  const items = await enrichItems(list, cfg, { animeOnly: true });
  return { items, done: arr.length < PAGE_SIZE };
}

// For "Because you watched": recently watched titles, newest first.
export async function wetrakrRecent(cfg) {
  return memo(`wt:recent:${cfg.wetrakrConn.slice(-10)}`, 10 * 60e3, async () => {
    const arr = await authed(cfg, '/sync/tracking/watched/all?limit=100&sort_by=my_last_watched&sort_dir=desc');
    return (Array.isArray(arr) ? arr : []).map((e) => e.show || e.movie || e);
  });
}

export async function verifyWetrakr(cfg) {
  if (!wetrakrAvailable()) return { ok: false, message: 'WeTrakr is not set up on this server yet' };
  if (!cfg.wetrakrConn) return { ok: true, message: 'Popular and top rated anime work without an account. Connect to add your lists and history' };
  try {
    const s = await authed(cfg, '/account/settings');
    return { ok: true, message: `Connected as ${s?.info?.username || s?.info?.display_name || 'your WeTrakr account'}` };
  } catch (err) {
    if (err.status === 429 || /QUOTA/i.test(err.message)) return { ok: false, message: 'WeTrakr daily request limit reached; it resets at midnight UTC' };
    return { ok: false, message: err.status === 401 ? 'WeTrakr sign-in expired. Tap Connect WeTrakr again' : `WeTrakr did not answer (${err.status || err.message})` };
  }
}

// Your lists by status, for filters and "New episodes": [{ status, media }].
// At most 3 pages of 100 per status, cached 15 minutes, to stay well inside
// WeTrakr's daily allowance.
export async function wetrakrLists(cfg, statuses) {
  return memo(`wt:lists:${cfg.wetrakrConn.slice(-10)}:${statuses.join(',')}`, 15 * 60e3, async () => {
    const out = [];
    for (const status of statuses) {
      for (let page = 1; page <= 3; page++) {
        const arr = await authed(cfg, `/sync/tracking/${status}/all?page=${page}&limit=100`);
        const list = Array.isArray(arr) ? arr : [];
        for (const e of list) out.push({ status, media: e.show || e.movie || e });
        if (list.length < 100) break;
      }
    }
    return out;
  });
}

// Requests left today, from WeTrakr's quota headers (one request).
export async function wetrakrQuota(cfg) {
  if (!wetrakrAvailable() || !cfg.wetrakrConn) return null;
  const token = await accessFor(cfg.wetrakrConn);
  const res = await fetch(`${API}/account/settings`, { headers: { ...baseHeaders(), Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  const n = (h) => (res.headers.get(h) != null ? Number(res.headers.get(h)) : null);
  return { ok: res.ok, remaining: n('x-quota-remaining'), limit: n('x-quota-limit'), reset: res.headers.get('x-quota-reset') };
}
