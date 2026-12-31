// The map of the app without a phone: that its sums on the drawing thread are the website's, and that whatever is open
// finds room on a phone. `node --test scripts/nodes.test.mjs`
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { find, app } = require("./overlay.js"), ts = require("typescript");
// The same rule as the bundler's for what an import means.
registerHooks({
  resolve(name, from, next) {
    const file = from.parentURL?.startsWith("file:") ? find(name, fileURLToPath(from.parentURL)) : null;
    return file ? { url: pathToFileURL(file).href, shortCircuit: true, format: "module-typescript" } : next(name, from);
  },
});
const nodes = path.join(app, "shared/ui/nodes");
const load = (name) => import(pathToFileURL(find(`./${name}`, path.join(nodes, "x.ts"))).href);
const [site, own, base, layout, { ring }, { arrange, fullOf }, { breakUp, inCircle, widthOf }] = await Promise.all([load("motion"), load("moves"), load("lines/base"), load("layout"), load("ring"), load("arrange"), load("words")]);

/** The same chance every time. */
function dice(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const same = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);

test("the circles move as on the website", () => {
  const roll = dice(7);
  for (let round = 0; round < 40; round++) {
    const make = () => ({ hx: roll() * 400 - 200, hy: roll() * 600, r: 20 + roll() * 30, x: roll() * 300, y: roll() * 300, vx: roll() * 900 - 450, vy: roll() * 900 - 450, g: 0.3 + roll(), gv: roll() * 4 - 2, goal: roll() < 0.5 ? 1 : 1.17, wait: roll() < 0.3 ? roll() * 0.4 : 0, held: roll() < 0.1 });
    const a = Array.from({ length: 9 }, make), b = structuredClone(a);
    const eye = { x: roll() * 100, y: roll() * 100, z: 1, vx: 0, vy: 0, vz: 0 }, eye2 = { ...eye }, to = { x: 80, y: 300, z: 0.9 };
    for (let i = 0; i < 200; i++) {
      const dt = 0.004 + roll() * 0.05;
      site.step(a, dt);
      own.stepOn(b, dt);
      assert.equal(own.lookOn(eye2, to, dt), site.look(eye, to, dt));
      for (const k of ["x", "y", "z", "vx", "vy", "vz"]) same(eye2[k], eye[k], `the camera's ${k}`);
      a.forEach((m, n) => ["x", "y", "vx", "vy", "g", "gv", "wait"].forEach((k) => same(b[n][k], m[k], `${k} after ${i} pictures`)));
    }
    site.rest(a);
    own.restOn(b);
    assert.deepEqual(b, a);
  }
});

test("the arms and the falling dots have the website's shape", () => {
  const roll = dice(11);
  for (let i = 0; i < 3000; i++) {
    const at = [30 + roll() * 40, roll() * 400, 8 + roll() * 30, 60 + roll() * 300, 0.6 + roll()];
    assert.deepEqual(own.armOn(...at), site.armOf(...at));
    const dot = site.DOTS[i % site.DOTS.length], t = roll() * 1.5;
    assert.deepEqual(own.dotOn(dot, t, at[0]), site.dotAt(dot, t, at[0]));
    const p = [0, 0, roll() * 400 - 200, roll() * 400 - 200];
    for (const way of [0, 1, 2]) assert.deepEqual(base.cornerOn(...p, way), layout.corner(...p, way));
  }
});

const NAMES = ["المشاريع", "منصة الحجز الإلكتروني", "ربط بوابة الدفع الإلكتروني مع البنك", "اختبار", "Review the permissions with the team", "Files", "مراجعة الصلاحيات مع الفريق", "التسليم", "Design the home page", "Internationalization", "الأداء", "صفحة الأسعار", "نقل البيانات القديمة", "User guide"];
const words = (n, i) => ({ label: NAMES[(n * 3 + i) % NAMES.length], note: (n + i) % 3 ? "قيد التنفيذ" : undefined });
// The home always has these round it, all of them at once.
const HOME = { true: ["اليوم", "المشاريع", "المحادثات", "الإعلانات", "الأداء", "الفرق", "التقييمات", "التقارير", "ملاحظات المتابعة", "الإدارة", "نظرة عامة"], false: ["Today", "Projects", "Chats", "Announcements", "Performance", "Teams", "Ratings", "Reports", "Follow-up notes", "Management", "Overview"] };
const box = (p, half) => ({ l: p.x - half, r: p.x + half, t: p.y - half, b: p.y + half });
const over = (a, b, by) => a.l < b.r - by && b.l < a.r - by && a.t < b.b - by && b.t < a.b - by;

const SCREENS = [[360, 740], [393, 851], [411, 914], [430, 932], [600, 960], [800, 1280], [900, 1440], [1280, 800], [960, 600]];

test("everything open has room on a phone and on a tablet: for a thumb, for its words, inside the screen, in the order one reads", () => {
  let tried = 0;
  for (const [w, h] of SCREENS)
    for (const deep of [1, 2, 3])
      for (const mirror of [true, false])
        // (`own`: the person's own shortcuts under the bar. The home shows all it has.)
        for (const own of [0, 56]) for (let count = 1; count <= (deep > 1 ? fullOf(w, h - 132 - own) + 1 : 11); count++) {
          const twigs = [];
          for (let i = 0; i < deep; i++) twigs.push({ path: "abc".slice(0, i + 1).split("").join("/"), parent: i ? "abc".slice(0, i).split("").join("/") : null, role: i === deep - 1 ? "hub" : "past", weight: 0.5, arm: "ink" });
          const hub = twigs[deep - 1].path;
          for (let i = 0; i < count; i++) twigs.push({ path: `${hub}/${i}`, parent: hub, role: "leaf", weight: ((i * 7) % 10) / 10, arm: i === count - 1 && count > 2 ? "dash" : "ink" });
          const say = (p) => (deep > 1 ? words(count, Number(p.split("/").pop()) || 0) : { label: HOME[mirror][Number(p.split("/").pop()) || 0] });
          const top = 24 + 56 + (deep > 1 ? 28 : 0) + own, bottom = 24;
          const laid = arrange({ twigs, panel: null, low: false, form: false, loading: false, mirror, plain: false }, say, { w, h, top, bottom, covered: 0, text: 1 });
          const at = new Map();
          for (const t of twigs) {
            const p = laid.places.get(t.path), from = t.parent === null ? { x: 0, y: 0 } : at.get(t.parent);
            at.set(t.path, { ...p, x: from.x + p.x, y: from.y + p.y });
          }
          const what = `${w}×${h}, ${deep} deep, ${count} circles, ${mirror ? "Arabic" : "English"}${own ? ", with shortcuts" : ""}`;
          const seen = (p) => ({ x: (p.x - laid.base.x) * laid.base.z + w / 2, y: (p.y - laid.base.y) * laid.base.z + h / 2 });
          const leaves = twigs.filter((t) => t.role === "leaf").map((t) => at.get(t.path)), z = laid.base.z, me = seen(at.get(hub));
          const texts = leaves.map((p) => ({ l: p.x - p.w / 2, r: p.x + p.w / 2, t: p.up ? p.y - p.r - 5 - p.h : p.y + p.r + 5, b: p.up ? p.y - p.r - 5 : p.y + p.r + 5 + p.h }));
          if (process.env.SAY && mirror) console.log(what, "z", z.toFixed(2));
          assert.ok(z > 0.69, `${what}: the camera stands too far off to read (${z.toFixed(2)})`);
          if (deep > 1) assert.ok(Math.abs(seen(at.get(twigs[deep - 2].path)).y - top - 33 * z) < 1, `${what}: the way back is not at the top`);
          leaves.forEach((p, i) => {
            tried++;
            assert.ok(p.r * z >= 22, `${what}: circle ${i} is smaller than a thumb`);
            const s = seen(p);
            assert.ok(s.x - 24 >= 0 && s.x + 24 <= w, `${what}: circle ${i} leaves the screen`);
            const [l, r] = [texts[i].l, texts[i].r].map((x) => seen({ x, y: 0 }).x);
            assert.ok(l >= 0 && r <= w, `${what}: the name of ${i} is cut (${Math.round(l)} to ${Math.round(r)})`);
            assert.ok(seen({ x: 0, y: texts[i].t }).y >= top - 2, `${what}: ${i} is under the bar`);
            assert.ok(seen({ x: 0, y: texts[i].b }).y <= h - bottom + 2, `${what}: ${i} ends at ${Math.round(seen({ x: 0, y: texts[i].b }).y)}, below the screen`);
            leaves.forEach((q, k) => {
              if (k <= i) return;
              const d = Math.hypot(p.x - q.x, p.y - q.y) * z;
              assert.ok(d >= 48, `${what}: ${i} and ${k} are ${Math.round(d)} apart`);
              assert.ok(!over(texts[i], texts[k], 1), `${what}: the names of ${i} and ${k} are over each other`);
              // The next one is lower, or beside it where one reads on.
              const below = seen(q).y - s.y, on = (seen(q).x - s.x) * (mirror ? -1 : 1);
              assert.ok(below > -2 && (below > 2 || on > 0), `${what}: ${k} stands before ${i}`);
            });
            leaves.forEach((q, k) => k !== i && assert.ok(!over(texts[i], box(q, q.r * 0.8), 1), `${what}: the name of ${i} is over circle ${k}`));
            // No line of another one runs through its words.
            leaves.forEach((q, k) => {
              if (k === i) return;
              const to = seen(q), t = texts[i], a = seen({ x: t.l, y: t.t }), b = seen({ x: t.r, y: t.b });
              for (let part = 0.05; part < 1; part += 0.05) {
                const x = me.x + (to.x - me.x) * part, y = me.y + (to.y - me.y) * part;
                assert.ok(!(x > a.x + 2 && x < b.x - 2 && y > a.y + 2 && y < b.y - 2), `${what}: the line to ${k} runs through the name of ${i}`);
              }
            });
          });
        }
  assert.ok(tried > 2500);
});

test("the small ones round a project stay on the screen", () => {
  for (const w of [360, 411, 800])
    for (let count = 1; count <= 6; count++) {
      const items = Array.from({ length: count }, (_, i) => ({ weight: 0.6, w: 110, h: 50, kids: i % 2 ? 4 : 2 }));
      const { places, z } = ring(items, { w, h: 660, near: 1, hub: 48, back: 25, mirror: true });
      places.forEach((p, i) => layout.round(items[i].kids, p).forEach((k) => assert.ok((Math.abs(p.x + k.x) + k.r) * z <= w / 2 + 1, `${count} at ${w}: a small one of ${i} leaves the screen`)));
    }
});

test("the same list stands at the same places", () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ weight: i / 9, w: 90, h: 36, kids: 0 })), room = { w: 400, h: 800, near: 1, hub: 54, back: 0, mirror: true };
  assert.deepEqual(ring(items, room), ring(structuredClone(items), { ...room }));
});

test("a name is never broken inside a word", () => {
  for (const name of NAMES)
    for (const most of [60, 100, 134]) {
      const { lines, text } = breakUp(name, 13, most), parts = text.split("\n");
      assert.ok(lines <= 2 && parts.length === lines, name);
      assert.equal(parts.join(" "), name.split(/\s+/).join(" "));
      // A word that is wider than that has its own width.
      const room = Math.max(most, ...name.split(/\s+/).map((x) => widthOf(x, 13)));
      assert.ok(widthOf(parts[0], 13) <= room + 0.01, `${parts[0]} is wider than ${room}`);
    }
});

test("the open one's name stays inside its circle, and whole", () => {
  for (const name of [...NAMES, "Announcements", "Notifications", "Online booking platform"])
    for (const r of [44, 48, 60, 74])
      for (const head of [0, r * 0.44 + 2, r * 0.72 + 2]) {
        const at = inCircle(name, r, head, Math.min(16, Math.max(12, r * 0.235)), 11);
        if (at) assert.equal(at.text.split("\n").join(" "), name.split(/\s+/).join(" "));
        else assert.ok(name.length > 22 || /\S{12}/.test(name), `${name} (${name.length}) finds no room at ${r}`);
      }
});

test("a function of the drawing thread uses only those above it in its file", () => {
  const files = [...readdirSync(nodes), ...readdirSync(path.join(nodes, "lines")).map((f) => `lines/${f}`)].filter((f) => /\.ts$/.test(f));
  for (const f of files) {
    const src = ts.createSourceFile(f, readFileSync(path.join(nodes, f), "utf8"), ts.ScriptTarget.Latest, true), at = new Map();
    for (const st of src.statements) {
      if (ts.isFunctionDeclaration(st)) at.set(st.name.text, st);
      else if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) at.set(d.name.text, d);
    }
    for (const [name, node] of at) {
      if (!/"worklet"/.test(node.getText())) continue;
      const walk = (x) => {
        const other = ts.isIdentifier(x) && at.get(x.text), named = ts.isIdentifier(x) && (x.parent.name === x || ts.isTypeReferenceNode(x.parent));
        assert.ok(!other || named || other.pos < node.pos, `${f}: ${name} uses ${x.text}, which stands below it`);
        ts.forEachChild(x, walk);
      };
      walk(node);
    }
  }
});

test("the dark of the green dashboard is everywhere between the tiles, and nowhere twice", async () => {
  const { between } = await import(pathToFileURL(path.join(app, "features/glance/between.ts")).href);
  // A phone's one column, a tablet's rows of two and three, and a high tile beside two low ones.
  const row = (top, bottom, ...sides) => sides.map(([left, right]) => ({ left, top, right, bottom }));
  const boards = [
    { wide: 390, high: 700, tiles: [...row(0, 200, [0, 390]), ...row(211, 400, [0, 390]), ...row(411, 700, [0, 390])] },
    { wide: 760, high: 640, tiles: [...row(0, 180, [0, 760]), ...row(191, 380, [0, 300], [311, 760]), ...row(391, 640, [0, 200], [211, 400], [411, 760])] },
    { wide: 760, high: 400, tiles: [{ left: 0, top: 0, right: 300, bottom: 400 }, ...row(0, 190, [311, 760]), ...row(201, 380, [311, 500], [511, 760])] },
    { wide: 390, high: 300, tiles: [] },
  ];
  for (const { wide, high, tiles } of boards) {
    const dark = between(tiles, wide, high);
    for (let y = 0.5; y < high; y += 3) for (let x = 0.5; x < wide; x += 3) {
      const over = (e) => x > e.left && x < e.right && y > e.top && y < e.bottom;
      assert.equal(dark.filter(over).length, tiles.some(over) ? 0 : 1, `${x}, ${y} of ${wide}x${high}`);
    }
  }
  assert.equal(between(boards[0].tiles, 390, 700).length, 2);
});
