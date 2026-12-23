// Play what is already in your TorBox library (torrents, usenet, web downloads).
// Nothing is searched for or added: the addon only reads your own list, finds
// the file for the episode you open, and asks TorBox for a playback link.
import { fetchJson, memo, mapLimit, HttpError } from '../util.js';
import { loadMapping } from '../mapping.js';
import { getMeta } from './meta.js';

const API = 'https://api.torbox.app/v1/api';
const VIDEO = /\.(mkv|mp4|m4v|avi|webm|mov|ts|m2ts|wmv)$/i;
const AL = 'https://graphql.anilist.co';

const auth = (cfg) => ({ Authorization: `Bearer ${cfg.torboxKey}` });

// ---- library ---------------------------------------------------------------------

export function library(cfg) {
  return memo(`torbox:lib:${cfg.torboxKey.slice(-12)}`, 3 * 60e3, async () => {
    const json = await fetchJson(`${API}/downloads/mylist?files=true&limit=1000`, { headers: auth(cfg), timeout: 15000 });
    const items = Array.isArray(json?.data) ? json.data : [];
    return items
      .filter((d) => d.download_present !== false && (d.download_finished || d.cached || d.progress === 1))
      .map((d) => ({
        type: d.download_type || 'torrent',
        id: d.id,
        name: d.name || '',
        created: d.created_at || '',
        files: (d.files || [])
          .filter((f) => VIDEO.test(f.short_name || f.name || '') || /^video\//.test(f.mimetype || ''))
          .filter((f) => !/sample|trailer|\bncop\b|\bnced\b|creditless/i.test(f.short_name || f.name || ''))
          .map((f) => ({ id: f.id, name: f.short_name || (f.name || '').split('/').pop(), path: f.name || '', size: f.size || 0 })),
      }))
      .filter((d) => d.files.length);
  });
}

export async function verifyTorbox(cfg) {
  if (!cfg.torboxKey) return { ok: true, message: 'Optional. Add your API key to play what is already in your TorBox' };
  try {
    const me = await fetchJson(`${API}/user/me`, { headers: auth(cfg) });
    const lib = await library(cfg);
    const files = lib.reduce((n, d) => n + d.files.length, 0);
    return { ok: true, message: `Connected${me?.data?.email ? ' as ' + me.data.email : ''}: ${lib.length} downloads, ${files} video files` };
  } catch (err) {
    return { ok: false, message: err.status === 401 || err.status === 403 ? 'TorBox rejected this API key' : `TorBox did not answer (${err.status || err.message})` };
  }
}

// ---- file name parsing -----------------------------------------------------------

export function normalise(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|a|an|season|part|cour)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Season / episode from a file name (or folder path). Returns { season, episode } where
// season is null for absolute numbering ("Title - 1100").
export function parseEpisode(name) {
  const n = name.replace(/\.(mkv|mp4|m4v|avi|webm|mov|ts|m2ts|wmv)$/i, '');
  let m = n.match(/\bS(\d{1,2})[ ._-]?E(\d{1,4})(?:v\d)?\b/i);
  if (m) return { season: +m[1], episode: +m[2] };
  m = n.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  if (m) return { season: +m[1], episode: +m[2] };
  m = n.match(/\bS(?:eason)?[ ._-]?(\d{1,2})\b.*?\b(?:E|EP|Episode)[ ._-]?(\d{1,4})\b/i);
  if (m) return { season: +m[1], episode: +m[2] };
  m = n.match(/\b(?:E|EP|Episode)[ ._-]?(\d{1,4})(?:v\d)?\b/i);
  if (m) return { season: null, episode: +m[1] };
  // "Title - 05", "Title - 1100v2", "Title 05 [1080p]"
  m = n.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').match(/(?:^|[ ._-])-?[ ._]?(\d{1,4})(?:v\d)?(?=[ ._]*$|[ ._]+(?:END|FINAL)\b)/i)
    || n.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').match(/ - (\d{1,4})(?:v\d)?\b/);
  if (m && !/^(19|20)\d\d$/.test(m[1]) && !/^(480|576|720|1080|2160)$/.test(m[1])) return { season: null, episode: +m[1] };
  return null;
}

function seasonFromPath(path) {
  const m = path.match(/\b(?:S|Season)[ ._-]?(\d{1,2})\b(?![ ._-]?E\d)/i) || path.match(/\b(\d{1,2})(?:st|nd|rd|th)[ ._-]Season\b/i);
  return m ? +m[1] : null;
}

export function cleanTitle(name) {
  let t = name.replace(/\.(mkv|mp4|m4v|avi|webm)$/i, '');
  t = t.replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ' ').replace(/[._]/g, ' ');
  t = t.split(/\b(?:S\d{1,2}(?:E\d+)?|Season \d+|E\d{1,4}|EP?\s?\d{1,4}|\d{3,4}p|BluRay|WEB[- ]?DL|WEBRip|HEVC|x26[45]|Complete|Batch|Dual[- ]Audio)\b| - \d{1,4}(?:v\d)?\b/i)[0];
  return t.replace(/\s+/g, ' ').trim().replace(/[ -]+$/, '').replace(/ (?:19|20)\d\d$/, '').replace(/ \d{1,4}$/, '').trim();
}

const quality = (name) => (name.match(/\b(2160p|4k|1080p|720p|576p|480p)\b/i)?.[1] || '').toLowerCase().replace('4k', '2160p');
const human = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${Math.round(b / 1e6)} MB`);

// ---- titles for a requested id -------------------------------------------------------

async function anilistTitles(ids, cfg) {
  if (!ids.length) return [];
  return memo(`torbox:altitles:${ids.join(',')}`, 24 * 3600e3, async () => {
    const res = await fetchJson(AL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cfg.anilistToken ? { Authorization: `Bearer ${cfg.anilistToken}` } : {}) },
      body: JSON.stringify({
        query: 'query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { title { romaji english native } synonyms } } }',
        variables: { ids },
      }),
    });
    return (res?.data?.Page?.media || []).flatMap((m) => [m.title.english, m.title.romaji, ...(m.synonyms || [])]).filter(Boolean);
  });
}

async function titlesFor(type, baseId, cfg) {
  const titles = new Set();
  const meta = await getMeta(type, baseId, cfg).catch(() => null);
  if (meta?.name) titles.add(meta.name);
  for (const a of meta?.aliases || []) titles.add(a);
  let anilistIds = [];
  try {
    const map = await loadMapping();
    if (baseId.startsWith('tt')) anilistIds = map.byImdb?.get(baseId) || [];
    else if (baseId.startsWith('kitsu:')) {
      const e = map.byKitsu?.get(Number(baseId.slice(6)));
      if (e?.anilist) anilistIds = [e.anilist];
    }
  } catch {
    // titles from the details page only
  }
  for (const t of await anilistTitles(anilistIds.slice(0, 20), cfg).catch(() => [])) titles.add(t);
  return { meta, titles: [...titles].map(normalise).filter((t) => t.length >= 3) };
}

function matchesTitle(text, titles) {
  const n = ` ${normalise(text)} `;
  return titles.some((t) => n.includes(` ${t} `));
}

// Absolute episode number for (season, episode) from the details page's episode list.
function absoluteNumber(meta, season, episode) {
  const eps = (meta?.videos || []).filter((v) => v.season > 0).sort((a, b) => a.season - b.season || a.episode - b.episode);
  const i = eps.findIndex((v) => v.season === season && v.episode === episode);
  return i >= 0 ? i + 1 : null;
}

// ---- streams ---------------------------------------------------------------------

// Languages from release names: French dub (VF), French subs (VOSTFR), MULTI,
// English subs (ENG or a known English fansub group), English dub.
const EN_SUB_GROUPS = /\[(SubsPlease|Erai-raws|HorribleSubs|EMBER|Judas|ASW|Yameii|Anime Time|Cleo|SSA|DKB|Tsundere-Raws|ToonsHub|VARYG|Kawaiika-Raws)\]/i;
export function langTags(text) {
  const t = String(text || '').replace(/[._]/g, ' ');
  const frSub = /\b(VOSTFR|SUBFRENCH|SUB ?FR|FR ?SUBS?|ST ?FR)\b/i.test(t);
  const multi = /\bMULTI\b/i.test(t);
  const frDub = /\b(VFF|VFQ|VFI|VF2?|TRUEFRENCH|FRENCH)\b/i.test(t);
  const enDub = /\b(ENG ?DUB|DUBBED|DUB)\b/i.test(t) || /\bDUAL ?AUDIO\b/i.test(t);
  const enSub = /\b(ENG|ENGLISH|EN ?SUBS?|SUBBED|MULTI ?SUBS?)\b/i.test(t) || EN_SUB_GROUPS.test(String(text || ''));
  return { frSub, frDub, multi, enDub, enSub };
}
function langLabel(g) {
  const out = [];
  if (g.multi) out.push('MULTI');
  if (g.frDub && !g.multi) out.push('🇫🇷 VF');
  if (g.frSub) out.push('🇫🇷 VOSTFR');
  if (g.enDub && !g.multi) out.push('🇬🇧 DUB');
  if (g.enSub && !g.frSub && !g.frDub) out.push('🇬🇧 SUB');
  return out.join(' · ');
}
// How well a file fits your preferences (higher is better) and whether it fits at all.
export function langFit(g, cfg) {
  let score = 0;
  let ok = true;
  if (cfg.tbAudio === 'fr') { if (g.frDub || g.multi) score += 4; else ok = false; }
  if (cfg.tbAudio === 'en') { if (g.enDub || g.multi) score += 4; else ok = false; }
  if (cfg.tbAudio === 'ja') { if ((g.frDub || g.enDub) && !g.multi) { score -= 3; ok = false; } else score += 1; }
  if (cfg.tbSubs === 'fr') { if (g.frSub) score += 3; else if (g.multi) score += 1; else ok = ok && cfg.tbAudio === 'fr'; }
  if (cfg.tbSubs === 'en') { if (g.enSub) score += 3; else if (g.multi) score += 1; else ok = false; }
  return { score, ok };
}

export async function torboxStreams(type, id, cfg, playBase) {
  if (!cfg.torboxKey) return [];
  const parts = id.split(':');
  let baseId;
  let season = null;
  let episode = null;
  if (id.startsWith('kitsu:')) {
    baseId = `kitsu:${parts[1]}`;
    episode = parts[2] ? +parts[2] : null;
  } else {
    baseId = parts[0];
    season = parts[1] ? +parts[1] : null;
    episode = parts[2] ? +parts[2] : null;
  }
  const [lib, info] = await Promise.all([library(cfg), titlesFor(type === 'movie' ? 'movie' : 'series', baseId, cfg)]);
  if (!info.titles.length) return [];
  const abs = season != null && episode != null ? absoluteNumber(info.meta, season, episode) : null;

  const hits = [];
  for (const d of lib) {
    const itemMatches = matchesTitle(d.name, info.titles);
    for (const f of d.files) {
      if (!itemMatches && !matchesTitle(f.name, info.titles)) continue;
      if (episode == null) {
        hits.push({ d, f });
        continue;
      }
      const ep = parseEpisode(f.name);
      if (!ep) continue;
      const fileSeason = ep.season ?? seasonFromPath(f.path) ?? seasonFromPath(d.name);
      let ok;
      if (id.startsWith('kitsu:')) ok = ep.episode === episode;
      else if (fileSeason != null) ok = fileSeason === season && ep.episode === episode;
      else ok = ep.episode === episode && season === 1 ? true : abs != null && ep.episode === abs;
      if (ok) hits.push({ d, f });
    }
  }
  if (episode == null) {
    // Movies: largest video file of each matching download.
    const best = new Map();
    for (const h of hits) if (!best.has(h.d.id) || best.get(h.d.id).f.size < h.f.size) best.set(h.d.id, h);
    hits.splice(0, hits.length, ...best.values());
  }
  const rank = { '2160p': 4, '1080p': 3, '720p': 2, '576p': 1, '480p': 1 };
  for (const h of hits) {
    h.g = langTags(`${h.d.name} ${h.f.path || ''} ${h.f.name}`);
    h.fit = langFit(h.g, cfg);
  }
  hits.sort((a, b) => b.fit.score - a.fit.score || (rank[quality(b.f.name)] || 0) - (rank[quality(a.f.name)] || 0) || b.f.size - a.f.size);
  // "Only my languages": keep matching files, unless none match.
  let shown = hits;
  if (cfg.tbOnly && (cfg.tbAudio !== 'any' || cfg.tbSubs !== 'any') && hits.some((h) => h.fit.ok)) shown = hits.filter((h) => h.fit.ok);
  const fr = cfg.metaLang === 'fr';
  return shown.slice(0, 15).map(({ d, f, g }) => ({
    name: `TorBox\n${quality(f.name) || 'Library'}${langLabel(g) ? '\n' + langLabel(g) : ''}`,
    title: `${f.name}\n💾 ${human(f.size)}  📁 ${fr ? 'Dans votre TorBox' : 'In your TorBox'}${langLabel(g) ? '  🗣 ' + langLabel(g) : ''}`,
    url: `${playBase}/torbox/play/${d.type}/${d.id}/${f.id}`,
    behaviorHints: { filename: f.name, videoSize: f.size, bingeGroup: `torbox-lib-${quality(f.name)}`, notWebReady: !/\.mp4$/i.test(f.name) },
  }));
}

// Fresh playback link for one file (called when you press play).
export async function playbackLink(cfg, kind, itemId, fileId, userIp) {
  const route = { torrent: ['torrents', 'torrent_id'], usenet: ['usenet', 'usenet_id'], webdl: ['webdl', 'web_id'] }[kind];
  if (!route) throw new HttpError(400, 'unknown download type');
  const qs = new URLSearchParams({ token: cfg.torboxKey, [route[1]]: String(itemId), file_id: String(fileId) });
  if (userIp) qs.set('user_ip', userIp);
  const json = await fetchJson(`${API}/${route[0]}/requestdl?${qs}`, { timeout: 15000 });
  if (!json?.data) throw new HttpError(502, json?.detail || 'TorBox returned no link');
  return json.data;
}

// ---- "In my TorBox" catalog --------------------------------------------------------

// Only accept AniList's answer when one of its titles really is the searched title.
function sameTitle(query, media) {
  const q = normalise(query).split(' ').filter(Boolean);
  if (!q.length) return false;
  const names = [media.title?.english, media.title?.romaji, ...(media.synonyms || [])].filter(Boolean).map(normalise);
  return names.some((n) => {
    const t = n.split(' ').filter(Boolean);
    const common = q.filter((w) => t.includes(w)).length;
    return common / Math.max(q.length, t.length) >= 0.6 || (q.length >= 2 && ` ${n} `.includes(` ${q.join(' ')} `));
  });
}

async function anilistSearch(title, cfg) {
  // Not-found answers are remembered for a week; temporary errors are not.
  return memo(`torbox:search:${normalise(title)}`, 7 * 24 * 3600e3, async () => {
    let res;
    try {
      res = await fetchJson(AL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `query ($q: String) { Page(perPage: 8) { media(search: $q, type: ANIME, sort: [SEARCH_MATCH]) {
            id idMal format seasonYear startDate { year } popularity
            title { romaji english } synonyms coverImage { extraLarge large } bannerImage description(asHtml: false) genres averageScore isAdult } } }`,
          variables: { q: title },
        }),
      });
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
    // Several entries can carry the same name (a film and an advert for it):
    // keep the most popular one whose title really matches.
    const matches = (res?.data?.Page?.media || []).filter((m) => m.format !== 'MUSIC' && sameTitle(title, m));
    matches.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return matches[0] || null;
  });
}

export async function torboxCatalog(key, extra, cfg, page = 0) {
  if (!cfg.torboxKey || page > 0) return { items: [], done: true };
  const lib = (await library(cfg)).slice().sort((a, b) => String(b.created).localeCompare(String(a.created)));
  const seen = new Set();
  const titles = [];
  for (const d of lib) {
    const t = cleanTitle(d.name) || cleanTitle(d.files[0]?.name || '');
    const k = normalise(t);
    if (t.length < 2 || seen.has(k)) continue;
    seen.add(k);
    titles.push(t);
  }
  const found = await mapLimit(titles.slice(0, 120), 3, (t) => anilistSearch(t, cfg).catch(() => null));
  const { toItem } = await import('./anilist.js');
  const items = [];
  const ids = new Set();
  for (const m of found) {
    if (!m || ids.has(m.id) || (m.isAdult && !cfg.showAdult)) continue;
    ids.add(m.id);
    items.push(toItem(m, cfg));
  }
  return { items, done: true };
}
