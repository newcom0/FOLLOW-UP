// How long a video is and how large its picture (../src/shared/phone/video-facts.ts): a small WebM of the website's tests, and
// MP4 files put together here with only the boxes that say it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { videoFacts } from "../src/shared/phone/video-facts.ts";

const u32 = (...all) => Buffer.concat(all.map((n) => Buffer.from([n >>> 24, n >>> 16, n >>> 8, n].map((b) => b & 255))));
const box = (kind, ...inside) => {
  const body = Buffer.concat(inside);
  return Buffer.concat([u32(body.length + 8), Buffer.from(kind, "latin1"), body]);
};
const ONE = 65536, STRAIGHT = [ONE, 0, 0, 0, ONE, 0, 0, 0, 0x40000000], QUARTER = [0, ONE, 0, -ONE, 0, 0, 0, 0, 0x40000000];
/** `long`: with the newer, longer numbers for times. */
const track = (width, height, table = STRAIGHT, long = false) => box("trak", box("tkhd", u32(long ? 0x01000007 : 7, ...Array(long ? 8 : 5).fill(0), 0, 0, 0, 0, ...table, width * ONE, height * ONE)), box("mdia", u32(0, 0)));
const length = (seconds) => box("mvhd", u32(0, 0, 0, 1000, seconds * 1000), Buffer.alloc(80));
const film = (...tracks) => new Blob([box("ftyp", Buffer.from("isom")), box("mdat", Buffer.alloc(500)), box("moov", length(7), ...tracks)]);

test("an MP4 says its length and its size, with the sound's track before the picture's too", async () => {
  assert.deepEqual(await videoFacts(film(track(1280, 720))), { length: 7, width: 1280, height: 720 });
  assert.deepEqual(await videoFacts(film(track(0, 0), track(1280, 720, STRAIGHT, true))), { length: 7, width: 1280, height: 720 });
});
test("one that a phone wrote lying down and marked to be turned is upright", async () => {
  assert.deepEqual(await videoFacts(film(track(1920, 1080, QUARTER))), { length: 7, width: 1080, height: 1920 });
});
test("one with sound only has a length and no size", async () => {
  assert.deepEqual(await videoFacts(film(track(0, 0))), { length: 7, width: 0, height: 0 });
});
test("a WebM says both too", async () => {
  const facts = await videoFacts(new Blob([readFileSync(new URL("../../tests/e2e/media/clip.webm", import.meta.url))]));
  assert.ok(facts.length > 0 && facts.length < 60, `${facts.length} seconds`);
  assert.ok(facts.width > 0 && facts.height > 0, `${facts.width} by ${facts.height}`);
});
test("a file that is no video says nothing", async () => {
  assert.equal(await videoFacts(new Blob(["just some words, and no film at all"])), null);
  assert.equal(await videoFacts(new Blob([])), null);
});
