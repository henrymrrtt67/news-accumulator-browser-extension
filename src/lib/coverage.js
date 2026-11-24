// "Find other coverage": turns the current page's title into a headline and builds search links that look for
// the same story on other outlets. Pure functions; no browser APIs. Nothing here makes a network request: the
// popup only shows links, and a search runs when the reader clicks one.

/** Words in a headline that's worth searching for; fewer than this and the page is a home or section page. */
const MIN_WORDS = 4;
/** Search engines handle a short query better than a whole headline, and Google stops reading at 32 words. */
const MAX_QUERY_WORDS = 12;

/** Labels outlets put in front of a headline that only get in the way of a search. */
const LABELS = /^(live|live updates|updated|update|exclusive|breaking|opinion|analysis|editorial|video|watch|listen|podcast|explainer|photos|gallery)\s*[:|]\s*/i;

/**
 * The article's headline from its page title, or null when the page doesn't look like an article.
 * Titles carry the site and section around the headline ("Story | Australia news | The Guardian",
 * "Story - ABC News", "Story | news.com.au — Australia's leading news site"), so the headline is the first part
 * with at least four words that isn't one of `siteNames` (the outlet's and owner's names, which can be four
 * words long too). A home or section page ("Politics | The Sydney Morning Herald") has none.
 */
export function headlineFrom(title, url, siteNames = []) {
  if (!title) return null;
  let host;
  try {
    const u = new URL(url);
    // A site's home page is never an article, whatever its title says.
    if (u.pathname.replace(/\/+$/, "") === "") return null;
    host = u.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
  const key = (s) => s.toLowerCase().replace(/^the\s+/, "").replace(/\s+/g, " ").trim();
  const names = new Set([...siteNames, host].filter(Boolean).map(key));
  const parts = String(title).split(/\s+[–—•·-]\s+|\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
  const words = (s) => s.split(/\s+/).filter(Boolean).length;
  let headline = parts.find((p) => words(p) >= MIN_WORDS && !names.has(key(p)));
  if (!headline) return null;
  while (LABELS.test(headline)) headline = headline.replace(LABELS, "");
  headline = headline.replace(/\s+/g, " ").trim();
  return words(headline) >= MIN_WORDS ? headline : null;
}

/** The search text for a headline: quote marks dropped (they'd force exact matches), at most 12 words. */
export function searchQuery(headline) {
  return String(headline ?? "")
    .replace(/["“”‘’']/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_QUERY_WORDS)
    .join(" ");
}

/** Google News, Australian edition: every outlet Google indexes. */
export function googleNewsUrl(query) {
  return `https://news.google.com/search?q=${encodeURIComponent(query)}&hl=en-AU&gl=AU&ceid=AU%3Aen`;
}

/** Google's News tab, limited to an owner's main sites ("story (site:smh.com.au OR site:theage.com.au)"). */
export function ownerSearchUrl(query, sites) {
  const scope = sites.map((s) => `site:${s}`).join(" OR ");
  return `https://www.google.com/search?tbm=nws&q=${encodeURIComponent(`${query} (${scope})`)}`;
}

/**
 * One search per owner other than the current one, in the data's order, for owners that have sites to search.
 * Returns [{ owner, url }].
 */
export function ownerSearches(data, currentOwnerKey, query) {
  return data.owners
    .filter((o) => o.key !== currentOwnerKey && o.searchSites?.length)
    .map((owner) => ({ owner, url: ownerSearchUrl(query, owner.searchSites) }));
}
