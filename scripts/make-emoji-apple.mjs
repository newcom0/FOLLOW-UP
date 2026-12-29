// Makes the Apple emoji set in public/emoji-apple (Yasser, 17 December 2026: "apple emojis in this repo, use them",
// about emoji-mart, which draws its "apple" set from the same pictures). The pictures are Apple's, from the npm
// package emoji-datasource-apple (github.com/iamcal/emoji-data). Its code is MIT, but its README says Apple's images
// are "not licensed for commercial usage": Yasser was told and chose them anyway. Since 21 December 2026 they are the only
// set (the Fluent flat and 3D sets and the choice in the account menu were removed).
//
// Each picture is saved as public/emoji-apple/<code>.webp, where <code> is the emoji's code points in hex joined by "-",
// without the invisible FE0F (the key src/shared/ui/emoji-text.tsx makes). The package has 64 by 64 pictures only, so
// they stay 64 by 64 (made bigger they would only blur). With every skin tone since 29 December 2026 (Yasser: "the emojis
// should all be the apple ones"; a phone's keyboard sends them). Run scripts/make-emoji-font.mjs after it.
//
// Run again only to update the set (the package is about 100 MB):
//   npm pack emoji-datasource-apple@16.0.0      (in an empty folder outside the project)
//   tar -xzf emoji-datasource-apple-16.0.0.tgz
//   node scripts/make-emoji-apple.mjs <that folder>/package
// Did a picture change that was already live? Count SET up in src/shared/ui/emoji-text.tsx, or browsers keep the old one.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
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
for (const e of list.flatMap((one) => [one, ...Object.values(one.skin_variations ?? {})])) {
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

// No own drawings here: the site drew its scorpion only because Fluent's didn't look like the iPhone's (14 December
// 2026). This set is Apple's, so its scorpion is Apple's too (Yasser, 17 December 2026: "make those apple too").

await writeFile(
  new URL("LICENSE.txt", OUT),
  `The emoji pictures in this folder are Apple's (Apple Color Emoji, Copyright (c) Apple Inc.), taken from the npm package\nemoji-datasource-apple ${version} (https://github.com/iamcal/emoji-data) and saved as ${SIZE}x${SIZE} WebP.\nemoji-data's README says Apple's images are not licensed for\ncommercial usage; they are used here by the company's choice (17 December 2026).\n`,
);
console.log(`${done} emoji written, ${skipped} skipped, from emoji-datasource-apple ${version}`);
