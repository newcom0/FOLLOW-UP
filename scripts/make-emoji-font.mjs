// Makes the Apple emoji FONT in public/emoji-font and its styles in src/app/emoji-font.css, from the pictures that are
// already in public/emoji-apple (Yasser, 29 December 2026: "the emojis should all be the apple ones"). A picture can't
// stand inside a box one writes in, nor in a title that is plain text: there the device drew its own emoji (Windows'). A
// font reaches all of them.
//
//   node scripts/make-emoji-font.mjs
//
// How it is built: a font with coloured pictures (the tables CBDT and CBLC, as Google's Noto Color Emoji has them), which
// Chrome, Edge and Samsung's browser draw. iPhones and Macs draw Apple's emoji by themselves, so they never load it
// (tech(color-CBDT) in the styles says what a browser needs). It is cut into parts, and a browser loads only the parts whose emoji
// are on the page (unicode-range). An emoji that is text by default (❤, ↔) is a picture only with FE0F after it, as in
// src/shared/ui/emoji-text.tsx: a plain ↔ stays a plain sign.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";

const FROM = new URL("../public/emoji-apple/", import.meta.url);
const OUT = new URL("../public/emoji-font/", import.meta.url);
const CSS = new URL("../src/app/emoji-font.css", import.meta.url);
// The pictures' size, how many of its pixels are 1em (so a picture is 1.25em, as the ones in messages are) and how many are
// above the line (0.3em is under it). The skin tones are many and seldom written, so theirs are smaller.
const FULL = { size: 64, ppem: 51, top: 49 }, SMALL = { size: 48, ppem: 38, top: 37 };
const EM = 2048;
const PART = 90; // emoji in one part, at most (about)
const ZWJ = 0x200d, VS = 0xfe0f, KEYCAP = 0x20e3;

const emoji = (await readdir(FROM)).filter((f) => f.endsWith(".webp")).map((f) => ({ file: f, codes: f.slice(0, -5).split("-").map((h) => parseInt(h, 16)) }));
const byDefault = (c) => /^\p{Emoji_Presentation}$/u.test(String.fromCodePoint(c));
const isFlag = (c) => c >= 0x1f1e6 && c <= 0x1f1ff;
const isTag = (c) => c >= 0xe0020 && c <= 0xe007f;
const isTone = (c) => c >= 0x1f3fb && c <= 0x1f3ff;

// ---- which emoji go together ----
const key = (text) => [...text].map((c) => c.codePointAt(0)).filter((c) => c !== VS).join("-");
const pieces = (e) => e.codes.filter((c) => c !== ZWJ && !isTag(c));
const isToned = (e) => e.codes.length > 1 && e.codes.some(isTone);
const isJoined = (e) => !isFlag(e.codes[0]) && e.codes[1] !== KEYCAP && e.codes.length > 1;
const isAsked = (e) => e.codes[1] === KEYCAP || (e.codes.length === 1 && !byDefault(e.codes[0]));
// What the chat's own list offers has parts of its own: most pages need only those.
const chat = await readFile(new URL("../src/features/chat/emoji.ts", import.meta.url), "utf8");
const words = new Intl.Segmenter("en", { granularity: "grapheme" });
const offered = new Set([...words.segment(chat)].map((s) => key(s.segment)));
const inOrder = (list) => [...list].sort((x, y) => x.codes[0] - y.codes[0]);
// The five skin colours by themselves (🏽) have a small part of their own: a browser asks every part that knows one for 👍🏽.
const flags = emoji.filter((e) => isFlag(e.codes[0])), colours = emoji.filter((e) => e.codes.length === 1 && isTone(e.codes[0]));
const first = [...flags, ...colours];
const toned = emoji.filter(isToned);
const everyday = emoji.filter((e) => !first.includes(e) && offered.has(e.codes.join("-")));
const seldom = emoji.filter((e) => !first.includes(e) && !toned.includes(e) && !everyday.includes(e));
const cut = (name, list) => Array.from({ length: Math.ceil(list.length / PART) }, (_, i) => [`${name}-${i + 1}`, list.slice(i * PART, (i + 1) * PART)]);
const split = (name, list) => [...cut(`${name}-joined`, list.filter(isJoined)), ...cut(`${name}-signs`, inOrder(list.filter(isAsked))), ...cut(name, inOrder(list.filter((e) => !isJoined(e) && !isAsked(e))))];
// Those with a skin colour: everything with the same thing in it (every 💻, whoever holds it) is in one part. In the order of
// the chat's own list, because a browser looks through these parts one by one: 👍🏽 and the other hands are in the first.
const PEOPLE = new Set([0x1f468, 0x1f469, 0x1f9d1, 0x2640, 0x2642]);
const place = (c) => (chat.includes(String.fromCodePoint(c)) ? chat.indexOf(String.fromCodePoint(c)) : Infinity);
const things = Map.groupBy(toned, (e) => pieces(e).find((c) => !isTone(c) && !PEOPLE.has(c)) ?? e.codes[0]);
const tones = [[]];
for (const [, same] of [...things].sort(([x], [y]) => (place(x) === place(y) ? x - y : place(x) - place(y))))
  (tones.at(-1).length && tones.at(-1).length + same.length > 120 ? tones[tones.push([]) - 1] : tones.at(-1)).push(...same);
// The last ones win where two parts have the same emoji, so the everyday parts are written last.
const parts = [["colours", colours], ...tones.map((l, i) => [`tones-${i + 1}`, l, SMALL]).reverse(), ["flags", flags], ...split("seldom", seldom), ...split("everyday", everyday)];
// A joined emoji (👩‍💻) is drawn by one part, so that part knows all of its pieces. And a part that knows all the pieces of
// a joined emoji has the emoji too: else it would draw the pieces side by side.
for (const part of parts) {
  const has = new Set(part[1].filter(isJoined).flatMap(pieces).concat(part[1].flatMap((e) => (e.codes.length === 1 ? e.codes : []))));
  const alone = emoji.filter((e) => e.codes.length === 1 && has.has(e.codes[0]));
  part[1] = [...new Set([...part[1], ...alone, ...emoji.filter((e) => isJoined(e) && pieces(e).every((c) => has.has(c)))])];
}

// ---- writing the font's tables ----
const u16 = (...n) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16BE(v & 0xffff, i * 2)); return b; };
const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const u24 = (n) => Buffer.from([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
const i8 = (...n) => Buffer.from(n.map((v) => v & 255));
const cat = (...b) => Buffer.concat(b.flat());

/** Characters to glyphs. `always`: drawn on their own; `withVs`: drawn only with FE0F after them. */
function cmap(always, withVs) {
  const groups = [...always].sort((a, b) => a[0] - b[0]).map(([c, g]) => u32(c, c, g));
  const f12 = cat(u16(12, 0), u32(16 + groups.length * 12, 0, groups.length), groups);
  const plainVs = [...always.keys()].filter((c) => c !== ZWJ && c !== VS).sort((a, b) => a - b).map((c) => cat(u24(c), i8(0)));
  const ownVs = [...withVs].sort((a, b) => a[0] - b[0]).map(([c, g]) => cat(u24(c), u16(g)));
  // An empty list is left out (its place is 0): browsers refuse a font with an empty one.
  const list = (l) => (l.length ? cat(u32(l.length), l) : Buffer.alloc(0));
  const def = list(plainVs), own = list(ownVs);
  const f14 = cat(u16(14), u32(21 + def.length + own.length, 1), u24(VS), u32(def.length && 21, own.length && 21 + def.length), def, own);
  return cat(u16(0, 2), u16(0, 5), u32(20), u16(3, 10), u32(20 + f14.length), f14, f12);
}

/** Several glyphs drawn as one: [first, …, last] → the joined emoji. */
function gsub(ligatures) {
  const sets = Map.groupBy([...ligatures].sort((a, b) => b.from.length - a.from.length), (l) => l.from[0]);
  const firsts = [...sets.keys()].sort((a, b) => a - b);
  const setTables = firsts.map((g) => {
    const ligs = sets.get(g).map((l) => u16(l.to, l.from.length, ...l.from.slice(1)));
    let at = 2 + ligs.length * 2;
    const offsets = ligs.map((l) => { const o = at; at += l.length; return o; });
    return cat(u16(ligs.length, ...offsets), ligs);
  });
  const head = 6 + firsts.length * 2;
  const coverage = u16(1, firsts.length, ...firsts);
  let at = head + coverage.length;
  const offsets = setTables.map((t) => { const o = at; at += t.length; return o; });
  if (at > 0xffff) throw new Error("Too many joined emoji in one part");
  const sub = cat(u16(1, head, firsts.length, ...offsets), coverage, setTables);
  const scripts = cat(u16(1), Buffer.from("DFLT"), u16(8), u16(4, 0), u16(0, 0xffff, 1, 0));
  const features = cat(u16(1), Buffer.from("ccmp"), u16(8), u16(0, 1, 0));
  const lookups = cat(u16(1, 4), u16(4, 0, 1, 8), sub);
  return cat(u16(1, 0, 10, 10 + scripts.length, 10 + scripts.length + features.length), scripts, features, lookups);
}

function bitmaps(pngs, first, { size: SIZE, ppem: PPEM, top: TOP }) {
  const images = pngs.map((p) => cat(i8(SIZE, SIZE, 0, TOP, SIZE), u32(p.length), p));
  let at = 0;
  const offsets = images.map((i) => { const o = at; at += i.length; return o; });
  const index = cat(u16(1, 17), u32(4), u32(...offsets, at));
  const last = first + pngs.length - 1;
  const line = i8(TOP, TOP - SIZE, SIZE, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const size = cat(u32(56, 8 + index.length, 1, 0), line, line, u16(first, last), i8(PPEM, PPEM, 32, 1));
  return { CBDT: cat(u32(0x00030000), images), CBLC: cat(u32(0x00030000, 1), size, u16(first, last), u32(8), index) };
}

function names(name) {
  const texts = [[1, name], [2, "Regular"], [3, name], [4, name], [5, "Version 1.0"], [6, name.replace(/ /g, "")]].map(([id, t]) => [id, Buffer.from(t, "utf16le").swap16()]);
  let at = 0;
  const records = texts.map(([id, t]) => { const r = u16(3, 1, 0x409, id, t.length, at); at += t.length; return r; });
  return cat(u16(0, texts.length, 6 + texts.length * 12), records, texts.map((t) => t[1]));
}

function font(tables) {
  const tags = Object.keys(tables).sort();
  const pad = (b) => cat(b, Buffer.alloc((4 - (b.length % 4)) % 4));
  const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
  const pow = Math.floor(Math.log2(tags.length));
  let at = 12 + tags.length * 16;
  const records = [], bodies = [];
  for (const tag of tags) {
    const body = pad(tables[tag]);
    records.push(cat(Buffer.from(tag), u32(sum(body), at, tables[tag].length)));
    bodies.push(body);
    at += body.length;
  }
  const whole = cat(u32(0x00010000), u16(tags.length, 16 << pow, pow, tags.length * 16 - (16 << pow)), records, bodies);
  const headAt = 12 + tags.length * 16 + bodies.slice(0, tags.indexOf("head")).reduce((n, b) => n + b.length, 0);
  whole.writeUInt32BE((0xb1b0afba - sum(whole)) >>> 0, headAt + 8);
  return whole;
}

async function make(list, look = FULL) {
  const px = (n) => Math.round((n * EM) / look.ppem);
  const pngs = await Promise.all(list.map((e) => sharp(new URL(e.file, FROM).pathname.replace(/^\/(?=[A-Z]:)/i, "")).resize(look.size, look.size).png({ palette: true, colours: 128, effort: 10, compressionLevel: 9 }).toBuffer()));
  const single = new Map(list.filter((e) => e.codes.length === 1).map((e) => [e.codes[0], list.indexOf(e) + 1]));
  const codes = new Set(list.flatMap((e) => e.codes));
  let next = list.length + 1;
  const always = new Map(), withVs = new Map();
  // What a joined emoji is made of and has no picture itself (the joiner, a flag's letters, a keycap's digit): an empty glyph.
  const glyphOf = new Map([...codes].map((c) => [c, single.get(c) ?? next++]));
  if (!glyphOf.has(VS)) glyphOf.set(VS, next++);
  // A hand that is text by default is drawn without FE0F when a skin colour follows it (☝🏽).
  const colours = codes.has(0x1f3fb) && list.some(isToned);
  for (const [c, g] of glyphOf) (byDefault(c) || (colours && list.some((e) => e.codes[0] === c && isTone(e.codes[1] ?? 0))) || c === ZWJ || c === VS || c === KEYCAP || isTag(c) || isFlag(c) ? always : withVs).set(c, g);
  const ligatures = list.filter((e) => e.codes.length > 1).map((e) => ({ from: e.codes.map((c) => glyphOf.get(c)), to: list.indexOf(e) + 1 }));
  const name = "P3 Emoji", wide = px(look.size), up = px(look.top), down = px(look.size - look.top);
  const invisible = new Set([ZWJ, VS, KEYCAP].map((c) => glyphOf.get(c)));
  const widths = Array.from({ length: next }, (_, g) => u16(invisible.has(g) ? 0 : wide, 0));
  const tables = {
    head: cat(u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(0x000b, EM), u32(0, 0, 0, 0), u16(0, -down, wide, up, 0, 8, 2, 0, 0)),
    hhea: cat(u32(0x00010000), u16(up, -down, 0, wide, 0, 0, wide, 1, 0, 0, 0, 0, 0, 0, 0, next)),
    maxp: cat(u32(0x00010000), u16(next, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)),
    hmtx: cat(widths),
    "OS/2": cat(u16(4, wide, 400, 5, 0, 1331, 1433, 0, 286, 1331, 1433, 0, 983, 102, 530, 0), Buffer.alloc(10), u32(0, 0x02000000, 0, 0), Buffer.from("P3  "), u16(0x40, Math.min(0xffff, Math.min(...codes)), 0xffff, up, -down, 0, up, down), u32(1, 0), u16(0, 0, 0, 32, 4)),
    name: names(name),
    post: cat(u32(0x00030000, 0), u16(0, 0), u32(0, 0, 0, 0, 0)),
    cmap: cmap(always, withVs),
    ...(ligatures.length ? { GSUB: gsub(ligatures) } : {}),
    ...bitmaps(pngs, 1, look),
  };
  // FE0F is not in the range: it is in many emoji, a browser would load every part that names it, and none needs it there.
  return { file: font(tables), range: [...codes].filter((c) => c !== VS) };
}

/** 1f600, 1f601, 1f602 → U+1F600-1F602 */
function ranges(codes) {
  const sorted = [...new Set(codes)].sort((a, b) => a - b), out = [];
  for (const c of sorted) if (out.length && out.at(-1)[1] === c - 1) out.at(-1)[1] = c; else out.push([c, c]);
  return out.map(([a, b]) => "U+" + a.toString(16) + (b > a ? "-" + b.toString(16) : "")).join(", ");
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const faces = [];
let total = 0;
for (const [name, list, look] of parts) {
  const { file, range } = await make(list, look);
  const as = `${name}.${createHash("sha256").update(file).digest("hex").slice(0, 8)}.ttf`;
  await writeFile(new URL(as, OUT), file);
  total += file.length;
  console.log(`${as}: ${list.length} emoji, ${Math.round(file.length / 1024)} KB`);
  faces.push(`@font-face {\n  font-family: "P3 Emoji";\n  font-display: swap;\n  src: url("/emoji-font/${as}") format("truetype") tech(color-CBDT);\n  unicode-range: ${ranges(range)};\n}\n`);
}
await writeFile(new URL("LICENSE.txt", OUT), await readFile(new URL("LICENSE.txt", FROM), "utf8"));
await writeFile(CSS, `/* Made by scripts/make-emoji-font.mjs: don't change it by hand. Apple's emoji as a font, for text that can't hold pictures\n   (the boxes one writes in, titles). A browser loads only the parts whose emoji are on the page. */\n${faces.join("")}`);
console.log(`${parts.reduce((n, p) => n + p[1].length, 0)} of ${emoji.length} emoji, ${Math.round(total / 1024)} KB in ${parts.length} parts`);
