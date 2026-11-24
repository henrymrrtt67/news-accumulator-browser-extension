// Matches a page URL to an outlet in the generated ownership data (data/outlets.json).
// Shared by the background worker, the popup and the tests. Pure functions; no browser APIs.

/** "www.smh.com.au" → "smh.com.au" */
export function normaliseHost(host) {
  return host.toLowerCase().replace(/^www\./, "");
}

/**
 * Finds the outlet for a URL. A match rule is a domain ("smh.com.au", which also covers its subdomains)
 * or a domain plus a path ("thewest.com.au/news/broome-advertiser"). The most specific (longest) rule wins,
 * so a regional paper's section beats the parent site's domain.
 */
export function findOutlet(data, url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;

  const host = normaliseHost(u.hostname);
  const path = u.pathname.toLowerCase().replace(/\/+$/, "");
  let best = null;
  let bestLength = -1;

  for (const outlet of data.outlets) {
    for (const rule of outlet.match) {
      const slash = rule.indexOf("/");
      const ruleHost = slash < 0 ? rule : rule.slice(0, slash);
      const rulePath = slash < 0 ? "" : rule.slice(slash);
      if (host !== ruleHost && !host.endsWith("." + ruleHost)) continue;
      if (rulePath && path !== rulePath && !path.startsWith(rulePath + "/")) continue;
      if (rule.length > bestLength) {
        best = outlet;
        bestLength = rule.length;
      }
    }
  }
  return best;
}

export function ownerOf(data, outlet) {
  return data.owners.find((o) => o.key === outlet.owner) ?? null;
}

/** Every outlet an owner has, alphabetically. */
export function outletsOf(data, ownerKey) {
  return data.outlets
    .filter((o) => o.owner === ownerKey)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The site to link to for an outlet: its first match rule as an https URL. */
export function homeUrl(outlet) {
  return "https://" + (outlet.match[0].includes("/") ? outlet.match[0] : "www." + outlet.match[0]);
}

/** Lower case, accents dropped and spaces collapsed, so "Nine  ENTERTAINMENT" and "nine entertainment" compare equal. */
export function normaliseText(text) {
  return String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * The popup's owner search. Returns null when an owner doesn't match the query, otherwise
 * { ownerHit, outlets }: ownerHit is true when the owner's name, kind or description matches, and outlets
 * lists those of its outlets whose name or location matches. Every word of the query has to appear.
 */
export function searchOwner(owner, outlets, query) {
  const words = normaliseText(query).split(" ").filter(Boolean);
  if (words.length === 0) return { ownerHit: true, outlets: [] };
  const has = (text) => words.every((w) => text.includes(w));
  const ownerHit = has(normaliseText(`${owner.name} ${owner.kind} ${owner.description}`));
  const hits = outlets.filter((o) => has(normaliseText(`${o.name} ${o.location ?? ""} ${owner.name}`)));
  return ownerHit || hits.length ? { ownerHit, outlets: hits } : null;
}
