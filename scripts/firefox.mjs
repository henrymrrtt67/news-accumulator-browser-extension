// The Firefox build: a copy of src/ in dist/firefox/ whose manifest has Firefox's settings (manifest.firefox.json)
// in place of Chrome's. Chrome warns about Firefox-only keys and the reverse, so each browser gets its own manifest.
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The Chrome manifest with Firefox's keys swapped in. Keys starting with "_" in the overlay are notes. */
export function firefoxManifest(chromeManifest, overlay) {
  const firefox = { ...chromeManifest };
  for (const [key, value] of Object.entries(overlay)) if (!key.startsWith("_")) firefox[key] = value;
  return firefox;
}

/** Writes dist/firefox/: everything in src/, with the Firefox manifest. Returns the folder. */
export function writeFirefoxBuild(root, chromeManifest, overlay) {
  const out = join(root, "dist", "firefox");
  rmSync(out, { recursive: true, force: true });
  cpSync(join(root, "src"), out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify(firefoxManifest(chromeManifest, overlay), null, 2) + "\n");
  return out;
}
