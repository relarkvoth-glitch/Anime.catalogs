import { CATALOGS, activeCatalogs, buildManifest, decodeConfig, encodeConfig, normalizeConfig, DEFAULT_CONFIG, effectiveConfig, serverKeyFlags } from './config.js';
import { anilistCatalog, verifyAnilist } from './providers/anilist.js';
import { malCatalog, verifyMal } from './providers/mal.js';
import { simklCatalog, simklPinStart, simklPinCheck, verifySimkl } from './providers/simkl.js';
import { tvdbCatalog, verifyTvdb } from './providers/tvdb.js';

const VERIFY = { anilist: verifyAnilist, mal: verifyMal, simkl: verifySimkl, tvdb: verifyTvdb, torbox: (cfg) => verifyTorbox(cfg), wetrakr: (cfg) => verifyWetrakr(cfg), mdblist: (cfg) => verifyMdblist(cfg) };
import { resolveId } from './mapping.js';
import { mapLimit, rating10, PAGE_SIZE } from './util.js';
import { getMeta } from './providers/meta.js';
import { bywCatalog, bywStatus } from './providers/byw.js';
import { nativeFor, nativeExtra } from './providers/fallback.js';
import { tmdbCatalog } from './providers/tmdb.js';
import { torboxCatalog, torboxStreams, playbackLink, verifyTorbox } from './providers/torbox.js';
import { wetrakrCatalog, wetrakrDeviceStart, wetrakrDevicePoll, verifyWetrakr } from './providers/wetrakr.js';
import { mdblistCatalog, mdbMyLists, mdbListInfo, parseListRef, verifyMdblist } from './providers/mdblist.js';
import { backupCatalog, backupSources, saveBackup } from './backup.js';
import { deviceStart, devicePoll } from './simkl-auth.js';
import { renderConfigure } from './configure-page.js';
import { ICON_180, ICON_512 } from './icons.js';
import { profileIdOf, loadProfile, createProfile, readProfileForEdit, saveProfile } from './profiles.js';
import { isExternalId, parseExternalId, externalCatalog, findExternal, listRemoteCatalogs, validManifestUrl, addonUp } from './providers/external.js';
import { LOGO_SVG } from './logo.js';
import { mineCatalog, filterMask, filtersOn, idsOfMetaId } from './personal.js';
import { anilistCustom } from './providers/anilist.js';
import { wetrakrQuota } from './providers/wetrakr.js';
import { loadBackup } from './backup.js';
import { watchSyncOn, pull as watchPull, push as watchPush, pushStatus } from './watch-state.js';
import { localizeMetas, localizeMeta } from './translate.js';
import { saveTemplate, loadTemplate } from './profiles.js';

const PROVIDERS = {
  anilist: anilistCatalog,
  mal: malCatalog,
  simkl: simklCatalog,
  tvdb: tvdbCatalog,
  byw: (key, extra, cfg, page) => bywCatalog(Number(key), cfg, page),
  tmdb: tmdbCatalog,
  torbox: torboxCatalog,
  wetrakr: wetrakrCatalog,
  mdblist: mdblistCatalog,
  mine: mineCatalog,
  custom: (key, extra, cfg, page) => {
    const spec = (cfg.customRows || []).find((r) => r.id === key);
    return spec ? anilistCustom(spec, cfg, page) : { items: [], done: true };
  },
};
const USER_LIST_KEYS = new Set(['watching', 'planning', 'plan_to_watch', 'plantowatch']);
// Your own lists and history-based rows: never filtered, cached briefly.
const isPersonal = (def) =>
  USER_LIST_KEYS.has(def.key) || ['byw', 'torbox', 'mdblist', 'mine'].includes(def.provider) || ['watchlist', 'recent', 'hold'].includes(def.key);

function send(res, status, body, headers = {}) {
  const isString = typeof body === 'string' || Buffer.isBuffer(body);
  // Saved-settings links (/p.<id>/…) can change at any time: keep CDN copies short.
  if (res.shortCache && headers['Cache-Control']) {
    headers = { ...headers, 'Cache-Control': headers['Cache-Control'].replace(/s-maxage=\d+/, (m) => (Number(m.split('=')[1]) > 300 ? 's-maxage=300' : m)).replace(/,\s*stale-while-revalidate=\d+/, '') };
  }
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Content-Type': isString ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    ...headers,
  });
  res.end(isString ? body : JSON.stringify(body));
}

function baseUrl(req) {
  const proto = (req.headers['x-forwarded-proto'] || '').split(',')[0] || (req.socket?.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${proto}://${host}`;
}

// A config segment is either a saved-settings id (p.<id>) or the settings themselves (old long links).
async function resolveConfig(seg) {
  const pid = profileIdOf(seg);
  if (pid) return (await loadProfile(pid)).cfg;
  return decodeConfig(seg);
}

async function readBody(req, limit = 64 * 1024) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body; // Vercel pre-parses
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('Body too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

function parseExtra(str) {
  const out = {};
  if (!str) return out;
  for (const [k, v] of new URLSearchParams(str)) out[k] = v;
  if (out.skip) out.skip = Math.max(0, parseInt(out.skip, 10) || 0);
  return out;
}

const MAX_PAGES = 20; // never walk deeper than 1000 source items

function toMeta(it, id) {
  return {
    id,
    type: it.type,
    name: it.name,
    poster: it.poster,
    posterShape: 'poster',
    background: it.background,
    description: it.description,
    genres: it.genres,
    releaseInfo: it.releaseInfo || undefined,
    imdbRating: rating10(it.rating),
  };
}

// Stremio asks for the next page with skip = number of items it already has.
// Seasons often share one IMDb ID and some titles have no usable ID, so the
// output is shorter than the source. Walk source pages from the start (they
// are cached), dedupe across pages, then slice, so skip always lines up.
async function collect(def, extra, cfg) {
  const skip = extra.skip || 0;
  const want = skip + PAGE_SIZE;
  const out = [];
  const seen = new Set();
  for (let page = 0; page < MAX_PAGES && out.length < want; page++) {
    const { items, done } = await PROVIDERS[def.provider](def.key, extra, cfg, page);
    const ids = await mapLimit(items, 8, (it) => resolveId(it.ids, cfg.idMode));
    const keep = isPersonal(def) ? null : await filterMask(items, cfg);
    items.forEach((it, i) => {
      const id = ids[i];
      if (!id || seen.has(id) || (keep && !keep[i])) return;
      seen.add(id);
      out.push(toMeta(it, id));
    });
    if (done || !items.length) break;
  }
  const page = out.slice(skip, want);
  return cfg.metaLang ? localizeMetas(page, cfg.metaLang) : page;
}

// Imported catalog: live from the imported addon, else a native stand-in
// (AniList / MAL / TMDB), else the last saved copy.
async function handleExternal(res, rawCfg, type, id, extraStr) {
  const empty = () => send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=300' });
  const urls = rawCfg.extUrls || [];
  if (!urls.length) return empty();
  let remoteType = type;
  let requested = id;
  if (isExternalId(id)) {
    // Older manifests used prefixed ids ("x~type~id").
    const parsed = parseExternalId(id);
    if (!parsed) return empty();
    remoteType = parsed.type;
    requested = parsed.remoteId;
  }
  let found = null;
  try {
    found = await findExternal(urls, remoteType, requested, rawCfg.catalogs.filter(isExternalId), rawCfg.extTiles);
  } catch (err) {
    console.error(`[ext ${id}]`, err.message);
  }
  const remoteId = found ? found.remoteId : requested;
  const manifestUrl = found ? found.manifestUrl : urls[0];
  const cat = found ? found.cat : null;
  // Catalog not (or no longer) offered by any imported addon: only a native
  // stand-in can answer, and only when tiles are kept working.
  if (!found && !(rawCfg.extTiles && nativeFor(remoteId))) return empty();
  const extra = parseExtra(extraStr);
  // Row filters apply to imported rows too.
  const filtered = async (input) => {
    const metas = rawCfg.metaLang ? await localizeMetas(input, rawCfg.metaLang) : input;
    if (!filtersOn(rawCfg)) return metas;
    const keep = await filterMask(metas.map((m) => ({ ids: idsOfMetaId(m.id) || {}, genres: m.genres })), effectiveConfig(rawCfg));
    return metas.filter((_, i) => keep[i]);
  };
  const good = { 'Cache-Control': 'public, max-age=900, s-maxage=900, stale-while-revalidate=43200' };
  const short = { 'Cache-Control': 'public, max-age=300, s-maxage=300' };

  // 1. live
  if (cat) try {
    const metas = await externalCatalog(manifestUrl, remoteType, remoteId, extraStr);
    if (metas.length || extra.skip) return send(res, 200, { metas: await filtered(metas) }, good);
  } catch (err) {
    console.error(`[ext ${id}] live failed:`, err.message);
  }
  // 2. native stand-in
  const native = nativeFor(remoteId);
  if (native && PROVIDERS[native.provider]) {
    try {
      const cfg = effectiveConfig(rawCfg);
      const metas = await collect(native, nativeExtra(extra, native.provider), cfg);
      if (metas.length || extra.skip) return send(res, 200, { metas: await filtered(metas) }, short);
    } catch (err) {
      console.error(`[ext ${id}] native failed:`, err.message);
    }
  }
  // 3. saved copy (first page only)
  if (!extra.skip) {
    const saved = await backupCatalog(manifestUrl, remoteType, remoteId);
    if (saved?.length) return send(res, 200, { metas: await filtered(saved) }, short);
  }
  return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=60' });
}

const BUILT_IN_IDS = new Set(CATALOGS.map((c) => c.id));

async function handleCatalog(res, rawCfg, type, id, extraStr) {
  if (id.startsWith('mdb~')) {
    const list = (rawCfg.mdblistLists || []).find((l) => `mdb~${l.ref}` === id);
    if (!list || !rawCfg.mdblistKey || !rawCfg.catalogs.includes(id)) return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=300' });
    try {
      const metas = await collect({ provider: 'mdblist', key: `list:${list.ref}` }, parseExtra(extraStr), effectiveConfig(rawCfg));
      return send(res, 200, { metas }, { 'Cache-Control': 'public, max-age=600, s-maxage=900' });
    } catch (err) {
      console.error(`[${id}]`, err.message);
      return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=60' });
    }
  }
  if (id.startsWith('cr~')) {
    if (!rawCfg.catalogs.includes(id) || !(rawCfg.customRows || []).some((r) => r.id === id)) return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=300' });
    try {
      const metas = await collect({ provider: 'custom', key: id }, parseExtra(extraStr), effectiveConfig(rawCfg));
      return send(res, 200, { metas }, { 'Cache-Control': 'public, max-age=900, s-maxage=1800' });
    } catch (err) {
      console.error(`[${id}]`, err.message);
      return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=60' });
    }
  }
  if (!BUILT_IN_IDS.has(id)) return handleExternal(res, rawCfg, type, id, extraStr);
  const cfg = effectiveConfig(rawCfg);
  const def = activeCatalogs(cfg).find((c) => c.id === id && c.type === type);
  if (!def) return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=300' });
  const extra = parseExtra(extraStr);
  try {
    const metas = await collect(def, extra, cfg);
    const personal = isPersonal(def);
    const cache = personal
      ? 'public, max-age=120, s-maxage=300'
      : 'public, max-age=900, s-maxage=1800, stale-while-revalidate=43200';
    return send(res, 200, { metas, cacheMaxAge: personal ? 300 : 1800 }, { 'Cache-Control': cache });
  } catch (err) {
    console.error(`[${id}]`, err.message);
    return send(res, 200, { metas: [] }, { 'Cache-Control': 'public, max-age=60' });
  }
}

export async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (path === '/') return send(res, 302, '', { Location: '/configure' });
    if (path === '/health') return send(res, 200, { ok: true });
    if (path === '/app-icon-180.png' || path === '/app-icon-512.png') {
      return send(res, 200, path.includes('180') ? ICON_180 : ICON_512, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=604800' });
    }
    // Web app manifest for "Add to Home Screen": opens your own settings page full screen.
    const appManifest = path.match(/^(?:\/(p\.[A-Za-z0-9_-]{12}))?\/app\.webmanifest$/);
    if (appManifest) {
      const start = appManifest[1] ? `/${appManifest[1]}/configure` : '/configure';
      return send(res, 200, {
        name: 'Anime Catalogs', short_name: 'Anime Catalogs', start_url: start, scope: '/', display: 'standalone',
        background_color: '#0b0a10', theme_color: '#0b0a10',
        icons: [{ src: '/app-icon-180.png', sizes: '180x180', type: 'image/png' }, { src: '/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
      }, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' });
    }
    if (path === '/logo.svg') return send(res, 200, LOGO_SVG, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });

    // Configure page helpers
    // Saved settings (short permanent link)
    if (path.startsWith('/api/profile/') && req.method === 'POST') {
      const body = await readBody(req);
      try {
        if (path === '/api/profile/create') return send(res, 200, await createProfile(body.config || {}), { 'Cache-Control': 'no-store' });
        if (path === '/api/profile/import') {
          // Old long link pasted into the page: its settings travel in the body, so length is no problem.
          const seg = String(body.link || '').trim().replace(/^stremio:\/\//, 'https://').split('?')[0].replace(/\/(manifest\.json|configure)$/, '').split('/').pop();
          let old;
          try { old = decodeConfig(seg); } catch { return send(res, 400, { error: 'This is not an Anime Catalogs link' }); }
          return send(res, 200, await createProfile(old), { 'Cache-Control': 'no-store' });
        }
        if (path === '/api/profile/load') return send(res, 200, { config: await readProfileForEdit(String(body.id || ''), body.code) }, { 'Cache-Control': 'no-store' });
        if (path === '/api/profile/save') return send(res, 200, await saveProfile(String(body.id || ''), body.code, body.config || {}), { 'Cache-Control': 'no-store' });
      } catch (err) {
        if (!err.status) console.error('[profile]', err);
        return send(res, err.status || 500, { error: err.status ? err.message : 'Could not save right now. Try again in a minute.' }, { 'Cache-Control': 'no-store' });
      }
      return send(res, 404, { error: 'Not found' });
    }
    // Row preview on the configure page (uses the unsaved settings sent along).
    if (path === '/api/preview' && req.method === 'POST') {
      const body = await readBody(req);
      const cfg = normalizeConfig(body.config || {});
      const id = String(body.id || '');
      if (!cfg.catalogs.includes(id)) cfg.catalogs = [...cfg.catalogs, id];
      const def = CATALOGS.find((c) => c.id === id);
      const type = def ? def.type : String(body.type || 'series');
      const out = await new Promise((resolve) => {
        const fake = { writeHead() {}, end(b) { try { resolve(JSON.parse(b)); } catch { resolve({ metas: [] }); } } };
        handleCatalog(fake, cfg, type, id, '').catch(() => resolve({ metas: [] }));
      });
      const metas = (out.metas || []).slice(0, 12).map((m) => ({ name: m.name, poster: m.poster, releaseInfo: m.releaseInfo }));
      return send(res, 200, { metas }, { 'Cache-Control': 'no-store' });
    }
    // Status card on Home.
    if (path === '/api/status' && req.method === 'POST') {
      const cfg = effectiveConfig(normalizeConfig((await readBody(req)).config || {}));
      const imports = await Promise.all((cfg.extUrls || []).map(async (u) => {
        const [st, backup] = await Promise.all([addonUp(u), loadBackup(u).catch(() => null)]);
        return { ...st, backupAt: backup?.savedAt || null };
      }));
      const wetrakr = cfg.wetrakrConn ? await wetrakrQuota(cfg).catch(() => null) : null;
      return send(res, 200, { imports, wetrakr }, { 'Cache-Control': 'no-store' });
    }
    // Share a template of your settings (no keys, no accounts).
    if (path === '/api/template/create' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        const { tid } = await saveTemplate(String(body.id || ''), body.code, { imports: body.imports === true, usernames: body.usernames === true });
        return send(res, 200, { link: `${baseUrl(req)}/configure?t=${tid}` }, { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, err.status || 500, { error: err.status ? err.message : 'Could not make the link right now' }, { 'Cache-Control': 'no-store' });
      }
    }
    if (path === '/api/encode' && req.method === 'POST') {
      const cfg = normalizeConfig(await readBody(req));
      return send(res, 200, { config: encodeConfig(cfg) }, { 'Cache-Control': 'no-store' });
    }
    if (path === '/api/remote-catalogs') {
      const target = validManifestUrl(url.searchParams.get('url') || '');
      if (!target) return send(res, 400, { error: 'Paste an https link that ends in /manifest.json' });
      try {
        return send(res, 200, await listRemoteCatalogs(target), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.status ? `That addon answered with error ${err.status}. Check the link.` : 'Could not read that addon. Check the link, or try again if the addon is down.' });
      }
    }
    if (path === '/api/cron/backup') {
      const secret = process.env.CRON_SECRET;
      if (!secret || req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: 'Unauthorized' });
      const results = {};
      for (const src of backupSources()) {
        try {
          results[new URL(src).host] = await saveBackup(src);
        } catch (err) {
          results[new URL(src).host] = { error: err.message };
        }
      }
      return send(res, 200, { ok: true, results }, { 'Cache-Control': 'no-store' });
    }
    if (path === '/api/verify' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.service === 'byw') {
        const cfgB = effectiveConfig(normalizeConfig(body));
        const linked = !!(cfgB.anilistUser || cfgB.anilistToken || cfgB.malUser || cfgB.simklToken || cfgB.simklRefresh || cfgB.wetrakrConn);
        const titles = linked ? await bywStatus(cfgB).catch(() => []) : [];
        const result = titles.length
          ? { ok: true, message: 'Because you watched rows: ' + titles.join(' · ') }
          : linked
            ? { ok: false, message: 'Because you watched rows: no watched titles found on the linked account yet' }
            : { ok: true, message: 'Because you watched rows: connect an account under Accounts to turn them on' };
        return send(res, 200, result, { 'Cache-Control': 'no-store' });
      }
      const fn = VERIFY[body.service];
      if (!fn) return send(res, 400, { ok: false, message: 'Unknown service' });
      const result = await fn(effectiveConfig(normalizeConfig(body)));
      return send(res, 200, result, { 'Cache-Control': 'no-store' });
    }
    // WeTrakr sign-in (device flow)
    if (path === '/api/wetrakr/device' && req.method === 'POST') {
      try {
        return send(res, 200, await wetrakrDeviceStart(), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.message });
      }
    }
    if (path === '/api/wetrakr/device/poll' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        return send(res, 200, await wetrakrDevicePoll(String(body.handle || '')), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.message });
      }
    }
    // MDBList: your lists, or one public list from its link
    if (path === '/api/mdblist/lists' && req.method === 'POST') {
      const body = await readBody(req);
      const cfgM = { mdblistKey: String(body.mdblistKey || '').trim() };
      if (!cfgM.mdblistKey) return send(res, 400, { error: 'Add your MDBList API key first' });
      try {
        if (body.url) {
          const ref = parseListRef(body.url);
          if (!ref) return send(res, 400, { error: 'Paste a link like mdblist.com/lists/user/list-name' });
          return send(res, 200, { lists: [await mdbListInfo(cfgM, ref)] }, { 'Cache-Control': 'no-store' });
        }
        return send(res, 200, { lists: await mdbMyLists(cfgM) }, { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.status === 404 ? 'List not found' : err.message });
      }
    }
    // Simkl sign-in, newer apps (device flow)
    if (path === '/api/simkl/device' && req.method === 'POST') {
      const body = await readBody(req);
      const clientId = body.client_id || process.env.SIMKL_CLIENT_ID;
      if (!clientId) return send(res, 400, { error: 'Add the Simkl app ID first' });
      try {
        return send(res, 200, await deviceStart(clientId), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.message });
      }
    }
    if (path === '/api/simkl/device/poll' && req.method === 'POST') {
      const body = await readBody(req);
      const clientId = body.client_id || process.env.SIMKL_CLIENT_ID;
      try {
        return send(res, 200, await devicePoll(clientId, String(body.handle || '')), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.message });
      }
    }
    if (path === '/api/simkl/pin') {
      const clientId = url.searchParams.get('client_id') || process.env.SIMKL_CLIENT_ID;
      if (!clientId) return send(res, 400, { error: 'Add the Simkl app ID first' });
      try {
        return send(res, 200, await simklPinStart(clientId), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.status === 412 ? 'Simkl rejected this Client ID' : err.message });
      }
    }
    const pin = path.match(/^\/api\/simkl\/pin\/([A-Za-z0-9]+)$/);
    if (pin) {
      const clientId = url.searchParams.get('client_id') || process.env.SIMKL_CLIENT_ID;
      if (!clientId) return send(res, 400, { error: 'Add the Simkl app ID first' });
      try {
        return send(res, 200, await simklPinCheck(clientId, pin[1]), { 'Cache-Control': 'no-store' });
      } catch (err) {
        return send(res, 502, { error: err.message });
      }
    }

    // Addon routes, with or without a config segment in front.
    // TorBox: streams for files already in the library, and the play redirect.
    const streamRoute = path.match(/^\/([^/]+)\/stream\/([^/]+)\/([^/]+?)\.json$/);
    if (streamRoute) {
      const [, seg, sType, sId] = streamRoute;
      let sCfg;
      try {
        sCfg = await resolveConfig(seg);
      } catch {
        return send(res, 200, { streams: [] });
      }
      try {
        const streams = await torboxStreams(decodeURIComponent(sType), decodeURIComponent(sId), sCfg, `${baseUrl(req)}/${seg}`);
        return send(res, 200, { streams }, { 'Cache-Control': 'private, max-age=60' });
      } catch (err) {
        console.error('[torbox streams]', err.message);
        return send(res, 200, { streams: [] }, { 'Cache-Control': 'no-store' });
      }
    }
    const playRoute = path.match(/^\/([^/]+)\/torbox\/play\/(torrent|usenet|webdl)\/(\d+)\/(\d+)$/);
    if (playRoute) {
      const [, seg, kind, itemId, fileId] = playRoute;
      try {
        const pCfg = await resolveConfig(seg);
        if (!pCfg.torboxKey) return send(res, 404, { error: 'TorBox not connected' });
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined;
        const link = await playbackLink(pCfg, kind, itemId, fileId, ip);
        return send(res, 302, '', { Location: link, 'Cache-Control': 'no-store' });
      } catch (err) {
        console.error('[torbox play]', err.message);
        return send(res, 502, { error: 'TorBox could not provide this file right now' });
      }
    }

    // AIOStreams watch history sync (Simkl).
    const watchRoute = path.match(/^\/([^/]+)\/watch_state\/(?:(pull)|push\/([^/]+)\/([^/]+?))\.json$/);
    if (watchRoute) {
      const [, seg, isPull, wType] = watchRoute;
      const none = { 'Cache-Control': 'no-store' };
      let wCfg;
      try {
        wCfg = effectiveConfig(await resolveConfig(seg));
      } catch (err) {
        return send(res, err.status === 404 ? 404 : profileIdOf(seg) ? 503 : 400, { error: 'Settings could not be loaded' }, none);
      }
      if (!watchSyncOn(wCfg)) return send(res, 404, { error: 'The AIOStreams sync is off in this addon' }, none);
      if (isPull) {
        try {
          return send(res, 200, await watchPull(wCfg, url.searchParams.get('since') || ''), none);
        } catch (err) {
          console.error('[watch-state pull]', err.message);
          return send(res, err.status === 401 ? 401 : 503, { error: 'Simkl could not be read right now' }, none);
        }
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, none);
      let ev;
      try {
        ev = await readBody(req, 512 * 1024);
      } catch {
        return send(res, 400, { error: 'Unreadable event' }, none);
      }
      try {
        await watchPush(wCfg, decodeURIComponent(wType), ev || {});
        return send(res, 200, { ok: true }, none);
      } catch (err) {
        const status = pushStatus(err);
        console.error(`[watch-state ${ev?.event}]`, err.message);
        return send(res, status, { error: 'Simkl did not accept this event' }, { ...none, ...(status === 429 || status === 503 ? { 'Retry-After': '30' } : {}) });
      }
    }

    const metaRoute = path.match(/^(?:\/([^/]+))?\/meta\/([^/]+)\/([^/]+?)\.json$/);
    if (metaRoute) {
      const [, seg, mType, mId] = metaRoute;
      let mCfg;
      try {
        mCfg = await resolveConfig(seg);
      } catch {
        return send(res, 400, { error: 'Invalid config in URL' });
      }
      const meta = await localizeMeta(await getMeta(decodeURIComponent(mType), decodeURIComponent(mId), mCfg), mCfg.metaLang);
      return send(res, 200, { meta }, { 'Cache-Control': meta ? 'public, max-age=21600, s-maxage=21600' : 'public, max-age=300' });
    }

    const m = path.match(/^(?:\/([^/]+))?\/(configure|manifest\.json|catalog\/([^/]+)\/([^/]+?)(?:\/([^/]+?))?\.json)$/);
    if (!m) return send(res, 404, { error: 'Not found' });
    const [, cfgSeg, route, type, id, extra] = m;

    const pid = profileIdOf(cfgSeg);
    if (pid) res.shortCache = true;
    if (route === 'configure') {
      // Saved settings are loaded by the page itself once the edit code is known.
      let cfg = DEFAULT_CONFIG;
      let template = false;
      if (cfgSeg && !pid) {
        try { cfg = decodeConfig(cfgSeg); } catch { cfg = normalizeConfig({}); }
      }
      if (!cfgSeg && url.searchParams.get('t')) {
        const t = await loadTemplate(url.searchParams.get('t')).catch(() => null);
        if (t) { cfg = t; template = true; }
      }
      const html = renderConfigure({ catalogs: CATALOGS, cfg, encrypted: !!process.env.CONFIG_SECRET, server: serverKeyFlags(), profile: pid ? { id: pid } : null, template });
      return send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    }

    let cfg, version = 0;
    try {
      if (pid) ({ cfg, version } = await loadProfile(pid));
      else cfg = decodeConfig(cfgSeg);
    } catch (err) {
      if (err.status === 404) return send(res, 404, { error: err.message });
      if (pid) return send(res, 503, { error: 'Settings could not be loaded right now' }, { 'Cache-Control': 'no-store' });
      return send(res, 400, { error: 'Invalid config in URL. Open /configure and reinstall.' });
    }
    if (route === 'manifest.json') {
      const manifest = await buildManifest(effectiveConfig(cfg), baseUrl(req));
      // Each save bumps the version, so apps that compare versions pick up new rows.
      if (pid) manifest.version = `1.1.${version}`;
      return send(res, 200, manifest, { 'Cache-Control': pid ? 'public, max-age=60, s-maxage=60' : 'public, max-age=3600' });
    }
    return handleCatalog(res, cfg, decodeURIComponent(type), decodeURIComponent(id), extra);
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: 'Internal error' });
  }
}
