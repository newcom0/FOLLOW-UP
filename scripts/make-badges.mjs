// The scorpion badges in colours (Yasser, 17 December 2026: "put more scorpion variations"): the site's own drawn scorpion
// (scripts/emoji-own/1f982.svg, the ruby one) recoloured, saved as public/badges/scorpion-<colour>.webp, 128 by 128.
// The badge values are in src/shared/lib/special.ts (SCORPIONS). Run again after changing the drawing or a colour:
//   node scripts/make-badges.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const SIZE = 128;
// The drawing's reds, light to dark: highlight, body, far side, shade (4), dark legs, outline, sting (2).
const RED = ["#ff8a5c", "#e8432a", "#d94a30", "#c2321e", "#a81d12", "#9c2214", "#8f1a10", "#7d1a0e", "#7a160c", "#5a1a12", "#1f0805"];
const COLOURS = {
  ruby: RED,
  gold: ["#fff0a8", "#f2c14a", "#d9a838", "#c4902a", "#a8741a", "#98681a", "#8a5c14", "#6e4810", "#6a440e", "#4a3008", "#1c1204"],
  // Black, with a gold outline and sting.
  onyx: ["#8a8a96", "#3a3a44", "#34343c", "#2a2a32", "#18181e", "#16161c", "#121218", "#0e0e12", "#c9a24a", "#c9a24a", "#7a5a1a"],
  ice: ["#c8f1ff", "#3fa9f5", "#3b8fe0", "#2f74c8", "#1d4f9c", "#1c4a90", "#173f80", "#143670", "#123068", "#0e2448", "#050c18"],
  emerald: ["#b4f5c4", "#2fbf6a", "#2aa860", "#21924f", "#146b38", "#136434", "#0f5a2e", "#0d4c27", "#0c4624", "#0a3a1d", "#03140a"],
  amethyst: ["#ead0ff", "#9b4fe0", "#8a46cc", "#7536b5", "#55218f", "#4f1f86", "#481c7a", "#3d1868", "#391662", "#2c1050", "#0e0418"],
};

const svg = await readFile(new URL("emoji-own/1f982.svg", import.meta.url), "utf8");
const OUT = new URL("../public/badges/", import.meta.url);
await mkdir(OUT, { recursive: true });
for (const [name, colours] of Object.entries(COLOURS)) {
  let s = svg;
  RED.forEach((red, i) => (s = s.replaceAll(new RegExp(red, "gi"), `@${i}@`)));
  colours.forEach((c, i) => (s = s.replaceAll(`@${i}@`, c)));
  const webp = await sharp(Buffer.from(s), { density: 800 }).resize(SIZE, SIZE).webp({ quality: 92 }).toBuffer();
  await writeFile(new URL(`scorpion-${name}.webp`, OUT), webp);
}
console.log(`${Object.keys(COLOURS).length} scorpion badges written to public/badges`);
