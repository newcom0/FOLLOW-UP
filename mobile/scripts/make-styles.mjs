// Reads the website's styles (../src/app/*.css, with the Tailwind words that its files and the app's use) and writes them
// as a table for the phone: src/html/sheet.json (what each part means: src/html/css). What a phone has not (a mouse, a
// printer, a wide screen's own rules where they can never be true) is left out. `npm run styles`; also run by the test
// bench and by the build. src/html/phone.css comes last: the few lines that are different on the phone.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), root = path.dirname(mobile);
const { readSelector, split } = await import(pathToFileURL(path.join(mobile, "src/html/css/select.ts")).href);
const req = createRequire(path.join(root, "package.json"));
const out = path.join(mobile, "src/html/sheet.json");

export async function makeStyles({ say = console.log } = {}) {
  const postcss = req("postcss"), tailwind = req("@tailwindcss/postcss"), { transform, Features } = req("lightningcss");
  const from = path.join(root, "src/app/styles.css");
  const files = [...readFileSync(path.join(root, "src/app/layout.tsx"), "utf8").matchAll(/import "\.\/([\w-]+\.css)"/g)].map((m) => path.join(root, "src/app", m[1]));
  // Tailwind looks for its words in the website's files by itself; the app's are named here.
  const first = readFileSync(from, "utf8").replace('@import "tailwindcss";', '@import "tailwindcss";\n@source "../../mobile/src";');
  let css = (await postcss([tailwind({ optimize: false, base: root })]).process(first, { from })).css;
  for (const f of [...files.filter((f) => f !== from), path.join(mobile, "src/html/phone.css")]) if (existsSync(f)) css += `\n${readFileSync(f, "utf8")}`;
  css = transform({ filename: "all.css", code: Buffer.from(css), include: Features.Nesting | Features.MediaQueries, errorRecovery: true }).code.toString();
  const tree = postcss.parse(css);

  const sheet = { first: {}, conds: [], blocks: [], rules: [], by: { c: {}, t: {}, a: {}, u: [] }, attrs: {}, place: { c: {}, t: {} }, before: { c: {}, t: {} }, kids: {}, states: {}, frames: {} };
  const len = (v, u) => Number(v) * (u === "px" ? 1 : 16);
  const LAYERS = ["properties", "theme", "base", "components", "utilities"];

  /** The conditions a rule stands under; null: never on a phone. */
  const condition = (node) => {
    const all = [];
    let layer = LAYERS.length;
    for (let a = node.parent; a && a.type !== "root"; a = a.parent) {
      if (a.type !== "atrule") continue;
      const p = a.params;
      if (a.name === "layer") layer = Math.min(layer, LAYERS.indexOf(p.split(".")[0]) < 0 ? layer : LAYERS.indexOf(p.split(".")[0]));
      else if (a.name === "supports") {
        if (/base-select|hyphens|apple-pay|timeline|moz-orient/.test(p)) return null;
      } else if (a.name === "media" || a.name === "container") {
        if (a.name === "media" && /print|hover: hover|hover:hover|pointer: fine|pointer:fine|prefers-contrast|forced-colors|prefers-color-scheme/.test(p)) return null;
        if (p.includes(",")) return null;
        const name = a.name === "container" ? (/^(?!not\b)([\w-]+)\s/.exec(p)?.[1] ?? "") : "";
        const isNot = /\bnot\b/.test(p);
        if (/prefers-reduced-motion/.test(p)) all.push(["calm", "", /reduce/.test(p) !== isNot ? 1 : 0, 0]);
        for (const [, side, what, v, u] of p.matchAll(/\((min|max)-(width|height):\s*([\d.]+)(px|rem|em)\)/g)) {
          const n = len(v, u), kind = a.name === "container" ? "c" : what === "width" ? "w" : "h";
          const least = side === "min" ? n : 0, most = side === "max" ? n : 1e6;
          all.push(isNot ? (side === "min" ? [kind, name, 0, n - 0.01] : [kind, name, n + 0.01, 1e6]) : [kind, name, least, most]);
        }
      } else if (/keyframes|property|font-face|page|counter-style|starting-style|view-transition/.test(a.name)) return null;
    }
    return { all, layer };
  };
  const condIds = new Map(), blockIds = new Map();
  const idOf = (map, list, value) => {
    const key = JSON.stringify(value);
    if (!map.has(key)) {
      map.set(key, list.length);
      list.push(value);
    }
    return map.get(key);
  };

  tree.walkAtRules("property", (a) => {
    let inherits = false, value = "";
    a.each((d) => {
      if (d.prop === "inherits") inherits = d.value === "true";
      if (d.prop === "initial-value") value = d.value;
    });
    if (!inherits) sheet.first[a.params.trim()] = value;
  });
  tree.walkAtRules(/^(-webkit-)?keyframes$/, (a) => {
    const steps = [];
    a.each((r) => {
      if (r.type !== "rule") return;
      const lines = [];
      r.each((d) => d.type === "decl" && lines.push(d.prop, d.value));
      for (const s of r.selectors) steps.push([s === "from" ? 0 : s === "to" ? 1 : parseFloat(s) / 100, lines]);
    });
    sheet.frames[a.params.trim()] = steps.sort((x, y) => x[0] - y[0]);
  });

  // What only a browser on a computer does.
  const SKIP = /^(-webkit-(?!line-clamp|appearance|mask|text-fill|user-select|text-decoration|box)|-moz-|cursor$|will-change|scrollbar|resize|touch-action|tab-size|contain$|contain-|content-visibility|unicode-bidi|print-|break-|page|text-size-adjust|-ms-|color-scheme|scroll-|overscroll|field-sizing|text-rendering|font-feature|font-variation|font-optical|quotes|clear|caret|hyphens|text-wrap|text-underline|text-decoration-thickness|orphans|widows|view-transition|anchor|position-|inset-area|interpolate|list-style|table-layout|border-collapse|border-spacing|animation-timeline|animation-range|backface|perspective|image-rendering|clip$|counter|columns?$|column-(count|rule|fill|width|span))/;
  const found = [];
  let order = 0, seen = 0;
  tree.walkRules((r) => {
    if (r.parent.type === "atrule" && /keyframes/.test(r.parent.name)) return;
    const cond = condition(r);
    if (!cond) return;
    const plain = [], strong = [];
    r.each((d) => {
      if (d.type !== "decl" || (SKIP.test(d.prop) && d.prop !== "content") || (d.prop === "box-sizing" && d.value === "border-box")) return;
      (d.important ? strong : plain).push(d.prop, d.value.replace(/\s*\n\s*/g, " ").trim());
    });
    if (!plain.length && !strong.length) return;
    seen++;
    for (const text of r.selectors) {
      const s = readSelector(text);
      if (!s) continue;
      // Tailwind's reset is what React Native does anyway; its own first values are in `first`.
      const right = s.sel[0];
      if (!right.c && !right.a && !right.t && !right.is && !right.i && !right.s && cond.layer <= 2) continue;
      if (plain.length) found.push({ s, lines: plain, cond: cond.all, at: [0, cond.layer, s.weight, order] });
      if (strong.length) found.push({ s, lines: strong, cond: cond.all, at: [1, -cond.layer, s.weight, order] });
      order++;
    }
  });
  found.sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.at[2] - b.at[2] || a.at[3] - b.at[3]);

  // Those whose look may say that they stand before or after their brothers.
  sheet.ordered = {};
  for (const f of found) if (f.lines.some((x, i) => i % 2 === 0 && x === "order")) for (const c of f.s.sel[0].c ?? []) sheet.ordered[c] = 1;

  // And those that float at the end of the words (the time in a message).
  sheet.floats = {};
  for (const f of found) if (f.lines.some((x, i) => i % 2 === 0 && x === "float" && f.lines[i + 1] !== "none")) for (const c of f.s.sel[0].c ?? []) sheet.floats[c] = 1;

  /** The words by which the phone finds a rule: its rightmost part's rarest class, an attribute, or a tag. */
  const uses = {};
  for (const f of found) for (const c of f.s.sel[0].c ?? []) uses[c] = (uses[c] ?? 0) + 1;
  const keysOf = (c) => {
    if (c.c) return [["c", [...c.c].sort((a, b) => (uses[a] ?? 0) - (uses[b] ?? 0))[0]]];
    if (c.a?.some(([n]) => !/^(dir|lang|class)$/.test(n))) return [["a", c.a.find(([n]) => !/^(dir|lang|class)$/.test(n))[0]]];
    if (c.t) return [["t", c.t]];
    for (const any of c.is ?? []) {
      const keys = any.flatMap((sel) => keysOf(sel[0]));
      if (!keys.some(([k]) => k === "u")) return keys;
    }
    return [["u", ""]];
  };
  // Which elements must know their place among their brothers (1) or the brothers before them (2): by their class or tag
  // (place, before), or by the class of the parent whose rule counts its children (kids: ".me-name > :first-child").
  const note = (where, c, parent, bit) => {
    const keys = keysOf(c);
    if (keys.every(([k]) => k === "c" || k === "t")) for (const [k, v] of keys) sheet[where][k][v] = 1;
    else {
      const up = parent ? keysOf(parent).filter(([k]) => k === "c").map(([, v]) => v) : [];
      if (!up.length) lost.push(`${where} ${JSON.stringify(c)}`);
      for (const v of up) sheet.kids[v] = (sheet.kids[v] ?? 0) | bit;
    }
  };
  /** `self`: the element that a list inside :is() or :not() is about, when its own words don't say. */
  const walk = (sel, self, over) => {
    for (let i = 0; i < sel.length; i += 2) {
      const c = sel[i], me = i === 0 && self && keysOf(c)[0][0] === "u" ? self : c, parent = sel[i + 1] === ">" ? sel[i + 2] : i === 0 ? over : null;
      for (const [n, how] of c.a ?? []) if (n !== "class") sheet.attrs[n] = Math.max(sheet.attrs[n] ?? 0, how ? 1 : 0);
      if (c.n) note("place", me, parent, 1);
      for (const s of c.s ?? []) for (const [k, v] of keysOf(me)) if (k === "c" || k === "t") (sheet.states[s] ??= {})[v] = 1;
      for (const inner of [...(c.is ?? []).flat(), ...(c.not ?? [])]) walk(inner, me, parent);
      if (sel[i + 1] === "+" || sel[i + 1] === "~") note("before", me, sel[i + 3] === ">" ? sel[i + 4] : null, 2);
    }
  };
  const lost = [];
  const loose = [];
  // From here on they are "!important": they win over what an element says in its own style.
  sheet.strong = found.filter((f) => !f.at[0]).length;
  for (const f of found) {
    walk(f.s.sel, null, null);
    // ":where(.divide-y > *)" and nothing else: what is in it, so that the phone sees which parent it is about.
    let { sel } = f.s;
    while (sel.length === 1 && Object.keys(sel[0]).join() === "is" && sel[0].is.length === 1 && sel[0].is[0].length === 1) sel = sel[0].is[0][0];
    const block = idOf(blockIds, sheet.blocks, f.lines);
    const cond = f.cond.length ? idOf(condIds, sheet.conds, f.cond) : -1;
    const at = sheet.rules.length;
    sheet.rules.push([sel, block, ["", "before", "after", "placeholder"].indexOf(f.s.pseudo), cond]);
    for (const [k, v] of keysOf(sel[0])) {
      if (k === "u") {
        sheet.by.u.push(at);
        loose.push(JSON.stringify(f.s.sel).slice(0, 120));
      } else if (!(sheet.by[k][v] ??= []).includes(at)) sheet.by[k][v].push(at);
    }
  }
  // "content: attr(data-initials)": words that an attribute gives.
  for (const m of JSON.stringify(sheet.blocks).matchAll(/attr\(([\w-]+)\)/g)) sheet.attrs[m[1]] = 1;
  const text = JSON.stringify(sheet);
  if (!existsSync(out) || readFileSync(out, "utf8") !== text) writeFileSync(out, text);
  say(`styles: ${sheet.rules.length} rules of ${seen}, ${sheet.blocks.length} blocks, ${sheet.by.u.length} for every element, ${(text.length / 1024).toFixed(0)} KB, ${createHash("md5").update(text).digest("hex").slice(0, 8)}`);
  if (process.argv.includes("--loose")) console.log(loose.join("\n") + "\nnobody counts for:\n" + lost.join("\n") + "\n" + JSON.stringify({ place: sheet.place, before: sheet.before, kids: sheet.kids, states: sheet.states, attrs: sheet.attrs }, null, 1));
  return sheet;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await makeStyles();
