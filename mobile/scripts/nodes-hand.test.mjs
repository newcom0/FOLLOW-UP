// The map under a finger, without a phone: the real engine, stage and hand, with a canvas that only counts its pictures
// and a clock that is turned by hand. `node --test scripts/nodes-hand.test.mjs`
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const { find, app } = createRequire(import.meta.url)("./overlay.js");
// What only a phone has. The canvas takes every call and gives nothing back.
const any = "const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });";
const PHONE = {
  "react-native": "export const Platform = { OS: 'android' };",
  "react-native-reanimated": "export const makeMutable = (value) => ({ value });",
  "react-native-worklets": "export const scheduleOnUI = (run, ...a) => run(...a), scheduleOnRN = scheduleOnUI;",
  "@shopify/react-native-skia": `${any}\nexport const ${["Skia", "BlendMode", "ClipOp", "PaintStyle", "StrokeCap", "StrokeJoin", "TileMode", "FillType"].map((k) => `${k} = any`).join(", ")};`,
  "@/shared/lib/look": "export const isStill = () => false;",
};
registerHooks({
  resolve(name, from, next) {
    if (PHONE[name]) return { url: `data:text/javascript,${encodeURIComponent(PHONE[name])}`, shortCircuit: true, format: "module" };
    const file = from.parentURL?.startsWith("file:") ? find(name, fileURLToPath(from.parentURL)) : null;
    return file ? { url: pathToFileURL(file).href, shortCircuit: true, format: "module-typescript" } : next(name, from);
  },
});

let pictures = 0, waiting = [], now = 1000, calm = false;
globalThis.SkiaViewApi = { setJsiProperty: () => void pictures++ };
globalThis.requestAnimationFrame = (run) => void waiting.push(run);
globalThis.window = { matchMedia: () => ({ matches: calm }) };

const load = (name) => import(pathToFileURL(find(`./${name}`, path.join(app, "shared/ui/nodes/x.ts"))).href);
const [{ MapEngine }, { arrange }, { down, moved, up }] = await Promise.all(["engine", "arrange", "hand"].map(load));

/** The clock goes on by so many seconds; true when the map asked for no more pictures before that. */
function run(seconds, each, rate = 60) {
  for (let i = 0; i < seconds * rate; i++) {
    now += 1000 / rate;
    if (!waiting.length) return true;
    const due = waiting;
    waiting = [];
    for (const f of due) f(now);
    each?.();
  }
  return !waiting.length;
}

const FRAME = { w: 411, h: 914, top: 130, bottom: 24, covered: 0, text: 1 };
const tones = [{ bg: "#111", ink: "#fff" }];
const theme = (look) => ({ look, c: { tones, ndInk: "#111", ndSoft: "#ccc", bg: "#fff", text: "#111", accent: "#111" } });
const TASKS = ["one", "two", "three", "four", "five", "six", "done", "~new"];
const leaf = (parent, key) => ({ path: `${parent}/${key}`, parent, role: "leaf", weight: 0.5, arm: key === "done" ? "soft" : key === "~new" ? "dash" : "ink", look: key === "done" ? "done" : key === "~new" ? "add" : undefined, tone: 0, goes: !["done", "~new"].includes(key), takes: key === "done" });
const home = { twigs: [{ path: "me", parent: null, role: "hub", weight: 0.5, arm: "ink", tone: undefined }, ...TASKS.map((k) => leaf("me", k))], panel: null, low: false, form: false, loading: false, mirror: true, plain: false };
const inside = { ...home, twigs: [{ path: "me", parent: null, role: "past", weight: 0.5, arm: "ink" }, { ...leaf("me", "one"), role: "hub", goes: false }, ...TASKS.slice(1).map((k) => ({ ...leaf("me", k), role: "dot" })), ...TASKS.map((k) => leaf("me/one", k))] };

function open(look = "ink") {
  waiting = [];
  const told = [], engine = new MapEngine();
  engine.begin(1, (what, path, on) => told.push([what, path, on].filter(Boolean).join(" ")));
  const show = (scene) => {
    const laid = arrange(scene, () => ({ label: "المهام المكتملة" }), FRAME);
    engine.show(scene, laid, FRAME, theme(look));
    return laid;
  };
  const stage = () => engine.stage.value;
  // Where a circle is on the screen, as its view was told.
  const at = (p) => {
    const s = engine.spot(p).value, eye = engine.camera.value;
    return { x: (s.x - eye.x) * eye.z + FRAME.w / 2, y: (s.y - eye.y) * eye.z + FRAME.h / 2, s: s.s, o: s.o };
  };
  const touch = {
    down: (...f) => down(stage(), f.map((p, id) => ({ id, x: p.x, y: p.y })), now),
    move: (...f) => moved(stage(), f.map((p, id) => ({ id, x: p.x, y: p.y })), now),
    up: (...left) => up(stage(), left.map((p, id) => ({ id, x: p.x, y: p.y })), now, false),
  };
  return { engine, told, show, stage, at, touch };
}
/** Every circle's view was told its own place, and the camera's view the camera's. */
function placed(map, scene, laid, by = 0.8) {
  for (const t of scene.twigs) {
    const rect = map.engine.rectOf(t.path), s = map.at(t.path);
    if (!rect) continue;
    const x = (rect.l + rect.r) / 2, y = (rect.t + rect.b) / 2;
    assert.ok(Math.hypot(s.x - x, s.y - y) < by, `${t.path} is ${Math.hypot(s.x - x, s.y - y).toFixed(2)} from its place`);
  }
  assert.ok(Math.abs(map.engine.camera.value.z - laid.base.z) < 0.01);
}

test("a node opens in springs, without a jump, and then nothing runs any more", () => {
  for (const rate of [60, 120, 20]) {
    const map = open(), first = map.show(home);
    assert.ok(run(9, undefined, rate), `still running at ${rate} pictures a second`);
    placed(map, home, first);
    const start = map.at("me/one"), laid = map.show(inside);
    let was = null, far = 0;
    const from = now;
    assert.ok(run(9, () => {
      const p = map.at("me/one");
      if (was) far = Math.max(far, Math.hypot(p.x - was.x, p.y - was.y));
      was = p;
    }, rate));
    placed(map, inside, laid);
    // (The further it has to go, the faster it goes.)
    const way = Math.hypot(was.x - start.x, was.y - start.y);
    assert.ok(far < (60 / rate) * Math.max(40, way * 0.15), `the pressed circle jumped ${far} of ${way}`);
    assert.ok(now - from < 6000, `it took ${now - from} ms`);
    for (const k of TASKS) assert.equal(map.at(`me/one/${k}`).o, 1, "its words are there");
    const before = pictures;
    run(5, undefined, rate);
    assert.equal(pictures, before, "a picture was drawn at rest");
  }
});

test("a world's lights are drawn 30 times a second at most, and not in the background", () => {
  const map = open("christmas");
  map.show(home);
  run(6);
  const before = pictures, asked = run(2);
  assert.equal(asked, false);
  assert.ok(pictures - before <= 61 && pictures - before > 20, `${(pictures - before) / 2} pictures a second`);
  map.engine.sleep(true);
  assert.ok(run(1));
  const asleep = pictures;
  run(2);
  assert.equal(pictures, asleep);
  map.engine.sleep(false);
  assert.equal(run(0.5), false, "it goes on when the app is back");
});

test("less motion: everything is in its place at once and nothing runs", () => {
  calm = true;
  const map = open("christmas");
  for (const scene of [home, inside]) {
    const laid = map.show(scene);
    assert.equal(waiting.length, 0);
    placed(map, scene, laid, 0.01);
  }
  calm = false;
});

test("only the open circle is tied to its window: the one that was open before is let go", () => {
  const map = open();
  map.show({ ...home, panel: "page" });
  assert.deepEqual(Object.keys(map.stage().ties), ["me"]);
  map.show({ ...inside, panel: "page" });
  assert.deepEqual(Object.keys(map.stage().ties), ["me/one"]);
  map.show(inside);
  assert.deepEqual(Object.keys(map.stage().ties), []);
});

test("a press answers in the next pictures and opens when the finger leaves", () => {
  const map = open();
  map.show(home);
  run(9);
  const p = map.at("me/two");
  map.touch.down(p);
  assert.deepEqual(map.told, ["touch me/two"]);
  run(0.1);
  assert.ok(map.at("me/two").s > p.s * 1.05, "it does not swell");
  map.touch.up();
  assert.equal(map.told.at(-1), "open me/two");
  assert.ok(run(9));
  assert.ok(Math.abs(map.at("me/two").s - p.s) < 0.1, "it stays large");
});

test("a finger that stays asks for the details, and does not open", () => {
  const map = open();
  map.show(home);
  run(9);
  map.touch.down(map.at("me/two"));
  run(0.6);
  map.touch.up();
  assert.deepEqual(map.told, ["touch me/two", "hold me/two"]);
});

test("a finger that stayed asks for the details too when the phone was too busy to draw", () => {
  const map = open();
  map.show(home);
  run(9);
  map.touch.down(map.at("me/two"));
  now += 900;
  map.touch.up();
  assert.deepEqual(map.told, ["touch me/two", "hold me/two"]);
});

test("held and pulled: onto the one that takes it, back when the answer is no, back by itself elsewhere", () => {
  const map = open(), laid = map.show(home);
  run(9);
  const pull = (to) => {
    const from = map.at("me/three");
    map.touch.down(from);
    run(0.5);
    for (let i = 1; i <= 20; i++) {
      map.touch.move({ x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20 });
      run(1 / 60);
    }
    run(0.4);
    return map.at("me/three");
  };
  const done = map.at("me/done"), there = pull(done);
  assert.ok(Math.hypot(there.x - done.x, there.y - done.y) < 1, "it is not under the finger");
  assert.ok(map.at("me/done").s > done.s * 1.2, "the one that takes it does not open");
  assert.equal(there.o, 0, "two names over each other");
  assert.equal(map.told.filter((t) => t.startsWith("over")).length, 1, "one knock when it comes over it");
  map.touch.up();
  assert.equal(map.told.at(-1), "drop me/three me/done");
  assert.ok(run(9));
  map.engine.back("me/three");
  assert.ok(run(9));
  placed(map, home, laid);
  assert.equal(map.at("me/three").o, 1);

  map.told.length = 0;
  pull({ x: 205, y: 860 });
  map.touch.up();
  assert.ok(!map.told.some((t) => /^(open|drop)/.test(t)), map.told.join());
  assert.ok(run(9));
  placed(map, home, laid);
});

test("new data leaves a circle in the hand, or on the one that takes it, where it is", () => {
  const map = open(), first = map.show(home), from = (run(9), map.at("me/three")), done = map.at("me/done");
  // The same circles with one more: all of them have another place.
  const more = { ...home, twigs: [...home.twigs, leaf("me", "seven")] };
  map.touch.down(from);
  run(0.5);
  for (let i = 1; i <= 20; i++) {
    map.touch.move({ x: from.x + ((done.x - from.x) * i) / 20, y: from.y + ((done.y - from.y) * i) / 20 });
    run(1 / 60);
  }
  run(0.4);
  map.show({ ...home });
  run(0.4);
  const held = map.at("me/three");
  assert.ok(Math.hypot(held.x - done.x, held.y - done.y) < 1, "it left the finger");
  assert.ok(map.at("me/done").s > done.s * 1.2, "the one that takes it has closed");
  map.touch.up();
  assert.equal(map.told.at(-1), "drop me/three me/done");
  assert.ok(run(9));
  const laid = map.show(more);
  assert.ok(run(9));
  const taker = map.at("me/done"), lies = map.at("me/three");
  assert.ok(Math.hypot(lies.x - taker.x, lies.y - taker.y) < 1, "it jumped back while the question is open");
  assert.ok(lies.s < from.s * 0.7 && lies.o === 0, "it is large again, over the other's name");
  map.engine.back("me/three");
  assert.ok(run(9));
  placed(map, more, laid);

  // Done: it goes into the other one, and nothing of it stays behind.
  map.touch.down(map.at("me/three"));
  run(0.5);
  map.touch.move(map.at("me/done"));
  run(0.4);
  map.touch.up();
  const without = { ...home, twigs: home.twigs.filter((t) => t.path !== "me/three") }, after = map.show(without);
  assert.ok(run(9));
  placed(map, without, after);
  assert.equal(map.stage().dropped, null);
  assert.equal(map.stage().balls.length, without.twigs.length);
  map.show(home);
  assert.ok(run(9));
  placed(map, home, first);
});

test("one finger moves the map, a throw glides and ends over it, and it goes back to the middle", () => {
  const map = open(), laid = map.show(home);
  run(9);
  const free = { x: 30, y: 880 }, eye = () => map.engine.camera.value;
  map.touch.down(free);
  for (let i = 1; i <= 8; i++) {
    map.touch.move({ x: free.x + i * 14, y: free.y - i * 14 });
    run(1 / 60);
  }
  const left = eye().y;
  map.touch.up();
  run(0.25);
  assert.ok(eye().y > left + 20, "it does not glide");
  assert.ok(run(9));
  const { x, y } = eye();
  assert.ok(x >= laid.reach.l - 1 && x <= laid.reach.r + 1 && y >= laid.reach.t - 1 && y <= laid.reach.b + 1, "it is lost beyond its edge");
  assert.ok(map.told.some((t) => t.startsWith("away")));
  for (let i = 0; i < 2; i++) {
    map.touch.down(free);
    run(0.03);
    map.touch.up();
    run(0.08);
  }
  assert.ok(run(9));
  placed(map, home, laid);
});

test("two fingers: what is between them stays between them", () => {
  const map = open();
  map.show(home);
  run(9);
  const eye = () => map.stage().eye, on = (p) => ({ x: (p.x - FRAME.w / 2) / eye().z + eye().x, y: (p.y - FRAME.h / 2) / eye().z + eye().y });
  const mid = { x: 250, y: 500 }, was = on(mid), both = (d) => [{ x: mid.x - d, y: mid.y - d }, { x: mid.x + d, y: mid.y + d }];
  map.touch.down(both(30)[0]);
  map.touch.down(...both(30));
  const z = eye().z;
  for (let d = 30; d <= 45; d++) {
    map.touch.move(...both(d));
    run(1 / 60);
  }
  const is = on(mid);
  assert.ok(Math.abs(eye().z / z - 1.5) < 0.02, `${eye().z / z} times as large`);
  assert.ok(Math.hypot(is.x - was.x, is.y - was.y) < 0.5, "the place between the fingers has moved");
  for (let d = 45; d <= 400; d += 5) map.touch.move(...both(d));
  assert.ok(eye().z <= 1.9 + 1e-9);
  map.touch.up();
  assert.ok(run(9));
});
