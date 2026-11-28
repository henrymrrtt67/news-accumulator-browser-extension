// Run with `npm test` (builds first). Checks URL matching against the real generated data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findOutlet, ownerOf, outletsOf, homeUrl, normaliseHost, searchOwner } from "../src/lib/match.js";

const data = JSON.parse(readFileSync(new URL("../src/data/outlets.json", import.meta.url), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("../src/manifest.json", import.meta.url), "utf8"));
const who = (url) => {
  const o = findOutlet(data, url);
  return o && `${o.name} / ${ownerOf(data, o).name}`;
};

test("matches the big outlets to their owners", () => {
  assert.equal(who("https://www.smh.com.au/politics/federal/some-story-20261122-p5abc.html"), "The Sydney Morning Herald / Nine Entertainment");
  assert.equal(who("https://www.abc.net.au/news/2026-11-22/story/105123456"), "ABC News / ABC");
  assert.equal(who("https://www.dailytelegraph.com.au/news/nsw/story"), "The Daily Telegraph / News Corp Australia");
  assert.equal(who("https://7news.com.au/news/crime/story-c-123"), "7NEWS / Seven Media Group");
  assert.equal(who("https://www.theguardian.com/australia-news/2026/nov/22/story"), "Guardian Australia / Guardian Media Group");
});

test("a regional paper's section beats its parent site", () => {
  assert.equal(who("https://thewest.com.au/news/broome-advertiser/story-c-123"), "Broome Advertiser / Seven Media Group");
  assert.equal(who("https://thewest.com.au/news/kalgoorlie-miner"), "Kalgoorlie Miner / Seven Media Group");
  assert.equal(who("https://thewest.com.au/news/wa/story-c-123"), "The West Australian / Seven Media Group");
  // A section name that only starts the same way isn't that section.
  assert.equal(who("https://thewest.com.au/news/broome-advertiser-archive/x"), "The West Australian / Seven Media Group");
});

test("merged papers' old domains point to the paper they redirect to", () => {
  assert.equal(who("https://www.walchanewsonline.com.au/story/1/x/"), "The Northern Daily Leader / Australian Community Media");
  assert.equal(who("https://www.colliemail.com.au/"), "Bunbury Mail / Australian Community Media");
});

test("subdomains count, look-alike domains don't", () => {
  assert.equal(who("https://iview.abc.net.au/show/x"), "ABC News / ABC");
  assert.equal(findOutlet(data, "https://notabc.net.au/"), null);
  assert.equal(findOutlet(data, "https://smh.com.au.evil.example/"), null);
});

test("non-news pages and odd URLs match nothing", () => {
  assert.equal(findOutlet(data, "https://www.google.com/"), null);
  assert.equal(findOutlet(data, "chrome://extensions"), null);
  assert.equal(findOutlet(data, "not a url"), null);
});

test("every owner has a badge, colour and at least one outlet", () => {
  for (const o of data.owners) {
    assert.ok(o.badge && o.badge.length <= 4, `${o.key} badge`);
    assert.match(o.colour, /^#[0-9a-f]{6}$/i, `${o.key} colour`);
    assert.ok(outletsOf(data, o.key).length > 0, `${o.key} outlets`);
  }
});

test("quoted owner descriptions always carry their source", () => {
  for (const o of data.owners.filter((o) => o.about)) assert.match(o.aboutSource, /^https:\/\//, o.key);
});

test("the manifest asks for exactly the outlet sites, nothing broader", () => {
  const hosts = new Set(data.outlets.flatMap((o) => o.match.map((m) => m.split("/")[0])));
  assert.deepEqual(new Set(manifest.host_permissions), new Set([...hosts].map((h) => `*://*.${h}/*`)));
  assert.equal(manifest.permissions, undefined, "no extra permissions");
  assert.ok(!manifest.host_permissions.some((p) => p.includes("<all_urls>") || p === "*://*/*"));
});

test("helpers", () => {
  assert.equal(normaliseHost("WWW.SMH.com.au"), "smh.com.au");
  assert.equal(homeUrl({ match: ["smh.com.au"] }), "https://www.smh.com.au");
  assert.equal(homeUrl({ match: ["thewest.com.au/news/broome-advertiser"] }), "https://thewest.com.au/news/broome-advertiser");
});

test("the support link is the Ko-fi page, over https", async () => {
  const { SUPPORT_URL } = await import("../src/lib/project.js");
  assert.match(SUPPORT_URL, /^https:\/\/ko-fi\.com\/[a-z0-9]+$/i);
});

test("extension pages load no code from the internet (Web Store rule)", () => {
  for (const page of ["popup.html", "welcome.html"]) {
    const html = readFileSync(new URL(`../src/${page}`, import.meta.url), "utf8");
    for (const [, src] of html.matchAll(/<script[^>]*\ssrc=["']([^"']+)["']/gi)) {
      assert.ok(!/^(https?:)?\/\//i.test(src), `${page} loads remote script ${src}`);
    }
  }
});

test("papers ACM has sold show their independent owners, not ACM", () => {
  // Wimmera Mallee News serves one site under three domains.
  for (const site of ["https://www.wimmeramalleenews.com.au/mail-times", "https://www.mailtimes.com.au/some-story", "https://www.thehorshamtimes.com.au/x"])
    assert.equal(who(site), "Wimmera Mallee News (Wimmera Mail-Times & The Horsham Times) / Independent");
  assert.equal(who("https://www.parkeschampionpost.com.au/story/1/x/"), "Parkes Champion-Post / Independent");
  assert.equal(who("https://www.canowindranews.com.au/"), "Cowra Guardian / Independent");
});

test("owner search matches owners, and owners through their outlets", () => {
  const search = (query) => Object.fromEntries(data.owners
    .map((o) => [o.key, searchOwner(o, outletsOf(data, o.key), query)])
    .filter(([, r]) => r));
  const names = (r) => r.outlets.map((o) => o.name);

  // An owner's own name.
  assert.equal(search("nine ENTERTAINMENT").nine.ownerHit, true);
  // An outlet's name finds its owner and lists just that outlet; accents and case don't matter.
  const herald = search("sydney morning");
  assert.ok(names(herald.nine).includes("The Sydney Morning Herald"));
  // Every word has to appear, and the owner's name counts for its outlets.
  assert.deepEqual(names(search("broome seven")["seven"]), ["Broome Advertiser"]);
  // An empty query keeps everyone; nonsense finds no one.
  assert.equal(Object.keys(search("  ")).length, data.owners.length);
  assert.deepEqual(search("zzqx nothing"), {});
});

test("coverage: the headline comes from the page title, without the site and section", async () => {
  const { headlineFrom } = await import("../src/lib/coverage.js");
  const article = "https://www.example.com.au/news/story-123";
  assert.equal(headlineFrom("Albanese announces housing plan for first home buyers | The Sydney Morning Herald", article),
    "Albanese announces housing plan for first home buyers");
  assert.equal(headlineFrom("Floods cut off towns across northern NSW - ABC News", article), "Floods cut off towns across northern NSW");
  assert.equal(headlineFrom("RBA holds the cash rate steady again | Australia news | The Guardian", article), "RBA holds the cash rate steady again");
  assert.equal(headlineFrom("Man charged after Bondi crash | news.com.au — Australia’s leading news site", article), "Man charged after Bondi crash");
  // Labels in front of the headline go; hyphenated words stay whole.
  assert.equal(headlineFrom("Live: Albury-Wodonga bushfire threat eases overnight | The Border Mail", article),
    "Albury-Wodonga bushfire threat eases overnight");
  // Home and section pages aren't articles.
  assert.equal(headlineFrom("The Sydney Morning Herald | Latest news from Sydney and around the world", "https://www.smh.com.au/"), null);
  assert.equal(headlineFrom("Politics | The Sydney Morning Herald", "https://www.smh.com.au/politics", ["The Sydney Morning Herald", "Nine Entertainment"]), null);
  assert.equal(headlineFrom("", article), null);
  assert.equal(headlineFrom(null, article), null);
});

test("coverage: search links", async () => {
  const { searchQuery, googleNewsUrl, ownerSearchUrl, ownerSearches } = await import("../src/lib/coverage.js");
  assert.equal(searchQuery(`PM says "no deal" on 'tax' changes`), "PM says no deal on tax changes");
  assert.equal(searchQuery("one two three four five six seven eight nine ten eleven twelve thirteen fourteen").split(" ").length, 12);
  assert.equal(googleNewsUrl("rates & rents"), "https://news.google.com/search?q=rates%20%26%20rents&hl=en-AU&gl=AU&ceid=AU%3Aen");
  assert.equal(new URL(ownerSearchUrl("rba rates", ["smh.com.au", "theage.com.au"])).searchParams.get("q"),
    "rba rates (site:smh.com.au OR site:theage.com.au)");

  // Every other owner gets a search; the current owner doesn't.
  const searches = ownerSearches(data, "nine", "rba rates");
  assert.ok(!searches.some((s) => s.owner.key === "nine"));
  assert.equal(searches.length, data.owners.length - 1);
});

test("coverage: every owner's search sites are its own, at most six", () => {
  for (const o of data.owners) {
    const sites = new Set(outletsOf(data, o.key).flatMap((x) => x.match.map((m) => m.split("/")[0])));
    assert.ok(o.searchSites.length > 0 && o.searchSites.length <= 6, o.key);
    for (const s of o.searchSites) assert.ok(sites.has(s), `${o.key}: ${s}`);
  }
});

test("Star News Group and Times News Group papers", () => {
  assert.equal(who("https://www.borderwatch.com.au/news/story-x/"), "The Border Watch / Star News Group");
  assert.equal(who("https://www.starweekly.com.au/news/story-x/"), "Star Weekly / Star News Group");
  // Times News Group's papers share one site, each under its own section.
  assert.equal(who("https://timesnewsgroup.com.au/geelongtimes/news/gfnl-grand-finals-return-to-saturday-in-2027-fixture-revealed/"),
    "Geelong Times / Times News Group");
  assert.equal(who("https://timesnewsgroup.com.au/bendigotimes/sport/story/"), "Bendigo Times / Times News Group");
  // Its home page is a region picker, not a paper.
  assert.equal(findOutlet(data, "https://timesnewsgroup.com.au/"), null);
});

test("Chrome/Edge and Firefox each get a manifest with only their own keys", async () => {
  const { firefoxManifest } = await import("../scripts/firefox.mjs");
  const overlay = JSON.parse(readFileSync(new URL("../manifest.firefox.json", import.meta.url), "utf8"));

  // Chrome and Edge: a service worker, and nothing Chrome warns about.
  assert.deepEqual(manifest.background, { service_worker: "background.js", type: "module" });
  assert.equal(manifest.browser_specific_settings, undefined);

  // Firefox: a background script, a fixed add-on id, and no data collected. Everything else is Chrome's.
  const firefox = firefoxManifest(manifest, overlay);
  assert.deepEqual(firefox.background, { scripts: ["background.js"], type: "module" });
  assert.match(firefox.browser_specific_settings.gecko.id, /^[a-z0-9-]+@[a-z0-9-]+$/);
  assert.deepEqual(firefox.browser_specific_settings.gecko.data_collection_permissions.required, ["none"]);
  assert.equal(firefox._about, undefined);
  assert.deepEqual(firefox.host_permissions, manifest.host_permissions);
  assert.equal(firefox.version, manifest.version);
});

test("Chrome publishing: the service account JWT is signed and asks for the Web Store scope", async () => {
  const { generateKeyPairSync, createVerify } = await import("node:crypto");
  const { serviceAccountJwt, uploadState } = await import("../scripts/publish-chrome.mjs");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const key = { client_email: "release@example.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) };

  const jwt = serviceAccountJwt(key, 1_000_000);
  const [header, claims, signature] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(header, "base64url")), { alg: "RS256", typ: "JWT" });
  assert.deepEqual(JSON.parse(Buffer.from(claims, "base64url")), {
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/chromewebstore",
    aud: "https://oauth2.googleapis.com/token",
    iat: 1_000_000,
    exp: 1_003_600,
  });
  assert.ok(createVerify("RSA-SHA256").update(`${header}.${claims}`).verify(publicKey, signature, "base64url"));

  // The API spells the in-progress state two ways.
  assert.equal(uploadState({ uploadState: "UPLOAD_IN_PROGRESS" }), "IN_PROGRESS");
  assert.equal(uploadState({ uploadState: "IN_PROGRESS" }), "IN_PROGRESS");
  assert.equal(uploadState({ lastAsyncUploadState: "SUCCEEDED" }), "SUCCEEDED");
});
