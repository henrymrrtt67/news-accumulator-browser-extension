// Sets the toolbar badge to the owner of the news site in each tab (e.g. "9" in Nine's blue on smh.com.au).
// Everything happens locally: the extension only sees the address of tabs on the news sites listed in its
// host permissions, matches it against the bundled data, and sends nothing anywhere.
import { findOutlet, ownerOf } from "./lib/match.js";

const data = fetch(chrome.runtime.getURL("data/outlets.json")).then((r) => r.json());
const defaultTitle = "Who owns this news site?";

async function updateBadge(tabId, url) {
  const outlet = url ? findOutlet(await data, url) : null;
  if (!outlet) {
    await chrome.action.setBadgeText({ tabId, text: "" });
    await chrome.action.setTitle({ tabId, title: defaultTitle });
    return;
  }
  const owner = ownerOf(await data, outlet);
  await chrome.action.setBadgeBackgroundColor({ tabId, color: owner.colour });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ tabId, color: "#ffffff" });
  await chrome.action.setBadgeText({ tabId, text: owner.badge });
  await chrome.action.setTitle({ tabId, title: `${outlet.name} is owned by ${owner.name}` });
}

// Tab badges reset when a tab navigates, so set it again as each page loads.
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.url || change.status === "complete") updateBadge(tabId, tab.url).catch(() => {});
});

// When the extension is installed or the browser starts, label the tabs that are already open.
async function labelOpenTabs() {
  for (const tab of await chrome.tabs.query({})) updateBadge(tab.id, tab.url).catch(() => {});
}
chrome.runtime.onInstalled.addListener(({ reason }) => {
  labelOpenTabs();
  // Explain the project once, on first install (not on updates).
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
});
chrome.runtime.onStartup.addListener(labelOpenTabs);
