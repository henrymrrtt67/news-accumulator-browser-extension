// The popup: who owns the site in the current tab, and everything else that owner runs. When the tab isn't a
// news site in the list, it shows every owner and their outlets instead.
// Content is built with textContent (never innerHTML), so nothing in the data can inject markup.
import { findOutlet, ownerOf, outletsOf, homeUrl, searchOwner } from "./lib/match.js";
import { wireProjectLinks } from "./lib/project.js";
import { headlineFrom, searchQuery, googleNewsUrl, ownerSearches } from "./lib/coverage.js";

wireProjectLinks();
const app = document.getElementById("app");
const PREVIEW_LIMIT = 12;

const data = await fetch("data/outlets.json").then((r) => r.json());
document.getElementById("data-date").textContent = new Date(data.generated).toLocaleDateString("en-AU", {
  day: "numeric", month: "long", year: "numeric",
});

const { url, title } = await currentTab();
const outlet = url ? findOutlet(data, url) : null;
if (outlet) showOutlet(outlet);
else showOwners();

/**
 * The active tab's address and title. The browser only reveals them on sites in the extension's host
 * permissions.
 */
async function currentTab() {
  // Preview: popup.html?url=https://...&title=... shows that page (used for screenshots and for trying it outside
  // the extension). The browser always opens the real popup without parameters.
  const params = new URLSearchParams(location.search);
  const preview = params.get("url");
  if (preview || typeof chrome === "undefined" || !chrome.tabs) return { url: preview, title: params.get("title") };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return { url: tab?.url ?? null, title: tab?.title ?? null };
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const child of children) node.append(child);
  return node;
}

function metaLine(o) {
  const parts = [o.location];
  if (o.paywalled) parts.push("Subscriber only");
  return parts.filter(Boolean).join(" · ");
}

function outletItem(o, current) {
  const li = el("li", { className: current ? "current" : "" });
  li.append(el("a", { href: homeUrl(o), target: "_blank", rel: "noopener", textContent: o.name }));
  li.append(el("span", { className: "muted", textContent: " · " + metaLine(o) }));
  return li;
}

function fillList(list, button, outlets, current) {
  const render = (all) => {
    list.replaceChildren(...(all ? outlets : outlets.slice(0, PREVIEW_LIMIT)).map((o) => outletItem(o, o === current)));
    button.hidden = all || outlets.length <= PREVIEW_LIMIT;
  };
  button.textContent = `Show all ${outlets.length}`;
  button.onclick = () => render(true);
  render(false);
}

function showOutlet(outlet) {
  const owner = ownerOf(data, outlet);
  const view = document.getElementById("tpl-outlet").content.cloneNode(true);
  const q = (s) => view.querySelector(s);

  q(".outlet-name").textContent = outlet.name;
  q(".outlet-meta").textContent = metaLine(outlet);
  if (outlet.paywalled) q(".outlet-meta").classList.add("has-paywall");

  q(".owner").style.setProperty("--c", owner.colour);
  q(".owner-title").textContent = owner.name;
  q(".owner-kind").textContent = owner.kind;

  if (owner.about) {
    q(".quote").hidden = false;
    q(".quote-text").textContent = `“${owner.about}”`;
    q(".quote-source").href = owner.aboutSource;
    q(".quote-source").textContent = `${owner.name}, ${new URL(owner.aboutSource).hostname.replace(/^www\./, "")}`;
    q(".summary").textContent = owner.description;
    q(".summary").prepend(el("strong", { textContent: "Our summary: " }));
  } else {
    q(".summary").textContent = owner.description;
  }
  if (owner.website) {
    const link = q(".owner-site a");
    link.href = owner.website;
    link.textContent = `About ${owner.name} →`;
    q(".owner-site").hidden = false;
  }

  showCoverage(q(".coverage"), outlet, owner);

  const all = outletsOf(data, owner.key);
  q(".siblings-title").textContent =
    all.length > 1 ? `${owner.name} owns ${all.length} outlets we know of` : `The only outlet we know of from ${owner.name}`;
  fillList(q(".outlet-list"), q(".show-all"), all, outlet);

  app.replaceChildren(view);
  app.append(browseLink());
}

/**
 * "Find other coverage": on an article, search links for its headline across Google News and each other owner's
 * sites. The reader can edit the search text; the links follow. Only links: nothing is fetched.
 */
function showCoverage(section, outlet, owner) {
  const headline = headlineFrom(title, url, [outlet.name, owner.name]);
  if (!headline) return;
  const input = section.querySelector(".coverage-query");
  const all = section.querySelector(".coverage-all");
  const list = section.querySelector(".coverage-owners");
  const label = section.querySelector(".coverage-label");

  const render = () => {
    const query = searchQuery(input.value);
    all.hidden = list.hidden = label.hidden = !query;
    if (!query) return;
    all.href = googleNewsUrl(query);
    list.replaceChildren(...ownerSearches(data, owner.key, query).map(({ owner: o, url: href }) => {
      const li = el("li", {}, el("a", { href, target: "_blank", rel: "noopener", textContent: o.name }));
      li.style.setProperty("--c", o.colour);
      return li;
    }));
  };
  input.value = headline;
  input.oninput = render;
  render();
  section.hidden = false;
}

function browseLink() {
  const button = el("button", { type: "button", className: "link", textContent: "Browse every owner" });
  button.onclick = showOwners;
  return el("p", { className: "browse" }, button);
}

function showOwners() {
  const intro = el("section", { className: "outlet" },
    el("h1", { className: "outlet-name", textContent: "Australian news owners" }),
    el("p", { className: "outlet-meta", textContent:
      url && !outlet ? "This site isn't one of the news outlets we know of." : "Open a news site to see who owns it." }));

  const owners = data.owners
    .map((o) => ({ owner: o, outlets: outletsOf(data, o.key) }))
    .filter((x) => x.outlets.length > 0)
    .sort((a, b) => b.outlets.length - a.outlets.length);

  const list = el("section", { className: "owners" });
  const rows = owners.map(({ owner, outlets }) => {
    const summary = el("summary", {},
      el("span", { className: "dot", ariaHidden: "true" }),
      el("span", { className: "owner-row-name", textContent: owner.name }),
      el("span", { className: "owner-row-kind muted", textContent: `· ${owner.kind}` }),
      el("span", { className: "owner-row-count muted", textContent: String(outlets.length),
        title: `${outlets.length} outlet${outlets.length === 1 ? "" : "s"}` }));
    const ul = el("ul", { className: "outlet-list" });
    const more = el("button", { type: "button", className: "show-all" });
    fillList(ul, more, outlets, null);
    const details = el("details", { className: "owner-row" }, summary, el("p", { className: "summary", textContent: owner.description }), ul, more);
    details.style.setProperty("--c", owner.colour);
    list.append(details);
    return { owner, outlets, details, ul, more, filtered: false };
  });

  const search = el("input", {
    type: "search", className: "search", placeholder: "Search owners or outlets",
    autocomplete: "off", spellcheck: false,
  });
  search.setAttribute("aria-label", "Search owners or outlets");
  const empty = el("p", { className: "empty muted", hidden: true });

  search.oninput = () => {
    const query = search.value;
    let shown = 0;
    for (const row of rows) {
      const result = searchOwner(row.owner, row.outlets, query);
      row.details.hidden = !result;
      if (!result) continue;
      shown++;
      // When the owner itself matches, keep its full outlet list; when only some outlets match, open the
      // owner and list just those.
      const onlyOutlets = !result.ownerHit && result.outlets.length > 0;
      if (onlyOutlets || row.filtered) fillList(row.ul, row.more, onlyOutlets ? result.outlets : row.outlets, null);
      row.filtered = onlyOutlets;
      row.details.open = query.trim() !== "" && result.outlets.length > 0;
    }
    empty.textContent = `No owners or outlets match “${query.trim()}”.`;
    empty.hidden = shown > 0;
  };

  app.replaceChildren(intro, el("div", { className: "search-wrap" }, search), empty, list);
  search.focus();
}
