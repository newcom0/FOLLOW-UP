// Writes src/shared/web-bridge/features/<name>.ts: each website feature's front door (src/features/<name>/index.ts)
// without its screens. The website's data files import a feature through its front door ("@/features/projects"),
// and that file also lists web pages and buttons, which can't run on a phone. metro.config.js sends those imports
// here instead, so the phone gets the same rules, types and API calls, and none of the web screens.
//
// Run it after the website adds or renames something in a feature's index.ts:  npm run bridge
// `npm run bridge -- --check` only says if a file is out of date (for CI).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webFeatures = path.resolve(here, "../../src/features");
const out = path.resolve(here, "../src/shared/web-bridge/features");
const check = process.argv.includes("--check");

/** A line is a screen (left out) when it points at a .tsx file or a folder of screens. */
function isScreen(featureDir, from) {
  if (/^\.\/(components|pages|hooks)\//.test(from)) return true;
  const base = path.resolve(featureDir, from);
  return fs.existsSync(`${base}.tsx`) || fs.existsSync(path.join(base, "index.tsx"));
}

let stale = 0;
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(webFeatures).sort()) {
  const dir = path.join(webFeatures, name);
  const index = path.join(dir, "index.ts");
  if (!fs.existsSync(index)) continue;
  // One export statement can run over several lines: join them first.
  const text = fs.readFileSync(index, "utf8").replace(/\{[^}]*\}/g, (m) => m.replace(/\s+/g, " "));
  const kept = text
    .split("\n")
    .filter((line) => /^export\b/.test(line))
    .filter((line) => {
      const from = line.match(/from\s+["']([^"']+)["']/)?.[1];
      return from && !isScreen(dir, from);
    })
    .map((line) => line.replace(/from\s+["']\.\/([^"']+)["']/, `from "@/features/${name}/$1"`));
  const body = [
    `// Made by scripts/make-bridge.mjs from src/features/${name}/index.ts (the website): its exports without the web`,
    "// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.",
    ...kept,
    "",
  ].join("\n");
  const file = path.join(out, `${name}.ts`);
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (before === body) continue;
  stale++;
  if (check) console.log(`out of date: ${path.relative(process.cwd(), file)}`);
  else fs.writeFileSync(file, body);
}
if (check && stale) process.exit(1);
console.log(check ? "bridge: up to date" : `bridge: ${stale} file(s) written`);
