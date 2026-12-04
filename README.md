# Anime Catalogs

A catalog-only addon for Stremio and Nuvio that shows anime and nothing else. It pulls lists from AniList, MyAnimeList, Simkl and TVDB using your own API keys, and converts every title to an IMDb or Kitsu ID so the stream addons you already use (Torrentio, AIOStreams, Comet and similar) find streams for it.

It runs on Vercel's free plan, so you do not need a server of your own.

## What you get

| Source | Catalogs | Key needed |
|---|---|---|
| AniList | Trending, This Season, Next Season, All-Time Popular, Top Rated, Popular Movies, Search | None |
| AniList | Your Watching and Planning lists | Username (public list) or access token |
| MyAnimeList | Top Airing, This Season, Top Series, Most Popular, Most Anticipated, Top Movies | Client ID |
| MyAnimeList | Your Watching and Plan to Watch lists | Client ID and username (public list) |
| Simkl | Trending Today, This Week, This Month (with genre filter), Trending Movies | None |
| Simkl | Your Watching and Plan to Watch lists | Client ID and PIN login |
| TVDB | Top Anime, Continuing Anime | API key (plus PIN for user-supported keys) |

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

## Getting the keys

- **MyAnimeList Client ID.** Go to [myanimelist.net/apiconfig](https://myanimelist.net/apiconfig), click Create ID, set App Type to "other", and fill the required fields with anything sensible (any URL works for the redirect). Copy the Client ID; the Client Secret is not used. Your MAL list must be public for the list catalogs.
- **Simkl Client ID.** Create an app at [simkl.com/settings/developer/new](https://simkl.com/settings/developer/new/). For the redirect URI you can use `urn:ietf:wg:oauth:2.0:oob`. Paste the Client ID, then click **Log in** next to the access token field: the page shows a 5-character code to enter at simkl.com/pin, and fills the token in by itself once you approve.
- **TVDB API key.** Request one at [thetvdb.com/api-information](https://thetvdb.com/api-information). If it is a user-supported key, also enter your subscriber PIN.
- **AniList token (only for private lists).** Create a client at [anilist.co/settings/developer](https://anilist.co/settings/developer) with redirect URL `https://anilist.co/api/v2/oauth/pin`, then open `https://anilist.co/api/v2/oauth/authorize?client_id=YOUR_CLIENT_ID&response_type=token` and copy the token shown. A username is enough if your list is public.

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
api/index.js            Vercel entry point
server.js               local server
src/app.js              routes, paging, ID resolution
src/config.js           catalog list, manifest, config encoding
src/configure-page.js   configure page
src/mapping.js          AniList/MAL/Simkl/TVDB to IMDb/Kitsu mapping
src/providers/*.js      one file per source
test/smoke.js           live smoke test
```
