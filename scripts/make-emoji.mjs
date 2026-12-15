// Makes the site's emoji pictures: Microsoft's Fluent Emoji (MIT licence, github.com/microsoft/fluentui-emoji), so an
// emoji looks the same on every device. Two styles: "3d", round and shiny like the iPhone's (Yasser, 8 December 2026),
// in public/emoji; and "flat", clearer at small sizes (Ali, 15 December 2026: "a clearer emoji set, 2D if possible"),
// in public/emoji-flat. Each person picks one in Appearance (shared/lib/emoji-style.ts); flat is the default.
// Each picture is saved as <folder>/<code>.webp, 96 by 96, where <code> is the emoji's code points in hex joined by
// "-", without the invisible FE0F (the same key src/shared/ui/emoji-text.tsx makes). Default skin tone only.
//
// Run again only to update a set:
//   node scripts/make-emoji.mjs        3D   (downloads about 100 MB, writes about 7 MB)
//   node scripts/make-emoji.mjs flat   flat (downloads about 5 MB, writes about 3 MB)
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const REPO = "microsoft/fluentui-emoji";
const FLAT = process.argv[2] === "flat";
const OUT = new URL(FLAT ? "../public/emoji-flat/" : "../public/emoji/", import.meta.url);
const SIZE = 96;

const get = async (url, as = "json") => {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url);
    if (r.ok) return as === "json" ? r.json() : Buffer.from(await r.arrayBuffer());
    if (r.status === 404) return null;
    await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
  }
  throw new Error(`Could not get ${url}`);
};

const key = (unicode) =>
  unicode
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((c) => c && c !== "fe0f")
    .join("-");

// One version of the set, so running it twice gives the same pictures.
const head = await get(`https://api.github.com/repos/${REPO}/commits/main`);
const sha = head.sha;
const tree = await get(`https://api.github.com/repos/${REPO}/git/trees/${sha}?recursive=1`);
const paths = tree.tree.map((t) => t.path);
// assets/<Name>/3D/x.png (or Flat/x_flat.svg), under Default/ for emoji that have skin tones.
const pictures = new Map();
const pattern = FLAT ? /^assets\/([^/]+)\/(?:Default\/)?Flat\/[^/]+\.svg$/ : /^assets\/([^/]+)\/(?:Default\/)?3D\/[^/]+\.png$/;
for (const p of paths) {
  const m = p.match(pattern);
  if (m) pictures.set(m[1], p);
}
const raw = (p) => `https://raw.githubusercontent.com/${REPO}/${sha}/${p.split("/").map(encodeURIComponent).join("/")}`;

await mkdir(OUT, { recursive: true });
const names = [...pictures.keys()];
let done = 0;
let skipped = 0;
const work = async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const meta = await get(raw(`assets/${name}/metadata.json`));
    const png = meta?.unicode ? await get(raw(pictures.get(name)), "buffer") : null;
    if (!png) {
      skipped++;
      continue;
    }
    // A flat picture is a drawing (SVG): drawn sharp at a high density, then made small.
    const webp = await sharp(png, FLAT ? { density: 400 } : {}).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82 }).toBuffer();
    await writeFile(new URL(`${key(meta.unicode)}.webp`, OUT), webp);
    if (++done % 200 === 0) console.log(`${done} done`);
  }
};
await Promise.all(Array.from({ length: 12 }, work));

// The site's own drawings (scripts/emoji-own/<code>.svg) replace Fluent's: the scorpion since 14 December 2026 (in
// both styles; a flat one, when there is one, is scripts/emoji-own/flat/<code>.svg).
const OWN = new URL(FLAT ? "emoji-own/flat/" : "emoji-own/", import.meta.url);
for (const file of await readdir(OWN).catch(() => [])) {
  if (!file.endsWith(".svg")) continue;
  const webp = await sharp(fileURLToPath(new URL(file, OWN)), { density: 600 }).resize(SIZE, SIZE).webp({ quality: 92 }).toBuffer();
  await writeFile(new URL(file.replace(/\.svg$/, ".webp"), OUT), webp);
}

const licence = await get(raw("LICENSE"), "buffer");
await writeFile(
  new URL("LICENSE.txt", OUT),
  `The emoji pictures in this folder are Fluent Emoji${FLAT ? " (Flat)" : " (3D)"} by Microsoft (https://github.com/${REPO}, version ${sha}),\nresized to ${SIZE}x${SIZE} WebP, except the site's own drawings from scripts/emoji-own (1f982, the scorpion). Licence:\n\n${licence}`,
);
console.log(`${done} emoji written, ${skipped} skipped, from ${REPO}@${sha.slice(0, 7)}`);
