// Cuts a piece's file to exactly one round, so that the phone's own player can repeat it with no seam. The files have a
// quarter of a second (LAP, ./pieces.ts) of the round's end before it and of its beginning after it: a browser loops
// inside the file, but the phone's player can only begin the whole file again. Nothing is decoded or compressed again:
// only the file's list of frames is written anew, with a few frames before the round (a decoder needs them to warm up)
// and a note of what to leave out at both ends, which the players of Android and iPhone keep to the sample.
// The files come from scripts/music/m4a.mjs: one sound, its frames one after another.

/** Samples in one frame. */
const FRAME = 1024;
/** Frames before the round, never heard. (Android takes such a note for a cut without a seam only up to four.) */
const WARM = 2;

type Bytes = Uint8Array<ArrayBuffer>;

/** Where the box at this path is: from its first byte inside to its end. */
function boxAt(b: Bytes, path: string): [from: number, to: number] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let from = 0, to = b.length;
  for (const name of path.split("/")) {
    let at = from, found = false;
    while (at + 8 <= to) {
      const size = v.getUint32(at);
      if (size < 8) break;
      if (String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]) === name) {
        [from, to, found] = [at + 8, at + size, true];
        break;
      }
      at += size;
    }
    if (!found) throw new Error(`No ${name} in the piece`);
  }
  return [from, to];
}

const joined = (parts: Bytes[]): Bytes => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
};
const numbers = (...list: number[]): Bytes => {
  const b = new Uint8Array(list.length * 4), v = new DataView(b.buffer);
  list.forEach((n, i) => v.setUint32(i * 4, n));
  return b;
};
const box = (name: string, ...inside: Bytes[]): Bytes => {
  const size = inside.reduce((n, p) => n + p.length, 8), head = numbers(size, 0);
  for (let i = 0; i < 4; i++) head[4 + i] = name.charCodeAt(i);
  return joined([head, ...inside]);
};

/** The file with one round of `secs` that begins `lap` seconds into it. */
export function oneRound(file: Bytes, lap: number, secs: number): Bytes {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const part = (path: string) => file.slice(...boxAt(file, path));
  const [sizes] = boxAt(file, "moov/trak/mdia/minf/stbl/stsz"), [data] = boxAt(file, "mdat");
  const [clock] = boxAt(file, "moov/trak/mdia/mdhd"), rate = v.getUint32(clock + 12), count = v.getUint32(sizes + 8);

  const start = Math.round(lap * rate), end = start + Math.round(secs * rate);
  const first = Math.max(0, Math.floor(start / FRAME) - WARM), last = Math.min(count, Math.ceil(end / FRAME));
  if (end > count * FRAME) throw new Error("The piece is shorter than its round");
  let from = data, long = 0;
  const kept: number[] = [];
  for (let i = 0; i < last; i++) {
    const size = v.getUint32(sizes + 12 + i * 4);
    if (i < first) from += size;
    else {
      kept.push(size);
      long += size;
    }
  }

  const whole = numbers(0), all = kept.length * FRAME, heard = end - start;
  /** A box as it is, with other numbers at some places. */
  const changed = (path: string, at: Record<number, number>) => {
    const b = part(path), w = new DataView(b.buffer);
    for (const [place, n] of Object.entries(at)) w.setUint32(Number(place), n);
    return b;
  };
  const moov = (place: number) =>
    box(
      "moov",
      box("mvhd", changed("moov/mvhd", { 16: heard })),
      box(
        "trak",
        box("tkhd", changed("moov/trak/tkhd", { 20: heard })),
        // What is heard: this long, from this sample.
        box("edts", box("elst", whole, numbers(1, heard, start - first * FRAME, 0x10000))),
        box(
          "mdia",
          box("mdhd", changed("moov/trak/mdia/mdhd", { 16: all })),
          box("hdlr", part("moov/trak/mdia/hdlr")),
          box(
            "minf",
            box("smhd", part("moov/trak/mdia/minf/smhd")),
            box("dinf", part("moov/trak/mdia/minf/dinf")),
            box(
              "stbl",
              box("stsd", part("moov/trak/mdia/minf/stbl/stsd")),
              box("stts", whole, numbers(1, kept.length, FRAME)),
              box("stsc", whole, numbers(1, 1, kept.length, 1)),
              box("stsz", whole, numbers(0, kept.length, ...kept)),
              box("stco", whole, numbers(1, place)),
            ),
          ),
        ),
      ),
    );
  const top = box("ftyp", part("ftyp"));
  return joined([top, moov(top.length + moov(0).length + 8), box("mdat", file.subarray(from, from + long))]);
}
