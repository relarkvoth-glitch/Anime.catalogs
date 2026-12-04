// Server-rendered configure page. Everything runs in the browser except
// /api/encode (turns the settings into the URL segment) and the Simkl PIN proxy.

function safeJson(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c');
}

export function renderConfigure({ catalogs, cfg, encrypted }) {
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
  <p class="lede">Anime-only catalogs for Stremio and Nuvio. AniList and Simkl trending work with no keys. Add your own keys to unlock MyAnimeList, TVDB and your personal lists.</p>

  <h2>Sources and keys</h2>
  <div class="grid">
    <section class="card">
      <h3>AniList <a href="https://anilist.co/settings/developer" target="_blank" rel="noopener">Get a token</a></h3>
      <p class="hint">No key needed for public catalogs. Username shows your public lists; a token also covers private lists.</p>
      <label for="anilistUser">Username</label>
      <input type="text" id="anilistUser" autocomplete="off">
      <label for="anilistToken">Access token (optional)</label>
      <input type="password" id="anilistToken" autocomplete="off">
    </section>

    <section class="card">
      <h3>MyAnimeList <a href="https://myanimelist.net/apiconfig" target="_blank" rel="noopener">Create a Client ID</a></h3>
      <p class="hint">App type "other". Only the Client ID is used. Your list must be public.</p>
      <label for="malClientId">Client ID</label>
      <input type="password" id="malClientId" autocomplete="off">
      <label for="malUser">Username (for your lists)</label>
      <input type="text" id="malUser" autocomplete="off">
    </section>

    <section class="card">
      <h3>Simkl <a href="https://simkl.com/settings/developer/new/" target="_blank" rel="noopener">Create an app</a></h3>
      <p class="hint">Trending needs nothing. Your watchlists need a Client ID and a login.</p>
      <label for="simklClientId">Client ID</label>
      <input type="password" id="simklClientId" autocomplete="off">
      <label for="simklToken">Access token</label>
      <div class="row">
        <input type="password" id="simklToken" autocomplete="off">
        <button type="button" class="small" id="simklLogin">Log in</button>
      </div>
      <div class="pin" id="simklPin" hidden></div>
    </section>

    <section class="card">
      <h3>TVDB <a href="https://thetvdb.com/api-information" target="_blank" rel="noopener">Get an API key</a></h3>
      <p class="hint">Adds TVDB's anime rankings. The PIN is only for user-supported keys.</p>
      <label for="tvdbKey">API key</label>
      <input type="password" id="tvdbKey" autocomplete="off">
      <label for="tvdbPin">Subscriber PIN (optional)</label>
      <input type="password" id="tvdbPin" autocomplete="off">
    </section>
    <section class="card">
      <h3>Import from another addon</h3>
      <p class="hint">Paste the manifest link of another catalog addon, for example your Xperience addon, then tap Load. Its anime catalogs are ticked for you. The link is stored inside your addon URL.</p>
      <label for="extUrl">Addon link (ends in /manifest.json)</label>
      <div class="row">
        <input type="password" id="extUrl" autocomplete="off">
        <button type="button" class="small" id="extLoad">Load</button>
      </div>
      <div class="pin" id="extStatus" hidden></div>
    </section>
  </div>

  <h2>Catalogs</h2>
  <p class="hint" style="color:var(--muted);font-size:13px;margin-top:-4px">Tick the rows you want. Arrows set the order they appear in the app.</p>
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
<script>
(() => {
  const CATS = JSON.parse(document.getElementById('catalogData').textContent);
  const CFG = JSON.parse(document.getElementById('configData').textContent);
  const FIELD_LABEL = { malClientId: 'MAL Client ID', malUser: 'MAL username', anilistUser: 'AniList username',
    anilistToken: 'AniList token', simklClientId: 'Simkl Client ID', simklToken: 'Simkl login', tvdbKey: 'TVDB key', extUrl: 'addon link' };
  const FIELDS = ['anilistUser', 'anilistToken', 'malClientId', 'malUser', 'simklClientId', 'simklToken', 'tvdbKey', 'tvdbPin', 'extUrl'];
  const $ = (id) => document.getElementById(id);

  // Order: enabled catalogs in saved order first, then the rest.
  const enabled = new Set(CFG.catalogs || []);
  // Imported catalogs (ids starting with "x~") are added once their addon is loaded.
  let order = [...(CFG.catalogs || []), ...CATS.filter((c) => !enabled.has(c.id)).map((c) => c.id)];

  for (const f of FIELDS) if (CFG[f]) $(f).value = CFG[f];
  document.querySelector('input[name=idMode][value=' + (CFG.idMode || 'imdb') + ']').checked = true;
  document.querySelector('input[name=titleLang][value=' + (CFG.titleLang || 'english') + ']').checked = true;
  $('showAdult').checked = !!CFG.showAdult;

  const val = (f) => $(f).value.trim();
  const meets = (c) => !c.needs || c.needs.some((alt) => alt.every((f) => !!val(f)));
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

  for (const f of FIELDS) $(f).addEventListener('input', () => { renderCats(); update(); });
  document.querySelectorAll('input[name=idMode], input[name=titleLang], #showAdult').forEach((el) => el.addEventListener('change', update));

  $('copyUrl').onclick = async () => {
    if (!manifestUrl) return;
    try { await navigator.clipboard.writeText(manifestUrl); }
    catch { const t = document.createElement('textarea'); t.value = manifestUrl; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    $('toast').classList.add('show');
    setTimeout(() => $('toast').classList.remove('show'), 1400);
  };

  // Simkl PIN login
  let pinTimer;
  $('simklLogin').onclick = async () => {
    const clientId = val('simklClientId');
    const box = $('simklPin');
    box.hidden = false;
    if (!clientId) { box.textContent = 'Enter your Simkl Client ID first.'; return; }
    clearInterval(pinTimer);
    try {
      const r = await fetch('/api/simkl/pin?client_id=' + encodeURIComponent(clientId));
      const pin = await r.json();
      if (!pin.user_code) throw new Error(pin.message || pin.error || 'no code returned');
      box.innerHTML = 'Go to <a target="_blank" rel="noopener" style="color:var(--accent2)" href="' +
        (pin.verification_url || pin.verification_uri || 'https://simkl.com/pin') + '">simkl.com/pin</a> and enter <code></code>';
      box.querySelector('code').textContent = pin.user_code;
      const started = Date.now();
      const every = Math.max(5, pin.interval || 5) * 1000;
      const ttl = (pin.expires_in || 900) * 1000;
      pinTimer = setInterval(async () => {
        if (Date.now() - started > ttl) { clearInterval(pinTimer); box.textContent = 'Code expired. Try again.'; return; }
        const c = await (await fetch('/api/simkl/pin/' + pin.user_code + '?client_id=' + encodeURIComponent(clientId))).json();
        if (c.result === 'OK' && c.access_token) {
          clearInterval(pinTimer);
          $('simklToken').value = c.access_token;
          box.textContent = 'Logged in to Simkl.';
          renderCats(); update();
        } else if (c.device_code) {
          clearInterval(pinTimer); box.textContent = 'Code expired. Try again.';
        }
      }, every);
    } catch (e) {
      box.textContent = 'Simkl login failed: ' + e.message;
    }
  };

  // Import from another addon
  async function loadExt(fresh) {
    const link = val('extUrl');
    const box = $('extStatus');
    box.hidden = false;
    if (!link) { box.textContent = 'Paste the addon link first.'; return; }
    box.textContent = 'Loading…';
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
      box.textContent = data.name + ': ' + data.catalogs.length + ' catalogs found, ' + picked + ' ticked. Adjust them in the list below.';
      renderCats(); update();
    } catch (e) {
      box.textContent = 'Could not load that addon: ' + e.message;
    }
  }
  $('extLoad').onclick = () => loadExt(true);

  renderCats();
  update();
  if (CFG.extUrl) loadExt(false);
})();
</script>
</body>
</html>`;
}
