// Backup copy of imported addons (for example Xperience).
// Once a day a Vercel cron job saves the imported addon's catalog list and the
// first page of every catalog to private Vercel Blob storage. If the imported
// addon is down, the last saved copy is served instead.
//
// Which addons to back up: BACKUP_ADDON_URLS (one or more manifest links,
// separated by spaces or commas). Storage: BLOB_READ_WRITE_TOKEN (set by
// Vercel when a Blob store is connected to the project).
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { fetchJson, memo, mapLimit } from './util.js';

const enabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export function backupSources() {
  return (process.env.BACKUP_ADDON_URLS || '').split(/[\s,]+/).filter(Boolean);
}

function pathFor(manifestUrl) {
  const hash = crypto.createHash('sha256').update(manifestUrl).digest('hex').slice(0, 24);
  return `backups/${hash}.json`;
}

function baseOf(manifestUrl) {
  const u = new URL(manifestUrl);
  u.pathname = u.pathname.replace(/\/manifest\.json$/, '');
  u.search = '';
  return u.toString().replace(/\/$/, '');
}

const isSearchOnly = (c) => (c.extra || []).some((e) => e.name === 'search' && e.isRequired);

// Called by the daily cron job.
export async function saveBackup(manifestUrl) {
  if (!enabled()) throw new Error('No Blob store connected (BLOB_READ_WRITE_TOKEN missing)');
  const manifest = await fetchJson(manifestUrl, { timeout: 15000 });
  const base = baseOf(manifestUrl);
  const cats = (manifest.catalogs || []).filter((c) => c?.id && c?.type && !isSearchOnly(c));
  const catalogs = {};
  let failed = 0;
  await mapLimit(cats, 6, async (c) => {
    const genre = (c.extra || []).find((e) => e.name === 'genre' && e.isRequired);
    const extra = genre ? `/genre=${encodeURIComponent(genre.options?.[0] || 'None')}` : '';
    const url = `${base}/catalog/${encodeURIComponent(c.type)}/${encodeURIComponent(c.id)}${extra}.json`;
    try {
      const json = await fetchJson(url, { timeout: 15000 });
      if (Array.isArray(json?.metas) && json.metas.length) catalogs[`${c.type}|${c.id}`] = json.metas;
    } catch {
      failed++;
    }
  });
  const saved = Object.keys(catalogs).length;
  if (!saved) throw new Error('Nothing saved: the addon returned no catalogs');
  const body = JSON.stringify({ savedAt: new Date().toISOString(), manifest, catalogs });
  await put(pathFor(manifestUrl), body, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
  return { saved, failed, bytes: body.length };
}

// Last saved copy, or null. Cached in memory for 6 hours per instance.
// A missing copy is not cached, so a new copy is picked up straight away.
export async function loadBackup(manifestUrl) {
  if (!enabled() || !manifestUrl) return null;
  try {
    return await memo(`backup:${manifestUrl}`, 6 * 3600e3, async () => {
      const res = await get(pathFor(manifestUrl), { access: 'private' });
      if (!res || res.statusCode !== 200 || !res.stream) throw new Error('no saved copy yet');
      return JSON.parse(await new Response(res.stream).text());
    });
  } catch (err) {
    console.error('backup unavailable:', err.message);
    return null;
  }
}

export async function backupCatalog(manifestUrl, type, id) {
  const b = await loadBackup(manifestUrl);
  return b?.catalogs?.[`${type}|${id}`] || null;
}

export async function backupManifest(manifestUrl) {
  const b = await loadBackup(manifestUrl);
  return b?.manifest || null;
}
