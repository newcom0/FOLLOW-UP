// Makes the app icons (PNG) from the logo, the planet with its ring and moon of src/app/icon.svg, on the night tile:
//   public/icons/icon-192.png, icon-512.png    the tile with round corners (Android, desktop), transparent around it
//   public/icons/icon-maskable-512.png         a full night square, the logo well inside the middle 80% circle, so any
//                                              mask shape (circle, squircle, teardrop) keeps all of it
//   public/icons/apple-touch-icon.png (180)    a full night square; iPhone and iPad round the corners themselves
//   public/icons/badge-96.png                  the planet and ring alone in white, for Android's status bar (notifications)
// It draws them with Playwright's browser (already a dev dependency), so no image package is needed. Run it again
// after the logo changes and commit the PNGs:  node scripts/make-icons.mjs
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const NIGHT = "#05081a";
const source = readFileSync("src/app/icon.svg", "utf8");
// The logo's shapes (between the mark comments, inside their <g>), in the logo's own 64×64 grid, and the gradients.
const mark = /<!-- mark -->\s*<g[^>]*>([\s\S]*?)<\/g>\s*<!-- \/mark -->/.exec(source)?.[1];
if (!mark) throw new Error("No <!-- mark --> <g> in src/app/icon.svg");
const defs = /<defs>[\s\S]*?<\/defs>/.exec(source)?.[0] ?? "";
// The mark's middle is the planet's, (32, 32).
const logo = (scale) => `<g transform="translate(${32 - 32 * scale} ${32 - 32 * scale}) scale(${scale})">${mark}</g>`;

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;
const ICONS = [
  // The tab icon as it is (round wine tile, logo at 75%).
  { file: "icon-192.png", size: 192, svg: source },
  { file: "icon-512.png", size: 512, svg: source },
  // The logo's corners stay inside the 80% circle (half its diagonal × 0.6 ≈ 21 of 25.6).
  { file: "icon-maskable-512.png", size: 512, svg: svg(`${defs}<rect width="64" height="64" fill="${NIGHT}"/>${logo(0.62)}`) },
  { file: "apple-touch-icon.png", size: 180, svg: svg(`${defs}<rect width="64" height="64" fill="${NIGHT}"/>${logo(0.78)}`) },
  // Android's small icon in the status bar next to a notification: only the shape counts (white on transparent).
  { file: "badge-96.png", size: 96, svg: svg(logo(1.05).replace(/fill="(#[0-9a-f]+|url\(#\w+\))"/gi, 'fill="#ffffff"').replace(/stroke="#[0-9a-f]+"/gi, 'stroke="#ffffff"').replace(/ opacity="[0-9.]+"/g, "").replace(/stroke="#ffffff" stroke-width="1.6"/, 'stroke="none"')) },
];

const out = join("public", "icons");
mkdirSync(out, { recursive: true });

// Playwright's own Chromium if it is installed, else the computer's Chrome.
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const icon of ICONS) {
  await page.setViewportSize({ width: icon.size, height: icon.size });
  const markup = icon.svg.replace("<svg ", `<svg width="${icon.size}" height="${icon.size}" `);
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  await page.screenshot({ path: join(out, icon.file), omitBackground: true, clip: { x: 0, y: 0, width: icon.size, height: icon.size } });
  console.log(`${join(out, icon.file)} (${icon.size}×${icon.size})`);
}
await browser.close();
