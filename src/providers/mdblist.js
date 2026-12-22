// MDBList: your lists, your watchlist, and any public list added by its link.
// Needs your MDBList API key (mdblist.com/preferences → API key).
import { fetchJson, memo, PAGE_SIZE } from '../util.js';
import { enrichItems } from '../enrich.js';

const API = 'https://api.mdblist.com';

function call(path, cfg, params = {}, ttl = 15 * 60e3) {
  const qs = new URLSearchParams({ ...params, apikey: cfg.mdblistKey });
  const url = `${API}${path}?${qs}`;
  return memo(`mdb:${cfg.mdblistKey.slice(-6)}:${path}?${new URLSearchParams(params)}`, ttl, () => fetchJson(url, { timeout: 15000 }));
}

// "https://mdblist.com/lists/someuser/some-list" -> "someuser/some-list"
export function parseListRef(input) {
  const s = String(input || '').trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/mdblist\.com\/lists\/([^/?#]+)\/([^/?#]+)/i) || s.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

const itemsPath = (ref) => `/lists/${ref}/items`;
const infoPath = (ref) => `/lists/${ref}`;

// For the configure page: your own lists, or the details of a pasted list.
export async function mdbMyLists(cfg) {
  const lists = await call('/lists/user', cfg, {}, 5 * 60e3);
  return (Array.isArray(lists) ? lists : []).map((l) => ({ ref: String(l.id), name: l.name, media: l.mediatype || 'mixed', items: l.items }));
}

export async function mdbListInfo(cfg, ref) {
  const res = await call(infoPath(ref), cfg, {}, 60 * 60e3);
  const l = Array.isArray(res) ? res[0] : res;
  if (!l?.name) throw new Error('List not found');
  return { ref, name: l.name, media: l.mediatype || 'mixed', items: l.items };
}

function toRaw(x, fallbackType) {
  const mt = x.mediatype || fallbackType;
  return {
    imdb: x.imdb_id || undefined,
    tmdb: x.tmdb_id || undefined,
    type: mt === 'movie' ? 'movie' : 'series',
    title: x.title,
    year: x.release_year,
    genres: x.genres,
  };
}

async function pageOf(path, cfg, page) {
  const res = await call(path, cfg, { limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
  const all = [...(res?.shows || []).map((x) => [x, 'show']), ...(res?.movies || []).map((x) => [x, 'movie'])];
  if (all.some(([x]) => x.rank)) all.sort((a, b) => (a[0].rank || 0) - (b[0].rank || 0));
  let raw = all.map(([x, t]) => toRaw(x, t)).filter((r) => r.imdb);
  let more = all.length >= PAGE_SIZE;
  if (all.length > PAGE_SIZE) {
    // The endpoint ignored the page size and sent the whole list: page it here.
    more = (page + 1) * PAGE_SIZE < raw.length;
    raw = raw.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  }
  return { raw, more };
}

// key: "watchlist" or "list:<ref>"
export async function mdblistCatalog(key, extra, cfg, page = 0) {
  if (!cfg.mdblistKey) return { items: [], done: true };
  const path = key === 'watchlist' ? '/watchlist/items' : itemsPath(key.slice(5));
  const { raw, more } = await pageOf(path, cfg, page);
  const items = await enrichItems(raw, cfg, { animeOnly: cfg.mdblistAnimeOnly !== false });
  return { items, done: !more };
}

export async function verifyMdblist(cfg) {
  if (!cfg.mdblistKey) return { ok: true, message: 'Optional. Add your API key to use your MDBList lists' };
  try {
    const u = await fetchJson(`${API}/user?apikey=${encodeURIComponent(cfg.mdblistKey)}`);
    const lists = await mdbMyLists(cfg).catch(() => []);
    return { ok: true, message: `Connected as ${u?.username || u?.user_name || 'your account'}: ${lists.length} lists${u?.api_requests ? `, ${u.api_requests_count ?? 0}/${u.api_requests} requests used today` : ''}` };
  } catch (err) {
    return { ok: false, message: err.status === 401 || err.status === 403 || /invalid api key/i.test(err.message) ? 'MDBList rejected this API key' : `MDBList did not answer (${err.status || err.message})` };
  }
}
