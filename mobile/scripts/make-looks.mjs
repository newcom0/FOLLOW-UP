// Reads the real colours and corners of every theme from the website's own style files, and writes them to
// src/shared/theme/looks.json for the app. So a colour is decided in one place, the site's CSS (src/app/*.css), and the
// app never has a copy that somebody typed. Run it after a theme's colours change:
//   node mobile/scripts/make-looks.mjs <folder of a built site>      (npm run build:static makes ../out)
// It opens the built site in a browser, puts each theme on, and asks the browser what every colour comes to: once on the
// page itself (behind it is the theme's scene) and once inside a window, which is another paper in the themes with a scene.
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(path.join(root, "package.json"))("@playwright/test");
const site = path.resolve(process.argv[2] ?? path.join(root, "out"));
const LOOKS = ["ink", "night", "navy", "wine", "forest", "onyx", "aurora", "babylon", "baghdad", "glow", "christmas", "halloween", "iraq", "cyberpunk", "noir"];
const COLORS = ["bg", "card", "card-2", "pop", "text", "muted", "faint", "chip", "line", "line-strong", "accent", "on-accent", "accent-hover", "accent-soft", "accent-ink", "on-accent-soft", "danger", "danger-soft", "success", "success-soft", "nd-ink", "nd-soft", "star"];
const STATES = ["new", "todo", "progress", "review", "testing", "done", "blocked", "cancelled"];
const RADII = ["md", "lg", "xl", "2xl", "3xl"];

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = [url, `${url}.html`, `${url}/index.html`].map((f) => path.join(site, f)).find((f) => f.startsWith(site) && existsSync(f) && path.extname(f));
  if (!file) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const all = {};
for (const look of LOOKS) {
  await page.goto(`${base}/login`);
  await page.evaluate((l) => { localStorage.clear(); localStorage.setItem("p3.look", l); }, look);
  await page.goto(`${base}/login`, { waitUntil: "load" });
  if ((await page.evaluate(() => document.documentElement.dataset.look ?? "ink")) !== look) throw new Error(`The built site in ${site} does not know the theme "${look}": build it again (npm run build:static).`);
  all[look] = await page.evaluate(([COLORS, STATES, RADII]) => {
    const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    /** What a colour comes to: "#rrggbb", or "rgba(…)" when it can be seen through. */
    const flat = (css) => {
      dot.clearRect(0, 0, 1, 1);
      dot.fillStyle = css;
      dot.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
      return a > 252 ? `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}` : `rgba(${r},${g},${b},${+(a / 255).toFixed(3)})`;
    };
    const read = (host) => {
      /** A new element each time: the site fades from one colour to the next, and would be asked in the middle of it. */
      const ask = (css, read) => {
        const probe = document.createElement("i");
        probe.style.cssText = `position:absolute;transition:none;animation:none;${css}`;
        const found = read(getComputedStyle(host.appendChild(probe)));
        probe.remove();
        return found;
      };
      const color = (name) => ask(`color:var(--${name})`, (c) => (c.getPropertyValue(`--${name}`) ? flat(c.color) : null));
      const size = (name) => ask(`inline-size:var(--${name})`, (c) => Math.round(parseFloat(c.inlineSize) * 10) / 10);
      const out = Object.fromEntries(COLORS.map((c) => [c.replace(/-(\w)/g, (_, x) => x.toUpperCase()), color(c)]));
      out.st = Object.fromEntries(STATES.map((s) => [s, { bg: color(`st-${s}`), ink: color(`st-${s}-ink`) }]));
      out.av = [1, 2, 3, 4, 5].map((n) => ({ bg: color(`av-${n}`), ink: color(`av-${n}-ink`) }));
      out.tones = [0, 1, 2, 3, 4, 5].map((n) => ({ bg: color(`t${n}`), ink: color(`t${n}-on`) })).filter((t) => t.bg);
      out.radius = Object.fromEntries(RADII.map((r) => [r, size(`radius-${r}`)]));
      return out;
    };
    const win = document.body.appendChild(document.createElement("section"));
    win.className = "nd-win";
    const shell = getComputedStyle(win);
    const frame = { width: parseFloat(shell.borderTopWidth) || 0, color: flat(shell.borderTopColor), radius: parseFloat(shell.borderTopLeftRadius) || 0 };
    const found = { dark: document.documentElement.classList.contains("dark"), world: document.documentElement.hasAttribute("data-world"), page: read(document.body), window: read(win), frame };
    win.remove();
    return found;
  }, [COLORS, STATES, RADII]);
}
await browser.close();
server.close();
const out = path.join(root, "mobile/src/shared/theme/looks.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(all, null, 1)}\n`);
console.log(`${LOOKS.length} themes in ${path.relative(root, out)}`);
