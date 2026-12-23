// Saved settings behind a short, permanent install link: /p.<id>/manifest.json.
// The settings sit in private Blob storage, encrypted like the old long links.
// Changing them needs the edit code, which is shown once when the link is made;
// only a hash of the code is stored.
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { encodeConfig, decodeConfig, normalizeConfig } from './config.js';
import { memo, forget, HttpError } from './util.js';

const ID_RE = /^p\.([A-Za-z0-9_-]{12})$/;
export const profileIdOf = (seg) => (seg && ID_RE.exec(seg)?.[1]) || null;

const pathOf = (id) => `profiles/${id}.json`;
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = (code) => crypto.createHash('sha256').update(`anime-catalogs-edit:${normCode(code)}`).digest('hex');

// 16 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as XXXX-XXXX-XXXX-XXXX.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newCode() {
  const bytes = crypto.randomBytes(16);
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return chars.match(/.{4}/g).join('-');
}

async function readRaw(id) {
  const res = await get(pathOf(id), { access: 'private', useCache: false }).catch(() => null);
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  return JSON.parse(await new Response(res.stream).text());
}

async function writeRaw(id, record) {
  await put(pathOf(id), JSON.stringify(record), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
  forget(`prof:${id}`);
}

function codeMatches(record, code) {
  const a = Buffer.from(record.edit, 'hex');
  const b = Buffer.from(hashCode(code), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// For addon requests. Cached for a minute per server instance, so a save shows up quickly.
export function loadProfile(id) {
  return memo(`prof:${id}`, 60e3, async () => {
    const record = await readRaw(id);
    if (!record) throw new HttpError(404, 'This addon link does not exist. Open /configure to make a new one.');
    return { cfg: decodeConfig(record.cfg), version: record.version || 1 };
  });
}

export async function createProfile(rawCfg) {
  const cfg = normalizeConfig(rawCfg);
  const id = crypto.randomBytes(9).toString('base64url');
  const code = newCode();
  await writeRaw(id, { cfg: encodeConfig(cfg), edit: hashCode(code), version: 1, created: new Date().toISOString() });
  return { id, code };
}

export async function readProfileForEdit(id, code) {
  const record = await readRaw(id);
  if (!record) throw new HttpError(404, 'This addon link does not exist');
  if (!codeMatches(record, code)) throw new HttpError(403, 'That edit code does not match this link');
  return decodeConfig(record.cfg);
}

export async function saveProfile(id, code, rawCfg) {
  const record = await readRaw(id);
  if (!record) throw new HttpError(404, 'This addon link does not exist');
  if (!codeMatches(record, code)) throw new HttpError(403, 'That edit code does not match this link');
  const version = (record.version || 1) + 1;
  await writeRaw(id, { ...record, cfg: encodeConfig(normalizeConfig(rawCfg)), version, updated: new Date().toISOString() });
  return { version };
}
