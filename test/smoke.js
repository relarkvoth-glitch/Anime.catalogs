// Quick end-to-end check against the live APIs: `npm test`
import http from 'node:http';
import { handle } from '../src/app.js';

const server = http.createServer(handle).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const get = async (p) => (await fetch(base + p)).json();

let failed = false;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) failed = true;
};

try {
  const m = await get('/manifest.json');
  check('manifest', m.catalogs?.length > 0, `${m.catalogs.length} catalogs`);
  for (const [type, id] of [['series', 'anilist.trending'], ['movie', 'anilist.movies'], ['series', 'simkl.week']]) {
    const page1 = (await get(`/catalog/${type}/${id}.json`)).metas;
    const page2 = (await get(`/catalog/${type}/${id}/skip=${page1.length}.json`)).metas;
    const overlap = page2.filter((x) => page1.some((y) => y.id === x.id)).length;
    check(id, page1.length > 0 && overlap === 0, `${page1.length} + ${page2.length} items, overlap ${overlap}`);
  }
  const s = (await get('/catalog/series/search.series/search=frieren.json')).metas;
  check('search', s.length > 0, s[0]?.name);
} catch (err) {
  check('run', false, err.message);
} finally {
  server.close();
  process.exit(failed ? 1 : 0);
}
