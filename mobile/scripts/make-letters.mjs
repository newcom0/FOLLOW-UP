// How wide every letter of the app's font is, Arabic ones in each of their forms: src/shared/ui/nodes/letters.ts, from
// which the map knows how much room a name takes before it is drawn (words.ts). To be run again only when the font
// changes: node scripts/make-letters.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const HERE = path.resolve(import.meta.dirname, ".."), need = createRequire(path.join(HERE, "../package.json"));
const { chromium } = need("@playwright/test");
const font = (name) => fs.readFileSync(path.join(HERE, `node_modules/@expo-google-fonts/readex-pro/${name}.ttf`)).toString("base64");
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" })), page = await browser.newPage();
const found = await page.evaluate(
  async ({ bold, plain }) => {
    for (const [name, data] of [["bold", bold], ["plain", plain]]) document.fonts.add(await new FontFace(name, `url(data:font/ttf;base64,${data})`).load());
    const c = document.createElement("canvas").getContext("2d"), wide = (name, t) => ((c.font = `1000px ${name}`), Math.round(c.measureText(t).width) / 1000);
    const J = "\u0640", stroke = wide("bold", J.repeat(9)) - wide("bold", J.repeat(8)), all = {}, range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i));
    // Alone, at the end of a word, at its start, in its middle: beside a plain stroke, less that stroke.
    for (const l of [...range(0x621, 0x63a), ...range(0x640, 0x64a), "پ", "چ", "ژ", "ک", "گ", "ی", "لا", "لأ", "لإ", "لآ"]) all[l] = [l, J + l, l + J, J + l + J].map((t) => Math.round((wide("bold", t) - (t.length - l.length) * stroke) * 1000) / 1000);
    for (const l of [...range(0x20, 0x7e), ...range(0xa1, 0xff), ...range(0x660, 0x669), "،", "؛", "؟", "«", "»", "…", "–", "—", "•", "’", "“", "”", "★", "٪"]) all[l] = [wide("bold", l)];
    const some = "منصة الحجز الإلكتروني متأخرة يوم واحد الأخطاء الملفات Online booking platform 2 late in 20 days, Sales app";
    return { all, plain: wide("plain", some) / wide("bold", some) };
  },
  { bold: font("600SemiBold/ReadexPro_600SemiBold"), plain: font("400Regular/ReadexPro_400Regular") },
);
await browser.close();
const lines = Object.entries(found.all).map(([l, w]) => `  ${JSON.stringify(l)}: [${w.join(", ")}],`);
fs.writeFileSync(
  path.join(HERE, "src/shared/ui/nodes/letters.ts"),
  `// Made by scripts/make-letters.mjs from the app's font (Readex Pro, 600), for a size of 1: how wide a letter is alone, and an
// Arabic one also at the end, at the start and in the middle of a word.
export const LETTERS: Record<string, number[]> = {
${lines.join("\n")}
};
/** The same words in the plain weight (400) are so much narrower. */
export const PLAIN = ${Math.round(found.plain * 1000) / 1000};
`,
);
console.log(lines.length, "letters, plain", found.plain);
