// Builds the extension's data and manifest from the News Accumulator app's sources.json plus
// extra-outlets.json, so the owners, colours, quotes and paywall flags always match the app.
//
//   node scripts/build.mjs [path/to/sources.json]
//
// Default sources path: ../news-accumulator/src/NewsAccumulator.Web/sources.json (the app next to this folder),
// or the NEWS_ACCUMULATOR_SOURCES environment variable.
// Writes src/data/outlets.json and src/manifest.json. Fails if the data doesn't check out.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findOutlet } from "../src/lib/match.js";
import { writeFirefoxBuild } from "./firefox.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourcesPath = resolve(process.argv[2] ?? process.env.NEWS_ACCUMULATOR_SOURCES
  ?? join(root, "..", "news-accumulator", "src", "NewsAccumulator.Web", "sources.json"));

const readJson = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, ""));
const catalog = readJson(sourcesPath).SourceCatalog;
const extra = readJson(join(root, "extra-outlets.json"));
const errors = [];

// Owners: everything the app knows, plus the badge text.
const owners = catalog.Owners.map((o) => ({
  key: o.Key,
  name: o.Name,
  kind: o.Kind,
  colour: o.Colour,
  description: o.Description,
  about: o.About ?? null,
  aboutSource: o.AboutSource ?? null,
  website: o.Website ?? null,
  badge: extra.badges[o.Key] ?? null,
}));
for (const o of owners) if (!o.badge) errors.push(`owner ${o.key} has no badge text in extra-outlets.json`);

// Outlets from the app's feeds. Feeds on the same site (ABC Top Stories, Just In, Business) become one outlet,
// named by what they share ("ABC News — Top Stories" → "ABC News").
const host = (url) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");

// The site a feed belongs to. On "section feed" hosts (sectionFeedHosts in extra-outlets.json), a feed under a
// section, e.g. thewest.com.au/news/broome-advertiser/rss, is that section's own paper, so it matches the
// section's path; the site's main feed (thewest.com.au/rss) still matches the whole domain.
const siteOf = (feedUrl) => {
  const h = host(feedUrl);
  if (!(extra.sectionFeedHosts ?? []).includes(h)) return h;
  const section = new URL(feedUrl).pathname.toLowerCase()
    .replace(/\/(rss|feed)(\.xml)?\/?$/, "")
    .replace(/\/+$/, "");
  return section ? h + section : h;
};

const groups = new Map();
for (const s of catalog.Sources) {
  if (extra.skipSources.includes(s.Id)) continue;
  const match = extra.sourceMatches[s.Id] ?? [siteOf(s.FeedUrl)];
  const key = match.join(" ");
  if (!groups.has(key)) groups.set(key, { match, sources: [] });
  groups.get(key).sources.push(s);
}
const outlets = [...groups.values()].map(({ match, sources }) => {
  const first = sources[0];
  const name = sources.length > 1 ? first.Name.split(" — ")[0] : first.Name;
  // An outlet's website (SiteUrl) and any extra feeds can be on another domain than its main feed; match those too.
  match = [...match];
  for (const s of sources) {
    for (const url of [...(s.SiteUrl ? [s.SiteUrl] : []), ...(s.ExtraFeedUrls ?? [])]) {
      const rule = siteOf(url);
      const covered = match.some((m) => !m.includes("/") && (rule === m || rule.startsWith(m + "/") || rule.endsWith("." + m)));
      if (!covered) match.push(rule);
    }
  }
  return {
    name,
    owner: first.Owner,
    location: first.Location,
    states: first.States ?? [],
    paywalled: sources.some((s) => s.Paywalled === true),
    enabled: sources.some((s) => s.Enabled !== false),
    match,
  };
});

// Extra outlets. One with the same owner and name as an app outlet just adds match rules to it
// (e.g. a merged paper's old domain that now redirects to its parent). Rules it already has are skipped,
// so an outlet that's later added to the app as well doesn't break the build.
for (const x of extra.outlets) {
  const existing = outlets.find((o) => o.owner === x.owner && o.name === x.name);
  if (existing) {
    for (const rule of x.match) if (!existing.match.includes(rule)) existing.match.push(rule);
    continue;
  }
  outlets.push({
    name: x.name,
    owner: x.owner,
    location: x.location,
    states: x.states ?? [],
    paywalled: x.paywalled === true,
    enabled: false, // not one of the app's feeds
    match: x.match,
  });
}

// Checks: every outlet has a known owner, and no match rule is claimed twice.
const ownerKeys = new Set(owners.map((o) => o.key));
const seen = new Map();
for (const o of outlets) {
  if (!ownerKeys.has(o.owner)) errors.push(`${o.name}: unknown owner "${o.owner}"`);
  if (!o.location) errors.push(`${o.name}: no location`);
  for (const rule of o.match) {
    if (rule !== rule.toLowerCase() || rule.startsWith("www.") || rule.includes("://")) errors.push(`${o.name}: write "${rule}" as a bare lower-case domain`);
    if (seen.has(rule)) errors.push(`"${rule}" is claimed by both ${seen.get(rule)} and ${o.name}`);
    seen.set(rule, o.name);
  }
}
// Sites the popup's "Find other coverage" searches for each owner: every site it has, or for owners with more
// than a search can take, the list in extra-outlets.json.
const MAX_SEARCH_SITES = 6;
for (const owner of owners) {
  const sites = [...new Set(outlets.filter((o) => o.owner === owner.key).flatMap((o) => o.match.map((rule) => rule.split("/")[0])))];
  const chosen = extra.searchSites?.[owner.key];
  if (chosen) {
    for (const s of chosen) if (!sites.includes(s)) errors.push(`searchSites.${owner.key}: "${s}" isn't one of ${owner.name}'s sites`);
    if (chosen.length > MAX_SEARCH_SITES) errors.push(`searchSites.${owner.key}: at most ${MAX_SEARCH_SITES} sites`);
    owner.searchSites = chosen;
  } else if (sites.length > MAX_SEARCH_SITES) {
    errors.push(`${owner.name} has ${sites.length} sites: list up to ${MAX_SEARCH_SITES} of them under searchSites in extra-outlets.json`);
  } else {
    owner.searchSites = sites;
  }
}

// Every source in the app must be recognised: its feeds and website have to match an outlet with the same owner.
// (Skipped sources are covered by their replacements, e.g. The West's regional papers.)
const built = { outlets };
for (const s of catalog.Sources) {
  if (extra.skipSources.includes(s.Id)) continue;
  for (const url of [s.FeedUrl, ...(s.ExtraFeedUrls ?? []), ...(s.SiteUrl ? [s.SiteUrl] : [])]) {
    const o = findOutlet(built, url);
    if (!o) errors.push(`app source ${s.Id}: ${url} isn't matched by any outlet`);
    else if (o.owner !== s.Owner) errors.push(`app source ${s.Id}: ${url} matches ${o.name}, owned by ${o.owner}, not ${s.Owner}`);
  }
}

if (errors.length) {
  console.error("Build failed:\n  " + errors.join("\n  "));
  process.exit(1);
}

outlets.sort((a, b) => a.name.localeCompare(b.name));
mkdirSync(join(root, "src", "data"), { recursive: true });
// "generated" is when the data last changed (the popup shows it), so a rebuild of the same data keeps the old date
// and leaves the file untouched. That lets CI tell whether the app's sources changed anything.
const dataPath = join(root, "src", "data", "outlets.json");
let generated = new Date().toISOString();
try {
  const previous = readJson(dataPath);
  if (JSON.stringify({ owners: previous.owners, outlets: previous.outlets }) === JSON.stringify({ owners, outlets }))
    generated = previous.generated;
} catch {
  // No previous build: a fresh date.
}
writeFileSync(dataPath, JSON.stringify({ generated, owners, outlets }, null, 2) + "\n");

// Manifest: host permissions are exactly the outlet domains, so the extension can only see tabs on those sites.
const hosts = [...new Set(outlets.flatMap((o) => o.match.map((rule) => rule.split("/")[0])))].sort();
const manifest = readJson(join(root, "manifest.template.json"));
manifest.host_permissions = hosts.map((h) => `*://*.${h}/*`);
writeFileSync(join(root, "src", "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

// Firefox gets its own copy with its own manifest (see manifest.firefox.json).
const firefoxDir = writeFirefoxBuild(root, manifest, readJson(join(root, "manifest.firefox.json")));

const byOwner = owners.map((o) => `${o.name} ${outlets.filter((x) => x.owner === o.key).length}`).join(", ");
console.log(`Built ${outlets.length} outlets on ${hosts.length} sites from ${sourcesPath}`);
console.log(`  ${byOwner}`);
console.log(`  Chrome/Edge: src/   Firefox: ${firefoxDir}`);
