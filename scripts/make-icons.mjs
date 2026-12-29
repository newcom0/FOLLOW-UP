// Makes the app icons (PNG) from the platform's mark, the tick of three circles of src/app/icon.svg, white on its black:
//   public/icons/icon-192.png, icon-512.png    the round icon as it is (Android, desktop), transparent around it
//   public/icons/icon-maskable-512.png         a full black square, the mark well inside the middle 80% circle, so any
//                                              mask shape (circle, squircle, teardrop) keeps all of it
//   public/icons/apple-touch-icon.png (180)    a full black square; iPhone and iPad round the corners themselves
//   public/icons/badge-96.png                  the tick alone in white, for Android's status bar (notifications)
// It draws them with Playwright's browser (already a dev dependency), so no image package is needed. Run it again
// after the mark changes, raise ICONS in src/shared/lib/brand.ts (browsers keep an icon under its old address) and
// commit the PNGs:  node scripts/make-icons.mjs
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const INK = "#211d1e";
const source = readFileSync("src/app/icon.svg", "utf8");
// The mark's shapes (between the mark comments, inside their <g>), in the round icon's own 24×24 grid.
const mark = /<!-- mark -->\s*<g[^>]*>([\s\S]*?)<\/g>\s*<!-- \/mark -->/.exec(source)?.[1];
if (!mark) throw new Error("No <!-- mark --> <g> in src/app/icon.svg");
const tick = (scale) => `<g fill="#ffffff" transform="translate(${12 - 12 * scale} ${12 - 12 * scale}) scale(${scale})">${mark}</g>`;

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
const round = svg(`<circle cx="12" cy="12" r="12" fill="${INK}"/>${tick(1)}`);
const square = (scale) => svg(`<rect width="24" height="24" fill="${INK}"/>${tick(scale)}`);
const ICONS = [
  { file: "icon-192.png", size: 192, svg: round },
  { file: "icon-512.png", size: 512, svg: round },
  // It reaches 9.4 from the middle; the 80% circle is 9.6.
  { file: "icon-maskable-512.png", size: 512, svg: square(0.94) },
  { file: "apple-touch-icon.png", size: 180, svg: square(1) },
  // Android's small icon in the status bar next to a notification: only the shape counts (white on transparent).
  { file: "badge-96.png", size: 96, svg: svg(tick(1.28)) },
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
