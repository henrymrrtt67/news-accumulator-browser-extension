// Uploads a new version of the extension to the Chrome Web Store and submits it for review, using the Chrome Web
// Store API v2 with a service account. Run by the release workflow:
//
//   node scripts/publish-chrome.mjs dist/who-owns-this-<version>.zip
//
// Environment:
//   CHROME_SERVICE_ACCOUNT_KEY  the service account's JSON key (the whole file's contents)
//   CHROME_PUBLISHER_ID         Developer Dashboard → Publisher → Settings
//   CHROME_EXTENSION_ID         the item's 32-character id (dashboard → the item → Package)
//
// The API can only update an item that already exists: the first version goes through the dashboard by hand.
// The new version is published with the item's existing visibility (an Unlisted item stays Unlisted), once
// Google's review approves it.
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SCOPE = "https://www.googleapis.com/auth/chromewebstore";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://chromewebstore.googleapis.com";

const base64url = (data) => Buffer.from(data).toString("base64url");

/** A signed JWT asking Google for an access token as the service account (Google's service account flow). */
export function serviceAccountJwt(key, now = Math.floor(Date.now() / 1000)) {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(key.private_key, "base64url");
  return `${header}.${claims}.${signature}`;
}

/** The upload's state, whichever spelling the API uses ("IN_PROGRESS" in the enum, "UPLOAD_IN_PROGRESS" in places). */
export function uploadState(response) {
  return String(response?.uploadState ?? response?.lastAsyncUploadState ?? "").replace(/^UPLOAD_/, "");
}

async function call(method, url, token, body, contentType) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(contentType ? { "Content-Type": contentType } : {}) },
    body,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) throw new Error(`${method} ${url} failed (HTTP ${res.status}):\n${JSON.stringify(json, null, 2)}`);
  return json;
}

async function main() {
  const zipPath = process.argv[2];
  const { CHROME_SERVICE_ACCOUNT_KEY, CHROME_PUBLISHER_ID, CHROME_EXTENSION_ID } = process.env;
  const missing = ["CHROME_SERVICE_ACCOUNT_KEY", "CHROME_PUBLISHER_ID", "CHROME_EXTENSION_ID"].filter((n) => !process.env[n]);
  if (!zipPath || missing.length) {
    console.error(`Usage: node scripts/publish-chrome.mjs <zip>, with ${missing.join(", ") || "the environment above"} set.`);
    process.exit(1);
  }

  const key = JSON.parse(CHROME_SERVICE_ACCOUNT_KEY);
  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: serviceAccountJwt(key) }),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(`Couldn't get an access token for ${key.client_email}: ${JSON.stringify(tokenJson)}`);
  const token = tokenJson.access_token;

  const item = `publishers/${CHROME_PUBLISHER_ID}/items/${CHROME_EXTENSION_ID}`;

  console.log(`Uploading ${zipPath} to ${item}…`);
  let upload = await call("POST", `${API}/upload/v2/${item}:upload`, token, readFileSync(zipPath), "application/zip");
  // Large uploads can be processed asynchronously: poll until done (up to 5 minutes).
  for (let i = 0; uploadState(upload) === "IN_PROGRESS" && i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    upload = await call("GET", `${API}/v2/${item}:fetchStatus`, token);
  }
  if (uploadState(upload) !== "SUCCEEDED") throw new Error(`Upload didn't succeed:\n${JSON.stringify(upload, null, 2)}`);
  console.log(`Uploaded${upload.crxVersion ? ` version ${upload.crxVersion}` : ""}.`);

  // Submit for review; it's published automatically once approved, with the item's existing visibility.
  const published = await call("POST", `${API}/v2/${item}:publish`, token, JSON.stringify({ publishType: "DEFAULT_PUBLISH" }), "application/json");
  for (const w of published.warningInfo?.warnings ?? []) console.log(`::warning::Chrome Web Store: ${w.reason}: ${w.description}`);
  console.log(`Submitted for review. State: ${published.state ?? "(not reported)"}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
