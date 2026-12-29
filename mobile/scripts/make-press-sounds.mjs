// Makes the small sound files of the app: the sound of a pressed circle in each theme, and the chimes of the alerts.
// The website makes them while they are heard (src/shared/music/press.ts and src/shared/pwa/sound.ts, with the browser's
// Web Audio); the phone has no Web Audio, so they are made here once. It runs the website's OWN code on a small Web Audio
// written below, so a sound is decided in one place. Run it again after one of them changes:
//   node mobile/scripts/make-press-sounds.mjs
// It writes assets/press/*.wav (mono, 16 bits) and the list of them, src/shared/music/press-files.ts. The noise in them is
// always the same one, so running it twice changes nothing.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.resolve(mobile, "../src");
/** Enough for the highest of them, the shake of the small bells, and a third smaller than a record's 44,100. */
export const RATE = 32000;

/* ── A small Web Audio: only what the website's sounds use, all of a sound at once ── */

/** The same noise each time (mulberry32). */
export function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Param {
  events = [];
  constructor(value) {
    this.value = value;
  }
  setValueAtTime(v, t) {
    this.events.push({ how: "set", v, t });
  }
  linearRampToValueAtTime(v, t) {
    this.events.push({ how: "linear", v, t });
  }
  exponentialRampToValueAtTime(v, t) {
    this.events.push({ how: "exp", v, t });
  }
  /** Its value at every sample. */
  line(n, rate) {
    const out = new Float64Array(n), events = [...this.events].sort((a, b) => a.t - b.t);
    let k = 0, from = { v: this.value, t: 0 };
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      while (k < events.length && t >= events[k].t) from = events[k++];
      const next = events[k];
      if (!next || next.how === "set") out[i] = from.v;
      else {
        const part = (t - from.t) / (next.t - from.t);
        if (next.how === "linear") out[i] = from.v + (next.v - from.v) * part;
        else out[i] = from.v * next.v > 0 ? from.v * (next.v / from.v) ** part : from.v;
      }
    }
    return out;
  }
}

class Node {
  inputs = [];
  constructor(context) {
    this.context = context;
  }
  connect(to) {
    to.inputs?.push(this);
    return to;
  }
  /** What comes in, added together. */
  heard(n) {
    const sum = new Float64Array(n);
    for (const from of this.inputs) {
      const side = from.render(n);
      for (let i = 0; i < n; i++) sum[i] += side[i];
    }
    return sum;
  }
  render(n) {
    return this.heard(n);
  }
}
class Gain extends Node {
  gain = new Param(1);
  render(n) {
    const out = this.heard(n), gain = this.gain.line(n, this.context.sampleRate);
    for (let i = 0; i < n; i++) out[i] *= gain[i];
    return out;
  }
}
class Started extends Node {
  from = Infinity;
  to = Infinity;
  start(t = 0) {
    this.from = t;
  }
  stop(t) {
    this.to = t;
  }
}
/** A square and a saw are made of sines, as many as fit under half the rate, and as loud as a browser's (its highest point is 1). */
const GIBBS = 1.17898;
const WAVES = {
  sine: { parts: () => [1], scale: 1 },
  triangle: { parts: (k) => (k % 2 ? (8 / (Math.PI * k) ** 2) * (k % 4 === 1 ? 1 : -1) : 0), scale: 1 },
  square: { parts: (k) => (k % 2 ? 4 / (Math.PI * k) : 0), scale: 1 / GIBBS },
  sawtooth: { parts: (k) => (2 / (Math.PI * k)) * (k % 2 ? 1 : -1), scale: 1 / GIBBS },
};
class Oscillator extends Started {
  type = "sine";
  frequency = new Param(440);
  render(n) {
    const rate = this.context.sampleRate, freq = this.frequency.line(n, rate), out = new Float64Array(n);
    const wave = WAVES[this.type];
    let turn = null;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      if (t < this.from || t >= this.to) continue;
      // It begins between two samples.
      turn ??= (t - this.from) * freq[i];
      if (this.type === "sine") out[i] = Math.sin(2 * Math.PI * turn);
      else {
        const most = Math.floor(rate / 2 / freq[i]);
        let sum = 0;
        for (let k = 1; k <= most; k++) {
          const part = wave.parts(k);
          if (part) sum += part * Math.sin(2 * Math.PI * k * turn);
        }
        out[i] = sum * wave.scale;
      }
      turn += freq[i] / rate;
    }
    return out;
  }
}
class BufferSource extends Started {
  buffer = null;
  render(n) {
    const rate = this.context.sampleRate, out = new Float64Array(n), data = this.buffer.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      if (t < this.from || t >= this.to) continue;
      const at = (t - this.from) * rate, k = Math.floor(at + 1e-6), part = Math.max(0, at - k);
      if (k < data.length) out[i] = data[k] * (1 - part) + (data[k + 1] ?? 0) * part;
    }
    return out;
  }
}
/** The filters of the Web Audio specification. */
class Biquad extends Node {
  type = "lowpass";
  frequency = new Param(350);
  Q = new Param(1);
  render(n) {
    const rate = this.context.sampleRate, x = this.heard(n), out = new Float64Array(n);
    const freq = this.frequency.line(n, rate), q = this.Q.line(n, rate);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const w = (2 * Math.PI * Math.min(freq[i], rate / 2)) / rate, cos = Math.cos(w);
      const alpha = Math.sin(w) / (2 * (this.type === "bandpass" ? q[i] : 10 ** (q[i] / 20)));
      let b0, b1, b2;
      if (this.type === "lowpass") [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      else if (this.type === "highpass") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
      else [b0, b1, b2] = [alpha, 0, -alpha];
      const y = (b0 * x[i] + b1 * x1 + b2 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha);
      [x2, x1, y2, y1] = [x1, x[i], y1, y];
      out[i] = y;
    }
    return out;
  }
}
export class SmallAudio {
  currentTime = 0;
  state = "running";
  constructor(rate = RATE) {
    this.sampleRate = rate;
    this.destination = new Node(this);
  }
  createGain = () => new Gain(this);
  createOscillator = () => new Oscillator(this);
  createBiquadFilter = () => new Biquad(this);
  createBufferSource = () => new BufferSource(this);
  createBuffer(_, length, sampleRate) {
    const data = new Float32Array(length);
    return { sampleRate, length, getChannelData: () => data };
  }
  resume = async () => {};
}

/* ── The website's own code ── */

/** Runs one of the website's files; `given` stands in for what it imports. */
export function website(file, given = {}) {
  const ts = require("typescript");
  const { find } = require("./overlay.js");
  const done = new Map();
  const load = (at) => {
    if (done.has(at)) return done.get(at).exports;
    const module = { exports: {} };
    done.set(at, module);
    const code = ts.transpileModule(readFileSync(at, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    new Function("module", "exports", "require", code)(module, module.exports, (name) => {
      if (given[name]) return given[name];
      // The website's file, not its twin in the app.
      const next = name.startsWith(".") ? [".ts", ".tsx"].map((e) => path.resolve(path.dirname(at), name + e)) : [find(name.replace("@/", "@web/"), at)];
      for (const f of next) {
        try {
          return load(f);
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
      }
      throw new Error(`${name}, asked for by ${at}`);
    });
    return module.exports;
  };
  return load(path.join(web, file));
}
const REACT = { react: { useSyncExternalStore: () => undefined } };

/** What the website's limiter (press.ts, `limiter`) adds to a sound that it does not touch, measured in Chrome: a browser
    raises everything by a part of what the limiter would take from the loudest sound. */
const LIMITER = 1.546;
/** How loud a press comes out of the website. */
function pressLoudness() {
  const loud = Number(/const LOUD = ([\d.]+)/.exec(readFileSync(path.join(web, "shared/music/press.ts"), "utf8"))?.[1]);
  if (!loud) throw new Error("LOUD is not in the website's press.ts any more.");
  return loud * LIMITER;
}

/** Every sound of the circles: `{ voice, note, back, sound }`, as the website plays it. */
export function presses(rate = RATE, secs = 2.4) {
  const { pressSoundOf } = website("shared/music/press-notes.ts");
  const { LOOKS } = website("shared/lib/look.ts", REACT);
  const { play } = website("shared/music/press.ts", { ...REACT, "./player": { hushed: () => false } });
  const looks = new Map();
  for (const { key } of LOOKS) if (!looks.has(pressSoundOf(key).voice)) looks.set(pressSoundOf(key).voice, key);
  const out = [];
  for (const [voice, look] of looks)
    for (const back of [false, true])
      for (let note = 0; note < pressSoundOf(look).notes.length; note++) {
        const a = new SmallAudio(rate);
        play(a, a.destination, look, { note, back }, 0);
        out.push({ voice, look, note, back, sound: a.destination.render(Math.round(secs * rate)) });
      }
  return out;
}
/** The chimes of the alerts, from their first sound. */
export function chimes(rate = RATE, secs = 1.2) {
  const made = [];
  class Page extends SmallAudio {
    constructor() {
      super(rate);
      made.push(this);
    }
  }
  const before = { window: globalThis.window, AudioContext: globalThis.AudioContext };
  globalThis.window = { addEventListener() {}, removeEventListener() {}, AudioContext: Page };
  globalThis.AudioContext = Page;
  try {
    return ["chat", "notification", "nudge"].map((kind) => {
      made.length = 0;
      website("shared/pwa/sound.ts").playChime(kind, true);
      const all = made[0].destination.render(Math.round((secs + 0.02) * rate));
      return { kind, sound: all.subarray(Math.round(0.02 * rate)) };
    });
  } finally {
    Object.assign(globalThis, before);
  }
}

/* ── The files ── */

const peakOf = (s) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** Up to where nobody hears it any more, with a short way out. */
function trimmed(sound, floor) {
  let end = sound.length;
  while (end > 1 && Math.abs(sound[end - 1]) < floor) end--;
  const out = Float64Array.from(sound.subarray(0, end)), way = Math.min(end, Math.round(RATE * 0.012));
  for (let i = 0; i < way; i++) out[end - 1 - i] *= i / way;
  return out;
}
function wav(sound, gain) {
  const b = Buffer.alloc(44 + sound.length * 2);
  b.write("RIFF", 0, "latin1");
  b.writeUInt32LE(36 + sound.length * 2, 4);
  b.write("WAVEfmt ", 8, "latin1");
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36, "latin1");
  b.writeUInt32LE(sound.length * 2, 40);
  for (let i = 0; i < sound.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sound[i] * gain * 32767))), 44 + i * 2);
  return b;
}

function make() {
  const dir = path.join(mobile, "assets/press");
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith(".wav")) rmSync(path.join(dir, f));
  const random = Math.random;
  Math.random = dice(27122026);
  let all, bells;
  try {
    all = presses();
    bells = chimes();
  } finally {
    Math.random = random;
  }
  // One scale for all the circles, so they stay as loud beside each other as on the website.
  const top = 0.95 / Math.max(...all.map((p) => peakOf(p.sound)));
  let bytes = 0;
  const written = new Map(), voices = new Map();
  const write = (name, sound, gain) => {
    const file = wav(trimmed(sound, 0.0006 / gain), gain), same = file.toString("latin1");
    if (written.has(same)) return written.get(same);
    writeFileSync(path.join(dir, `${name}.wav`), file);
    bytes += file.length;
    written.set(same, name);
    return name;
  };
  for (const { voice, note, back, sound } of all) {
    const names = voices.get(voice) ?? voices.set(voice, { open: [], back: [] }).get(voice);
    names[back ? "back" : "open"].push(write(`${voice}-${back ? "back" : "open"}-${note}`, sound, top));
  }
  const bell = bells.map(({ kind, sound }) => {
    const gain = 0.8 / peakOf(sound);
    return { kind, name: write(`chime-${kind}`, sound, gain), level: 1 / gain };
  });
  const files = [...written.values()], line = (names) => `[${names.map((n) => files.indexOf(n)).join(", ")}]`;
  writeFileSync(
    path.join(mobile, "src/shared/music/press-files.ts"),
    `// Made by scripts/make-press-sounds.mjs from the website's own sounds. Don't edit it: run the script again.
import type { Voice } from "./press-notes";

const FILES: number[] = [
${files.map((f) => `  require("../../../assets/press/${f}.wav"),`).join("\n")}
];
const all = (places: number[]) => places.map((i) => FILES[i]);

/** The sounds of each voice, from the lowest note: when a circle opens, and when it goes back. */
export const PRESS_FILES: Record<Voice, { open: number[]; back: number[] }> = {
${[...voices].map(([v, n]) => `  ${v}: { open: all(${line(n.open)}), back: all(${line(n.back)}) },`).join("\n")}
};
/** How loud they are played, to be as loud as on the website. */
export const PRESS_LEVEL = ${Math.min(1, pressLoudness() / top).toFixed(3)};

export const CHIME_FILES = {
${bell.map((b) => `  ${b.kind}: { file: FILES[${files.indexOf(b.name)}], level: ${b.level.toFixed(3)} },`).join("\n")}
};
`,
  );
  console.log(`${files.length} sounds, ${(bytes / 1024).toFixed(0)} KB, in ${path.relative(process.cwd(), dir)}`);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) make();
