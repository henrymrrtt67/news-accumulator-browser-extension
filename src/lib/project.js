// Project details shown in the popup and on the welcome page. Change the support link here.
// The extension only links to Ko-fi: it never loads Ko-fi's (or anyone's) code, which Chrome extensions
// aren't allowed to do, and payments happen entirely on Ko-fi's site.
export const SUPPORT_URL = "https://ko-fi.com/henrymerritt50088";

/** Points every [data-support-link] at the support page and every [data-about-link] at the welcome page. */
export function wireProjectLinks(root = document) {
  for (const a of root.querySelectorAll("[data-support-link]")) {
    a.href = SUPPORT_URL;
    a.target = "_blank";
    a.rel = "noopener";
  }
  for (const a of root.querySelectorAll("[data-about-link]")) {
    a.href = "welcome.html";
    a.target = "_blank";
  }
}
