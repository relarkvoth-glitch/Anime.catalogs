// Offline test of the AIOStreams sync: the whole addon runs against a pretend Simkl.
import http from 'node:http';
import assert from 'node:assert/strict';

const MAPPING = [
  { type: 'TV', anilist_id: 16498, mal_id: 16498, kitsu_id: 7442, simkl_id: 39687, imdb_id: ['tt2560140'], tvdb_id: 267440, season: { tvdb: 1 } },
  { type: 'TV', anilist_id: 99147, mal_id: 35760, kitsu_id: 13569, simkl_id: 694485, imdb_id: ['tt2560140'], tvdb_id: 267440, season: { tvdb: 3 } },
  { type: 'TV', anilist_id: 104578, mal_id: 38524, kitsu_id: 41982, simkl_id: 931899, imdb_id: ['tt2560140'], tvdb_id: 267440, season: { tvdb: 3 }, episode_offset: { tvdb: 12 } },
  { type: 'TV', anilist_id: 154587, mal_id: 52991, kitsu_id: 46474, simkl_id: 1990194, imdb_id: ['tt22248376'], tvdb_id: 424536, season: { tvdb: 1 } },
  { type: 'MOVIE', anilist_id: 21519, mal_id: 32281, kitsu_id: 11614, simkl_id: 455613, imdb_id: ['tt5311514'] },
];
const library = () => [
  { status: 'completed', anime_type: 'tv', last_watched_at: '2026-01-01T00:00:00Z', watched_episodes_count: 2, show: { ids: { simkl: 39687, mal: '16498', imdb: 'tt2560140' } }, seasons: [{ number: 1, episodes: [{ number: 1, tvdb: { season: 1, episode: 1 } }, { number: 2, tvdb: { season: 1, episode: 2 } }] }] },
  { status: 'watching', anime_type: 'tv', last_watched_at: '2026-02-01T00:00:00Z', watched_episodes_count: 2, show: { ids: { simkl: 931899, mal: '38524' } }, seasons: [{ number: 1, episodes: [{ number: 1, tvdb: { season: 3, episode: 13 } }, { number: 2 }] }] },
  { status: 'plantowatch', anime_type: 'tv', added_to_watchlist_at: '2026-03-01T00:00:00Z', last_watched_at: null, watched_episodes_count: 0, show: { ids: { simkl: 1990194, mal: '52991', imdb: 'tt22248376' } } },
  { status: 'completed', anime_type: 'movie', show: { ids: { simkl: 455613, mal: '32281', imdb: 'tt5311514' } } },
];
let state;
const reset = () => {
  state = { lib: library(), fail: {}, calls: [], stamp: (state?.stamp || 0) + 1, playback: [
    { id: 7, type: 'episode', progress: 40, paused_at: '2026-04-01T00:00:00Z', episode: { season: 1, number: 3, tvdb_season: 3, tvdb_number: 15 }, anime: { anime_type: 'tv', ids: { simkl: 931899, mal: '38524' } } },
    { id: 8, type: 'episode', progress: 40, paused_at: '2026-04-02T00:00:00Z', episode: { season: 1, number: 3 }, show: { ids: { imdb: 'tt0000001' } } },
    { id: 9, type: 'movie', progress: 10, paused_at: '2026-04-03T00:00:00Z', movie: { ids: { imdb: 'tt0000002' } } },
  ] };
};

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, opts = {}) => {
  const u = new URL(String(input));
  if (u.hostname === '127.0.0.1') return realFetch(input, opts);
  const reply = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status });
  if (u.hostname === 'raw.githubusercontent.com') return reply(200, MAPPING);
  assert.equal(u.hostname, 'api.simkl.com');
  const call = { method: opts.method || 'GET', path: u.pathname, q: u.searchParams, body: opts.body && JSON.parse(opts.body) };
  if (call.method === 'GET') assert.equal(opts.body, undefined, 'a GET with a body counts as a write on Simkl');
  state.calls.push(call);
  const f = state.fail[u.pathname];
  if (f) return reply(f[0], f[1]);
  const ts = `2026-05-01T00:00:${String(state.stamp).padStart(2, '0')}Z`;
  if (u.pathname === '/sync/activities') return reply(200, { anime: { all: ts, playback: ts, watching: ts, completed: ts }, movies: { playback: ts } });
  if (u.pathname === '/sync/all-items/anime') return reply(200, state.lib ? { anime: state.lib } : null);
  if (u.pathname === '/sync/playback') return reply(200, state.playback);
  if (call.method === 'DELETE') return reply(204);
  return reply(201, { added: {}, not_found: { movies: [], shows: [], episodes: [] } });
};

const { handle } = await import('../src/app.js');
const { encodeConfig, normalizeConfig } = await import('../src/config.js');
const server = http.createServer(handle).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let n = 0;
const link = (over = {}) => `${base}/${encodeConfig(normalizeConfig({ catalogs: [], simklToken: `token-${String(++n).padStart(8, '0')}`, simklClientId: 'app', watchSync: true, ...over }))}`;
const pull = async (l, since) => { const r = await fetch(`${l}/watch_state/pull.json${since ? `?since=${since}` : ''}`); return { status: r.status, body: await r.json() }; };
const now = Math.floor(Date.now() / 1000);
const push = async (l, type, id, ev) => {
  state.calls = [];
  const r = await fetch(`${l}/watch_state/push/${type}/${encodeURIComponent(id)}.json`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: now, ...ev }) });
  return { status: r.status, retry: r.headers.get('retry-after'), writes: state.calls.filter((c) => c.method !== 'GET') };
};
const aot = { scope: 'episode', metaId: 'tt2560140', videoId: 'tt2560140:3:13', season: 3, episode: 13, ids: { imdb: 'tt2560140', tvdb: '267440' } };

let failed = 0;
const test = async (name, fn) => {
  reset();
  try { await fn(); console.log(`PASS  ${name}`); } catch (err) { failed++; console.log(`FAIL  ${name}\n${err.stack}`); }
};
console.error = () => {};

await test('manifest offers the sync only when switched on', async () => {
  const on = await (await fetch(`${link()}/manifest.json`)).json();
  assert.equal(on.watchState.version, 2);
  assert.ok(on.resources.some((r) => r.name === 'watch_state'));
  for (const over of [{ watchSync: false }, { simklToken: '' }]) {
    const off = await (await fetch(`${link(over)}/manifest.json`)).json();
    assert.ok(!off.watchState && !off.resources.some((r) => r.name === 'watch_state'));
  }
  assert.equal((await pull(link({ watchSync: false }))).status, 404);
});
await test('pull, IMDb ids: split seasons land on the right numbers', async () => {
  const { body } = await pull(link());
  assert.deepEqual(body.watched.episodes, ['tt2560140:1:1', 'tt2560140:1:2', 'tt2560140:3:13', 'tt2560140:3:14']);
  assert.deepEqual(body.watched.movies, ['tt5311514']);
  assert.deepEqual(body.watchlist.map((x) => x.metaId), ['tt22248376']);
  assert.equal(body.watched.nextUp[0].videoId, 'tt2560140:3:15');
  assert.deepEqual(body.items.map((i) => i.videoId), ['tt2560140:3:15']);
});
await test('pull, Kitsu ids', async () => {
  const { body } = await pull(link({ idMode: 'kitsu' }));
  assert.deepEqual(body.watched.episodes, ['kitsu:7442:1', 'kitsu:7442:2', 'kitsu:41982:1', 'kitsu:41982:2']);
  assert.equal(body.items[0].videoId, 'kitsu:41982:3');
});
await test('unchanged library is not read again', async () => {
  const l = link();
  const { body } = await pull(l);
  state.calls = [];
  const again = await pull(l, body.version);
  assert.equal(again.body.watched, undefined);
  assert.ok(!state.calls.some((c) => c.path.includes('all-items')));
});
await test('failed reads never look like an empty library', async () => {
  state.fail['/sync/all-items/anime'] = [500, {}];
  assert.equal((await pull(link())).status, 503);
  const old = await pull(link(), 'old');
  assert.equal(old.body.version, 'old');
  assert.equal(old.body.watched, undefined);
  assert.equal(old.body.watchlist, undefined);
  reset(); state.lib = null;
  assert.equal((await pull(link())).status, 503);
  reset(); state.fail['/sync/playback'] = [500, {}];
  const r = await pull(link());
  assert.equal(r.body.items, undefined);
  assert.ok(r.body.watched);
});
await test('dropped: only when no season is still being watched', async () => {
  state.lib[0].status = 'dropped';
  assert.deepEqual((await pull(link())).body.watched.dropped, []);
  reset(); state.lib[1].status = 'dropped';
  assert.ok((await pull(link())).body.watched.dropped.includes('tt2560140'));
});
await test('start, pause, stop', async () => {
  const l = link();
  let r = await push(l, 'series', aot.videoId, { ...aot, event: 'pause', positionMs: 500, durationMs: 1000 });
  assert.equal(r.writes[0].path, '/scrobble/pause');
  assert.deepEqual(r.writes[0].body, { progress: 50, show: { ids: { imdb: 'tt2560140', tvdb: '267440' } }, episode: { season: 3, number: 13 } });
  r = await push(l, 'series', aot.videoId, { ...aot, event: 'stop', played: false, positionMs: 850, durationMs: 1000 });
  assert.equal(r.writes[0].q.get('min_progress'), '100');
  r = await push(l, 'series', aot.videoId, { ...aot, event: 'stop', played: true, positionMs: 920, durationMs: 1000 });
  assert.equal(r.writes[0].path, '/scrobble/stop');
  assert.ok(r.writes[0].body.progress >= 90);
  r = await push(l, 'series', aot.videoId, { ...aot, event: 'pause', positionMs: 500 });
  assert.equal(r.writes.length, 0, 'unknown length is not 0%');
});
await test('late stop is filed at the time it was watched', async () => {
  const at = now - 7200;
  const r = await push(link(), 'series', aot.videoId, { ...aot, event: 'stop', played: true, at });
  assert.equal(r.writes[0].path, '/sync/history');
  const s = r.writes[0].body.shows[0];
  assert.equal(s.use_tvdb_anime_seasons, true);
  assert.deepEqual(s.seasons, [{ number: 3, episodes: [{ number: 13, watched_at: new Date(at * 1000).toISOString() }] }]);
});
await test('Kitsu episode under an IMDb show', async () => {
  const r = await push(link(), 'series', 'kitsu:41982:1', { ...aot, videoId: 'kitsu:41982:1', season: 1, episode: 1, event: 'played' });
  assert.deepEqual(r.writes[0].body.anime[0].ids, { simkl: 931899, mal: 38524, anilist: 104578, kitsu: 41982 });
  assert.equal(r.writes[0].body.anime[0].episodes[0].number, 1);
  assert.equal(r.writes[0].body.shows, undefined);
});
await test('bulk marks name every episode, and never a whole show', async () => {
  const videos = [1, 2].map((e) => ({ videoId: `tt2560140:1:${e}`, season: 1, episode: e }));
  const l = link();
  let r = await push(l, 'series', 'tt2560140', { event: 'unplayed', scope: 'season', season: 1, metaId: 'tt2560140', ids: aot.ids, videos });
  assert.equal(r.writes[0].path, '/sync/history/remove');
  assert.deepEqual(r.writes[0].body.shows[0].seasons, [{ number: 1, episodes: [{ number: 1 }, { number: 2 }] }]);
  r = await push(l, 'series', 'tt2560140', { event: 'unplayed', scope: 'series', metaId: 'tt2560140', ids: aot.ids, videos: [] });
  assert.equal(r.writes.length, 0);
  r = await push(l, 'series', 'tt2560140', { event: 'unplayed', scope: 'episode', metaId: 'tt2560140', ids: aot.ids });
  assert.equal(r.writes.length, 0);
});
await test('dismiss clears only that resume point', async () => {
  const r = await push(link(), 'series', 'tt2560140:3:15', { ...aot, videoId: 'tt2560140:3:15', episode: 15, event: 'dismissed' });
  assert.deepEqual(r.writes.map((w) => `${w.method} ${w.path}`), ['DELETE /sync/playback/7']);
});
await test('favourites: started titles are never touched', async () => {
  const l = link();
  const ev = (event, metaId) => push(l, 'series', metaId, { event, scope: 'series', metaId, ids: { imdb: metaId } });
  assert.equal((await ev('watchlisted', 'tt2560140')).writes.length, 0);
  assert.equal((await ev('unwatchlisted', 'tt2560140')).writes.length, 0);
  assert.deepEqual((await ev('unwatchlisted', 'tt22248376')).writes[0].body, { anime: [{ ids: { simkl: 1990194 } }] });
  state.lib = state.lib.slice(2); state.stamp += 1;
  assert.deepEqual((await push(link(), 'series', 'tt2560140', { event: 'watchlisted', scope: 'series', metaId: 'tt2560140', ids: aot.ids })).writes[0].body, { shows: [{ to: 'plantowatch', ids: { simkl: 39687 } }] });
});
await test('answers AIOStreams understands', async () => {
  const stop = { ...aot, event: 'stop', played: true };
  for (const [reply, want] of [[[403, { error: 'insufficient_scope' }], 403], [[400, { error: 'rate_limit' }], 429], [[409, {}], 200], [[500, {}], 503], [[404, { error: 'id_err' }], 404]]) {
    state.fail['/scrobble/stop'] = reply;
    const r = await push(link(), 'series', aot.videoId, stop);
    assert.equal(r.status, want);
    if (want === 429 || want === 503) assert.equal(r.retry, '30');
  }
});

server.close();
process.exit(failed ? 1 : 0);
