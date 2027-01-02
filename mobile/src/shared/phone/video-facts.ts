// How long a video is and how large its picture, read from the few bytes of the file that say it, without playing it.
// (./video-element.ts gives it to the website's code.)
export interface VideoFacts {
  /** Seconds; null when the file doesn't say. */
  length: number | null;
  /** In points, as it is seen: a phone writes an upright film lying down, with a mark to turn it. 0: not known. */
  width: number;
  height: number;
}

const u32 = (b: DataView, at: number) => b.getUint32(at);
const u64 = (b: DataView, at: number) => b.getUint32(at) * 2 ** 32 + b.getUint32(at + 4);
const view = async (file: Blob, from: number, size: number) => new DataView(await file.slice(from, from + size).arrayBuffer());

/**
 * MP4, MOV and 3GP: boxes inside boxes. "moov", which may be at the file's end, holds "mvhd" with the length, and a "trak" for
 * the picture and one for the sound, each with its size in "tkhd" (the sound's is 0).
 */
async function boxed(file: Blob): Promise<VideoFacts | null> {
  let found: VideoFacts | null = null;
  for (let at = 0, end = file.size, tries = 0; at + 8 <= end && tries < 400; tries++) {
    const head = await view(file, at, 16);
    if (head.byteLength < 8) break;
    const kind = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    let size = u32(head, 0), skip = 8;
    if (size === 1 && head.byteLength >= 16) [size, skip] = [u64(head, 8), 16];
    if (size === 0) size = end - at;
    if (size < skip) break;
    if (kind === "moov" || kind === "trak") {
      // Look inside it; after "moov" nothing is asked any more.
      if (kind === "moov") end = Math.min(end, at + size);
      at += skip;
      continue;
    }
    if (kind === "mvhd") {
      const b = await view(file, at + skip, 32), long = b.getUint8(0) === 1;
      const scale = u32(b, long ? 20 : 12), length = long ? u64(b, 24) : u32(b, 16);
      found = { length: scale ? length / scale : null, width: 0, height: 0 };
    }
    if (kind === "tkhd" && found) {
      const b = await view(file, at + skip, 96), turn = b.getUint8(0) === 1 ? 52 : 40;
      if (b.byteLength >= turn + 44) {
        // Parts of 65536 each. Turned by a quarter when the first number of its table is 0 and the second is not.
        const width = Math.round(u32(b, turn + 36) / 65536), height = Math.round(u32(b, turn + 40) / 65536);
        if (width && height) return { ...found, ...(!u32(b, turn) && u32(b, turn + 4) ? { width: height, height: width } : { width, height }) };
      }
    }
    at += size;
  }
  return found;
}

/** A number of EBML (WebM): its first byte says how many bytes it has. `keep`: with the mark, as names are written. */
function ebml(b: DataView, at: number, keep: boolean): [number, number] | null {
  if (at >= b.byteLength) return null;
  const first = b.getUint8(at);
  const size = Math.clz32(first) - 23;
  if (size > 8 || at + size > b.byteLength) return null;
  let n = keep ? first : first & (0xff >> size), ones = !keep && n === 0xff >> size;
  for (let i = 1; i < size; i++) {
    const next = b.getUint8(at + i);
    ones &&= next === 0xff;
    n = n * 256 + next;
  }
  return [ones ? Infinity : n, size];
}
const SEGMENT = 0x18538067, TRACKS = 0x1654ae6b, TRACK = 0xae, PICTURE = 0xe0, WIDE = 0xb0, HIGH = 0xba, INFO = 0x1549a966, SCALE = 0x2ad7b1, DURATION = 0x4489, CLUSTER = 0x1f43b675, TIME = 0xe7, BLOCK = 0xa3, GROUP = 0xa0, INNER = 0xa1;

/** What holds more of them, to look inside. */
const OPENED = new Set([SEGMENT, INFO, TRACKS, TRACK, PICTURE]);

/** WebM: its length is in its "Info", or, when the recorder wrote none, the time of the last picture in it. */
async function webm(file: Blob): Promise<VideoFacts | null> {
  const head = await view(file, 0, 1 << 16);
  if (head.byteLength < 4 || u32(head, 0) !== 0x1a45dfa3) return null;
  let scale = 1e6, written = 0, width = 0, height = 0;
  const whole = (at: number, size: number) => {
    let n = 0;
    for (let i = 0; i < size; i++) n = n * 256 + head.getUint8(at + i);
    return n;
  };
  for (let at = 0; at < head.byteLength; ) {
    const id = ebml(head, at, true), size = id && ebml(head, at + id[1], false);
    if (!id || !size) break;
    const body = at + id[1] + size[1];
    if (id[0] === CLUSTER) break;
    if (id[0] === SCALE || id[0] === DURATION || id[0] === WIDE || id[0] === HIGH) {
      if (body + size[0] > head.byteLength) break;
      if (id[0] === DURATION) written = size[0] === 8 ? head.getFloat64(body) : head.getFloat32(body);
      else if (id[0] === SCALE) scale = whole(body, size[0]);
      else if (id[0] === WIDE) width ||= whole(body, size[0]);
      else height ||= whole(body, size[0]);
    }
    at = OPENED.has(id[0]) ? body : body + size[0];
  }
  if (written > 0) return { length: (written * scale) / 1e9, width, height };

  // From the end back: the last cluster that is found, and the last picture in it.
  for (let part = 1 << 20; ; part *= 4) {
    const from = Math.max(0, file.size - part), tail = await view(file, from, part);
    for (let i = tail.byteLength - 8; i >= 0; i--) {
      if (tail.getUint8(i) !== 0x1f || u32(tail, i) !== CLUSTER) continue;
      const size = ebml(tail, i + 4, false);
      if (!size) continue;
      let time = 0, last = 0;
      for (let at = i + 4 + size[1]; at < tail.byteLength; ) {
        const id = ebml(tail, at, true), s = id && ebml(tail, at + id[1], false);
        if (!id || !s) break;
        const body = at + id[1] + s[1];
        if (id[0] === TIME) {
          time = 0;
          for (let k = 0; k < s[0] && body + k < tail.byteLength; k++) time = time * 256 + tail.getUint8(body + k);
        } else if (id[0] === BLOCK || id[0] === INNER) {
          const track = ebml(tail, body, false);
          if (track && body + track[1] + 2 <= tail.byteLength) last = Math.max(last, tail.getInt16(body + track[1]));
        }
        at = id[0] === GROUP ? body : body + s[0];
      }
      return { length: ((time + last) * scale) / 1e9, width, height };
    }
    if (from === 0) return { length: null, width, height };
  }
}

/** Null when it is no video that this knows. */
export const videoFacts = async (file: Blob) => (await webm(file)) ?? (await boxed(file));
