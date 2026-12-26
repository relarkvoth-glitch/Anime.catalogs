# Anime Catalogs

A catalog-only addon for Stremio and Nuvio that shows anime and nothing else. It pulls lists from AniList, MyAnimeList, Simkl and TVDB using your own API keys, and converts every title to an IMDb or Kitsu ID so the stream addons you already use (Torrentio, AIOStreams, Comet and similar) find streams for it.

It runs on Vercel's free plan, so you do not need a server of your own.

## What you get

| Source | Catalogs | What you need |
|---|---|---|
| AniList | Trending, This Season, Next Season, All-Time Popular, Top Rated, Popular Movies, Search | Nothing |
| AniList | Your Watching and Planning lists | Your username (public list), or a token for a private list |
| MyAnimeList | Top Airing, This Season, Top Series, Most Popular, Most Anticipated, Top Movies | Nothing |
| MyAnimeList | Your Watching and Plan to Watch lists | Your username (public list) |
| Simkl | Trending Today, This Week, This Month (with genre filter), Trending Movies | Nothing |
| Simkl | Your Watching and Plan to Watch lists | Tap Connect Simkl |
| TVDB | Top Anime, Continuing Anime | An API key (TVDB has no account to link) |
| Because you watched | Three rows of recommendations based on your last watched titles | A linked account: Simkl (which Nuvio syncs your history to), WeTrakr, AniList or MAL |
| WeTrakr | Popular, Top Rated and Most Watched anime (Japanese animation), Popular Anime Movies | Nothing (needs the WeTrakr app keys on the server) |
| WeTrakr | Your Watching, Plan to Watch, Recently Watched and On Hold lists, anime only | Tap Connect WeTrakr |
| MDBList | Your watchlist, your lists and any public list you paste, with an anime-only switch | Your MDBList API key |
| TorBox | "In my TorBox" row, and playback of files already in your TorBox library when you open an episode (nothing is searched for or added) | Your TorBox API key |
| Another addon | Any catalogs of another addon, for example an Xperience addon | Its manifest link |

Imported catalogs keep their original IDs, and the imported addon's filter-only catalogs are served too, so Nuvio collection tiles built on that addon keep working after you uninstall it.

If the imported addon stops answering, nothing goes blank. Each imported catalog falls back, in this order, to:

1. a built-in equivalent: the anime catalogs (trending, popular, top rated, latest, upcoming, airing, MAL seasons, Studio Ghibli) come from AniList and MAL, and the streaming-service catalogs (Prime Video, Disney+, Crunchyroll and so on) come from TMDB when `TMDB_API_KEY` is set;
2. the last saved copy. A daily job (04:23 UTC) saves the imported addon's catalog list and the first page of every catalog to private Vercel Blob storage. The saved list also keeps the catalogs listed, so collection tiles still find them.

Every source on the configure page has a check line that tells you straight away whether your username, login or key works.

AniList catalogs accept a genre filter in the app. You pick which catalogs appear, and in what order, on the configure page.

## Deploy on Vercel (about 5 minutes)

1. Create a new **private** repository on GitHub and upload the contents of this folder to it (drag and drop on github.com works; keep the folder structure).
2. Sign in at [vercel.com](https://vercel.com) with your GitHub account, click **Add New → Project**, and import the repository. Leave every setting at its default and click **Deploy**. There is no build step and no dependency to install.
3. Optional but recommended: in the Vercel project, open **Settings → Environment Variables** and add `CONFIG_SECRET` with any long random string (for example the output of `openssl rand -hex 32`). Redeploy. Your keys are then encrypted inside the addon URL instead of being readable in plain base64. If you change this value later, addon URLs created before the change stop working and you need to reinstall.
4. Open `https://<your-project>.vercel.app/configure`.

## Install

On the configure page, fill in the keys you have, tick the catalogs you want, then:

- Stremio desktop or Android: **Install in Stremio**.
- Stremio Web: **Stremio Web**.
- Nuvio: **Copy addon URL (Nuvio)**, then in Nuvio go to Settings → Addons and paste the URL.

The addon URL contains your settings. Anyone with it can use your keys, so do not post it publicly.

To change settings later, open the configure page from the addon's settings button in Stremio (it opens prefilled), adjust, and install again.

## Keys saved on the server (optional)

No key is required. Keys you add in the Vercel project (Settings, Environment Variables) are used for everyone who installs from this deployment and never appear on the configure page or in addon links:

- `SIMKL_CLIENT_ID`: Simkl app ID. With it, "Connect Simkl" is a single tap. Create an app at [simkl.com/settings/developer/new](https://simkl.com/settings/developer/new/). Newer (AUTH V2) apps sign in with Simkl's device flow; the addon link keeps the refresh token and the addon renews the 7-day access token by itself, storing the current one in the Blob store so all server instances share it. Older apps use the PIN flow.
- `MAL_CLIENT_ID`: use MyAnimeList's official API instead of its public pages ([myanimelist.net/apiconfig](https://myanimelist.net/apiconfig), App Type "other").
- `TVDB_API_KEY` and `TVDB_PIN`: turn on the TVDB catalogs ([thetvdb.com/api-information](https://thetvdb.com/api-information)).

- `WETRAKR_CLIENT_ID` and `WETRAKR_CLIENT_SECRET`: turn on the WeTrakr catalogs and "Connect WeTrakr". Create an app at wetrakr.com, Settings, API. Sign-in uses WeTrakr's device flow. Refresh tokens change on every renewal, so the tokens live in the Blob store and the addon link only holds a random connection id. WeTrakr allows 1,000 requests per user per day on the free plan.
- `TMDB_API_KEY`: live streaming-service catalogs as stand-ins for imported ones (themoviedb.org, Settings, API). `TMDB_REGION` sets the country (default `US`).
- `BACKUP_ADDON_URLS`: manifest links of imported addons to back up daily, separated by spaces. Needs a Blob store connected to the project (`vercel blob create-store <name> --access private`) and `CRON_SECRET`.

Redeploy after adding one.

## How IDs work

Stream addons do not understand AniList or MAL IDs. Each title is converted using the [Fribb/anime-lists](https://github.com/Fribb/anime-lists) mapping, with a live Kitsu lookup for new shows that the mapping does not cover yet.

- **IMDb mode (default).** Titles use `tt...` IDs. Detail pages come from Cinemeta, which is installed by default. Seasons that share one IMDb entry are merged into one tile (Season 2 and Season 3 of a show appear once).
- **Kitsu mode.** Titles use `kitsu:...` IDs, with one tile per season or cour and anime-style episode numbering. Install the Anime Kitsu addon (`https://anime-kitsu.strem.fun/manifest.json`) so Stremio can show the detail pages. Torrentio and AIOStreams support Kitsu IDs.

Titles with neither an IMDb nor a Kitsu ID are left out, because no stream addon could play them.

## Run it locally (optional)

Node 18 or later, no dependencies.

```
npm start          # http://127.0.0.1:7000/configure
npm test           # checks manifest, three catalogs, paging and search against the live APIs
```

Stremio accepts `http://127.0.0.1` addons on the same machine; anything else needs HTTPS, which Vercel provides.

## Notes and limits

- Responses are cached at Vercel's edge (30 minutes for public catalogs, 5 minutes for personal lists), which keeps you well inside AniList's rate limit of 90 requests per minute.
- The ID mapping file (about 7.5 MB) is downloaded on the first request after a cold start and kept in memory for 12 hours. The first request after a quiet period takes 1 to 2 seconds longer.
- MAL rankings have no genre filter in the official API, so MAL catalogs have none.
- TVDB anime come from the "Anime" genre with Japanese country and language. Titles and posters are taken from AniList where a mapping exists, because TVDB often returns the Japanese name.
- Catalogs never go deeper than 1,000 source titles.

## Project layout

```
server.js               entry point (Vercel and local)
src/app.js              routes, paging, ID resolution
src/config.js           catalog list, manifest, config encoding
src/configure-page.js   configure page
src/mapping.js          AniList/MAL/Simkl/TVDB to IMDb/Kitsu mapping
src/providers/*.js      one file per source
test/smoke.js           live smoke test
```

## Saved settings and the short link

Tapping Save on the settings page stores the settings, encrypted, in the private Blob store (`profiles/<id>.json`) and gives a short install link, `/p.<id>/manifest.json`, that never changes. Later saves update the same link: row contents are always live, and each save bumps the manifest version (`1.1.<n>`) so apps reload the row list. Changing saved settings needs the edit code shown at the first save; only its hash is stored, and the browser that saved keeps the code so it can edit without asking. Old long links still work where they are installed, and the settings page can import one into a short link (long links can exceed Vercel's path limit).

## Several imported addons

The "Other addons" card takes up to six catalog addons. Each picked catalog is stored as `x.<tag>~<type>~<id>`, where the tag is a short hash of the addon's link (older single-import settings, `x~<type>~<id>`, are converted for the first addon). Catalogs keep their original ids in the manifest so Nuvio collection tiles still match; when two imported addons share an id and type, the later one is served as `<tag>.<id>`.

## Send to Nuvio

The settings page can add the addon to a Nuvio profile through Nuvio's public API (https://api.nuvio.tv, documented at nuvio.tv/docs/server-api). It runs in the browser only: the email and password go from the page to Nuvio, and only Nuvio's refresh token is kept in the browser's local storage. The page reads the profile's addon list, replaces any older Anime Catalogs link in place (or appends the permanent link), and pushes the full list back with `sync_push_addons`, keeping every other addon's name, order and on/off state.

## Simkl history in AIOStreams

Settings page, SIMKL card: **Sync my Simkl history with AIOStreams** (`watchSync`, off by default). The addon then acts as an AIOStreams tracker through its [`watch_state`](https://aiostreams.org/reference/addon-protocol/watch-state/) resource, in `src/watch-state.js`:

- From Simkl: Continue Watching, watched anime episodes and films, dropped shows, and Plan to Watch as favourites.
- To Simkl: start, pause and stop, watched and unwatched marks, and favourites added or removed.

Simkl accounts connected before this existed are read-only; tap **Reconnect Simkl** once. Only playback in the AIOStreams app and other Jellyfin apps is sent. Ratings are not synced. Removing a favourite only removes a Plan to Watch title that was never started, because Simkl deletes a title's history along with it. Marking a film unwatched removes it from Simkl's lists, which is the only way Simkl offers. `node test/watch-state.js` tests all this offline.

## Rows for you, filters and sharing

- **New episodes** and **Coming this week** (`mine.new`, `mine.soon`): shows on your Watching lists (Simkl, WeTrakr, AniList, MAL, combined through the id mapping) checked against AniList's airing schedule: aired in the last 14 days, or airing in the next 7.
- **Row builder**: rows stored in `customRows` (`cr~…` ids) and served from AniList with genre, tag, sort and season or year.
- **Filters** (`hideSeen`, `minScore` on a 0–10 scale, `hideKids`): applied to discovery rows, built-in and imported, never to your own lists. "Seen" means completed or dropped on any connected list; scores and the Kids tag come from AniList.
- **Row previews** (`POST /api/preview`), **status** (`POST /api/status`: imported addons answering, last backup, WeTrakr quota headers) and **templates** (`POST /api/template/create`, opened with `/configure?t=<id>`; no keys or accounts, optional imported addons and usernames).
- **Anime collection in Nuvio**: the Send to Nuvio window can write a collection (`sync_push_collections`) with one folder per row, keeping the profile's other collections.
- Saved-settings links get short CDN caching (5 minutes) so changes reach the apps quickly.

## Languages

- **One language setting** (Settings, Display, Language; `metaLang`: fr, es, de, it, pt). It sets the page language (English or French; new settings on a French phone start in French) and, in the apps, titles and summaries; the French page is applied in the browser by `src/i18n-fr.js` and switches back and forth without reloading. Rows, imported rows and details pages get their title and summary from TMDB in that language (server `TMDB_API_KEY`); untranslated titles keep the original. Season numbers stay visible ("Black Clover (Saison 2)"). In French, row names are French too.
- **TorBox languages** (`tbAudio`, `tbSubs`, `tbOnly`): languages are read from release names (VF, VOSTFR, MULTI, ENG, dub, known English fansub groups), shown on each file, and preferred files are listed first; optionally only those are shown.
- Password and key fields have a show/hide button.

