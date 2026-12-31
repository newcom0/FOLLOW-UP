// Makes the app's pictures (assets/*.png) from the platform's mark, the tick of three circles in the website's
// src/app/icon.svg, so the site and the app always wear the same one. Run it again after the mark changes:
//   node mobile/scripts/make-icons.mjs        (from the repository's folder: it draws with the site's Playwright)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(path.join(root, "package.json"))("@playwright/test");
const INK = "#211d1e";
const mark = /<!-- mark -->\s*<g[^>]*>([\s\S]*?)<\/g>\s*<!-- \/mark -->/.exec(readFileSync(path.join(root, "src/app/icon.svg"), "utf8"))[1];
/** The tick, `scale` times its size in the 24 × 24 grid, round the middle. */
const tick = (scale, color = "#ffffff") => `<g fill="${color}" transform="translate(${12 - 12 * scale} ${12 - 12 * scale}) scale(${scale})">${mark}</g>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;

const PICTURES = [
  // iPhone rounds the corners itself.
  { file: "icon.png", size: 1024, svg: svg(`<rect width="24" height="24" fill="${INK}"/>${tick(1)}`) },
  // Android cuts any shape out of the middle two thirds, so the mark stays inside them.
  { file: "android-icon-foreground.png", size: 1024, svg: svg(tick(0.68)) },
  { file: "android-icon-background.png", size: 1024, svg: svg(`<rect width="24" height="24" fill="${INK}"/>`) },
  { file: "android-icon-monochrome.png", size: 1024, svg: svg(tick(0.68)) },
  // The small picture in the status bar: only its shape counts.
  { file: "notification-icon.png", size: 96, svg: svg(tick(1.28)) },
  { file: "splash-icon.png", size: 512, svg: svg(`<circle cx="12" cy="12" r="12" fill="${INK}"/>${tick(1)}`) },
  { file: "splash-icon-dark.png", size: 512, svg: svg(`<circle cx="12" cy="12" r="12" fill="#ffffff"/>${tick(1, INK)}`) },
];

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const p of PICTURES) {
  await page.setViewportSize({ width: p.size, height: p.size });
  await page.setContent(`<body style="margin:0;background:transparent">${p.svg.replace("<svg ", `<svg width="${p.size}" height="${p.size}" `)}</body>`);
  await page.screenshot({ path: path.join(root, "mobile/assets", p.file), omitBackground: true });
}
await browser.close();
console.log(`${PICTURES.length} pictures in mobile/assets`);
