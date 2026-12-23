// A small .zip writer. Excel and Word files are zips of XML files, so the site can make them without a library. The
// files inside are stored as they are (not compressed): a list of a few thousand rows is still a small file. Pure, so
// it is tested in Node.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** The checksum every file in a zip carries (CRC-32), so a program can tell that the file arrived whole. */
export function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** 1 January 1980, the earliest day a zip can write: the same table always gives the same file. */
const DOS_DAY = 0x21;

/** Files (path → text) → the bytes of a .zip. The order is kept: Office wants "[Content_Types].xml" first. */
export function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;

  const entries = Object.entries(files);
  for (const [path, content] of entries) {
    const name = text.encode(path);
    const data = text.encode(content);
    // What both headers say about a file: version 2.0, UTF-8 names, stored, the day, the checksum, the two sizes.
    const about = (view: DataView, o: number) => {
      view.setUint16(o, 20, true);
      view.setUint16(o + 2, 0x0800, true);
      view.setUint16(o + 4, 0, true);
      view.setUint16(o + 6, 0, true);
      view.setUint16(o + 8, DOS_DAY, true);
      view.setUint32(o + 10, crc32(data), true);
      view.setUint32(o + 14, data.length, true);
      view.setUint32(o + 18, data.length, true);
      view.setUint16(o + 22, name.length, true);
    };

    const local = new Uint8Array(30 + name.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    about(l, 4);
    local.set(name, 30);
    parts.push(local, data);

    const central = new Uint8Array(46 + name.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    about(c, 6);
    c.setUint32(42, at, true); // where the file starts
    central.set(name, 46);
    list.push(central);

    at += local.length + data.length;
  }

  const listSize = list.reduce((n, x) => n + x.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, listSize, true);
  e.setUint32(16, at, true);

  const out = new Uint8Array(at + listSize + end.length);
  let o = 0;
  for (const p of [...parts, ...list, end]) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
