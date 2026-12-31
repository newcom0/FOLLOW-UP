// Makes the themes' music, two pieces for each theme (the galaxy has three): node scripts/music/make.mjs [babylon] [babylon-procession]… [iraq=<path of the anthem's recording>]
// The loops are composed here (a file each: LOOPS) and written to public/music. The anthem is a recording: "Mawtini" by the United States Navy Band, in the public domain
// (commons.wikimedia.org/wiki/File:United_States_Navy_Band_-_Mawtini.ogg). Installed Chrome compresses them (AAC).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { m4a } from "./m4a.mjs";
import { loudness, master, SR, Track } from "./synth.mjs";

/** Each file has this much of the loop's end before it and of its beginning after it, so the player can loop inside
    the file whatever a browser adds at its ends (src/shared/music/pieces.ts has the same number). */
const LAP = 0.25, BITRATE = 96_000, LEVEL = -17.5;
const LOOPS = ["babylon", "babylon-procession", "halloween", "halloween-bones", "christmas", "christmas-sleigh", "cyberpunk", "cyberpunk-rain", "iraq-jurjina", "galaxy-tide", "galaxy", "galaxy-drift", "baghdad", "baghdad-mutanabbi", "noir", "noir-lift"];
const asked = process.argv.slice(2);
const jobs = asked.length ? asked : LOOPS;

// Only the installed Chrome can write AAC. It keeps one folder for all the times: a Chrome that starts in a new folder
// tries an empty Windows password, once each time, and ten of those lock the person out of the computer.
const chrome = await chromium.launchPersistentContext(join(tmpdir(), "p3-music-chrome"), { channel: "chrome" });
const page = await chrome.newPage();
// The browser's sound tools need a secure page; this one is never fetched from anywhere.
await page.route("https://music.test/", (r) => r.fulfill({ contentType: "text/html", body: "<title>music</title>" }));
await page.goto("https://music.test/");
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");

async function compress(L, R) {
  const { packets, config } = await page.evaluate(
    async ([l, r, rate, bitrate]) => {
      const floats = (t) => new Float32Array(Uint8Array.from(atob(t), (c) => c.charCodeAt(0)).buffer);
      const text = (b) => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
      const sides = [floats(l), floats(r)], packets = [];
      let config;
      const encoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description) config = text(meta.decoderConfig.description.buffer ?? meta.decoderConfig.description);
          const b = new Uint8Array(chunk.byteLength);
          chunk.copyTo(b);
          packets.push(text(b));
        },
        error: (e) => { throw e; },
      });
      encoder.configure({ codec: "mp4a.40.2", sampleRate: rate, numberOfChannels: 2, bitrate });
      for (let i = 0; i < sides[0].length; i += 4800) {
        const n = Math.min(4800, sides[0].length - i), data = new Float32Array(n * 2);
        data.set(sides[0].subarray(i, i + n));
        data.set(sides[1].subarray(i, i + n), n);
        encoder.encode(new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / rate) * 1e6), data }));
      }
      await encoder.flush();
      return { packets, config };
    },
    [bytes(L), bytes(R), SR, BITRATE],
  );
  return m4a(packets.map((p) => Buffer.from(p, "base64")), { rate: SR, sides: 2, config: Buffer.from(config, "base64"), bitrate: BITRATE });
}

/** The recording, without the silence round it, as loud as the others, and a breath of quiet before it begins again. */
async function recording(path) {
  const [l, r] = await page.evaluate(async ([file, rate]) => {
    const sound = await new OfflineAudioContext(2, rate, rate).decodeAudioData(Uint8Array.from(atob(file), (c) => c.charCodeAt(0)).buffer);
    const text = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
    return [text(sound.getChannelData(0)), text(sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0))];
  }, [readFileSync(path).toString("base64"), SR]);
  const floats = (t) => { const b = Buffer.from(t, "base64"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const L = floats(l), R = floats(r), loud = (i) => Math.abs(L[i]) + Math.abs(R[i]) > 0.004;
  let from = 0, to = L.length - 1;
  while (!loud(from)) from++;
  while (!loud(to)) to--;
  from = Math.max(0, from - 0.05 * SR);
  const out = new Track(to - from + Math.round(1.8 * SR));
  out.L.set(L.subarray(from, to));
  out.R.set(R.subarray(from, to));
  return out;
}

mkdirSync("public/music", { recursive: true });
for (const job of jobs) {
  const [name, path] = job.split("=");
  const track = master(path ? await recording(path) : (await import(`./${name}.mjs`)).render(), { level: LEVEL });
  // One wrong number anywhere in a piece makes all of it silent: that is not written.
  const loud = loudness(track.L, track.R);
  if (!(Math.abs(loud - LEVEL) < 1) || !track.L.every(Number.isFinite) || !track.R.every(Number.isFinite)) throw new Error(`${name} did not come out right: ${loud} LUFS`);
  const lap = LAP * SR, round = (side) => { const a = new Float32Array(track.n + lap * 2); for (let i = 0; i < a.length; i++) a[i] = side[(i - lap + track.n) % track.n]; return a; };
  const file = await compress(round(track.L), round(track.R));
  writeFileSync(`public/music/${name}.m4a`, file);
  console.log(`${name}: ${track.n / SR} s round, ${Math.round(file.length / 1024)} KB, ${loud.toFixed(1)} LUFS`);
}
await chrome.close();
