// Titles and summaries in another language, from TMDB (server key).
// Used for rows and details pages when "Titles and summaries" is set to a
// language. When TMDB has no translation, the original text stays.
import { fetchJson, memo, mapLimit } from './util.js';
import { loadMapping } from './mapping.js';

export const META_LANGS = { fr: 'fr-FR', es: 'es-ES', de: 'de-DE', it: 'it-IT', pt: 'pt-BR' };
const SEASON_WORD = { fr: 'Saison', es: 'Temporada', de: 'Staffel', it: 'Stagione', pt: 'Temporada' };

function tmdbAuth() {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  return key.startsWith('eyJ') ? { headers: { Authorization: `Bearer ${key}` }, q: '' } : { headers: {}, q: `api_key=${key}&` };
}

function tmdbText(imdb, lang) {
  return memo(`tr:${lang}:${imdb}`, 7 * 24 * 3600e3, async () => {
    const a = tmdbAuth();
    if (!a) return null;
    try {
      const f = await fetchJson(`https://api.themoviedb.org/3/find/${imdb}?${a.q}external_source=imdb_id&language=${META_LANGS[lang]}`, { headers: a.headers, timeout: 8000 });
      const r = (f.tv_results || [])[0] || (f.movie_results || [])[0];
      if (!r) return null;
      const name = r.name || r.title;
      const original = r.original_name || r.original_title;
      const lang2 = META_LANGS[lang].slice(0, 2);
      // TMDB falls back to the original (usually Japanese) title when it has no translation.
      const translated = name && (name !== original || r.original_language === lang2) ? name : null;
      return { name: translated, overview: r.overview || null };
    } catch {
      return null;
    }
  });
}

function imdbOf(id, map) {
  if (typeof id !== 'string') return null;
  if (id.startsWith('tt')) return id.split(':')[0];
  const k = /^kitsu:(\d+)/.exec(id);
  return k && map ? map.byKitsu.get(Number(k[1]))?.imdb || null : null;
}

// "Season 2", "2nd Season", "Part 2", "Saison 2" in the original title.
function seasonOf(name) {
  const m = /(?:Season|Saison)\s*(\d+)|(\d+)(?:st|nd|rd|th)\s+Season|\bPart\s*(\d+)/i.exec(name || '');
  return m ? { n: Number(m[1] || m[2] || m[3]), part: !!m[3] } : null;
}

// Returns translated copies of the metas (same order). Movies and series alike.
export async function localizeMetas(metas, lang) {
  if (!META_LANGS[lang] || !metas.length || !process.env.TMDB_API_KEY) return metas;
  let map = null;
  try {
    map = await loadMapping();
  } catch {
    // kitsu ids then stay untranslated
  }
  return mapLimit(metas, 10, async (m) => {
    const imdb = imdbOf(m.id, map);
    if (!imdb) return m;
    const t = await tmdbText(imdb, lang);
    if (!t) return m;
    const out = { ...m };
    if (t.name) {
      // Seasons share one IMDb id; keep the season visible in the translated name.
      const s = m.type !== 'movie' ? seasonOf(m.name) : null;
      out.name = s && !seasonOf(t.name) && s.n > 1 ? `${t.name} (${s.part ? 'Part' : SEASON_WORD[lang]} ${s.n})` : t.name;
    }
    if (t.overview && !(s0(m.description))) out.description = t.overview;
    else if (t.overview) out.description = keepPrefix(m.description, t.overview);
    return out;
  });
}

// Rows like "New episodes" put a line before the summary; keep it.
const s0 = (d) => typeof d === 'string' && /^(Episode|Épisode) \d+/.test(d);
function keepPrefix(desc, overview) {
  const first = String(desc).split('\n\n')[0];
  return `${first}\n\n${overview}`;
}

// Details page: translate name and description.
export async function localizeMeta(meta, lang) {
  if (!meta || !META_LANGS[lang]) return meta;
  const [out] = await localizeMetas([meta], lang);
  return out;
}
