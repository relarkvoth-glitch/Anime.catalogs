import { ANILIST_GENRES, BUILDER_TAGS } from './providers/anilist.js';
import { frClientScript } from './i18n-fr.js';
// Server-rendered configure page. Everything runs in the browser except
// /api/encode (turns the settings into the URL segment) and the Simkl PIN proxy.

function safeJson(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c');
}

export function renderConfigure({ catalogs, cfg, encrypted, server = {}, profile = null, template = false }) {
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
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0a10">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Anime Catalogs">
<link rel="apple-touch-icon" href="/app-icon-180.png">
<link rel="manifest" href="${profile ? '/p.' + profile.id : ''}/app.webmanifest">
<title>Anime Catalogs</title>
<link rel="icon" href="/logo.svg">
<style>
  :root {
    --bg: #0b0a10; --panel: #15131c; --panel2: #1c1925; --line: #2a2634; --text: #f1eef7; --muted: #9b94ab;
    --accent: #ff5c8a; --accent2: #ffd166; --ok: #5bd19a; --bad: #ff7b7b;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--bg); color: var(--text); line-height: 1.45; -webkit-tap-highlight-color: transparent; }
  main { max-width: 640px; margin: 0 auto; padding: 28px 16px 40px; }
  header { display: flex; gap: 14px; align-items: center; }
  header img { width: 48px; height: 48px; }
  h1 { margin: 0; font-size: 26px; letter-spacing: -0.02em; }
  .lede { color: var(--muted); margin: 10px 0 8px; font-size: 14px; }
  .unused-h2 { font-size: 15px; letter-spacing: .06em; color: #c9c3d6; margin: 34px 0 4px 6px; display: flex; gap: 8px; align-items: baseline; }
  h2 .count { font-size: 12px; color: var(--muted); letter-spacing: 0; font-weight: 500; }
  .sub { color: var(--muted); font-size: 13px; margin: 0 0 12px 6px; }
  a { color: var(--accent2); }

  /* Account cards */
  .stack { display: grid; gap: 12px; }
  details.acct { border-radius: 26px; overflow: hidden; background: var(--panel); border: 1px solid rgba(255,255,255,.08); }
  details.acct > summary { list-style: none; cursor: pointer; position: relative; min-height: 112px; padding: 22px 64px 20px 24px;
    background: linear-gradient(110deg, var(--g1), var(--g2)); display: flex; flex-direction: column; justify-content: center; overflow: hidden; }
  details.acct > summary::-webkit-details-marker { display: none; }
  .acct-name { font-size: 30px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; color: #fff; position: relative; z-index: 1; }
  .acct-name small { font-size: 12px; font-weight: 600; letter-spacing: .02em; vertical-align: top; opacity: .7; margin-left: 4px; }
  .acct-status { margin-top: 10px; font-size: 15px; color: rgba(255,255,255,.88); display: flex; gap: 8px; align-items: center; position: relative; z-index: 1; }
  .acct-status .dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,.45); flex: none; }
  .acct-status.ok .dot { background: var(--ok); box-shadow: 0 0 0 3px rgba(91,209,154,.25); }
  .acct-status.bad .dot { background: var(--bad); box-shadow: 0 0 0 3px rgba(255,123,123,.25); }
  .acct-status.busy .dot { animation: pulse 1s infinite alternate; }
  .acct-status .txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @keyframes pulse { to { opacity: .2; } }
  .mark { position: absolute; right: 52px; top: 50%; transform: translateY(-50%); font-size: 92px; font-weight: 900; letter-spacing: -0.06em;
    color: rgba(255,255,255,.07); line-height: 1; pointer-events: none; }
  .chev { position: absolute; right: 26px; top: 50%; width: 12px; height: 12px; margin-top: -9px; border-right: 2.5px solid #fff; border-bottom: 2.5px solid #fff;
    transform: rotate(45deg); transition: transform .2s; opacity: .9; }
  details.acct[open] .chev { transform: rotate(-135deg); margin-top: -3px; }
  .acct-body { padding: 18px 22px 22px; }
  .acct-body p.hint { margin: 0 0 12px; color: var(--muted); font-size: 13px; }

  label { display: block; font-size: 13px; color: var(--muted); margin: 12px 0 5px; }
  label.tick { display: flex; gap: 10px; align-items: center; color: var(--text); font-size: 14px; margin: 14px 0 0; }
  input[type=text], input[type=password], input[type=search] {
    width: 100%; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line);
    background: #0f0e15; color: var(--text); font: inherit; font-size: 16px;
  }
  input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  .row { display: flex; gap: 8px; align-items: center; }
  button, .btn {
    appearance: none; border: 0; border-radius: 12px; padding: 11px 16px; font: inherit; font-weight: 600; font-size: 14px;
    cursor: pointer; background: #2a2634; color: var(--text); text-decoration: none; display: inline-block; white-space: nowrap; text-align: center;
  }
  button.primary, .btn.primary { background: var(--accent); color: #1a0a10; }
  button.small { padding: 8px 12px; font-size: 13px; }
  button:disabled { opacity: .4; cursor: default; }
  .pin { margin-top: 12px; font-size: 13px; color: var(--muted); background: #0f0e15; border-radius: 12px; padding: 12px; }
  .pin code { font-size: 22px; color: var(--accent2); letter-spacing: .14em; }
  .check { display: none; margin-top: 12px; font-size: 13px; line-height: 1.35; padding: 9px 11px; border-radius: 10px; background: #0f0e15; }
  .check.show { display: flex; gap: 8px; align-items: flex-start; }
  .check .icon { font-weight: 700; flex: none; }
  .check.ok { color: var(--ok); } .check.bad { color: var(--bad); } .check.busy, .check.info { color: var(--muted); }
  details.more { margin-top: 14px; font-size: 13px; }
  details.more summary { color: var(--accent2); cursor: pointer; }
  details.more input { margin-top: 8px; }
  input[type=checkbox], input[type=radio] { width: 20px; height: 20px; accent-color: var(--accent); flex: none; margin: 0; }

  /* Your rows */
  .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 20px; }
  ul.rows { list-style: none; margin: 0; padding: 0; }
  ul.rows li { display: flex; align-items: center; gap: 4px; padding: 9px 6px 9px 10px; border-top: 1px solid var(--line); }
  ul.rows li:first-child { border-top: 0; }
  ul.rows .num { width: 22px; margin-right: 6px; color: var(--muted); font-size: 12px; text-align: right; flex: none; }
  ul.rows .info { flex: 1; min-width: 0; }
  ul.rows .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul.rows .meta { font-size: 12px; color: var(--muted); margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul.rows .meta .warn { color: #f0a35b; display: block; white-space: normal; }
  ul.rows li.idle .name { color: var(--muted); }
  .iconbtn { background: transparent; color: var(--muted); padding: 9px 8px; font-size: 14px; border-radius: 10px; }
  .iconbtn:hover:not(:disabled) { color: var(--text); background: #221f2c; }
  .empty { padding: 18px; color: var(--muted); font-size: 14px; text-align: center; }

  /* Add rows */
  .lib-search { margin-bottom: 10px; }
  details.group { border-top: 1px solid var(--line); }
  details.group:first-child { border-top: 0; }
  details.group > summary { list-style: none; cursor: pointer; padding: 14px 16px; display: flex; align-items: center; gap: 10px; }
  details.group > summary::-webkit-details-marker { display: none; }
  details.group > summary .swatch { width: 12px; height: 12px; border-radius: 4px; background: linear-gradient(135deg, var(--g1), var(--g2)); flex: none; }
  details.group > summary .gname { flex: 1; font-weight: 600; }
  details.group > summary .gcount { font-size: 12px; color: var(--muted); }
  details.group > summary .gchev { width: 8px; height: 8px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(45deg); transition: transform .2s; margin-left: 4px; }
  details.group[open] > summary .gchev { transform: rotate(-135deg); }
  ul.lib { list-style: none; margin: 0; padding: 0 0 8px; }
  ul.lib li { display: flex; align-items: center; gap: 12px; padding: 9px 16px 9px 38px; }
  ul.lib li .name { flex: 1; min-width: 0; }
  ul.lib li .name .t { font-size: 12px; color: var(--muted); margin-left: 6px; }
  ul.lib li .need { display: block; font-size: 12px; color: #f0a35b; }
  ul.lib li.locked .name > span:first-child { color: var(--muted); }
  .addbtn { width: 34px; height: 34px; padding: 0; border-radius: 50%; font-size: 20px; line-height: 34px; background: #2a2634; flex: none; }
  .addbtn.on { background: var(--ok); color: #062; font-size: 16px; }
  .setup { padding: 7px 12px; font-size: 12px; background: transparent; border: 1px solid var(--line); color: var(--accent2); }

  /* Options */
  details.panel > summary { list-style: none; cursor: pointer; padding: 16px 18px; font-weight: 600; display: flex; justify-content: space-between; }
  details.panel > summary::-webkit-details-marker { display: none; }
  details.panel > summary::after { content: ""; width: 8px; height: 8px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(45deg); margin-top: 4px; transition: transform .2s; }
  details.panel[open] > summary::after { transform: rotate(-135deg); margin-top: 8px; }
  .opts { padding: 0 18px 18px; display: grid; gap: 18px; }
  .opt .title { font-weight: 600; margin-bottom: 2px; }
  .opt label { display: flex; gap: 10px; align-items: center; color: var(--text); font-size: 14px; margin: 8px 0; }
  .opt .sub { margin: 4px 0 0; }

  .install { position: sticky; bottom: 0; z-index: 20; margin-top: 28px; padding: 18px 0 12px; background: linear-gradient(transparent, var(--bg) 35%); }
  .install .bar { background: var(--panel2); border: 1px solid var(--line); border-radius: 20px; padding: 10px; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
  .install .btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .install .foot { display: flex; gap: 10px; align-items: baseline; margin-top: 8px; padding: 0 4px; }
  .install .url { flex: 1; min-width: 0; font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .install .more-links { font-size: 12px; flex: none; }
  .note { font-size: 12px; color: #f0a35b; margin: 8px 4px 0; }
  ul.extlist { list-style: none; margin: 0 0 6px; padding: 0; }
  ul.extlist li { display: flex; align-items: center; gap: 10px; padding: 10px 4px 10px 12px; background: #0f0e15; border-radius: 12px; margin-bottom: 8px; }
  ul.extlist .n { flex: 1; min-width: 0; }
  ul.extlist .n b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul.extlist .n span { font-size: 12px; color: var(--muted); }
  ul.extlist .n span.bad { color: var(--bad); }
  #nvCollList li { cursor: default; gap: 8px; }
  #nvCollList .cn { flex: 1; min-width: 0; }
  #nvCollList .cn b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #nvCollList .cn span { font-size: 12px; color: var(--muted); }
  #nvCollList button { padding: 7px 10px; font-size: 12px; }
  #nvCollList .rm { color: var(--bad); background: transparent; border: 1px solid var(--line); }
  #nvProfiles label { display: flex; gap: 10px; align-items: center; color: var(--text); font-size: 15px; margin: 0; padding: 10px 12px; background: #0f0e15; border-radius: 12px; margin-bottom: 8px; }
  #nvProfiles label small { color: var(--muted); font-size: 12px; margin-left: auto; text-align: right; }
  .swatchdot { width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .install .btns.three { grid-template-columns: 1.2fr 1fr 1fr; }
  .install .btns.one { grid-template-columns: 1fr; }
  .install .foot a { font-size: 12px; flex: none; }
  .overlay { position: fixed; inset: 0; background: rgba(5,4,8,.78); z-index: 50; display: flex; align-items: center; justify-content: center; padding: 20px; }
  .modal { background: var(--panel2); border: 1px solid var(--line); border-radius: 22px; padding: 22px; max-width: 420px; width: 100%; }
  .modal h3 { margin: 0 0 8px; font-size: 20px; }
  .modal p { color: var(--muted); font-size: 14px; margin: 0 0 12px; }
  .modal .code { font-family: ui-monospace, Menlo, monospace; font-size: 22px; letter-spacing: .06em; color: var(--accent2); background: #0f0e15; border-radius: 12px; padding: 14px; text-align: center; margin: 6px 0 14px; user-select: all; }
  .modal .row { justify-content: flex-end; }
  .modal .err { color: var(--bad); font-size: 13px; margin-top: 8px; }
  select.sel { appearance: none; background: #0f0e15 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%239b94ab' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 12px center; color: var(--text); border: 1px solid var(--line); border-radius: 10px; padding: 9px 34px 9px 12px; font: inherit; font-size: 15px; }
  select.sel.wide { width: 100%; }
  .seg { display: flex; background: #0f0e15; border-radius: 12px; padding: 4px; gap: 4px; margin: 4px 0 4px; }
  .seg button { flex: 1; background: transparent; color: var(--muted); }
  .seg button.on { background: #2a2634; color: var(--text); }
  ul.rows .handle { touch-action: none; cursor: grab; color: var(--muted); padding: 10px 8px; font-size: 18px; line-height: 1; user-select: none; -webkit-user-select: none; }
  ul.rows li.dragging { opacity: .92; background: var(--panel2); box-shadow: 0 8px 30px rgba(0,0,0,.6); position: relative; z-index: 5; border-radius: 12px; }
  ul.rows li.ph { background: rgba(255,92,138,.08); border: 1px dashed var(--accent); border-radius: 12px; }
  ul.rows .info { cursor: pointer; }
  .preview { display: flex; gap: 8px; overflow-x: auto; padding: 4px 10px 12px 42px; scrollbar-width: none; }
  .preview::-webkit-scrollbar { display: none; }
  .preview .p { flex: none; width: 74px; }
  .preview img { width: 74px; height: 110px; object-fit: cover; border-radius: 8px; background: #221f2c; display: block; }
  .preview span { display: block; font-size: 11px; color: var(--muted); margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preview .msg { color: var(--muted); font-size: 13px; padding: 6px 0; }
  li.prevrow { display: block !important; padding: 0 !important; border-top: 0 !important; }
  .pw { position: relative; display: block; flex: 1; min-width: 0; }
  .pw input { padding-right: 48px; }
  .pw .eye { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); background: transparent; color: var(--muted); padding: 8px 10px; border-radius: 8px; line-height: 0; }
  .pw .eye svg { width: 20px; height: 20px; }
  .pw .eye.on { color: var(--accent); }
  /* App shell */
  body { padding-bottom: calc(150px + env(safe-area-inset-bottom)); }
  main { padding-top: calc(10px + env(safe-area-inset-top)); }
  header.top { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 19px; letter-spacing: -0.01em; padding: 8px 2px 16px; border-bottom: 1px solid var(--line); }
  header.top img { width: 30px; height: 30px; }
  .view { display: none; }
  .view.on { display: block; animation: fadein .18s ease; }
  @keyframes fadein { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  .eyebrow { margin-top: 26px; font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); }
  h1.vt { font-size: 32px; letter-spacing: -0.03em; margin: 6px 0 4px; }
  .vs { color: var(--muted); margin: 0 0 18px; font-size: 15px; }
  .tabs { display: flex; gap: 4px; border: 1px solid var(--line); border-radius: 16px; padding: 4px 6px; margin-bottom: 16px; overflow-x: auto; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tabs button { background: transparent; color: var(--text); border-radius: 0; padding: 12px 12px 10px; font-weight: 500; font-size: 15px; border-bottom: 3px solid transparent; flex: 1; }
  .tabs button.on { color: var(--accent); border-bottom-color: var(--accent); font-weight: 600; }
  .tabs .count { font-size: 12px; color: var(--muted); font-weight: 500; }
  .tabpanel { display: none; }
  .tabpanel.on { display: grid; }
  .tabpanel:not(.stack).on { display: block; }
  .card { display: block; width: 100%; text-align: left; white-space: normal; background: var(--panel); border: 1px solid var(--line); border-radius: 20px; padding: 18px; margin-bottom: 14px; color: var(--text); font: inherit; font-weight: 400; }
  .ctitle { font-weight: 700; font-size: 17px; margin-bottom: 8px; }
  .card .hint { color: var(--muted); font-size: 14px; margin: 0 0 12px; }
  .card .url { font-family: ui-monospace, Menlo, monospace; font-size: 12px; color: var(--muted); background: #0f0e15; border-radius: 10px; padding: 10px 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 12px; }
  .card .url:empty { display: none; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .links { display: flex; gap: 18px; margin-top: 12px; font-size: 14px; flex-wrap: wrap; }
  .cardlink { cursor: pointer; position: relative; }
  .cardlink .big { font-size: 15px; } .cardlink .big span { font-size: 28px; font-weight: 800; margin-right: 4px; }
  .chead { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .chead .ctitle { min-width: 0; }
  .cardlink .more { color: var(--accent2); font-size: 14px; flex: none; }
  ul.sumlist { list-style: none; margin: 0; padding: 0; }
  ul.sumlist li { display: flex; align-items: center; gap: 10px; padding: 11px 0; border-top: 1px solid var(--line); cursor: pointer; }
  ul.sumlist li:first-child { border-top: 0; }
  ul.sumlist .sw { width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(135deg, var(--g1), var(--g2)); flex: none; }
  ul.sumlist .nm { font-weight: 600; width: 110px; flex: none; }
  ul.sumlist .st { flex: 1; min-width: 0; color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; gap: 6px; align-items: center; }
  ul.sumlist .st .dot { width: 7px; height: 7px; border-radius: 50%; background: #555; flex: none; }
  ul.sumlist .st.ok .dot { background: var(--ok); } ul.sumlist .st.bad .dot { background: var(--bad); } ul.sumlist .st.bad { color: var(--bad); }
  .card .opts { padding: 0; }
  nav.bottom { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; display: flex; justify-content: space-around; background: rgba(16,14,22,.94); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-top: 1px solid var(--line); padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); }
  nav.bottom button { background: transparent; color: var(--muted); display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 4px 4px; font-size: 11px; font-weight: 500; border-radius: 0; flex: 1; border-bottom: 2px solid transparent; }
  nav.bottom svg { width: 24px; height: 24px; }
  nav.bottom button.on { color: var(--accent); border-bottom-color: var(--accent); }
  .savebar { position: fixed; left: 12px; right: 12px; bottom: calc(72px + env(safe-area-inset-bottom)); z-index: 31; max-width: 616px; margin: 0 auto; display: flex; align-items: center; gap: 12px; background: var(--panel2); border: 1px solid var(--line); border-radius: 16px; padding: 10px 10px 10px 16px; box-shadow: 0 10px 40px rgba(0,0,0,.55); }
  .savebar span { flex: 1; font-size: 14px; color: var(--muted); }
  body.locked .view, body.locked nav.bottom, body.locked .savebar { display: none !important; }
  .toast { bottom: calc(140px + env(safe-area-inset-bottom)) !important; z-index: 60; }
  .toast.bad { background: var(--bad); color: #300; }
  .toast { position: fixed; left: 50%; bottom: 120px; transform: translateX(-50%); background: var(--ok); color: #062; padding: 9px 16px; border-radius: 10px; font-weight: 600; opacity: 0; transition: opacity .2s; pointer-events: none; }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<main>
  <header class="top">
    <img src="/logo.svg" alt="">
    <span>Anime Catalogs</span>
  </header>

  <section class="view" data-view="home">
    <div class="eyebrow">Your addon</div>
    <h1 class="vt">Home</h1>
    <p class="vs">Anime-only rows for Stremio and Nuvio.</p>
    <div class="card">
      <div class="ctitle">Install</div>
      <p class="hint" id="installHint">Pick your accounts and rows, then tap Save to get your permanent install link.</p>
      <div class="url" id="url"></div>
      <div class="grid2" id="installBtns" hidden>
        <button type="button" class="primary" id="nuvioBtn">Send to Nuvio</button>
        <a class="btn" id="installStremio" href="#">Install in Stremio</a>
      </div>
      <div class="links" id="installLinks" hidden><a id="copyUrl" href="#">Copy link</a><a id="installWeb" href="#" target="_blank" rel="noopener">Stremio Web</a><a id="showCode" href="#">Edit code</a></div>
      ${encrypted ? '' : '<div class="note">Your keys are stored inside this link. Treat it like a password and do not share it.</div>'}
    </div>
    <div class="card" id="templateNote" hidden>
      <div class="ctitle">Started from a shared template</div>
      <p class="hint" style="margin:0">The rows and preferences were copied for you. Connect your own accounts under Accounts, then tap Save to get your own link.</p>
    </div>
    <div class="card">
      <div class="ctitle">Accounts</div>
      <ul class="sumlist" id="sumAccounts"></ul>
    </div>
    <div class="card" id="statusCard" hidden>
      <div class="ctitle">Status</div>
      <ul class="sumlist" id="statusList"></ul>
    </div>
    <button type="button" class="card cardlink" data-go="rows">
      <div class="chead"><div class="ctitle">Rows</div><span class="more">Manage rows</span></div>
      <div class="big"><span id="sumRowCount">0</span> rows on your home screen</div>
    </button>
  <details class="panel" id="importBox" hidden style="margin-top:18px">
    <summary>Have an older long link? Import it</summary>
    <div class="opts">
      <p class="sub" style="margin:0">Paste the old install link (the long one ending in /manifest.json). Its settings become a short link that you never have to change again.</p>
      <div class="row"><input type="text" id="importLink" autocomplete="off" placeholder="https://anime-catalogs.vercel.app/e.…/manifest.json"><button type="button" class="small primary" id="importGo">Import</button></div>
      <div class="err" id="importErr" style="color:var(--bad);font-size:13px"></div>
    </div>
  </details>
  </section>

  <section class="view" data-view="accounts">
    <div class="eyebrow">Connections</div>
    <h1 class="vt">Accounts</h1>
    <p class="vs">Tap a card to connect it or change its settings. All of them are optional.</p>
    <div class="tabs" data-tabs="accounts"><button type="button" data-sub="trackers">Trackers</button><button type="button" data-sub="lists">Lists</button><button type="button" data-sub="playback">Playback</button></div>
    <div class="tabpanel stack" data-panel="accounts:trackers">
    <details class="acct" id="card-anilist" style="--g1:#0f2a44;--g2:#02a9ff">
      <summary><div class="acct-name">AniList</div><div class="acct-status" id="status-anilist"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">AL</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Type your username. No key needed; your list must be public.</p>
        <label for="anilistUser">Username</label>
        <input type="text" id="anilistUser" autocomplete="off" autocapitalize="off" spellcheck="false">
        <div class="check" id="check-anilist"></div>
        <details class="more">
          <summary>Private list?</summary>
          <p class="hint">Paste an AniList access token instead (<a href="https://anilist.co/settings/developer" target="_blank" rel="noopener">how to get one</a>).</p>
          <input type="password" id="anilistToken" autocomplete="off" placeholder="Access token">
        </details>
      </div>
    </details>
    <details class="acct" id="card-mal" style="--g1:#1d3170;--g2:#2e51a2">
      <summary><div class="acct-name">MyAnimeList</div><div class="acct-status" id="status-mal"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">MAL</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Type your username. No key needed; your list must be public.</p>
        <label for="malUser">Username</label>
        <input type="text" id="malUser" autocomplete="off" autocapitalize="off" spellcheck="false">
        <div class="check" id="check-mal"></div>
        <details class="more">
          <summary>Use your own API key</summary>
          <p class="hint">Not needed. With a <a href="https://myanimelist.net/apiconfig" target="_blank" rel="noopener">MAL Client ID</a> the official API is used, with the keyless route as backup.</p>
          <input type="password" id="malClientId" autocomplete="off" placeholder="Client ID">
        </details>
      </div>
    </details>
    <details class="acct" id="card-simkl" style="--g1:#101010;--g2:#2b2b2b">
      <summary><div class="acct-name">SIMKL</div><div class="acct-status" id="status-simkl"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">S</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Trending works without an account. Connect to add your Watching and Plan to Watch lists. Nuvio syncs your history to Simkl, so this also feeds "Because you watched".</p>
        <div class="row">
          <button type="button" class="primary" id="simklLogin">Connect Simkl</button>
          <button type="button" id="simklLogout" hidden>Disconnect</button>
        </div>
        <input type="hidden" id="simklToken">
        <input type="hidden" id="simklRefresh">
        <div class="pin" id="simklPin" hidden></div>
        <div class="check" id="check-simkl"></div>
        <label class="tick"><input type="checkbox" id="watchSync"> Sync my Simkl history with AIOStreams</label>
        <p class="hint">Continue Watching, watched episodes and Plan to Watch show up in AIOStreams, and what you watch there is saved to this Simkl account. Works in the AIOStreams app and other Jellyfin apps.</p>
        <details class="more" id="simklAppBox">
          <summary>Use your own Simkl app</summary>
          <p class="hint">Only needed if Connect asks for it. Create one at <a href="https://simkl.com/settings/developer/new/" target="_blank" rel="noopener">simkl.com</a> and paste its Client ID.</p>
          <input type="password" id="simklClientId" autocomplete="off" placeholder="Client ID">
        </details>
      </div>
    </details>
    <details class="acct" id="card-wetrakr" style="--g1:#4c1d95;--g2:#0ea5a4">
      <summary><div class="acct-name">WeTrakr</div><div class="acct-status" id="status-wetrakr"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">W</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint" id="traktHint">Popular and top rated anime work without an account. Connect to add your Watching, Plan to Watch, Recently Watched and On Hold lists (anime only).</p>
        <div class="row">
          <button type="button" class="primary" id="traktLogin">Connect WeTrakr</button>
          <button type="button" id="traktLogout" hidden>Disconnect</button>
        </div>
        <input type="hidden" id="wetrakrConn">
        <div class="pin" id="traktPin" hidden></div>
        <div class="check" id="check-wetrakr"></div>
      </div>
    </details>
    </div>
    <div class="tabpanel stack" data-panel="accounts:lists">
    <details class="acct" id="card-mdblist" style="--g1:#1e3a6e;--g2:#3a6db0">
      <summary><div class="acct-name">MDBList</div><div class="acct-status" id="status-mdblist"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">M</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Your MDBList lists and watchlist as rows, plus any public list. Key: <a href="https://mdblist.com/preferences/" target="_blank" rel="noopener">mdblist.com/preferences</a>, API key.</p>
        <label for="mdblistKey">API key</label>
        <input type="password" id="mdblistKey" autocomplete="off">
        <div class="check" id="check-mdblist"></div>
        <div class="row" style="margin-top:12px">
          <button type="button" class="small" id="mdbLoad">Load my lists</button>
        </div>
        <label for="mdbUrl">Add a public list (its mdblist.com link)</label>
        <div class="row">
          <input type="text" id="mdbUrl" autocomplete="off" placeholder="https://mdblist.com/lists/user/list-name">
          <button type="button" class="small" id="mdbAdd">Add</button>
        </div>
        <label class="tick"><input type="checkbox" id="mdblistAnimeOnly"> Keep only anime from these lists</label>
        <div class="pin" id="mdbStatus" hidden></div>
      </div>
    </details>
    <details class="acct" id="card-tvdb" style="--g1:#123524;--g2:#3c8d5a">
      <summary><div class="acct-name">TVDB</div><div class="acct-status" id="status-tvdb"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">TV</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint" id="tvdbHint">Adds TVDB's anime rankings. Needs an <a href="https://thetvdb.com/api-information" target="_blank" rel="noopener">API key</a>; TVDB has no account to link.</p>
        <div id="tvdbFields">
          <label for="tvdbKey">API key</label>
          <input type="password" id="tvdbKey" autocomplete="off">
          <label for="tvdbPin">Subscriber PIN (only for user-supported keys)</label>
          <input type="password" id="tvdbPin" autocomplete="off">
        </div>
        <div class="check" id="check-tvdb"></div>
      </div>
    </details>
    </div>
    <div class="tabpanel stack" data-panel="accounts:playback">
    <details class="acct" id="card-torbox" style="--g1:#05140d;--g2:#127a4c">
      <summary><div class="acct-name">TorBox</div><div class="acct-status" id="status-torbox"><span class="dot"></span><span class="txt">Not connected</span></div><span class="mark">T</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Plays what is already in your TorBox library: when you open an episode, matching files from your downloads are offered. Nothing is searched for or added. Key: <a href="https://torbox.app/settings" target="_blank" rel="noopener">torbox.app/settings</a>, API key.</p>
        <label for="torboxKey">API key</label>
        <input type="password" id="torboxKey" autocomplete="off">
        <label class="tick"><input type="checkbox" id="torboxStreams"> Offer my TorBox files when I open an episode</label>
        <div class="opt" style="margin-top:12px">
          <label style="justify-content:space-between">Preferred audio
            <select id="tbAudio" class="sel"><option value="any">Any</option><option value="ja">Japanese (original)</option><option value="fr">French (VF)</option><option value="en">English dub</option></select>
          </label>
          <label style="justify-content:space-between">Preferred subtitles
            <select id="tbSubs" class="sel"><option value="any">Any</option><option value="fr">French (VOSTFR)</option><option value="en">English</option></select>
          </label>
          <label><input type="checkbox" id="tbOnly"> Only show files in my languages</label>
          <p class="sub" style="margin:4px 0 0">Languages are read from file names (VF, VOSTFR, MULTI, ENG, known fansub groups) and shown on each file. Your languages come first. If no file matches, all of them stay visible.</p>
        </div>
        <div class="check" id="check-torbox"></div>
      </div>
    </details>
    </div>
  </section>

  <section class="view" data-view="rows">
    <div class="eyebrow">Home screen</div>
    <h1 class="vt">Rows</h1>
    <p class="vs">Choose which rows appear in Nuvio and Stremio, and in what order.</p>
    <div class="tabs" data-tabs="rows"><button type="button" data-sub="mine">Your rows <span class="count" id="rowCount"></span></button><button type="button" data-sub="add">Add rows</button></div>
    <div class="tabpanel" data-panel="rows:mine">
      <div class="check" id="check-byw" style="margin:0 0 10px"></div>
      <div class="panel"><ul class="rows" id="rows"></ul></div>
    </div>
    <div class="tabpanel" data-panel="rows:add">
      <button type="button" class="card cardlink" id="newRowBtn" style="margin-bottom:12px">
        <div class="chead"><div class="ctitle" style="margin:0">Create your own row</div><span class="more">New</span></div>
        <div class="hint" style="margin:4px 0 0;color:var(--muted);font-size:14px">Pick a genre, a theme such as Isekai, a sort order and a season.</div>
      </button>
      <input type="search" class="lib-search" id="libSearch" placeholder="Search rows, for example Top Rated" autocomplete="off">
      <div class="panel" id="lib"></div>
    </div>
  </section>

  <section class="view" data-view="addons">
    <div class="eyebrow">Import</div>
    <h1 class="vt">Other addons</h1>
    <p class="vs">Bring in catalogs from other catalog addons. Their rows show up under Rows, Add rows.</p>
    <div class="stack">
    <details class="acct" id="card-ext" open style="--g1:#3a1430;--g2:#b0306a">
      <summary><div class="acct-name">Other addons</div><div class="acct-status" id="status-ext"><span class="dot"></span><span class="txt">Nothing imported</span></div><span class="mark">+</span><span class="chev"></span></summary>
      <div class="acct-body">
        <p class="hint">Import the catalogs of any other catalog addon, for example Xperience, Cinemeta or an MDBList addon. Paste its manifest link and tap Add. Each addon gets its own group under "Add rows"; anime-looking catalogs are switched on for you.</p>
        <ul class="extlist" id="extList"></ul>
        <label for="extUrl">Addon link (ends in /manifest.json)</label>
        <div class="row">
          <input type="password" id="extUrl" autocomplete="off" placeholder="https://…/manifest.json">
          <button type="button" class="small" id="extLoad">Add</button>
        </div>
        <div class="check" id="check-ext"></div>
        <label class="tick"><input type="checkbox" id="extTiles"> Keep their collection tiles working</label>
        <p class="hint" style="margin:6px 0 0">Also serves each addon's filter-only catalogs (for example Prime Video or Top Rated by genre), so Nuvio collection tiles built on them keep working. They never appear as rows. If Xperience goes down, built-in equivalents and a daily saved copy take over.</p>
      </div>
    </details>
    </div>
  </section>

  <section class="view" data-view="settings">
    <div class="eyebrow">Preferences</div>
    <h1 class="vt">Settings</h1>
    <p class="vs">How titles and details appear, and this page itself.</p>
    <div class="card">
      <div class="ctitle">Display</div>
    <div class="opts">
      <div class="opt">
        <label style="justify-content:space-between">Language
          <select id="metaLangSel" class="sel"><option value="english">English</option><option value="fr">Français</option><option value="es">Español</option><option value="de">Deutsch</option><option value="it">Italiano</option><option value="pt">Português</option></select>
        </label>
        <p class="sub" style="margin:4px 0 0">Changes this page and what you see in your apps: titles and summaries (from TMDB; titles without a translation keep their English name) and, in French, row names. This page itself exists in English and French.</p>
        <label id="romajiRow"><input type="checkbox" id="romaji"> Japanese titles in romaji</label>
      </div>
      <div class="opt">
        <div class="title">ID format</div>
        <label><input type="radio" name="idMode" value="imdb"> IMDb, Kitsu as fallback</label>
        <label><input type="radio" name="idMode" value="kitsu"> Kitsu, IMDb as fallback</label>
        <p class="sub">IMDb works with Cinemeta out of the box. Kitsu gives anime-style episode numbering and needs the Anime Kitsu addon for details.</p>
      </div>
      <div class="opt">
        <div class="title">Content</div>
        <label><input type="checkbox" id="provideMeta"> Provide title details pages</label>
        <p class="sub">Lets Nuvio and Stremio open every title without Cinemeta or another details addon. Turn it off only if another addon already does this.</p>
        <label><input type="checkbox" id="showAdult"> Include adult (18+) titles</label>
      </div>
    </div>
    </div>
    <div class="card">
      <div class="ctitle">Filters</div>
      <p class="hint">Apply to discovery rows (trending, popular, seasonal, imported rows…). Your own lists are never filtered.</p>
      <div class="opt">
        <label><input type="checkbox" id="hideSeen"> Hide titles I've completed or dropped</label>
        <label><input type="checkbox" id="hideKids"> Hide kids' shows</label>
        <label style="justify-content:space-between">Minimum score
          <select id="minScore" class="sel"><option value="0">Off</option><option value="6">6+</option><option value="6.5">6.5+</option><option value="7">7+</option><option value="7.5">7.5+</option><option value="8">8+</option><option value="8.5">8.5+</option></select>
        </label>
        <p class="sub" style="margin:4px 0 0">Hiding seen titles uses your Simkl, WeTrakr, AniList and MAL lists. Titles without a score yet (new shows) are kept.</p>
      </div>
    </div>
    <div class="card" id="shareCard" hidden>
      <div class="ctitle">Share a template</div>
      <p class="hint">A link that copies your rows, your own rows and your preferences, with none of your keys or accounts. The other person connects their own accounts and saves.</p>
      <div class="opt">
        <label><input type="checkbox" id="shareImports"> Include my imported addons</label>
        <p class="sub" style="margin:0 0 6px 30px">Some addon links (Xperience, for example) are tied to your account there.</p>
        <label><input type="checkbox" id="shareUsers"> Include my AniList and MAL usernames</label>
      </div>
      <div class="row" style="margin-top:10px"><button type="button" class="primary" id="shareGo">Make the link</button></div>
      <div class="url" id="shareLink" style="margin-top:12px"></div>
      <div class="links" id="shareLinks" hidden><a href="#" id="shareCopy">Copy link</a></div>
    </div>
    <div class="card">
      <div class="ctitle">Use this page as an app</div>
      <p class="hint" id="appHint">On iPhone: open this page in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon. The app keeps its own storage, so it asks for your edit code once.</p>
    </div>
    <div class="card" id="codeCard" hidden>
      <div class="ctitle">Edit code</div>
      <p class="hint">Needed to change these settings from another phone, browser or the home screen app.</p>
      <div class="row"><button type="button" id="showCode2">Show my edit code</button><a class="btn" href="/configure">Start new settings</a></div>
    </div>
  </section>

  <div class="savebar" id="saveBar" hidden><span id="saveText">Unsaved changes</span><button type="button" class="primary" id="saveBtn">Save</button></div>
  <nav class="bottom"><button type="button" data-go="home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg><span>Home</span></button><button type="button" data-go="accounts"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg><span>Accounts</span></button><button type="button" data-go="rows"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1.5"/><rect x="3" y="10" width="18" height="4" rx="1.5"/><rect x="3" y="16" width="18" height="4" rx="1.5"/></svg><span>Rows</span></button><button type="button" data-go="addons"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M17 13v8M13 17h8"/></svg><span>Addons</span></button><button type="button" data-go="settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg><span>Settings</span></button></nav>
</main>
<div class="overlay" id="codeBox" hidden>
  <div class="modal">
    <h3>Your edit code</h3>
    <p>Your link is saved. Keep this code somewhere safe, for example in your notes or password manager. You need it to change these settings from another phone or browser. Anyone who has it can change your settings.</p>
    <div class="code" id="codeText"></div>
    <div class="row"><button type="button" id="codeCopy">Copy code</button><button type="button" class="primary" id="codeDone">Done</button></div>
  </div>
</div>
<div class="overlay" id="nuvioBox" hidden>
  <div class="modal">
    <h3>Send to Nuvio</h3>
    <div id="nvSignin" hidden>
      <p>Sign in with your Nuvio account. Your email and password go straight from this page to Nuvio; the addon server never sees them. Only Nuvio's sign-in token is kept on this device, so next time you can send in one tap.</p>
      <input type="text" id="nvEmail" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Nuvio email">
      <input type="password" id="nvPass" autocomplete="current-password" placeholder="Nuvio password" style="margin-top:8px">
      <div class="err" id="nvErr"></div>
      <div class="row" style="margin-top:14px"><button type="button" id="nvCancel">Cancel</button><button type="button" class="primary" id="nvGo">Sign in</button></div>
    </div>
    <div id="nvMain" hidden>
      <p id="nvWho"></p>
      <div id="nvProfiles"></div>
      <div class="pin" id="nvState">Loading…</div>
      <div class="err" id="nvErr2"></div>
      <div class="row" style="margin-top:14px"><button type="button" id="nvClose">Close</button><button type="button" class="primary" id="nvPush" disabled>Add to Nuvio</button></div>
      <div id="nvColl" hidden style="margin-top:18px;border-top:1px solid var(--line);padding-top:14px">
        <h3 style="font-size:17px;margin:0 0 6px">Collections in <span id="nvCollProfile">this profile</span></h3>
        <p style="margin:0 0 8px">What Nuvio has saved for this profile. Changes here go straight to your Nuvio account.</p>
        <ul class="sumlist" id="nvCollList"></ul>
        <h3 style="font-size:17px;margin:16px 0 6px">Anime collection</h3>
        <p style="margin:0 0 10px">Adds a collection to this profile's home screen, with one folder per row, in your order. Your other collections stay as they are.</p>
        <label class="tick" style="margin:0 0 6px"><input type="checkbox" id="nvPin" checked> Pin it to the top of the home screen</label>
        <label style="display:flex;justify-content:space-between;align-items:center;color:var(--text);font-size:14px;margin:6px 0">Folders
          <select id="nvFolders" class="sel"><option value="6">First 6 rows</option><option value="10" selected>First 10 rows</option><option value="15">First 15 rows</option><option value="99">All rows</option></select>
        </label>
        <div class="pin" id="nvCollState" hidden></div>
        <div class="row" style="margin-top:10px"><button type="button" class="primary" id="nvCollGo">Create collection</button></div>
      </div>
      <p style="margin:14px 0 0;font-size:12px"><a href="#" id="nvOut">Sign out of Nuvio on this device</a></p>
    </div>
  </div>
</div>
<div class="overlay" id="builderBox" hidden>
  <div class="modal" style="max-height:90vh;overflow:auto">
    <h3 id="bTitle">Create your own row</h3>
    <div class="seg" id="bType"><button type="button" data-v="series" class="on">Series</button><button type="button" data-v="movie">Movies</button></div>
    <label for="bGenre">Genre</label><select id="bGenre" class="sel wide"></select>
    <label for="bTag">Theme</label><select id="bTag" class="sel wide"></select>
    <label for="bSort">Sort by</label>
    <select id="bSort" class="sel wide"><option value="trending">Trending now</option><option value="popular">Most popular</option><option value="score">Highest rated</option><option value="newest">Newest</option></select>
    <label for="bWhen">When</label>
    <select id="bWhen" class="sel wide"><option value="any">Any time</option><option value="season">This season</option><option value="next">Next season</option><option value="year">A specific year</option></select>
    <input type="text" id="bYear" inputmode="numeric" placeholder="Year, for example 2019" hidden style="margin-top:8px">
    <label for="bName">Row name</label><input type="text" id="bName" autocomplete="off">
    <div class="err" id="bErr"></div>
    <div class="row" style="margin-top:14px"><button type="button" id="bDelete" hidden style="margin-right:auto;color:var(--bad)">Delete</button><button type="button" id="bCancel">Cancel</button><button type="button" class="primary" id="bSave">Add row</button></div>
  </div>
</div>
<div class="overlay" id="unlockBox" hidden>
  <div class="modal">
    <h3>Enter your edit code</h3>
    <p id="unlockText">This browser has not been used to edit these settings yet. Enter the edit code you got when you saved them. The addon keeps working in your apps either way.</p>
    <input type="text" id="unlockInput" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX">
    <div class="err" id="unlockErr"></div>
    <div class="row" style="margin-top:14px"><a class="btn" href="/configure">Start new settings</a><button type="button" class="primary" id="unlockGo">Unlock</button></div>
  </div>
</div>
<div class="toast" id="toast">Copied. In Nuvio: Settings, Addons, paste.</div>

<script type="application/json" id="catalogData">${safeJson(cats)}</script>
<script type="application/json" id="configData">${safeJson(cfg)}</script>
<script type="application/json" id="serverData">${safeJson(server)}</script>
<script type="application/json" id="profileData">${safeJson(profile)}</script>
<script type="application/json" id="builderData">${safeJson({ genres: ANILIST_GENRES, tags: BUILDER_TAGS, template })}</script>
<script>
${frClientScript()}
</script>
<script>
// Eye button on every password field, to see what you type.
(() => {
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  document.querySelectorAll('input[type=password]').forEach((inp) => {
    const wrap = document.createElement('span');
    wrap.className = 'pw';
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'eye'; b.innerHTML = EYE; b.title = 'Show';
    b.setAttribute('aria-label', 'Show password');
    b.onclick = () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.innerHTML = show ? EYE_OFF : EYE; b.classList.toggle('on', show);
      b.title = show ? 'Hide' : 'Show';
    };
    wrap.appendChild(b);
  });
})();
</script>
<script>
window.__start = (CFG, EDIT_CODE) => {
  const CATS = JSON.parse(document.getElementById('catalogData').textContent);
  const PROFILE = JSON.parse(document.getElementById('profileData').textContent);
  const BUILD = JSON.parse(document.getElementById('builderData').textContent);
  for (const r of CFG.customRows || []) CATS.push({ id: r.id, name: r.name, type: r.type, group: 'custom', spec: r, needs: null });
  const SERVER = JSON.parse(document.getElementById('serverData').textContent);
  const FIELD_LABEL = { malClientId: 'MAL Client ID', malUser: 'your MAL username', anilistUser: 'your AniList username',
    anilistToken: 'AniList token', simklClientId: 'Simkl app ID', simklToken: 'Simkl connected', simklRefresh: 'Simkl connected', tvdbKey: 'a TVDB key', torboxKey: 'a TorBox key', wetrakrConn: 'WeTrakr connected', wetrakrServer: 'WeTrakr set up on the server', mdblistKey: 'an MDBList key', extUrl: 'an imported addon' };
  const FIELDS = ['anilistUser', 'anilistToken', 'malClientId', 'malUser', 'simklClientId', 'simklToken', 'simklRefresh', 'tvdbKey', 'tvdbPin', 'torboxKey', 'wetrakrConn', 'mdblistKey'];
  const $ = (id) => document.getElementById(id);

  // Order: enabled catalogs in saved order first, then the rest.
  const enabled = new Set(CFG.catalogs || []);
  // Imported catalogs (ids starting with "x~") are added once their addon is loaded.
  let order = [...(CFG.catalogs || []), ...CATS.filter((c) => !enabled.has(c.id)).map((c) => c.id)];

  for (const f of FIELDS) if (CFG[f]) $(f).value = CFG[f];
  document.querySelector('input[name=idMode][value=' + (CFG.idMode || 'imdb') + ']').checked = true;
  // One language setting: this page (English or French) and titles, summaries and row names in the apps.
  const freshPage = !PROFILE && !BUILD.template && location.pathname === '/configure' && !CFG.metaLang;
  $('metaLangSel').value = CFG.metaLang || (freshPage && /^fr/i.test(navigator.language || '') ? 'fr' : 'english');
  $('romaji').checked = CFG.titleLang === 'romaji';
  const applyLang = () => {
    $('romajiRow').hidden = $('metaLangSel').value !== 'english';
    if (window.__setLang) window.__setLang($('metaLangSel').value === 'fr' ? 'fr' : 'en');
  };
  applyLang();
  $('metaLangSel').addEventListener('change', applyLang);
  $('tbAudio').value = CFG.tbAudio || 'any'; $('tbSubs').value = CFG.tbSubs || 'any'; $('tbOnly').checked = !!CFG.tbOnly;
  $('showAdult').checked = !!CFG.showAdult;
  $('provideMeta').checked = CFG.provideMeta !== false;
  $('extTiles').checked = CFG.extTiles !== false;
  $('torboxStreams').checked = CFG.torboxStreams !== false;
  $('mdblistAnimeOnly').checked = CFG.mdblistAnimeOnly !== false;
  $('hideSeen').checked = !!CFG.hideSeen;
  $('watchSync').checked = !!CFG.watchSync;
  $('hideKids').checked = !!CFG.hideKids;
  $('minScore').value = String(CFG.minScore || 0);

  const val = (f) => ($(f) ? $(f).value.trim() : '');
  const has = (f) => !!val(f) || !!SERVER[f];
  const meets = (c) => !c.needs || c.needs.some((alt) => alt.every(has));
  const needText = (c) => 'Needs ' + c.needs.map((alt) => alt.filter((f) => f !== 'wetrakrServer').map((f) => FIELD_LABEL[f] || f).join(' + ') || 'server setup').join(' or ');

  const GROUPS = [
    ['mine', 'Your shows', '#0b3d2e', '#2fd18b'], ['custom', 'Your own rows', '#5a2a00', '#ffb347'],
    ['anilist', 'AniList', '#0f2a44', '#02a9ff'], ['mal', 'MyAnimeList', '#1d3170', '#2e51a2'], ['simkl', 'Simkl', '#101010', '#555'],
    ['wetrakr', 'WeTrakr', '#4c1d95', '#0ea5a4'], ['byw', 'Because you watched', '#7a2a12', '#ff8a3d'], ['mdblist', 'MDBList', '#1e3a6e', '#3a6db0'],
    ['mdb', 'MDBList lists', '#1e3a6e', '#3a6db0'], ['torbox', 'TorBox', '#05140d', '#127a4c'], ['tvdb', 'TVDB', '#123524', '#3c8d5a'],
    ['search', 'Search', '#333', '#777'], ['ext', 'Imported addon', '#3a1430', '#b0306a'],
  ];
  const GROUP_NAME = Object.fromEntries(GROUPS.map((g) => [g[0], g[1]]));
  // Which card to open when a locked row is tapped.
  const CARD_OF_FIELD = { anilistUser: 'anilist', anilistToken: 'anilist', malUser: 'mal', malClientId: 'mal', simklToken: 'simkl', simklRefresh: 'simkl',
    simklClientId: 'simkl', tvdbKey: 'tvdb', torboxKey: 'torbox', wetrakrConn: 'wetrakr', wetrakrServer: 'wetrakr', mdblistKey: 'mdblist', extUrl: 'ext' };
  const typeLabel = (c) => (c.type === 'movie' ? 'Movies' : c.type === 'series' ? 'Series' : c.type);
  const rowName = (c) => c.name + (c.group === 'search' ? ' (' + (c.type === 'movie' ? 'movies' : 'series') + ')' : '');
  const sourceName = (c) => (c.group.startsWith('ext') ? (c.source || 'Imported addon') : GROUP_NAME[c.group] || c.group);
  function openCard(svc) {
    const card = $('card-' + svc);
    if (!card) return;
    const where = CARD_PLACE[svc] || ['accounts', 'trackers'];
    go(where[0], where[1]);
    card.open = true;
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- screens and sub-tabs (#view or #view/sub in the address) -------------
  const CARD_PLACE = { anilist: ['accounts', 'trackers'], mal: ['accounts', 'trackers'], simkl: ['accounts', 'trackers'], wetrakr: ['accounts', 'trackers'],
    mdblist: ['accounts', 'lists'], tvdb: ['accounts', 'lists'], torbox: ['accounts', 'playback'], ext: ['addons'] };
  function go(view, sub, noHash) {
    if (!document.querySelector('.view[data-view="' + view + '"]')) view = 'home';
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.dataset.view === view));
    document.querySelectorAll('nav.bottom button').forEach((b) => b.classList.toggle('on', b.dataset.go === view));
    const tabs = document.querySelector('.tabs[data-tabs="' + view + '"]');
    if (tabs) {
      const subs = [...tabs.querySelectorAll('button')].map((b) => b.dataset.sub);
      if (!subs.includes(sub)) sub = tabs.dataset.last || subs[0];
      tabs.dataset.last = sub;
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.sub === sub));
      document.querySelectorAll('[data-panel^="' + view + ':"]').forEach((pnl) => pnl.classList.toggle('on', pnl.dataset.panel === view + ':' + sub));
    }
    if (!noHash) history.replaceState(null, '', '#' + view + (tabs ? '/' + sub : ''));
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  document.querySelectorAll('.tabs').forEach((t) => t.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => go(t.dataset.tabs, b.dataset.sub))));
  const SUMMARY = [['anilist', 'AniList'], ['mal', 'MyAnimeList'], ['simkl', 'Simkl'], ['wetrakr', 'WeTrakr'], ['mdblist', 'MDBList'], ['torbox', 'TorBox'], ['tvdb', 'TVDB'], ['ext', 'Other addons']];
  for (const [svc, name] of SUMMARY) {
    const card = $('card-' + svc);
    const li = document.createElement('li');
    li.innerHTML = '<span class="sw"></span><span class="nm"></span><span class="st" id="sum-' + svc + '"><span class="dot"></span><span class="t">Not connected</span></span>';
    li.querySelector('.sw').setAttribute('style', card ? card.getAttribute('style') : '');
    li.querySelector('.nm').textContent = name;
    li.onclick = () => openCard(svc);
    $('sumAccounts').appendChild(li);
  }
  { const [v, sub] = (location.hash.slice(1) || 'home').split('/'); go(v, sub, true); }

  const previews = new Map(); // row id -> 'loading' | metas | error string
  function renderRows() {
    const ul = $('rows');
    ul.innerHTML = '';
    const mine = order.filter((id) => enabled.has(id) && CATS.some((c) => c.id === id));
    $('rowCount').textContent = mine.length ? '(' + mine.length + ')' : '';
    $('sumRowCount').textContent = mine.length;
    if (!mine.length) {
      ul.innerHTML = '<li class="empty">No rows yet. Add some under Add rows.</li>';
      return;
    }
    mine.forEach((id, idx) => {
      const c = CATS.find((x) => x.id === id);
      const ok = meets(c);
      const li = document.createElement('li');
      li.dataset.id = id;
      li.innerHTML = '<span class="handle" title="Drag to move">⋮⋮</span><span class="num"></span><div class="info"><div class="name"></div><div class="meta"></div></div>' +
        (c.group === 'custom' ? '<button type="button" class="iconbtn" title="Edit">✎</button>' : '') +
        '<button type="button" class="iconbtn" title="Remove">✕</button>';
      li.querySelector('.num').textContent = idx + 1;
      li.querySelector('.name').textContent = rowName(c);
      const meta = li.querySelector('.meta');
      meta.textContent = sourceName(c) + ' · ' + typeLabel(c) + (previews.has(id) ? '' : ' · tap to preview');
      if (!ok) { li.className = 'idle'; const w = document.createElement('span'); w.className = 'warn'; w.textContent = 'Not shown yet: ' + (c.needs && c.needs.length > 2 ? 'connect AniList, MAL, Simkl or WeTrakr' : needText(c).replace(/^Needs/, 'needs')); meta.appendChild(w); }
      li.querySelector('[title=Remove]').onclick = () => { enabled.delete(id); previews.delete(id); renderAll(); update(); };
      const edit = li.querySelector('[title=Edit]');
      if (edit) edit.onclick = () => openBuilder(c);
      li.querySelector('.info').onclick = () => togglePreview(id);
      li.querySelector('.handle').addEventListener('pointerdown', (e) => startDrag(e, li));
      ul.appendChild(li);
      if (previews.has(id)) ul.appendChild(previewRow(id));
    });
  }

  // ---- row previews ----------------------------------------------------------
  function previewRow(id) {
    const li = document.createElement('li');
    li.className = 'prevrow';
    const box = document.createElement('div');
    box.className = 'preview';
    const p = previews.get(id);
    if (p === 'loading') box.innerHTML = '<div class="msg">Loading…</div>';
    else if (typeof p === 'string') box.innerHTML = '<div class="msg"></div>', box.firstChild.textContent = p;
    else if (!p.length) box.innerHTML = '<div class="msg">Nothing in this row right now.</div>';
    else for (const m of p) {
      const d = document.createElement('div');
      d.className = 'p';
      d.innerHTML = '<img loading="lazy" alt=""><span></span>';
      if (m.poster) d.querySelector('img').src = m.poster;
      d.querySelector('span').textContent = m.name;
      box.appendChild(d);
    }
    li.appendChild(box);
    return li;
  }
  async function togglePreview(id) {
    if (previews.has(id)) { previews.delete(id); renderRows(); return; }
    previews.set(id, 'loading'); renderRows();
    try {
      const r = await fetch('/api/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: collect(), id, type: (CATS.find((c) => c.id === id) || {}).type }) });
      const d = await r.json();
      if (previews.has(id)) previews.set(id, d.metas || []);
    } catch (e) {
      if (previews.has(id)) previews.set(id, 'Could not load the preview.');
    }
    renderRows();
  }

  // ---- drag to reorder ---------------------------------------------------------
  let drag = null;
  function startDrag(e, li) {
    e.preventDefault();
    const ul = $('rows');
    [...ul.querySelectorAll('li.prevrow')].forEach((x) => x.remove());
    const rect = li.getBoundingClientRect();
    const ph = document.createElement('li');
    ph.className = 'ph';
    ph.style.height = rect.height + 'px';
    li.after(ph);
    li.classList.add('dragging');
    li.style.position = 'fixed'; li.style.left = rect.left + 'px'; li.style.top = rect.top + 'px'; li.style.width = rect.width + 'px';
    drag = { li, ph, dy: e.clientY - rect.top, ul };
    li.setPointerCapture && li.querySelector('.handle').setPointerCapture(e.pointerId);
    const place = (y) => {
      drag.li.style.top = (y - drag.dy) + 'px';
      const others = [...drag.ul.querySelectorAll('li:not(.dragging):not(.ph)')];
      let placed = false;
      for (const o of others) {
        const r = o.getBoundingClientRect();
        if (y < r.top + r.height / 2) { o.before(drag.ph); placed = true; break; }
      }
      if (!placed) drag.ul.appendChild(drag.ph);
    };
    const move = (ev) => { if (drag) { drag.y = ev.clientY; place(ev.clientY); } };
    // Keep scrolling while the finger rests near the top or bottom edge.
    const tick = () => {
      if (!drag) return;
      const y = drag.y == null ? e.clientY : drag.y;
      const top = 130, bottom = window.innerHeight - 170;
      const v = y < top ? -Math.ceil((top - y) / 6) : y > bottom ? Math.ceil((y - bottom) / 6) : 0;
      if (v) { window.scrollBy(0, v); place(y); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const end = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', end);
      document.removeEventListener('pointercancel', end);
      if (!drag) return;
      drag.ph.replaceWith(drag.li);
      const ids = [...drag.ul.querySelectorAll('li[data-id]')].map((x) => x.dataset.id);
      drag = null;
      // New order: the dragged rows in their new order, then everything else as before.
      order = [...ids, ...order.filter((id) => !ids.includes(id))];
      renderAll(); update();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  }

  const openGroups = new Set();
  function renderLib() {
    const box = $('lib');
    const q = $('libSearch').value.trim().toLowerCase();
    box.innerHTML = '';
    const keys = [...new Set([...GROUPS.map((g) => g[0]), ...CATS.map((c) => c.group)])];
    let shown = 0;
    for (const key of keys) {
      let items = CATS.filter((c) => c.group === key);
      if (!items.length) continue;
      const total = items.length;
      const onCount = items.filter((c) => enabled.has(c.id)).length;
      if (q) items = items.filter((c) => rowName(c).toLowerCase().includes(q));
      if (!items.length) continue;
      shown++;
      const g = GROUPS.find((x) => x[0] === key) || (key.startsWith('ext') ? [key, 'Imported addon', '#3a1430', '#b0306a'] : [key, key, '#333', '#777']);
      const det = document.createElement('details');
      det.className = 'group';
      det.style.setProperty('--g1', g[2]); det.style.setProperty('--g2', g[3]);
      det.open = !!q || openGroups.has(key);
      det.addEventListener('toggle', () => { if (!q) det.open ? openGroups.add(key) : openGroups.delete(key); });
      det.innerHTML = '<summary><span class="swatch"></span><span class="gname"></span><span class="gcount"></span><span class="gchev"></span></summary><ul class="lib"></ul>';
      det.querySelector('.gname').textContent = key.startsWith('ext') ? (items[0].source || g[1]) : g[1];
      det.querySelector('.gcount').textContent = onCount + ' of ' + total + ' on';
      const ul = det.querySelector('ul');
      for (const c of items) {
        const ok = meets(c);
        const on = enabled.has(c.id);
        const li = document.createElement('li');
        if (!ok) li.className = 'locked';
        li.innerHTML = '<div class="name"><span></span><span class="t"></span></div>';
        li.querySelector('.name span').textContent = rowName(c);
        li.querySelector('.t').textContent = typeLabel(c);
        if (!ok) {
          const n = document.createElement('span'); n.className = 'need'; n.textContent = needText(c);
          li.querySelector('.name').appendChild(n);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'addbtn' + (on ? ' on' : '');
        btn.textContent = on ? '✓' : '+';
        btn.title = on ? 'Remove from your rows' : 'Add to your rows';
        btn.onclick = () => {
          if (on) enabled.delete(c.id);
          else { enabled.add(c.id); order = [...order.filter((x) => x !== c.id && enabled.has(x)), c.id, ...order.filter((x) => x !== c.id && !enabled.has(x))]; }
          renderAll(); update();
        };
        if (c.group === 'custom') {
          const ed = document.createElement('button');
          ed.type = 'button'; ed.className = 'setup'; ed.textContent = 'Edit';
          ed.onclick = () => openBuilder(c);
          li.appendChild(ed);
        }
        if (!ok) {
          const field = c.needs[0].find((f) => !has(f));
          const svc = CARD_OF_FIELD[field];
          if (svc && !(field === 'wetrakrServer')) {
            const set = document.createElement('button');
            set.type = 'button'; set.className = 'setup'; set.textContent = 'Set up';
            set.onclick = () => openCard(svc);
            li.appendChild(set);
          }
        }
        li.appendChild(btn);
        ul.appendChild(li);
      }
      box.appendChild(det);
    }
    if (!shown) box.innerHTML = '<div class="empty">No row matches "' + q.replace(/[<>&"]/g, '') + '".</div>';
  }
  function renderAll() { renderRows(); renderLib(); }
  const renderCats = renderAll;
  $('libSearch').addEventListener('input', renderLib);

  function collect() {
    const cfg = {
      // Imported rows stay picked while their addon is still loading (or briefly down).
      catalogs: order.filter((id) => enabled.has(id) && (CATS.some((c) => c.id === id) || (id.startsWith('x.') && addons.some((a) => !a.tag || id.startsWith('x.' + a.tag + '~'))))),
      idMode: document.querySelector('input[name=idMode]:checked').value,
      titleLang: $('metaLangSel').value === 'english' && $('romaji').checked ? 'romaji' : 'english',
      metaLang: ['fr', 'es', 'de', 'it', 'pt'].includes($('metaLangSel').value) ? $('metaLangSel').value : undefined,
      tbAudio: $('tbAudio').value, tbSubs: $('tbSubs').value, tbOnly: $('tbOnly').checked,
      showAdult: $('showAdult').checked,
      provideMeta: $('provideMeta').checked,
      extTiles: $('extTiles').checked,
      torboxStreams: $('torboxStreams').checked,
      mdblistAnimeOnly: $('mdblistAnimeOnly').checked,
      mdblistLists: CATS.filter((c) => c.group === 'mdb' && enabled.has(c.id)).map((c) => ({ ref: c.ref, name: c.listName, media: c.media })),
      extUrls: addons.map((a) => a.url),
      customRows: CATS.filter((c) => c.group === 'custom').map((c) => c.spec),
      hideSeen: $('hideSeen').checked,
      watchSync: $('watchSync').checked,
      hideKids: $('hideKids').checked,
      minScore: Number($('minScore').value) || 0,
    };
    for (const f of FIELDS) if (val(f)) cfg[f] = val(f);
    return cfg;
  }

  // ---- saving -------------------------------------------------------------
  let profileId = PROFILE && PROFILE.id, editCode = EDIT_CODE || '', manifestUrl = '', savedSnap = '', saving = false;
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let timer;
  function update() {
    clearTimeout(timer);
    timer = setTimeout(refreshInstall, 150);
  }
  function refreshInstall() {
    const dirty = JSON.stringify(collect()) !== savedSnap;
    const btn = $('saveBtn');
    if (profileId) {
      manifestUrl = location.origin + '/p.' + profileId + '/manifest.json';
      $('url').textContent = manifestUrl;
      $('installHint').textContent = 'Your permanent link. Saved changes reach your apps by themselves.';
      $('installBtns').hidden = false; $('installLinks').hidden = false;
      $('showCode').hidden = !editCode; $('codeCard').hidden = !editCode; $('shareCard').hidden = !editCode;
      $('installStremio').href = manifestUrl.replace(/^https?:/, 'stremio:');
      $('installWeb').href = 'https://web.stremio.com/#/addons?addon=' + encodeURIComponent(manifestUrl);
      if (!saving) {
        $('saveBar').hidden = !dirty;
        $('saveText').textContent = 'Unsaved changes';
        btn.textContent = 'Save'; btn.disabled = false;
      }
    } else if (!saving) {
      $('saveBar').hidden = false;
      $('saveText').textContent = 'Not saved yet';
      btn.textContent = 'Save and get my link'; btn.disabled = false;
    }
  }
  function toast(text, bad) {
    const t = $('toast');
    t.textContent = text; t.classList.toggle('bad', !!bad); t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200);
  }
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || ('Error ' + r.status));
    return d;
  }
  function showCodeBox() { $('codeText').textContent = editCode; $('codeBox').hidden = false; }
  $('showCode').onclick = (e) => { e.preventDefault(); showCodeBox(); };
  $('showCode2').onclick = showCodeBox;
  $('codeDone').onclick = () => { $('codeBox').hidden = true; };
  $('codeCopy').onclick = async () => { try { await navigator.clipboard.writeText(editCode); toast('Code copied'); } catch { toast('Select the code and copy it', true); } };
  $('saveBtn').onclick = async () => {
    const config = collect();
    const btn = $('saveBtn');
    saving = true; btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (!profileId) {
        const d = await post('/api/profile/create', { config });
        profileId = d.id; editCode = d.code;
        store.set('ac-edit-' + profileId, editCode);
        history.replaceState(null, '', '/p.' + profileId + '/configure' + location.hash);
        const ml = document.querySelector('link[rel=manifest]'); if (ml) ml.href = '/p.' + profileId + '/app.webmanifest';
        savedSnap = JSON.stringify(config);
        saving = false; refreshInstall();
        showCodeBox();
      } else {
        await post('/api/profile/save', { id: profileId, code: editCode, config });
        savedSnap = JSON.stringify(config);
        toast('Saved. Your apps get the changes on their next refresh.');
        $('saveBar').hidden = true;
      }
    } catch (e) {
      toast(e.message, true);
    }
    saving = false; refreshInstall();
  };
  if (!profileId) $('importBox').hidden = false;
  $('importGo').onclick = async () => {
    $('importErr').textContent = '';
    try {
      const d = await post('/api/profile/import', { link: $('importLink').value });
      store.set('ac-edit-' + d.id, d.code);
      store.set('ac-new-code', d.code);
      location.href = '/p.' + d.id + '/configure';
    } catch (e) { $('importErr').textContent = e.message; }
  };
  // ---- row builder -------------------------------------------------------------
  let editing = null;
  const fillSelect = (sel, any, list) => { sel.innerHTML = ''; [[ '', any ], ...list.map((x) => [x, x])].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }); };
  fillSelect($('bGenre'), 'Any genre', BUILD.genres);
  fillSelect($('bTag'), 'Any theme', BUILD.tags);
  let bType = 'series', nameTouched = false;
  function setType(t) { bType = t; $('bType').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); autoName(); }
  $('bType').querySelectorAll('button').forEach((b) => (b.onclick = () => setType(b.dataset.v)));
  function autoName() {
    if (nameTouched) return;
    const fr = window.__uiLang === 'fr';
    const opt = (id) => ($(id).value ? $(id).selectedOptions[0].textContent : '');
    const sort = (fr ? { trending: 'Tendances', popular: 'Populaires', score: 'Mieux notés', newest: 'Nouveautés' } : { trending: 'Trending', popular: 'Popular', score: 'Top rated', newest: 'New' })[$('bSort').value];
    const what = [opt('bTag'), opt('bGenre')].filter(Boolean).join(' ');
    const parts = fr
      ? [sort, (what ? what.toLowerCase() : 'anime') + (bType === 'movie' ? ' (films)' : '')]
      : [sort, (what || 'anime') + (bType === 'movie' ? ' movies' : '')];
    const w = $('bWhen').value;
    if (w === 'season') parts.push(fr ? 'de la saison' : 'this season');
    if (w === 'next') parts.push(fr ? 'de la saison prochaine' : 'next season');
    if (w === 'year' && $('bYear').value) parts.push('(' + $('bYear').value + ')');
    $('bName').value = parts.join(' ');
  }
  ['bGenre', 'bTag', 'bSort'].forEach((f) => $(f).addEventListener('change', autoName));
  $('bWhen').addEventListener('change', () => { $('bYear').hidden = $('bWhen').value !== 'year'; autoName(); });
  $('bYear').addEventListener('input', autoName);
  $('bName').addEventListener('input', () => { nameTouched = true; });
  function openBuilder(c) {
    editing = c || null;
    const sp = c ? c.spec : {};
    nameTouched = !!c;
    $('bTitle').textContent = c ? 'Edit your row' : 'Create your own row';
    $('bSave').textContent = c ? 'Save row' : 'Add row';
    $('bDelete').hidden = !c;
    $('bGenre').value = sp.genre || ''; $('bTag').value = sp.tag || ''; $('bSort').value = sp.sort || 'trending';
    $('bWhen').value = sp.when || 'any'; $('bYear').value = sp.year || ''; $('bYear').hidden = $('bWhen').value !== 'year';
    $('bErr').textContent = '';
    setType(sp.type || 'series');
    if (c) $('bName').value = sp.name; else autoName();
    $('builderBox').hidden = false;
  }
  $('newRowBtn').onclick = () => openBuilder(null);
  $('bCancel').onclick = () => { $('builderBox').hidden = true; };
  $('bDelete').onclick = () => {
    if (!editing) return;
    const i = CATS.indexOf(editing);
    if (i >= 0) CATS.splice(i, 1);
    enabled.delete(editing.id); order = order.filter((x) => x !== editing.id);
    $('builderBox').hidden = true; renderAll(); update();
  };
  $('bSave').onclick = () => {
    const year = Number($('bYear').value);
    if ($('bWhen').value === 'year' && !(year >= 1960 && year <= 2100)) { $('bErr').textContent = 'Type a year, for example 2019.'; return; }
    const spec = {
      id: editing ? editing.id : 'cr~' + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, 'x').padEnd(8, 'x'),
      name: ($('bName').value.trim() || 'My row').slice(0, 60), type: bType,
      genre: $('bGenre').value || undefined, tag: $('bTag').value || undefined,
      sort: $('bSort').value, when: $('bWhen').value, year: $('bWhen').value === 'year' ? year : undefined,
    };
    if (editing) { editing.spec = spec; editing.name = spec.name; editing.type = spec.type; previews.delete(spec.id); }
    else {
      CATS.push({ id: spec.id, name: spec.name, type: spec.type, group: 'custom', spec, needs: null });
      enabled.add(spec.id);
      order = [...order.filter((x) => enabled.has(x) && x !== spec.id), spec.id, ...order.filter((x) => !enabled.has(x))];
    }
    $('builderBox').hidden = true;
    renderAll(); update();
    toast(editing ? 'Row updated' : 'Row added at the end of your rows');
  };

  // ---- status card on Home -----------------------------------------------------
  const ago = (iso) => { const h = Math.round((Date.now() - Date.parse(iso)) / 3600e3); return h < 1 ? 'less than an hour ago' : h < 48 ? h + ' h ago' : Math.round(h / 24) + ' days ago'; };
  async function loadStatus() {
    const cfg = collect();
    if (!(cfg.extUrls || []).length && !cfg.wetrakrConn) { $('statusCard').hidden = true; return; }
    try {
      const r = await fetch('/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: cfg }) });
      const d = await r.json();
      const ul = $('statusList');
      ul.innerHTML = '';
      const line = (name, state, text) => {
        const li = document.createElement('li');
        li.innerHTML = '<span class="nm"></span><span class="st"><span class="dot"></span><span class="t"></span></span>';
        li.querySelector('.nm').textContent = name;
        li.querySelector('.st').className = 'st ' + state;
        li.querySelector('.t').textContent = text;
        ul.appendChild(li);
      };
      for (const i of d.imports || []) {
        const backup = i.backupAt ? 'backup ' + ago(i.backupAt) : 'no backup';
        line(i.name, i.up ? 'ok' : 'bad', (i.up ? 'Working' : 'Not answering (' + i.error + '), stand-ins in use') + ' · ' + backup);
      }
      const w = d.wetrakr;
      if (w && w.remaining != null) line('WeTrakr', w.remaining > 100 ? 'ok' : 'bad', w.remaining + ' of ' + w.limit + ' requests left today');
      else if (w) line('WeTrakr', w.ok ? 'ok' : 'bad', w.ok ? 'Connected' : 'Not answering');
      $('statusCard').hidden = !ul.children.length;
    } catch {
      $('statusCard').hidden = true;
    }
  }

  // ---- share a template --------------------------------------------------------
  $('shareGo').onclick = async () => {
    $('shareGo').disabled = true;
    try {
      const d = await post('/api/template/create', { id: profileId, code: editCode, imports: $('shareImports').checked, usernames: $('shareUsers').checked });
      $('shareLink').textContent = d.link; $('shareLinks').hidden = false;
      $('shareCopy').onclick = async (e) => { e.preventDefault(); try { await navigator.clipboard.writeText(d.link); toast('Link copied'); } catch { toast('Select the link and copy it', true); } };
      toast('Link ready. It reflects your saved settings.');
    } catch (e) { toast(e.message, true); }
    $('shareGo').disabled = false;
  };
  if (BUILD.template && !profileId) $('templateNote').hidden = false;

  // ---- send to Nuvio (official Nuvio API, called from this page only) ---------
  const NUVIO = 'https://api.nuvio.tv';
  const NKEY = 'sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';
  const nv = { access: '', refresh: store.get('ac-nuvio-refresh') || '', email: store.get('ac-nuvio-email') || '', profiles: [], rows: null, target: 0 };
  const errText = (d, status) => (d && (d.error_description || d.msg || d.message || d.error)) || ('Nuvio answered ' + status);
  async function nvAuth(body, grant) {
    const r = await fetch(NUVIO + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: NKEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(errText(d, r.status));
    nv.access = d.access_token; nv.refresh = d.refresh_token;
    store.set('ac-nuvio-refresh', nv.refresh);
    if (d.user && d.user.email) { nv.email = d.user.email; store.set('ac-nuvio-email', nv.email); }
  }
  async function nvFetch(path, opts, retried) {
    if (!nv.access) await nvAuth({ refresh_token: nv.refresh }, 'refresh_token');
    const r = await fetch(NUVIO + path, Object.assign({}, opts, { headers: { apikey: NKEY, 'Content-Type': 'application/json', Authorization: 'Bearer ' + nv.access } }));
    if (r.status === 401 && !retried) { nv.access = ''; return nvFetch(path, opts, true); }
    const text = await r.text();
    let d = null;
    try { d = text ? JSON.parse(text) : null; } catch {}
    if (!r.ok) throw new Error(errText(d, r.status));
    return d;
  }
  function nvSignOut() {
    nv.access = ''; nv.refresh = ''; nv.rows = null;
    try { localStorage.removeItem('ac-nuvio-refresh'); } catch {}
  }
  const baseUrlOf = (u) => String(u || '').trim().replace(/[/]manifest[.]json$/, '').replace(/[/]$/, '');
  const isOurs = (u) => baseUrlOf(u).startsWith(location.origin + '/');
  function nvShow(step) {
    $('nuvioBox').hidden = false;
    $('nvSignin').hidden = step !== 'signin';
    $('nvMain').hidden = step !== 'main';
  }
  async function openNuvio() {
    if (!profileId) { toast('Tap Save first, then send to Nuvio.', true); return; }
    $('nvErr').textContent = ''; $('nvErr2').textContent = '';
    if (!nv.refresh) { $('nvEmail').value = nv.email; nvShow('signin'); return; }
    nvShow('main');
    await nvLoadProfiles();
  }
  async function nvLoadProfiles() {
    $('nvWho').textContent = 'Signed in as ' + (nv.email || 'your Nuvio account') + '. Pick the profile to add Anime Catalogs to:';
    $('nvProfiles').innerHTML = '';
    $('nvState').textContent = 'Loading your profiles…';
    $('nvPush').disabled = true;
    try {
      nv.profiles = ((await nvFetch('/rest/v1/rpc/sync_pull_profiles', { method: 'POST', body: '{}' })) || []).sort((a, b) => a.profile_index - b.profile_index);
    } catch (e) {
      if (/expired|invalid|refresh/i.test(e.message)) { nvSignOut(); nvShow('signin'); $('nvErr').textContent = 'Your Nuvio sign-in expired. Sign in again.'; return; }
      $('nvState').textContent = ''; $('nvErr2').textContent = e.message; return;
    }
    if (!nv.profiles.length) nv.profiles = [{ profile_index: 1, name: 'Main', avatar_color_hex: '#888' }];
    const saved = Number(store.get('ac-nuvio-profile'));
    const pick = nv.profiles.find((p) => p.profile_index === saved) || nv.profiles.find((p) => /anim/i.test(p.name || '')) || nv.profiles[0];
    for (const p of nv.profiles) {
      const l = document.createElement('label');
      l.innerHTML = '<input type="radio" name="nvProfile"><span class="swatchdot"></span><span class="pn"></span><small></small>';
      l.querySelector('input').value = p.profile_index;
      l.querySelector('input').checked = p === pick;
      l.querySelector('.swatchdot').style.background = p.avatar_color_hex || '#888';
      l.querySelector('.pn').textContent = p.name || ('Profile ' + p.profile_index);
      if (p.uses_primary_addons && p.profile_index !== 1) l.querySelector('small').textContent = "uses the main profile's addons";
      l.querySelector('input').onchange = () => nvInspect(p);
      $('nvProfiles').appendChild(l);
    }
    await nvInspect(pick);
  }
  async function nvInspect(p) {
    store.set('ac-nuvio-profile', String(p.profile_index));
    nv.target = p.uses_primary_addons ? 1 : p.profile_index;
    nv.rows = null;
    $('nvPush').disabled = true;
    $('nvErr2').textContent = '';
    $('nvState').textContent = "Reading this profile's addons…";
    try {
      nv.rows = (await nvFetch('/rest/v1/addons?select=url,name,enabled,sort_order&profile_id=eq.' + nv.target + '&order=sort_order', { method: 'GET' })) || [];
    } catch (e) { $('nvState').textContent = ''; $('nvErr2').textContent = e.message; return; }
    const shared = nv.target !== p.profile_index ? "This profile uses the main profile's addons, so the change goes to the main profile. " : '';
    const exact = nv.rows.some((r) => baseUrlOf(r.url) === baseUrlOf(manifestUrl));
    const old = nv.rows.filter((r) => isOurs(r.url) && baseUrlOf(r.url) !== baseUrlOf(manifestUrl));
    const n = nv.rows.filter((r) => !isOurs(r.url)).length;
    const others = n === 1 ? '1 other addon stays' : n + ' other addons stay';
    if (exact && !old.length) {
      $('nvState').textContent = shared + 'Your permanent link is already installed in this profile. Saved changes reach Nuvio by themselves; close and reopen Nuvio to see them.';
      $('nvPush').textContent = 'Installed ✓';
      $('nvColl').hidden = false;
      nvListCollections();
      return;
    }
    $('nvColl').hidden = true;
    $('nvState').textContent = shared + (old.length
      ? 'An older Anime Catalogs link is installed here. It will be replaced by your permanent link, in the same place. Your ' + others + ' as they are.'
      : "Anime Catalogs will be added at the end of this profile's addons. Your " + others + ' as they are.');
    $('nvPush').textContent = old.length ? 'Replace in Nuvio' : 'Add to Nuvio';
    $('nvPush').disabled = false;
  }
  async function nvPush() {
    $('nvPush').disabled = true; $('nvErr2').textContent = '';
    $('nvState').textContent = 'Sending…';
    try {
      // Read again right before writing: the push replaces the whole list.
      const rows = (await nvFetch('/rest/v1/addons?select=url,name,enabled,sort_order&profile_id=eq.' + nv.target + '&order=sort_order', { method: 'GET' })) || [];
      const list = [];
      let placed = false;
      for (const r of rows) {
        if (isOurs(r.url)) {
          if (!placed) { list.push({ url: manifestUrl, name: 'Anime Catalogs', enabled: true }); placed = true; }
          continue;
        }
        const item = { url: r.url, enabled: r.enabled !== false };
        if (r.name) item.name = r.name;
        list.push(item);
      }
      if (!placed) list.push({ url: manifestUrl, name: 'Anime Catalogs', enabled: true });
      list.forEach((x, i) => { x.sort_order = i; });
      await nvFetch('/rest/v1/rpc/sync_push_addons', { method: 'POST', body: JSON.stringify({ p_profile_id: nv.target, p_addons: list }) });
      const after = (await nvFetch('/rest/v1/addons?select=url&profile_id=eq.' + nv.target, { method: 'GET' })) || [];
      if (!after.some((r) => baseUrlOf(r.url) === baseUrlOf(manifestUrl))) throw new Error('Nuvio did not keep the addon. Try again.');
      $('nvState').textContent = 'Done. Anime Catalogs is in this profile with ' + (after.length - 1) + (after.length === 2 ? ' other addon.' : ' other addons.') + ' Close Nuvio completely and open it again to see your rows.';
      $('nvPush').textContent = 'Installed ✓';
      $('nvColl').hidden = false;
      nvListCollections();
    } catch (e) {
      $('nvState').textContent = '';
      $('nvErr2').textContent = e.message;
      $('nvPush').disabled = false;
    }
  }
  // Anime collection: one folder per row (from the saved manifest), in your order.
  const EMOJI = [[/new episode/i, '🆕'], [/coming|upcoming|next season/i, '⏳'], [/movie/i, '🎬'], [/because you watched/i, '💡'], [/watching/i, '▶️'], [/plan/i, '📌'],
    [/trend/i, '🔥'], [/season/i, '🌸'], [/top|best|rated/i, '⭐'], [/popular/i, '👑'], [/ghibli/i, '🍃'], [/movie/i, '🎬'], [/isekai/i, '🌀'], [/romance/i, '💗'], [/torbox/i, '📦']];
  const emojiFor = (name) => (EMOJI.find(([re]) => re.test(name)) || [0, '📺'])[1];
  // Collections manager: what is really saved in the chosen profile.
  const nvPick = () => nv.profiles.find((p) => String(p.profile_index) === String(store.get('ac-nuvio-profile'))) || nv.profiles[0];
  async function nvPullCollections(pidx) {
    const pulled = (await nvFetch('/rest/v1/rpc/sync_pull_collections', { method: 'POST', body: JSON.stringify({ p_profile_id: pidx }) })) || [];
    return pulled[0] && Array.isArray(pulled[0].collections_json) ? pulled[0].collections_json : [];
  }
  async function nvPushCollections(pidx, list) {
    await nvFetch('/rest/v1/rpc/sync_push_collections', { method: 'POST', body: JSON.stringify({ p_profile_id: pidx, p_collections_json: list }) });
  }
  async function nvListCollections() {
    const ul = $('nvCollList');
    const pick = nvPick();
    $('nvCollProfile').textContent = '"' + (pick.name || ('Profile ' + pick.profile_index)) + '"';
    ul.innerHTML = '<li><span class="cn"><span>Loading…</span></span></li>';
    let list;
    try { list = await nvPullCollections(pick.profile_index); } catch (e) { ul.innerHTML = '<li><span class="cn"><span></span></span></li>'; ul.querySelector('span span').textContent = e.message; return; }
    ul.innerHTML = '';
    if (!list.length) { ul.innerHTML = '<li><span class="cn"><span>No collections in this profile.</span></span></li>'; }
    for (const c of list) {
      const li = document.createElement('li');
      li.innerHTML = '<div class="cn"><b></b><span></span></div><button type="button" class="pinb"></button><button type="button" class="rm">Remove</button>';
      li.querySelector('b').textContent = c.title || c.id;
      li.querySelector('.cn span').textContent = (c.folders || []).length + ((c.folders || []).length === 1 ? ' folder' : ' folders') + (c.pinToTop ? ' · pinned to the top' : '') + (c.id === 'anime-catalogs' ? ' · made here' : '');
      li.querySelector('.pinb').textContent = c.pinToTop ? 'Unpin' : 'Pin';
      li.querySelector('.pinb').onclick = () => nvChangeCollection(c.id, (x) => ({ ...x, pinToTop: !x.pinToTop }));
      li.querySelector('.rm').onclick = () => { if (confirm((window.__tr || ((x) => x))('Remove this collection from Nuvio?') + ' ' + (c.title || c.id))) nvChangeCollection(c.id, () => null); };
      ul.appendChild(li);
    }
  }
  async function nvChangeCollection(id, change) {
    const st = $('nvCollState');
    st.hidden = false; st.textContent = 'Sending…';
    try {
      const pidx = nvPick().profile_index;
      const list = await nvPullCollections(pidx);
      const next = list.map((x) => (x.id === id ? change(x) : x)).filter(Boolean);
      await nvPushCollections(pidx, next);
      st.textContent = 'Done. Close Nuvio completely (swipe it away) and open it again: it only reloads collections when it starts.';
    } catch (e) { st.textContent = 'Could not change the collection: ' + e.message; }
    await nvListCollections();
  }
  async function nvCollection() {
    const st = $('nvCollState');
    st.hidden = false; st.textContent = 'Building the collection…';
    $('nvCollGo').disabled = true;
    try {
      const pick = nv.profiles.find((p) => String(p.profile_index) === String(store.get('ac-nuvio-profile'))) || nv.profiles[0];
      const pidx = pick.profile_index;
      const m = await (await fetch(manifestUrl, { cache: 'no-store' })).json();
      const rows = (m.catalogs || []).filter((c) => !(c.extra || []).some((e) => e.isRequired)).slice(0, Number($('nvFolders').value));
      if (!rows.length) throw new Error('Your saved settings have no rows yet.');
      const base = manifestUrl.replace(/[/]manifest[.]json$/, '');
      const covers = await Promise.all(rows.map(async (c) => {
        try {
          const d = await (await fetch(base + '/catalog/' + encodeURIComponent(c.type) + '/' + encodeURIComponent(c.id) + '.json')).json();
          const first = (d.metas || []).find((x) => x.poster);
          return first ? first.poster : null;
        } catch { return null; }
      }));
      const folders = rows.map((c, i) => ({
        id: 'ac-' + c.type + '-' + c.id, title: c.name, coverEmoji: emojiFor(c.name), coverImageUrl: covers[i] || undefined,
        tileShape: 'poster', hideTitle: false, catalogSources: [{ addonId: m.id, type: c.type, catalogId: c.id }],
      }));
      const coll = { id: 'anime-catalogs', title: 'Anime', pinToTop: $('nvPin').checked, viewMode: 'TABBED_GRID', showAllTab: false, folders };
      const pulled = (await nvFetch('/rest/v1/rpc/sync_pull_collections', { method: 'POST', body: JSON.stringify({ p_profile_id: pidx }) })) || [];
      const existing = (pulled[0] && Array.isArray(pulled[0].collections_json)) ? pulled[0].collections_json : [];
      const had = existing.some((x) => x.id === 'anime-catalogs');
      const list = had ? existing.map((x) => (x.id === 'anime-catalogs' ? coll : x)) : (coll.pinToTop ? [coll, ...existing] : [...existing, coll]);
      await nvFetch('/rest/v1/rpc/sync_push_collections', { method: 'POST', body: JSON.stringify({ p_profile_id: pidx, p_collections_json: list }) });
      st.textContent = (had ? 'Collection updated' : 'Collection created') + ' with ' + folders.length + ' folders' + ((n) => (n === 1 ? ', next to your other collection' : n > 1 ? ', next to your ' + n + ' other collections' : ''))(existing.length - (had ? 1 : 0)) + '. Close Nuvio completely (swipe it away) and open it again.';
      $('nvCollGo').textContent = 'Update collection';
      nvListCollections();
    } catch (e) {
      st.textContent = 'Could not create the collection: ' + e.message;
    }
    $('nvCollGo').disabled = false;
  }
  $('nvCollGo').onclick = nvCollection;
  $('nuvioBtn').onclick = openNuvio;
  $('nvCancel').onclick = () => { $('nuvioBox').hidden = true; };
  $('nvClose').onclick = () => { $('nuvioBox').hidden = true; };
  $('nvPush').onclick = nvPush;
  $('nvOut').onclick = (e) => { e.preventDefault(); nvSignOut(); $('nvPass').value = ''; nvShow('signin'); };
  $('nvGo').onclick = async () => {
    $('nvErr').textContent = '';
    $('nvGo').disabled = true;
    try {
      await nvAuth({ email: $('nvEmail').value.trim(), password: $('nvPass').value }, 'password');
      $('nvPass').value = '';
      nvShow('main');
      await nvLoadProfiles();
    } catch (e) {
      $('nvErr').textContent = /invalid/i.test(e.message) ? 'Nuvio did not accept this email and password.' : e.message;
    }
    $('nvGo').disabled = false;
  };

  window.addEventListener('beforeunload', (e) => { if (profileId && JSON.stringify(collect()) !== savedSnap) { e.preventDefault(); e.returnValue = ''; } });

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
  function setStatus(svc, state, text) {
    const sum = $('sum-' + svc);
    if (sum) { sum.className = 'st ' + state; sum.querySelector('.t').textContent = text; }
    const el = $('status-' + svc);
    if (!el) return;
    el.className = 'acct-status ' + state;
    el.querySelector('.txt').textContent = text;
  }
  function showCheck(id, state, message) {
    const svc = id.replace('check-', '');
    if (state === 'busy') setStatus(svc, 'busy', 'Checking…');
    else if (state === 'bad') setStatus(svc, 'bad', message);
    else if (state === 'info') setStatus(svc, '', svc === 'ext' ? 'Nothing imported' : svc === 'tvdb' && SERVER.tvdbKey ? 'Ready, using the server key' : 'Not connected');
    else setStatus(svc, 'ok', svc === 'ext' ? message.replace(/^Works\. /, '').split(':')[0] : message.split(/: | · /)[0]);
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
    if (service === 'simkl') body.watchSync = $('watchSync').checked;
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
  $('watchSync').addEventListener('change', () => { update(); runCheck('simkl'); });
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
  document.querySelectorAll('input[name=idMode], #metaLangSel, #romaji, #tbAudio, #tbSubs, #tbOnly, #showAdult, #provideMeta, #extTiles, #torboxStreams, #mdblistAnimeOnly, #hideSeen, #hideKids, #minScore').forEach((el) => el.addEventListener('change', update));

  $('copyUrl').onclick = async (e) => {
    if (e) e.preventDefault();
    if (!manifestUrl) return;
    try { await navigator.clipboard.writeText(manifestUrl); }
    catch { const t = document.createElement('textarea'); t.value = manifestUrl; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    toast('Copied. In Nuvio: Settings, Addons, paste.');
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
    res.say('ok', res.lists.length ? res.lists.length + ' lists added under Rows, Add rows, MDBList lists. Switch on the ones you want.' : 'You have no lists on MDBList yet.');
    renderCats(); update();
  };
  $('mdbAdd').onclick = async () => {
    const res = await mdbFetch({ url: $('mdbUrl').value.trim() });
    if (!res) return;
    for (const l of res.lists) addMdbList(l, true);
    $('mdbUrl').value = '';
    res.say('ok', 'Added "' + res.lists[0].name + '" at the end of your rows.');
    renderCats(); update();
  };

  // Import from another addon
  // ---- imported addons ---------------------------------------------------------
  // [{ url, tag, name, count, state: 'busy' | 'ok' | 'bad', msg }]
  const addons = [];
  function renderAddons() {
    const ul = $('extList');
    ul.innerHTML = '';
    for (const a of addons) {
      const li = document.createElement('li');
      li.innerHTML = '<div class="n"><b></b><span></span></div><button type="button" class="iconbtn" title="Remove">✕</button>';
      li.querySelector('b').textContent = a.name || new URL(a.url).hostname;
      const sub = li.querySelector('span');
      sub.textContent = a.state === 'busy' ? 'Loading…' : a.state === 'bad' ? 'Not working: ' + a.msg : a.count + ' catalogs, ' + CATS.filter((c) => c.group === 'ext:' + a.tag && enabled.has(c.id)).length + ' on';
      if (a.state === 'bad') sub.className = 'bad';
      li.querySelector('button').onclick = () => removeAddon(a);
      ul.appendChild(li);
    }
    const ok = addons.filter((a) => a.state === 'ok');
    if (!addons.length) setStatus('ext', '', 'Nothing imported');
    else if (addons.some((a) => a.state === 'bad')) setStatus('ext', 'bad', addons.filter((a) => a.state === 'bad').length + ' not working');
    else setStatus('ext', ok.length ? 'ok' : 'busy', ok.length ? ok.map((a) => a.name).join(', ') : 'Loading…');
  }
  function removeAddon(a) {
    const i = addons.indexOf(a);
    if (i >= 0) addons.splice(i, 1);
    for (let j = CATS.length - 1; j >= 0; j--) if (a.tag && CATS[j].group === 'ext:' + a.tag) { enabled.delete(CATS[j].id); CATS.splice(j, 1); }
    order = order.filter((id) => CATS.some((c) => c.id === id));
    renderAddons(); renderAll(); update();
  }
  async function loadAddon(a, fresh) {
    a.state = 'busy'; renderAddons();
    try {
      const r = await fetch('/api/remote-catalogs?url=' + encodeURIComponent(a.url));
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || r.status);
      a.tag = data.tag; a.name = data.name; a.count = data.catalogs.length; a.state = 'ok';
      for (const c of data.catalogs) {
        if (!CATS.some((x) => x.id === c.id)) CATS.push({ id: c.id, name: c.name, type: c.type, group: 'ext:' + data.tag, source: data.name, needs: null });
        if (!order.includes(c.id)) order.push(c.id);
        if (fresh && c.suggested) enabled.add(c.id);
      }
      if (fresh) {
        const on = data.catalogs.filter((c) => enabled.has(c.id)).length;
        showCheck('check-ext', 'ok', data.name + ' added: ' + data.catalogs.length + ' catalogs, ' + on + ' switched on. Find them under Add rows.');
      }
    } catch (e) {
      a.state = 'bad'; a.msg = e.message;
      if (fresh) showCheck('check-ext', 'bad', 'Not working: ' + e.message);
    }
    renderAddons(); renderAll(); update();
  }
  async function addAddon() {
    const link = val('extUrl').replace(/^stremio:[/][/]/i, 'https://');
    if (!link) { showCheck('check-ext', 'bad', 'Paste the addon link first.'); return; }
    if (addons.some((a) => a.url === link)) { showCheck('check-ext', 'bad', 'This addon is already in the list.'); return; }
    if (addons.length >= 6) { showCheck('check-ext', 'bad', 'Six addons at most. Remove one first.'); return; }
    const a = { url: link, state: 'busy' };
    addons.push(a);
    $('extUrl').value = '';
    await loadAddon(a, true);
    if (a.state === 'bad') removeAddon(a);
  }
  $('extLoad').onclick = addAddon;

  renderCats();
  update();
  refreshSimklButtons();
  refreshTraktButtons();
  renderCats();
  for (const svc of Object.keys(CHECK_FIELDS)) runCheck(svc);
  for (const u of CFG.extUrls || (CFG.extUrl ? [CFG.extUrl] : [])) { const a = { url: u, state: 'busy' }; addons.push(a); loadAddon(a, false); }
  renderAddons();
  savedSnap = profileId ? JSON.stringify(collect()) : '';
  refreshInstall();
  setTimeout(loadStatus, 1500);
  if (profileId && store.get('ac-new-code') === editCode) { try { localStorage.removeItem('ac-new-code'); } catch {} showCodeBox(); }
};
</script>
<script>
(() => {
  const P = JSON.parse(document.getElementById('profileData').textContent);
  const embedded = JSON.parse(document.getElementById('configData').textContent);
  if (!P) return window.__start(embedded, '');
  const key = 'ac-edit-' + P.id;
  let stored = null;
  try { stored = localStorage.getItem(key); } catch {}
  const box = document.getElementById('unlockBox');
  async function load(code) {
    const r = await fetch('/api/profile/load', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: P.id, code }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || ('Error ' + r.status)); e.status = r.status; throw e; }
    try { localStorage.setItem(key, code); } catch {}
    document.body.classList.remove('locked');
    box.hidden = true;
    window.__start(d.config, code);
  }
  function lock(err) {
    document.body.classList.add('locked');
    box.hidden = false;
    if (err && err.status === 404) {
      document.getElementById('unlockText').textContent = 'This link does not exist (any more). Start new settings to make a new one.';
      document.getElementById('unlockInput').hidden = true;
      document.getElementById('unlockGo').hidden = true;
    }
  }
  document.getElementById('unlockGo').onclick = async () => {
    const v = document.getElementById('unlockInput').value;
    const err = document.getElementById('unlockErr');
    err.textContent = '';
    try { await load(v); } catch (e) { err.textContent = e.message; }
  };
  if (stored) load(stored).catch(lock); else lock();
})();
</script>
</body>
</html>`;
}
