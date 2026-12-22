// Server-rendered configure page. Everything runs in the browser except
// /api/encode (turns the settings into the URL segment) and the Simkl PIN proxy.

function safeJson(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c');
}

export function renderConfigure({ catalogs, cfg, encrypted, server = {} }) {
  const cats = catalogs.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    group: c.id.startsWith('search.') ? 'search' : c.provider,
    needs: c.needs || null,
    on: c.on,
  }));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anime Catalogs · Configure</title>
<link rel="icon" href="/logo.svg">
<style>
  :root {
    --bg: #0f0d16; --panel: #18151f; --line: #2a2534; --text: #ece9f3; --muted: #9a93aa;
    --accent: #ff5c8a; --accent2: #ffd166; --ok: #5bd19a; --warn: #f0a35b;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--bg); color: var(--text); line-height: 1.45; }
  main { max-width: 860px; margin: 0 auto; padding: 32px 20px 80px; }
  header { display: flex; gap: 16px; align-items: center; margin-bottom: 8px; }
  header img { width: 56px; height: 56px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.02em; }
  .lede { color: var(--muted); margin: 4px 0 28px; }
  h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 36px 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 14px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; }
  .card h3 { margin: 0 0 2px; font-size: 17px; display: flex; justify-content: space-between; align-items: baseline; }
  .card h3 a { font-size: 12px; font-weight: 500; color: var(--accent2); text-decoration: none; }
  .card p.hint { margin: 0 0 12px; color: var(--muted); font-size: 13px; }
  label { display: block; font-size: 13px; color: var(--muted); margin: 10px 0 4px; }
  input[type=text], input[type=password] {
    width: 100%; padding: 10px 12px; border-radius: 9px; border: 1px solid var(--line);
    background: #110f18; color: var(--text); font: inherit; font-size: 14px;
  }
  input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  .row { display: flex; gap: 8px; align-items: center; }
  button, .btn {
    appearance: none; border: 0; border-radius: 9px; padding: 10px 16px; font: inherit; font-weight: 600;
    cursor: pointer; background: #2a2534; color: var(--text); text-decoration: none; display: inline-block; white-space: nowrap;
  }
  button.primary, .btn.primary { background: var(--accent); color: #1a0a10; }
  button.small { padding: 6px 10px; font-size: 13px; }
  button:disabled { opacity: .4; cursor: default; }
  .pin { margin-top: 10px; font-size: 13px; color: var(--muted); }
  .pin code { font-size: 20px; color: var(--accent2); letter-spacing: .12em; }
  .cat-group { margin-bottom: 14px; }
  .cat-group h4 { margin: 0 0 6px; font-size: 13px; color: var(--muted); font-weight: 600; }
  ul.cats { list-style: none; margin: 0; padding: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; }
  ul.cats li { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-top: 1px solid var(--line); }
  ul.cats li:first-child { border-top: 0; }
  ul.cats li .name { flex: 1; }
  ul.cats li .type { font-size: 12px; color: var(--muted); width: 48px; }
  ul.cats li .need { font-size: 12px; color: var(--warn); }
  ul.cats li.locked .name { color: var(--muted); }
  ul.cats li .move button { padding: 4px 8px; background: transparent; color: var(--muted); }
  ul.cats li .move button:hover { color: var(--text); }
  input[type=checkbox] { width: 18px; height: 18px; accent-color: var(--accent); }
  .opts { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
  .opt label { display: flex; gap: 8px; align-items: center; color: var(--text); font-size: 14px; margin: 6px 0; }
  .opt .title { font-weight: 600; margin-bottom: 4px; }
  .opt .sub { color: var(--muted); font-size: 12px; }
  .install { position: sticky; bottom: 0; margin-top: 32px; background: linear-gradient(transparent, var(--bg) 30%); padding-top: 24px; }
  .install .bar { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 16px; }
  .install .url { margin-top: 12px; font-family: ui-monospace, Menlo, monospace; font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .note { font-size: 12px; color: var(--warn); margin-top: 8px; }
  @media (max-width: 560px) {
    .install { padding-top: 12px; }
    .install .bar { padding: 10px 12px; }
    .install .bar .row { flex-wrap: nowrap !important; }
    .install .bar button, .install .bar .btn { padding: 9px 11px; font-size: 13px; }
    #installWeb { display: none !important; }
    .install .url { margin-top: 8px; }
  }
  .check { display: none; margin-top: 10px; font-size: 13px; line-height: 1.35; padding: 8px 10px; border-radius: 8px; background: #110f18; }
  .check.show { display: flex; gap: 8px; align-items: flex-start; }
  .check .icon { font-weight: 700; flex: none; }
  .check.ok { color: var(--ok); }
  .check.bad { color: #ff7b7b; }
  .check.busy, .check.info { color: var(--muted); }
  details { margin-top: 12px; font-size: 13px; }
  details summary { color: var(--accent2); cursor: pointer; }
  details input { margin-top: 6px; }
  .opt-tag { font-size: 11px; font-weight: 600; color: var(--muted); border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; margin-left: 6px; }
  .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: var(--ok); color: #062; padding: 8px 14px; border-radius: 8px; font-weight: 600; opacity: 0; transition: opacity .2s; }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<main>
  <header>
    <img src="/logo.svg" alt="">
    <div>
      <h1>Anime Catalogs</h1>
    </div>
  </header>
  <p class="lede">Anime-only catalogs for Stremio and Nuvio. Everything works without API keys: type your usernames to add your own lists, and each source shows a check line so you know it works.</p>

  <h2>Your accounts</h2>
  <div class="grid">
    <section class="card">
      <h3>AniList</h3>
      <p class="hint">Type your username. No key needed; your list must be public.</p>
      <label for="anilistUser">Username</label>
      <input type="text" id="anilistUser" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="check" id="check-anilist"></div>
      <details>
        <summary>Private list?</summary>
        <p class="hint">Paste an AniList access token instead (<a href="https://anilist.co/settings/developer" target="_blank" rel="noopener">how to get one</a>).</p>
        <input type="password" id="anilistToken" autocomplete="off" placeholder="Access token">
      </details>
    </section>

    <section class="card">
      <h3>MyAnimeList</h3>
      <p class="hint">Type your username. No key needed; your list must be public.</p>
      <label for="malUser">Username</label>
      <input type="text" id="malUser" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="check" id="check-mal"></div>
      <details>
        <summary>Use your own API key (optional)</summary>
        <p class="hint">Not needed. With a <a href="https://myanimelist.net/apiconfig" target="_blank" rel="noopener">MAL Client ID</a> the official API is used, with the keyless route as backup.</p>
        <input type="password" id="malClientId" autocomplete="off" placeholder="Client ID">
      </details>
    </section>

    <section class="card">
      <h3>Simkl</h3>
      <p class="hint">Trending works without an account. Connect to add your Watching and Plan to Watch lists.</p>
      <div class="row">
        <button type="button" class="primary" id="simklLogin">Connect Simkl</button>
        <button type="button" id="simklLogout" hidden>Disconnect</button>
      </div>
      <input type="hidden" id="simklToken">
      <input type="hidden" id="simklRefresh">
      <div class="pin" id="simklPin" hidden></div>
      <div class="check" id="check-simkl"></div>
      <details id="simklAppBox">
        <summary>Use your own Simkl app</summary>
        <p class="hint">Only needed if Connect asks for it. Create one at <a href="https://simkl.com/settings/developer/new/" target="_blank" rel="noopener">simkl.com</a> and paste its Client ID.</p>
        <input type="password" id="simklClientId" autocomplete="off" placeholder="Client ID">
      </details>
    </section>

    <section class="card">
      <h3>TVDB <span class="opt-tag">optional</span></h3>
      <p class="hint" id="tvdbHint">Adds TVDB's anime rankings. Needs an <a href="https://thetvdb.com/api-information" target="_blank" rel="noopener">API key</a>; TVDB has no account to link.</p>
      <div id="tvdbFields">
        <label for="tvdbKey">API key</label>
        <input type="password" id="tvdbKey" autocomplete="off">
        <label for="tvdbPin">Subscriber PIN (only for user-supported keys)</label>
        <input type="password" id="tvdbPin" autocomplete="off">
      </div>
      <div class="check" id="check-tvdb"></div>
    </section>

    <section class="card">
      <h3>WeTrakr</h3>
      <p class="hint" id="traktHint">Popular and top rated anime work without an account. Connect to add your Watching, Plan to Watch, Recently Watched and On Hold lists (anime only).</p>
      <div class="row">
        <button type="button" class="primary" id="traktLogin">Connect WeTrakr</button>
        <button type="button" id="traktLogout" hidden>Disconnect</button>
      </div>
      <input type="hidden" id="wetrakrConn">
      <div class="pin" id="traktPin" hidden></div>
      <div class="check" id="check-wetrakr"></div>
    </section>

    <section class="card">
      <h3>MDBList <span class="opt-tag">optional</span></h3>
      <p class="hint">Your MDBList lists and watchlist as rows, plus any public list. Key: <a href="https://mdblist.com/preferences/" target="_blank" rel="noopener">mdblist.com/preferences</a> → API key.</p>
      <label for="mdblistKey">API key</label>
      <input type="password" id="mdblistKey" autocomplete="off">
      <div class="row" style="margin-top:8px">
        <button type="button" class="small" id="mdbLoad">Load my lists</button>
      </div>
      <label for="mdbUrl">Add a public list (its mdblist.com link)</label>
      <div class="row">
        <input type="text" id="mdbUrl" autocomplete="off" placeholder="https://mdblist.com/lists/user/list-name">
        <button type="button" class="small" id="mdbAdd">Add</button>
      </div>
      <label style="display:flex;gap:8px;align-items:center;color:var(--text);margin-top:12px"><input type="checkbox" id="mdblistAnimeOnly"> Keep only anime from these lists</label>
      <div class="check" id="check-mdblist"></div>
      <div class="pin" id="mdbStatus" hidden></div>
    </section>

    <section class="card">
      <h3>TorBox <span class="opt-tag">optional</span></h3>
      <p class="hint">Plays what is already in your TorBox library: when you open an episode, matching files from your downloads are offered. Nothing is searched for or added. Key: <a href="https://torbox.app/settings" target="_blank" rel="noopener">torbox.app/settings</a> → API key.</p>
      <label for="torboxKey">API key</label>
      <input type="password" id="torboxKey" autocomplete="off">
      <label style="display:flex;gap:8px;align-items:center;color:var(--text);margin-top:12px"><input type="checkbox" id="torboxStreams"> Offer my TorBox files when I open an episode</label>
      <div class="check" id="check-torbox"></div>
    </section>

    <section class="card">
      <h3>Import from another addon</h3>
      <p class="hint">Paste the manifest link of another catalog addon, for example your Xperience addon, then tap Load. Its anime catalogs are ticked for you.</p>
      <label for="extUrl">Addon link (ends in /manifest.json)</label>
      <div class="row">
        <input type="password" id="extUrl" autocomplete="off">
        <button type="button" class="small" id="extLoad">Load</button>
      </div>
      <label style="display:flex;gap:8px;align-items:center;color:var(--text);margin-top:12px"><input type="checkbox" id="extTiles"> Keep its collection tiles working</label>
      <p class="hint" style="margin:4px 0 0">Also serves the addon's filter-only catalogs (for example Prime Video or Top Rated by genre), so Nuvio collection tiles built on it keep working. They never appear as rows. If the addon goes down, built-in equivalents and a daily saved copy take over.</p>
      <div class="check" id="check-ext"></div>
    </section>
  </div>

  <h2>Catalogs</h2>
  <p class="hint" style="color:var(--muted);font-size:13px;margin-top:-4px">Tick the rows you want. Arrows set the order they appear in the app.</p>
  <div class="check" id="check-byw" style="margin:0 0 10px"></div>
  <ul class="cats" id="cats"></ul>

  <h2>Options</h2>
  <div class="opts card">
    <div class="opt">
      <div class="title">ID format</div>
      <label><input type="radio" name="idMode" value="imdb"> IMDb, Kitsu as fallback</label>
      <label><input type="radio" name="idMode" value="kitsu"> Kitsu, IMDb as fallback</label>
      <div class="sub">IMDb works with Cinemeta out of the box. Kitsu gives anime-style episode numbering and needs the Anime Kitsu addon for details.</div>
    </div>
    <div class="opt">
      <div class="title">Titles</div>
      <label><input type="radio" name="titleLang" value="english"> English when available</label>
      <label><input type="radio" name="titleLang" value="romaji"> Romaji</label>
    </div>
    <div class="opt">
      <div class="title">Content</div>
      <label><input type="checkbox" id="showAdult"> Include adult (18+) titles</label>
      <label><input type="checkbox" id="provideMeta"> Provide title details pages</label>
      <div class="sub">Lets Nuvio and Stremio open every title without Cinemeta or another details addon. Turn it off only if another addon already does this.</div>
    </div>
  </div>

  <div class="install">
    <div class="bar">
      <div class="row" style="flex-wrap:wrap">
        <a class="btn primary" id="installStremio" href="#">Install in Stremio</a>
        <button type="button" id="copyUrl">Copy addon URL (Nuvio)</button>
        <a class="btn" id="installWeb" href="#" target="_blank" rel="noopener">Stremio Web</a>
      </div>
      <div class="url" id="url">Building your URL…</div>
      ${encrypted ? '' : '<div class="note">Your keys are stored inside this URL. Treat it like a password and do not share it.</div>'}
    </div>
  </div>
</main>
<div class="toast" id="toast">Copied</div>

<script type="application/json" id="catalogData">${safeJson(cats)}</script>
<script type="application/json" id="configData">${safeJson(cfg)}</script>
<script type="application/json" id="serverData">${safeJson(server)}</script>
<script>
(() => {
  const CATS = JSON.parse(document.getElementById('catalogData').textContent);
  const CFG = JSON.parse(document.getElementById('configData').textContent);
  const SERVER = JSON.parse(document.getElementById('serverData').textContent);
  const FIELD_LABEL = { malClientId: 'MAL Client ID', malUser: 'MAL username', anilistUser: 'AniList username',
    anilistToken: 'AniList token', simklClientId: 'Simkl app ID', simklToken: 'Simkl connection', simklRefresh: 'Simkl connection', tvdbKey: 'TVDB key', torboxKey: 'TorBox key', wetrakrConn: 'WeTrakr connection', wetrakrServer: 'WeTrakr set up on the server', mdblistKey: 'MDBList key', extUrl: 'addon link' };
  const FIELDS = ['anilistUser', 'anilistToken', 'malClientId', 'malUser', 'simklClientId', 'simklToken', 'simklRefresh', 'tvdbKey', 'tvdbPin', 'torboxKey', 'wetrakrConn', 'mdblistKey', 'extUrl'];
  const $ = (id) => document.getElementById(id);

  // Order: enabled catalogs in saved order first, then the rest.
  const enabled = new Set(CFG.catalogs || []);
  // Imported catalogs (ids starting with "x~") are added once their addon is loaded.
  let order = [...(CFG.catalogs || []), ...CATS.filter((c) => !enabled.has(c.id)).map((c) => c.id)];

  for (const f of FIELDS) if (CFG[f]) $(f).value = CFG[f];
  document.querySelector('input[name=idMode][value=' + (CFG.idMode || 'imdb') + ']').checked = true;
  document.querySelector('input[name=titleLang][value=' + (CFG.titleLang || 'english') + ']').checked = true;
  $('showAdult').checked = !!CFG.showAdult;
  $('provideMeta').checked = CFG.provideMeta !== false;
  $('extTiles').checked = CFG.extTiles !== false;
  $('torboxStreams').checked = CFG.torboxStreams !== false;
  $('mdblistAnimeOnly').checked = CFG.mdblistAnimeOnly !== false;

  const val = (f) => ($(f) ? $(f).value.trim() : '');
  const has = (f) => !!val(f) || !!SERVER[f];
  const meets = (c) => !c.needs || c.needs.some((alt) => alt.every(has));
  const needText = (c) => 'needs ' + c.needs.map((alt) => alt.map((f) => FIELD_LABEL[f] || f).join(' + ')).join(' or ');

  function renderCats() {
    const ul = $('cats');
    ul.innerHTML = '';
    order.forEach((id, idx) => {
      const c = CATS.find((x) => x.id === id);
      if (!c) return;
      const li = document.createElement('li');
      const ok = meets(c);
      if (!ok) li.className = 'locked';
      li.innerHTML =
        '<input type="checkbox" ' + (enabled.has(id) ? 'checked' : '') + '>' +
        '<span class="name"></span>' +
        (ok ? '' : '<span class="need"></span>') +
        '<span class="type">' + (c.type === 'movie' ? 'Movies' : c.type === 'series' ? 'Series' : c.type) + '</span>' +
        '<span class="move"><button type="button" title="Move up">▲</button><button type="button" title="Move down">▼</button></span>';
      li.querySelector('.name').textContent = c.name +
        (c.group === 'search' ? ' (' + (c.type === 'movie' ? 'movies' : 'series') + ')' : '') +
        (c.group === 'ext' ? ' · ' + c.source : '');
      if (!ok) li.querySelector('.need').textContent = needText(c);
      li.querySelector('input').onchange = (e) => { e.target.checked ? enabled.add(id) : enabled.delete(id); update(); };
      const [up, down] = li.querySelectorAll('.move button');
      up.disabled = idx === 0;
      down.disabled = idx === order.length - 1;
      up.onclick = () => { [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]]; renderCats(); update(); };
      down.onclick = () => { [order[idx + 1], order[idx]] = [order[idx], order[idx + 1]]; renderCats(); update(); };
      ul.appendChild(li);
    });
  }

  function collect() {
    const cfg = {
      catalogs: order.filter((id) => enabled.has(id) && CATS.some((c) => c.id === id)),
      idMode: document.querySelector('input[name=idMode]:checked').value,
      titleLang: document.querySelector('input[name=titleLang]:checked').value,
      showAdult: $('showAdult').checked,
      provideMeta: $('provideMeta').checked,
      extTiles: $('extTiles').checked,
      torboxStreams: $('torboxStreams').checked,
      mdblistAnimeOnly: $('mdblistAnimeOnly').checked,
      mdblistLists: CATS.filter((c) => c.group === 'mdb' && enabled.has(c.id)).map((c) => ({ ref: c.ref, name: c.listName, media: c.media })),
    };
    for (const f of FIELDS) if (val(f)) cfg[f] = val(f);
    return cfg;
  }

  let timer, seq = 0, manifestUrl = '';
  function update() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mySeq = ++seq;
      try {
        const r = await fetch('/api/encode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collect()) });
        const { config } = await r.json();
        if (mySeq !== seq) return;
        manifestUrl = location.origin + '/' + config + '/manifest.json';
        $('url').textContent = manifestUrl;
        $('installStremio').href = manifestUrl.replace(/^https?:/, 'stremio:');
        $('installWeb').href = 'https://web.stremio.com/#/addons?addon=' + encodeURIComponent(manifestUrl);
      } catch (e) {
        $('url').textContent = 'Could not build the URL: ' + e.message;
      }
    }, 250);
  }

  // ---- check lines -------------------------------------------------------
  const CHECK_FIELDS = {
    anilist: ['anilistUser', 'anilistToken'],
    mal: ['malUser', 'malClientId'],
    simkl: ['simklToken', 'simklRefresh', 'simklClientId'],
    tvdb: ['tvdbKey', 'tvdbPin'],
    torbox: ['torboxKey'],
    wetrakr: ['wetrakrConn'],
    mdblist: ['mdblistKey'],
    byw: ['anilistUser', 'anilistToken', 'malUser', 'simklToken', 'simklRefresh', 'simklClientId', 'wetrakrConn'],
  };
  function showCheck(id, state, message) {
    const el = $(id);
    el.className = 'check show ' + state;
    const icon = { ok: '✓', bad: '✗', busy: '…', info: 'i' }[state] || '';
    el.innerHTML = '<span class="icon"></span><span class="msg"></span>';
    el.querySelector('.icon').textContent = icon;
    el.querySelector('.msg').textContent = message;
  }
  const checkTimers = {};
  const checkSeq = {};
  function scheduleCheck(service, delay = 700) {
    clearTimeout(checkTimers[service]);
    checkTimers[service] = setTimeout(() => runCheck(service), delay);
  }
  async function runCheck(service) {
    const body = { service };
    for (const f of CHECK_FIELDS[service]) if (val(f)) body[f] = val(f);
    const seqNo = (checkSeq[service] = (checkSeq[service] || 0) + 1);
    showCheck('check-' + service, 'busy', 'Checking…');
    try {
      const r = await fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const res = await r.json();
      if (seqNo !== checkSeq[service]) return;
      const filled = CHECK_FIELDS[service].some((f) => val(f));
      showCheck('check-' + service, res.ok ? (filled ? 'ok' : 'info') : 'bad', res.message);
    } catch (e) {
      if (seqNo === checkSeq[service]) showCheck('check-' + service, 'bad', 'Could not check: ' + e.message);
    }
  }
  const SERVICE_OF = {};
  for (const [svc, fs] of Object.entries(CHECK_FIELDS)) for (const f of fs) (SERVICE_OF[f] = SERVICE_OF[f] || []).push(svc);

  for (const f of FIELDS) $(f).addEventListener('input', () => {
    renderCats(); update();
    for (const svc of SERVICE_OF[f] || []) scheduleCheck(svc, svc === 'byw' ? 1500 : 700);
  });

  // Keys saved on the server: hide the fields that are not needed.
  if (SERVER.tvdbKey) {
    $('tvdbHint').textContent = 'Ready: uses the TVDB key saved on the server.';
    if (!val('tvdbKey')) $('tvdbFields').hidden = true;
  }
  if (!SERVER.simklClientId) $('simklAppBox').open = true;
  function refreshSimklButtons() {
    const connected = !!(val('simklToken') || val('simklRefresh'));
    $('simklLogin').textContent = connected ? 'Reconnect Simkl' : 'Connect Simkl';
    $('simklLogout').hidden = !connected;
  }
  $('simklLogout').onclick = () => {
    $('simklToken').value = '';
    $('simklRefresh').value = '';
    $('simklPin').hidden = true;
    refreshSimklButtons(); renderCats(); update(); runCheck('simkl'); runCheck('byw');
  };
  document.querySelectorAll('input[name=idMode], input[name=titleLang], #showAdult, #provideMeta, #extTiles, #torboxStreams, #mdblistAnimeOnly').forEach((el) => el.addEventListener('change', update));

  $('copyUrl').onclick = async () => {
    if (!manifestUrl) return;
    try { await navigator.clipboard.writeText(manifestUrl); }
    catch { const t = document.createElement('textarea'); t.value = manifestUrl; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    $('toast').classList.add('show');
    setTimeout(() => $('toast').classList.remove('show'), 1400);
  };

  // Simkl PIN login
  let pinTimer;
  let deviceTimer;
  function simklConnected() {
    $('simklPin').hidden = true;
    refreshSimklButtons(); renderCats(); update(); runCheck('simkl'); runCheck('byw');
  }
  // Newer Simkl apps: device flow. Older apps fall back to the PIN flow below.
  $('simklLogin').onclick = async () => {
    const clientId = val('simklClientId');
    const box = $('simklPin');
    box.hidden = false;
    if (!clientId && !SERVER.simklClientId) return simklPinLogin();
    clearTimeout(deviceTimer);
    box.textContent = 'Getting a code…';
    try {
      const r = await fetch('/api/simkl/device', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clientId ? { client_id: clientId } : {}) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || r.status);
      if (!d.v2) return simklPinLogin();
      box.innerHTML = '<a class="btn primary" target="_blank" rel="noopener" style="margin:6px 0"></a>' +
        '<div>Tap the button, sign in to Simkl if asked, and tap Allow. Then come back here; this page notices by itself.</div>' +
        '<div style="margin-top:6px">Code, if Simkl asks for one: <code></code></div>';
      const a = box.querySelector('a');
      a.href = d.verification_uri_complete || d.verification_uri;
      a.textContent = 'Approve on simkl.com';
      box.querySelector('code').textContent = d.user_code;
      let every = Math.max(5, d.interval || 5) * 1000;
      const deadline = Date.now() + Math.min(d.expires_in || 900, 600) * 1000;
      const poll = async () => {
        if (Date.now() > deadline) { box.textContent = 'The code expired. Tap Connect again.'; return; }
        try {
          const pr = await fetch('/api/simkl/device/poll', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(clientId ? { client_id: clientId, handle: d.handle } : { handle: d.handle }) });
          const p = await pr.json();
          if (p.state === 'ok' && p.refresh_token) {
            $('simklRefresh').value = p.refresh_token;
            $('simklToken').value = '';
            return simklConnected();
          }
          if (p.state === 'expired') { box.textContent = 'The code expired. Tap Connect again.'; return; }
          if (p.state === 'slow_down') every += 5000;
          if (!pr.ok) throw new Error(p.error || pr.status);
        } catch (e) {
          box.textContent = 'Simkl login failed: ' + e.message;
          return;
        }
        deviceTimer = setTimeout(poll, every);
      };
      deviceTimer = setTimeout(poll, every);
    } catch (e) {
      box.textContent = 'Simkl login failed: ' + e.message;
    }
  };

  async function simklPinLogin() {
    const clientId = val('simklClientId');
    const box = $('simklPin');
    box.hidden = false;
    if (!clientId && !SERVER.simklClientId) {
      $('simklAppBox').open = true;
      box.textContent = 'This server has no Simkl app yet. Paste a Simkl Client ID under "Use your own Simkl app" first.';
      return;
    }
    const cid = clientId ? '?client_id=' + encodeURIComponent(clientId) : '';
    clearInterval(pinTimer);
    box.textContent = 'Getting a code…';
    try {
      const r = await fetch('/api/simkl/pin' + cid);
      const pin = await r.json();
      if (!pin.user_code) throw new Error(pin.message || pin.error || 'no code returned');
      box.innerHTML = 'Open <a target="_blank" rel="noopener" style="color:var(--accent2)" href="' +
        (pin.verification_uri || pin.verification_url || 'https://simkl.com/pin') + '">simkl.com/pin</a>, enter this code, approve, then come back here: <code></code>';
      box.querySelector('code').textContent = pin.user_code;
      const started = Date.now();
      const every = Math.max(5, pin.interval || 5) * 1000;
      const ttl = (pin.expires_in || 900) * 1000;
      pinTimer = setInterval(async () => {
        if (Date.now() - started > ttl) { clearInterval(pinTimer); box.textContent = 'Code expired. Try again.'; return; }
        const c = await (await fetch('/api/simkl/pin/' + pin.user_code + cid)).json();
        if (c.result === 'OK' && c.access_token) {
          clearInterval(pinTimer);
          $('simklToken').value = c.access_token;
          $('simklRefresh').value = '';
          box.hidden = true;
          refreshSimklButtons(); renderCats(); update(); runCheck('simkl'); runCheck('byw');
        } else if (c.device_code) {
          clearInterval(pinTimer); box.textContent = 'Code expired. Try again.';
        }
      }, every);
    } catch (e) {
      box.textContent = 'Simkl login failed: ' + e.message;
    }
  }

  // ---- WeTrakr ----------------------------------------------------------------
  function refreshTraktButtons() {
    const connected = !!val('wetrakrConn');
    $('traktLogin').textContent = connected ? 'Reconnect WeTrakr' : 'Connect WeTrakr';
    $('traktLogout').hidden = !connected;
    if (!SERVER.wetrakrServer) {
      $('traktLogin').disabled = true;
      $('traktHint').textContent = 'WeTrakr is not set up on this server yet.';
    }
  }
  $('traktLogout').onclick = () => {
    $('wetrakrConn').value = '';
    $('traktPin').hidden = true;
    refreshTraktButtons(); renderCats(); update(); runCheck('wetrakr'); runCheck('byw');
  };
  let traktTimer;
  $('traktLogin').onclick = async () => {
    const box = $('traktPin');
    box.hidden = false;
    clearTimeout(traktTimer);
    box.textContent = 'Getting a code…';
    try {
      const r = await fetch('/api/wetrakr/device', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || r.status);
      box.innerHTML = '<a class="btn primary" target="_blank" rel="noopener" style="margin:6px 0"></a>' +
        '<div>Open the page, sign in to WeTrakr if asked, enter this code and approve. Then come back here; this page notices by itself.</div>' +
        '<div style="margin-top:6px">Code: <code></code></div>';
      const a = box.querySelector('a');
      a.href = d.verification_url || 'https://wetrakr.com/activate';
      a.textContent = 'Open wetrakr.com/activate';
      box.querySelector('code').textContent = d.user_code;
      let every = Math.max(5, d.interval || 5) * 1000;
      const deadline = Date.now() + Math.min(d.expires_in || 600, 600) * 1000;
      const poll = async () => {
        if (Date.now() > deadline) { box.textContent = 'The code expired. Tap Connect again.'; return; }
        try {
          const pr = await fetch('/api/wetrakr/device/poll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle: d.handle }) });
          const p = await pr.json();
          if (p.state === 'ok' && p.conn) {
            $('wetrakrConn').value = p.conn;
            box.hidden = true;
            refreshTraktButtons(); renderCats(); update(); runCheck('wetrakr'); runCheck('byw');
            return;
          }
          if (p.state === 'expired') { box.textContent = 'The code expired. Tap Connect again.'; return; }
          if (p.state === 'denied') { box.textContent = 'Access was refused on WeTrakr.'; return; }
          if (p.state === 'slow_down') every += 5000;
          if (!pr.ok) throw new Error(p.error || pr.status);
        } catch (e) {
          box.textContent = 'WeTrakr login failed: ' + e.message;
          return;
        }
        traktTimer = setTimeout(poll, every);
      };
      traktTimer = setTimeout(poll, every);
    } catch (e) {
      box.textContent = 'WeTrakr login failed: ' + e.message;
    }
  };

  // ---- MDBList lists ---------------------------------------------------------
  function addMdbList(l, tick) {
    const id = 'mdb~' + l.ref;
    if (!CATS.some((c) => c.id === id)) {
      CATS.push({ id, ref: l.ref, listName: l.name, media: l.media, name: l.name + ' · MDBList', type: l.media === 'movie' ? 'movie' : 'series', group: 'mdb', needs: [['mdblistKey']] });
    }
    if (!order.includes(id)) order.push(id);
    if (tick) enabled.add(id);
  }
  for (const l of CFG.mdblistLists || []) addMdbList(l, false);
  async function mdbFetch(body) {
    const say = (state, msg) => { const b = $('mdbStatus'); b.hidden = false; b.textContent = msg; };
    if (!val('mdblistKey')) { say('bad', 'Add your MDBList API key first.'); return null; }
    say('busy', 'Loading…');
    try {
      const r = await fetch('/api/mdblist/lists', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mdblistKey: val('mdblistKey'), ...body }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || r.status);
      return { lists: d.lists, say };
    } catch (e) {
      say('bad', 'Could not load: ' + e.message);
      return null;
    }
  }
  $('mdbLoad').onclick = async () => {
    const res = await mdbFetch({});
    if (!res) return;
    for (const l of res.lists) addMdbList(l, false);
    res.say('ok', res.lists.length ? res.lists.length + ' lists added to the catalog list below (unticked). Tick the ones you want.' : 'You have no lists on MDBList yet.');
    renderCats(); update();
  };
  $('mdbAdd').onclick = async () => {
    const res = await mdbFetch({ url: $('mdbUrl').value.trim() });
    if (!res) return;
    for (const l of res.lists) addMdbList(l, true);
    $('mdbUrl').value = '';
    res.say('ok', 'Added "' + res.lists[0].name + '" (ticked, at the bottom of the catalog list).');
    renderCats(); update();
  };

  // Import from another addon
  async function loadExt(fresh) {
    const link = val('extUrl');
    const say = (state, msg) => showCheck('check-ext', state, msg);
    if (!link) { say('bad', 'Paste the addon link first.'); return; }
    say('busy', 'Loading…');
    try {
      const r = await fetch('/api/remote-catalogs?url=' + encodeURIComponent(link));
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || r.status);
      const oldExt = CATS.filter((c) => c.group === 'ext').map((c) => c.id);
      const newIds = new Set(data.catalogs.map((c) => c.id));
      for (const id of oldExt) if (!newIds.has(id)) { enabled.delete(id); }
      for (let i = CATS.length - 1; i >= 0; i--) if (CATS[i].group === 'ext') CATS.splice(i, 1);
      for (const c of data.catalogs) {
        CATS.push({ id: c.id, name: c.name, type: c.type, group: 'ext', source: data.name, needs: [['extUrl']] });
        if (!order.includes(c.id)) order.push(c.id);
        if (fresh && c.suggested) enabled.add(c.id);
      }
      order = order.filter((id) => !id.startsWith('x~') || newIds.has(id));
      const picked = data.catalogs.filter((c) => enabled.has(c.id)).length;
      say('ok', 'Works. ' + data.name + ': ' + data.catalogs.length + ' catalogs found, ' + picked + ' ticked in the list below.');
      renderCats(); update();
    } catch (e) {
      say('bad', 'Not working: ' + e.message);
    }
  }
  $('extLoad').onclick = () => loadExt(true);

  renderCats();
  update();
  refreshSimklButtons();
  refreshTraktButtons();
  renderCats();
  for (const svc of Object.keys(CHECK_FIELDS)) runCheck(svc);
  if (CFG.extUrl) loadExt(false);
})();
</script>
</body>
</html>`;
}
