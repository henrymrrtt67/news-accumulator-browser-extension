// Zips the extension for the stores: src/ for the Chrome Web Store and Edge Add-ons, dist/firefox/ for Firefox
// Add-ons. Run via `npm run package`, which builds and tests first.
//
// Written in Node, not PowerShell's Compress-Archive, because Windows PowerShell 5.1 stores paths inside the zip with
// backslashes (lib\match.js), which the stores reject or can't find. Zip paths must use forward slashes.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");
const dist = join(root, "dist");

/** Every file under dir, as paths relative to it with forward slashes, in a stable order. */
function filesIn(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join("/"));
    }
  };
  walk(dir);
  return out;
}

// Don't ship placeholder text: refuse while any TODO is left in the extension's pages.
const todos = filesIn(src)
  .filter((f) => /\.(html|js)$/.test(f))
  .flatMap((f) => readFileSync(join(src, f), "utf8").split("\n")
    .map((line, i) => (line.includes("TODO") ? `  ${f}:${i + 1}  ${line.trim()}` : null))
    .filter(Boolean));
if (todos.length) {
  console.error("Not packaging: there are TODOs left in the extension (e.g. the mission text on the welcome page):");
  console.error(todos.join("\n"));
  process.exit(1);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A standard zip of every file in dir, with manifest.json at the top level as the stores require. */
function zipFolder(dir) {
  const locals = [];
  const central = [];
  let offset = 0;
  // A fixed timestamp (1 Jan 2020) so the same files always give the same zip.
  const time = 0, date = ((2020 - 1980) << 9) | (1 << 5) | 1;
  for (const name of filesIn(dir)) {
    const data = readFileSync(join(dir, name));
    const packed = deflateRawSync(data, { level: 9 });
    const stored = packed.length >= data.length; // Already-compressed files (PNGs) are smaller left as they are.
    const body = stored ? data : packed;
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, body);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4); // version made by
    entry.writeUInt16LE(20, 6); // version needed
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(stored ? 0 : 8, 10);
    entry.writeUInt16LE(time, 12);
    entry.writeUInt16LE(date, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);

    offset += 30 + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  const count = central.length / 2;
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const firefox = join(dist, "firefox");
if (!existsSync(join(firefox, "manifest.json"))) {
  console.error("No Firefox build in dist/firefox. Run `npm run build` first (`npm run package` does).");
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
mkdirSync(dist, { recursive: true });
for (const [label, dir, file] of [
  ["Chrome/Edge", src, `who-owns-this-${version}.zip`],
  ["Firefox", firefox, `who-owns-this-firefox-${version}.zip`],
]) {
  const zip = zipFolder(dir);
  writeFileSync(join(dist, file), zip);
  console.log(`${label} package: dist/${file} (${Math.round(zip.length / 1024)} KB)`);
}
