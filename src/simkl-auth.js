// Simkl sign-in for new (AUTH V2) apps: device flow, plus automatic renewal.
// Access tokens last 7 days; the refresh token (180 days, extended on every
// refresh, never rotated) is what the addon link stores. The current access
// token lives in private Vercel Blob storage so every server instance uses the
// same one: refreshing replaces the previous token, so instances must not
// refresh independently.
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { fetchJson, memo, forget, HttpError, UA } from './util.js';

const API = 'https://api.simkl.com';
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA };

// ---- small encrypted handle so the device code never reaches the page in clear
function key() {
  return crypto.createHash('sha256').update(`simkl-device:${process.env.CONFIG_SECRET || 'dev'}`).digest();
}
function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
function unseal(handle) {
  const buf = Buffer.from(handle, 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString();
}

async function postForm(path, params) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: FORM,
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

// ---- device flow (used by the configure page) ---------------------------------

// Returns { v2: true, user_code, verification_uri, verification_uri_complete, expires_in, interval, handle }
// or { v2: false } when the client ID is an older (AUTH V1) app.
export async function deviceStart(clientId) {
  const { status, json } = await postForm('/oauth2/device', { client_id: clientId, scope: 'media:read media:write' });
  if (status === 401 && /not enabled for OAuth 2\.0|invalid_client/i.test(JSON.stringify(json))) return { v2: false };
  if (status !== 200 || !json.device_code) throw new HttpError(status, json.error_description || json.error || `Simkl error ${status}`);
  return {
    v2: true,
    user_code: json.user_code,
    verification_uri: json.verification_uri,
    verification_uri_complete: json.verification_uri_complete,
    expires_in: json.expires_in,
    interval: json.interval,
    handle: seal(json.device_code),
  };
}

// Returns { state: 'pending' | 'slow_down' | 'expired' | 'ok', refresh_token? }
export async function devicePoll(clientId, handle) {
  const deviceCode = unseal(handle);
  const { status, json } = await postForm('/oauth2/token', {
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    client_id: clientId,
    device_code: deviceCode,
  });
  if (status === 200 && json.access_token) {
    await storeAccess(json.refresh_token, json.access_token, json.expires_in, json.scope);
    return { state: 'ok', refresh_token: json.refresh_token };
  }
  if (json.error === 'authorization_pending') return { state: 'pending' };
  if (json.error === 'slow_down') return { state: 'slow_down' };
  if (json.error === 'expired_token') return { state: 'expired' };
  throw new HttpError(status, json.error_description || json.error || `Simkl error ${status}`);
}

// ---- shared access token -------------------------------------------------------

const pathFor = (refresh) => `simkl-tokens/${crypto.createHash('sha256').update(refresh).digest('hex').slice(0, 32)}.json`;
const hasStore = () => !!process.env.BLOB_READ_WRITE_TOKEN;

async function storeAccess(refresh, access, expiresIn, scope) {
  const record = { access, expiresAt: Date.now() + (Number(expiresIn) || 7 * 86400) * 1000, scope };
  forget(`simkl:at:${refresh}`);
  memo(`simkl:at:${refresh}`, 30 * 60e3, () => record);
  if (hasStore()) {
    await put(pathFor(refresh), JSON.stringify(record), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  }
  return record;
}

async function readStored(refresh) {
  if (!hasStore()) return null;
  try {
    const res = await get(pathFor(refresh), { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    return JSON.parse(await new Response(res.stream).text());
  } catch {
    return null;
  }
}

async function refreshAccess(clientId, refresh) {
  const { status, json } = await postForm('/oauth2/token', { grant_type: 'refresh_token', client_id: clientId, refresh_token: refresh });
  if (status !== 200 || !json.access_token) throw new HttpError(status === 400 ? 401 : status, 'Simkl sign-in expired. Tap Reconnect');
  // Refreshing never changes what a sign-in may do, so keep the known scope if it is not repeated.
  const scope = json.scope ?? (await readStored(refresh))?.scope;
  return storeAccess(refresh, json.access_token, json.expires_in, scope);
}

// Current access token for a refresh token; renews it a day before it expires.
async function recordFor(clientId, refresh) {
  const mkey = `simkl:at:${refresh}`;
  return memo(mkey, 30 * 60e3, async () => {
    const stored = await readStored(refresh);
    if (stored && stored.expiresAt - Date.now() > 24 * 3600e3) return stored;
    return refreshAccess(clientId, refresh);
  });
}
const accessFor = async (clientId, refresh) => (await recordFor(clientId, refresh)).access;

// Whether this sign-in may change the account. Sign-ins made before the AIOStreams sync
// existed are read-only, and Simkl only widens them by signing in again.
export async function simklCanWrite(cfg) {
  if (!cfg.simklRefresh) return !!cfg.simklToken;
  const known = (await recordFor(cfg.simklClientId, cfg.simklRefresh)).scope;
  const scope = known ?? (await refreshAccess(cfg.simklClientId, cfg.simklRefresh)).scope;
  return String(scope || '').includes('media:write');
}

// Authorized JSON request to the Simkl API for this addon config.
export async function simklFetch(cfg, url, opts = {}) {
  if (cfg.simklRefresh) {
    let token = await accessFor(cfg.simklClientId, cfg.simklRefresh);
    try {
      return await fetchJson(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } });
    } catch (err) {
      if (err.status !== 401) throw err;
      // Another instance may have refreshed: re-read the shared token first.
      const stored = await readStored(cfg.simklRefresh);
      const next = stored && stored.access !== token && stored.expiresAt > Date.now() ? stored : await refreshAccess(cfg.simklClientId, cfg.simklRefresh);
      forget(`simkl:at:${cfg.simklRefresh}`);
      memo(`simkl:at:${cfg.simklRefresh}`, 30 * 60e3, () => next);
      token = next.access;
      return fetchJson(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } });
    }
  }
  if (cfg.simklToken) {
    return fetchJson(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${cfg.simklToken}` } });
  }
  throw new HttpError(401, 'Simkl not connected');
}

export const simklConnected = (cfg) => !!(cfg.simklClientId && (cfg.simklRefresh || cfg.simklToken));
export const simklIdentity = (cfg) => (cfg.simklRefresh || cfg.simklToken || '').slice(-10);
