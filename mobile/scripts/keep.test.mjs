// What the app keeps (src/shared/phone/storage.ts) without a phone: the app is stopped at every single step of the disk,
// started again, and nothing that was kept may be gone or cut short. `node --test scripts/keep.test.mjs`
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { find, app, mobile } = require("./overlay.js");
const STAND_INS = {
  "expo-file-system": "export const { Directory, File, Paths } = globalThis.phone;",
  "expo-secure-store": "export const getItem = () => null, setItemAsync = async () => {}, deleteItemAsync = async () => {};",
  "react-native": "export const AppState = { addEventListener() {} };",
};
registerHooks({
  resolve(name, from, next) {
    if (STAND_INS[name]) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    // The package's own files leave the ending out.
    if (from.parentURL?.includes("/pathUtilities/") && name.startsWith(".")) return next(`${name}.js`, from);
    const file = from.parentURL?.startsWith("file:") ? find(name, fileURLToPath(from.parentURL)) : null;
    return file ? { url: pathToFileURL(file).href, shortCircuit: true, format: "module-typescript" } : next(name, from);
  },
});
// How the package joins and reads names, with their "%" and "+": its own code.
const { PathUtilities } = await import(pathToFileURL(path.join(mobile, "node_modules/expo-file-system/build/pathUtilities/index.js")).href);

/* ── A disk that stops after so many steps ── */
let disk = new Map(), left = Infinity, steps = 0;
function step() {
  if (left <= 0) throw new Error("stopped");
  left--;
  steps++;
}
const HOME = "file:///data/user/0/app/files/";
/** The place on the disk, as Android reads it from an address, and the address it gives for a place. */
const placeOf = (uri) => decodeURIComponent(uri.slice(HOME.length)).replace(/\/$/, "");
const uriOf = (place) => HOME + place.split("/").map(encodeURIComponent).join("/");
class Thing {
  constructor(...parts) {
    this.uri = PathUtilities.join(...parts);
  }
  get name() {
    return PathUtilities.basename(this.uri);
  }
}
class File extends Thing {
  get exists() {
    return disk.has(placeOf(this.uri));
  }
  textSync() {
    if (!this.exists) throw new Error("missing");
    return disk.get(placeOf(this.uri));
  }
  writeSync(text) {
    step();
    disk.set(placeOf(this.uri), text.slice(0, text.length >> 1));
    step();
    disk.set(placeOf(this.uri), text);
  }
  async write(text) {
    step();
    disk.set(placeOf(this.uri), text.slice(0, text.length >> 1));
    await null;
    await null;
    step();
    disk.set(placeOf(this.uri), text);
  }
  delete() {
    step();
    if (!disk.delete(placeOf(this.uri))) throw new Error("missing");
  }
  /** As on Android: the old file goes first, then the new one gets its name. */
  moveSync(to, { overwrite = false } = {}) {
    const from = placeOf(this.uri), place = placeOf(to.uri);
    if (disk.has(place)) {
      if (!overwrite) throw new Error("there already");
      step();
      disk.delete(place);
    }
    step();
    disk.set(place, disk.get(from));
    disk.delete(from);
    this.uri = uriOf(place);
  }
}
class Directory extends Thing {
  exists = true;
  list() {
    const at = `${placeOf(this.uri)}/`;
    return [...disk.keys()].filter((k) => k.startsWith(at)).map((k) => new File(uriOf(k)));
  }
}
globalThis.phone = { Directory, File, Paths: { document: HOME } };
// Its clock is ours: a change is written when the test says so.
globalThis.setTimeout = () => 0;
globalThis.clearTimeout = () => {};

let starts = 0;
const url = pathToFileURL(path.join(app, "shared/phone/storage.ts")).href;
const start = () => import(`${url}?${++starts}`);
const settled = () => new Promise((ok) => setImmediate(ok));

/** Runs `life` again and again, stopped one step later each time, and looks at what the next start finds. */
async function stoppedEverywhere(before, life, look) {
  for (let n = 0; ; n++) {
    disk = new Map();
    left = Infinity;
    const first = await start();
    for (const [key, value] of Object.entries(before)) first.kept.setItem(key, value);
    first.kept.flush(true);
    const app = await start(), done = [];
    [left, steps] = [n, 0];
    await life(app, done);
    await settled();
    const whole = left > 0;
    left = Infinity;
    // Twice: the first start may have put something in order.
    look((await start()).kept, done, n);
    const again = (await start()).kept;
    look(again, done, n);
    assert.equal([...disk.keys()].filter((k) => k.startsWith("kept-next/")).length, 0, "nothing is left lying about");
    if (whole) return n;
  }
}
const BIG = (c) => c.repeat(20_000);

test("a small value is the old one or the new one, and never less", async () => {
  const n = await stoppedEverywhere({ "p3.a": "old value" }, ({ kept }, done) => {
    kept.setItem("p3.a", "new value");
    kept.flush();
    if (left > 0) done.push("a");
  }, (kept, done) => {
    const now = kept.getItem("p3.a");
    assert.ok(now === "new value" || (!done.length && now === "old value"), `it is ${now}`);
  });
  assert.ok(n >= 4);
});

test("a value that never was there is whole or missing, whatever its name", async () => {
  await stoppedEverywhere({}, ({ kept }, done) => {
    kept.setItem("p3.points.babylon/door", "0.72 + 5%");
    kept.flush();
    if (left > 0) done.push("all");
  }, (kept, done) => {
    const now = kept.getItem("p3.points.babylon/door");
    assert.ok(now === "0.72 + 5%" || (!done.length && now === null), `it is ${now}`);
  });
});

test("a big value that is written on the side, changed meanwhile, and written at once when the app goes away", async () => {
  await stoppedEverywhere({ db: BIG("a") }, async ({ kept }) => {
    kept.setItem("db", BIG("b"));
    kept.flush();
    kept.setItem("db", BIG("c"));
    kept.flush();
    await null;
    kept.flush(true);
    await settled();
    kept.setItem("db", BIG("d"));
    kept.flush();
  }, (kept) => assert.ok(["a", "b", "c", "d"].some((c) => kept.getItem("db") === BIG(c))));
});

test("what was removed does not come back, also not from a move that went wrong", async () => {
  await stoppedEverywhere({ "p3.a": "old", db: BIG("a") }, async ({ kept }, done) => {
    kept.setItem("p3.a", "new");
    kept.setItem("db", BIG("b"));
    kept.flush();
    kept.removeItem("db");
    kept.removeItem("p3.a");
    kept.flush();
    if (left > 0) done.push("all");
    await settled();
  }, (kept, done) => {
    const a = kept.getItem("p3.a"), db = kept.getItem("db");
    if (done.length) assert.deepEqual([a, db], [null, null]);
    else assert.ok([null, "old", "new"].includes(a) && [null, BIG("a")].includes(db));
  });
  // Stopped between the two steps of a move, and removed after the next start.
  disk = new Map([["kept-next/p3.b+7", "whole"], ["kept-next/p3.b+6", "older"], ["kept-next/9", "ha"], ["kept-next/p3.c+8", "older"], ["kept/p3.c", "there"]]);
  const { kept } = await start();
  assert.deepEqual([kept.getItem("p3.b"), kept.getItem("p3.c"), kept.length], ["whole", "there", 2]);
  kept.removeItem("p3.b");
  kept.flush();
  assert.equal((await start()).kept.getItem("p3.b"), null);
});

test("a move that fails leaves the value where the next start finds it, until it is removed", async () => {
  disk = new Map();
  const { kept } = await start(), move = File.prototype.moveSync;
  kept.setItem("p3.a", "old");
  kept.flush();
  File.prototype.moveSync = function (to, how) {
    if (!how) return move.call(this, to);
    disk.delete(placeOf(to.uri));
    throw new Error("the phone could not");
  };
  kept.setItem("p3.a", "new");
  kept.flush();
  File.prototype.moveSync = move;
  assert.equal(disk.has("kept/p3.a"), false);
  const saved = new Map(disk);
  assert.equal((await start()).kept.getItem("p3.a"), "new");
  disk = saved;
  kept.removeItem("p3.a");
  kept.flush();
  assert.equal((await start()).kept.getItem("p3.a"), null);
});

test("a message that was not sent outlives the app, the rest of the visit does not", async () => {
  disk = new Map();
  const { short, kept } = await start();
  short.setItem("p3.chat-drafts", '{"1/5":{}}');
  short.setItem("p3.welcome", "1");
  kept.flush(true);
  const next = await start();
  assert.deepEqual([next.short.getItem("p3.chat-drafts"), next.short.getItem("p3.welcome")], ['{"1/5":{}}', null]);
  next.short.removeItem("p3.chat-drafts");
  next.kept.flush(true);
  assert.equal((await start()).short.getItem("p3.chat-drafts"), null);
});
