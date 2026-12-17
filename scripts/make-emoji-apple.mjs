// Makes the Apple emoji set in public/emoji-apple (Yasser, 17 December 2026: "apple emojis in this repo, use them",
// about emoji-mart, which draws its "apple" set from the same pictures). The pictures are Apple's, from the npm
// package emoji-datasource-apple (github.com/iamcal/emoji-data). Its code is MIT, but its README says Apple's images
// are "not licensed for commercial usage": Yasser was told and chose them anyway. Each person can still pick Fluent's
// flat or 3D set in Appearance (shared/lib/emoji-style.ts).
//
// Each picture is saved as public/emoji-apple/<code>.webp, where <code> is the emoji's code points in hex joined by "-",
// without the invisible FE0F (the key src/shared/ui/emoji-text.tsx makes). The package has 64 by 64 pictures only, so
// they stay 64 by 64 (made bigger they would only blur). Default skin tone only.
//
// Run again only to update the set (the package is about 100 MB):
//   npm pack emoji-datasource-apple@16.0.0      (in an empty folder outside the project)
//   tar -xzf emoji-datasource-apple-16.0.0.tgz
//   node scripts/make-emoji-apple.mjs <that folder>/package
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const PKG = process.argv[2];
if (!PKG) throw new Error("Give the unpacked emoji-datasource-apple folder: node scripts/make-emoji-apple.mjs <folder>/package");
const OUT = new URL("../public/emoji-apple/", import.meta.url);
const SIZE = 64;

const { version } = JSON.parse(await readFile(join(PKG, "package.json"), "utf8"));
const list = JSON.parse(await readFile(join(PKG, "emoji.json"), "utf8"));
const key = (unified) =>
  unified
    .toLowerCase()
    .split("-")
    .filter((c) => c !== "fe0f")
    .join("-");

await mkdir(OUT, { recursive: true });
let done = 0;
let skipped = 0;
for (const e of list) {
  if (!e.has_img_apple) {
    skipped++;
    continue;
  }
  const png = await readFile(join(PKG, "img", "apple", "64", e.image)).catch(() => null);
  if (!png) {
    skipped++;
    continue;
  }
  const webp = await sharp(png).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toBuffer();
  await writeFile(new URL(`${key(e.unified)}.webp`, OUT), webp);
  done++;
}

// The site's own drawings (scripts/emoji-own/<code>.svg) replace the set's, as in the Fluent sets: the scorpion.
const OWN = new URL("emoji-own/", import.meta.url);
for (const file of await readdir(OWN).catch(() => [])) {
  if (!file.endsWith(".svg")) continue;
  const webp = await sharp(fileURLToPath(new URL(file, OWN)), { density: 600 }).resize(SIZE, SIZE).webp({ quality: 92 }).toBuffer();
  await writeFile(new URL(file.replace(/\.svg$/, ".webp"), OUT), webp);
}

await writeFile(
  new URL("LICENSE.txt", OUT),
  `The emoji pictures in this folder are Apple's (Apple Color Emoji, Copyright (c) Apple Inc.), taken from the npm package\nemoji-datasource-apple ${version} (https://github.com/iamcal/emoji-data) and saved as ${SIZE}x${SIZE} WebP, except the site's own\ndrawings from scripts/emoji-own (1f982, the scorpion). emoji-data's README says Apple's images are not licensed for\ncommercial usage; they are used here by the company's choice (17 December 2026).\n`,
);
console.log(`${done} emoji written, ${skipped} skipped, from emoji-datasource-apple ${version}`);
