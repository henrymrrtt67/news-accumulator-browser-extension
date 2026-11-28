# Who owns this? (News Accumulator browser extension)

A small Chrome/Edge extension that shows **who owns the Australian news site you're reading**. On a news site the
toolbar icon shows the owner's badge in their colour (a blue **9** on smh.com.au, **NC** on dailytelegraph.com.au).
Click it to see the outlet, its owner and the owner type, whether it's paywalled, the area it serves, the owner's
description of itself, and **every other outlet that owner runs**. On an article it also offers searches for
**other coverage of the same story**: Google News across all Australian outlets, or one search per other owner,
limited to that owner's main sites.

It's the cheapest possible test of whether people want what [News Accumulator](../news-accumulator) does. There's
no server and no tracking: it works entirely from data bundled into the extension. Demand is measured through the
Chrome Web Store's own statistics (see [Measuring the market](#measuring-the-market)).

Covers 204 outlets across 195 sites: everything in the app's `sources.json` plus News Corp's metro papers, ACM's
regional and rural papers, and Seven West's WA regional papers (see `extra-outlets.json`).

## Try it locally (2 minutes)

1. `npm run build` (needs Node 20+). This generates `src/data/outlets.json` and `src/manifest.json`.
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick
   the `src` folder.
3. Pin the extension (puzzle-piece icon, then the pin), then visit smh.com.au, abc.net.au or
   thewest.com.au/news/broome-advertiser.

After changing anything, run `npm run build` again and click the reload icon on the extension's card.

**Firefox** (128 or later):

1. `npm run build`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick
   **`dist/firefox/manifest.json`** (not the one in `src`). It stays loaded until Firefox closes; after a rebuild,
   click **Reload** on its card. **Inspect** opens its console.
3. If no badge shows on news sites, Firefox hasn't granted the site access: open `about:addons`, click the
   extension, go to **Permissions** and allow the sites.

Each browser gets its own manifest, because each warns about the other's keys. `src/manifest.json` is for Chrome
and Edge (the background runs as a service worker). The build also copies `src/` to `dist/firefox/` with
`manifest.firefox.json`'s keys swapped in: the background runs as a script, the add-on has a fixed id, and it
declares that it collects no data, which Mozilla requires of new add-ons. Edit the code in `src/` only; the
Firefox copy is rewritten on every build.

To preview the popup without installing, serve `src/` and open
`popup.html?url=https://www.smh.com.au/` in a browser. To preview "Find other coverage", use an article address and
add the page title, URL-encoded: `popup.html?url=https://www.smh.com.au/politics/story-123&title=Some%20headline%20here%20today`.

## Project layout

| Path | What it is |
|---|---|
| `extra-outlets.json` | Outlets beyond the app's sources, badge text per owner, and matching rules. **Edit this to add outlets.** |
| `manifest.template.json` | Extension manifest; `host_permissions` is filled in by the build |
| `manifest.firefox.json` | Firefox's differences from the manifest (background script, add-on id, data declaration) |
| `scripts/publish-chrome.mjs` | Uploads a zip to the Chrome Web Store and submits it for review (run by the Release workflow) |
| `scripts/firefox.mjs` | Writes the Firefox copy of the extension to `dist/firefox/` (run by the build) |
| `scripts/build.mjs` | Merges the app's `sources.json` with `extra-outlets.json`, checks it, writes `src/data/outlets.json` and `src/manifest.json` |
| `scripts/package.mjs` | Zips `src/` (Chrome/Edge) and `dist/firefox/` (Firefox) into `dist/` for the stores; refuses while a TODO is left |
| `scripts/make-icons.ps1` | Renders `assets/bullpen-icon.svg` to the PNG icons in `src/icons` (needs Chrome or Edge) |
| `src/background.js` | Sets the per-tab badge |
| `src/popup.*` | The popup |
| `src/lib/match.js` | URL → outlet matching, shared by all of the above and the tests |
| `src/lib/coverage.js` | "Find other coverage": page title → headline, and the search links |
| `test/` | `npm test` |

The build reads the app's `../news-accumulator/src/NewsAccumulator.Web/sources.json` by default, so owners,
colours, quotes and paywall flags always match the app. Pass another path as an argument or set
`NEWS_ACCUMULATOR_SOURCES`. A built copy of the data is in `src/data/`, so the extension itself doesn't need the app.

### Adding an outlet

Add an entry to `extra-outlets.json`:

```json
{ "name": "Gold Coast Bulletin", "owner": "newscorp", "location": "Gold Coast", "states": ["QLD"], "match": ["goldcoastbulletin.com.au"] }
```

- `match` is a bare domain (subdomains are included) or a domain plus a path for a section of a bigger site
  (`thewest.com.au/news/broome-advertiser`). The most specific rule wins.
- Set `"paywalled": true` only if you've checked.
- Using the same `owner` and `name` as an existing outlet just adds domains to it (for merged papers whose old
  domain now redirects).

- When the app's `sources.json` gains an outlet that's also listed here, the build just skips the duplicate
  domains, so you can then delete the entry here (keep any extra domains it adds).
- `sectionFeedHosts` lists sites where a feed under a section is a separate paper: on thewest.com.au,
  `/news/broome-advertiser/rss` is the Broome Advertiser, while the main `/rss` feed is The West Australian.

The build fails if an owner is unknown or two outlets claim the same domain.

### Other coverage searches

On an article, the popup takes the headline from the page title (the first part with four or more words that isn't
the outlet's or owner's name, so "Story | Australia news | The Guardian" gives "Story") and offers search links: one
to Google News, and one per other owner using Google's News tab with `site:` filters. The reader can edit the search
text. They're only links: nothing is fetched until the reader clicks one, so the extension still makes no network
requests of its own. Home and section pages don't get the searches.

Owners with six sites or fewer search all of them. Owners with more need their main sites listed under
`searchSites` in `extra-outlets.json`; the build fails otherwise, and checks each listed site belongs to that owner.

## Continuous integration

Two GitHub Actions workflows in `.github/workflows`:

- **CI** (`ci.yml`), on every push and pull request: rebuilds the data from the app's current `sources.json` and
  runs the tests. Without the token below it only tests the committed data.
- **Sync sources from the app** (`sync-sources.yml`): rebuilds the data from the app and, if anything changed,
  opens or updates a pull request on the `sync-sources` branch. It runs when the app's `sources.json` changes on
  `main` (the app's `notify-extension.yml` workflow sends it a `sources-updated` event), daily at 7am Sydney time
  as a backstop, and on demand from the Actions tab. If the app has a source the extension can't recognise, the
  build fails, so the run fails and GitHub emails you. Fix it in `extra-outlets.json` or the app.

The build keeps the data's `generated` date when nothing changed, so a rebuild with no changes leaves the files
untouched and no pull request is opened.

### Setup (once)
 
Both repos are private, so the workflows need a token:

1. Create a **fine-grained personal access token** (GitHub → Settings → Developer settings → Fine-grained tokens)
   with access to **only** `news-accumulator` and `news-accumulator-browser-extension`, and the repository
   permission **Contents: Read and write** (reading the app's sources, and sending the extension the
   `sources-updated` event).
2. Add it as a secret named `NEWS_ACCUMULATOR_TOKEN` in this repo, and as `EXTENSION_DISPATCH_TOKEN` in the
   `news-accumulator` repo (each repo → Settings → Secrets and variables → Actions → New repository secret).
3. This repo's Settings → Actions → General → **Allow GitHub Actions to create and approve pull requests** must be
   on, so the sync can open its pull request.

Fine-grained tokens expire (a year at most); when one does, the sync fails with an authentication error. Make a new
token and update both secrets.

Pull requests opened by the sync don't start CI themselves (GitHub doesn't let Actions' own token trigger more
workflows); the sync run has already built and tested the change.

## Publishing

1. Register a [Chrome Web Store developer account](https://chrome.google.com/webstore/devconsole) (one-off US$5 fee).
2. `npm run package` builds, tests and writes `dist/who-owns-this-<version>.zip` (Chrome and Edge) and `dist/who-owns-this-firefox-<version>.zip` (Firefox Add-ons). Bump `version` in
   `manifest.template.json` for each upload.
3. In the developer dashboard: **New item**, upload the zip, then fill in the listing using `STORE-LISTING.md`.
   - **Privacy practices:** the extension collects no user data. The privacy policy is `PRIVACY.md`, published as a
     public gist: https://gist.github.com/henrymrrtt67/4f76c57f1ce6a117226d3fa62efb9f59. When you change
     `PRIVACY.md`, update the gist too (edit it on GitHub, or
     `gh gist edit 4f76c57f1ce6a117226d3fa62efb9f59 -f privacy-policy.md PRIVACY.md`), so the stores' link stays current.
   - **Permission justification:** see `STORE-LISTING.md`. The only permission is the list of news sites, which it
     needs to read the address of tabs on those sites.
4. Optional: publish the same zip to [Microsoft Edge Add-ons](https://partner.microsoft.com/dashboard/microsoftedge)
   (free) to reach Edge users too.

Review usually takes a few days. Consider **Unlisted** visibility first, then share the link with a few people and
fix anything they find before going public.

## Releasing new versions (CD)

After the first version is live in a store (the stores' APIs can only update an existing item), new versions are
published by pushing a version tag. The **Release** workflow (`.github/workflows/release.yml`) then builds from the
app's current sources, tests, packages, attaches both zips to a GitHub release, and submits each zip to its store.
Each store publishes the version once its review approves it, keeping the listing's visibility (Unlisted stays
Unlisted).

```sh
# 1. Raise "version" in manifest.template.json (e.g. 0.1.0 → 0.1.1), then:
npm test
git commit -am "Release 0.1.1"
git push
# 2. Tag it. The tag must match the manifest's version, or the workflow stops.
git tag v0.1.1
git push origin v0.1.1
```

Watch it in the repo's **Actions** tab. A store whose secrets aren't set is skipped with a warning. If a store
rejects the version (a review problem, or a version number it has already seen), fix it, raise the version and tag
again; tags can't be reused for a different commit.

Changes to the store listing (description, screenshots) aren't part of this: edit them in each store's dashboard.

### Chrome Web Store setup (once)

Uses the Chrome Web Store API v2 with a **service account**: a robot Google account that can only do what you
grant it, with a key the workflow uses instead of your own login.

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project (e.g. "bullpen-release"),
   then **APIs & Services → Library**, find **Chrome Web Store API** and **Enable** it.
2. **IAM & Admin → Service accounts → Create service account** (e.g. "release"). It needs no roles: skip those
   steps. Copy its email (`release@<project>.iam.gserviceaccount.com`).
3. Open the service account → **Keys → Add key → Create new key → JSON**. A `.json` file downloads. Treat it like
   a password: don't commit it, and delete the download once it's stored as a secret.
4. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), go to
   **Account** and add the service account's email. (Only one service account per publisher.)
5. Note two IDs from the dashboard: the **publisher ID** (Publisher → Settings) and the **extension ID** (the
   item's 32-character id, on its Package tab).
6. Add these repository secrets (Settings → Secrets and variables → Actions):
   - `CHROME_SERVICE_ACCOUNT_KEY`: the whole contents of the JSON key file
   - `CHROME_PUBLISHER_ID`
   - `CHROME_EXTENSION_ID`

Your Google account needs 2-step verification on to publish, which the Chrome Web Store requires of all
developers.

### Firefox Add-ons setup (once)

Uses Mozilla's `web-ext sign`, with an API key from addons.mozilla.org.

1. On addons.mozilla.org, open the [API credentials](https://addons.mozilla.org/developers/addon/api/key/) page
   (Developer Hub → Tools → Manage API Keys) and **Generate new credentials**.
2. Add repository secrets: `AMO_API_KEY` (the **JWT issuer**, like `user:12345:67`) and `AMO_API_SECRET` (the
   **JWT secret**).
3. If you chose **On your own** (unlisted) when you first submitted, add a repository *variable* (same Settings
   page, Variables tab) `AMO_CHANNEL` = `unlisted`. Otherwise leave it: the default is `listed`.

The add-on id that ties updates to your listing is `browser_specific_settings.gecko.id` in
`manifest.firefox.json`: never change it.

## About page and support link

On first install the extension opens `src/welcome.html`, which explains what it does, the wider News Accumulator
project and its privacy approach, with a "Support me on Ko-fi" button. The popup footer links to the same page
("About this project") and to Ko-fi ("Support me").

The Ko-fi link is set in `src/lib/project.js` (`SUPPORT_URL`). The extension only *links* to Ko-fi: Chrome
extensions may not load outside code, so Ko-fi's floating widget script can't be used here (it can go on a normal
website such as News Accumulator itself). 
`npm run package` refuses to build the store zip until it's done.**

On the Web Store listing, the support link can also go in the description and the "Support URL" field isn't
for donations (it's for help), so leave that pointing at a contact or GitHub page.

## Measuring the market

No tracking code is used. The Chrome Web Store developer dashboard gives you, per day:

| Metric | What it tells you |
|---|---|
| **Store listing views** (impressions, page views) | How many people were curious enough to look |
| **Installs** and install rate (installs ÷ page views) | Whether the pitch works |
| **Weekly users** | Whether people keep it. The most important number: installs without weekly users means it's not useful enough day to day |
| **Uninstalls** | How fast people drop it |
| **By region, language, OS** | Whether it's mainly Australian readers, as expected |

Ways to get a clearer signal:

- **Link Google Analytics 4 to the store listing** (dashboard → Store listing → Google Analytics ID). This tracks
  visitors to your *listing page* only, not extension users, so no privacy policy change is needed.
- **Tag your links** (`?utm_source=reddit` etc. on the listing URL) when you share it in different places
  (r/australia, media and journalism groups, newsletters, LinkedIn) to see which audiences convert.
- **Watch weekly users after week 2–4**, not first-day installs. A rough benchmark for a niche extension: a few
  hundred weekly users from a small amount of sharing suggests real interest.
- **Ratings and reviews** on the listing say *why*. Ask early users directly.
- For a comparison of market size: Australian news sites get millions of visits a day, and most Chrome/Edge users can
  install extensions. Interest from people who care about media ownership (journalists, students, politically
  engaged readers) is the realistic early market.

If the numbers are promising, the next step is the full version: a hosted copy of News Accumulator and an extension
that also shows "other coverage of this story" and free-to-read alternatives.

## Limitations

- Chrome, Edge and Firefox 128+ (Manifest V3). Firefox Android and Safari aren't tested.
- Ownership data is a snapshot from 23 November 2026. Mastheads change hands, so update `extra-outlets.json` and
  republish now and then.
- News Corp's regional titles mostly live on the metro sites' domains now (e.g. Toowoomba under couriermail.com.au),
  so they show as the metro paper.
