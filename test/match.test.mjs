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
