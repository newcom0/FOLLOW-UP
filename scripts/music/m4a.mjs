// Puts AAC packets into a plain .m4a file (ISO 14496-12): Chrome can compress sound but gives only the packets.
const u8 = (...x) => Buffer.from(x);
const u16 = (x) => { const b = Buffer.alloc(2); b.writeUInt16BE(x); return b; };
const u32 = (x) => { const b = Buffer.alloc(4); b.writeUInt32BE(x); return b; };
const box = (type, ...inside) => { const d = Buffer.concat(inside); return Buffer.concat([u32(d.length + 8), Buffer.from(type), d]); };
const whole = u32(0), zero = (n) => Buffer.alloc(n);
const MATRIX = Buffer.concat([u32(0x10000), zero(12), u32(0x10000), zero(12), u32(0x40000000)]);
const PACKET = 1024;

/** `packets`: the AAC-LC packets in order; `config`: the encoder's own few bytes about them. */
export function m4a(packets, { rate, sides, config, bitrate }) {
  const long = packets.length * PACKET, most = Math.max(...packets.map((p) => p.length));
  const tag = (id, d) => Buffer.concat([u8(id, d.length), d]);
  const esds = box("esds", whole, tag(3, Buffer.concat([u16(1), u8(0), tag(4, Buffer.concat([u8(0x40, 0x15, 0), u16(most), u32(bitrate), u32(bitrate), tag(5, Buffer.from(config))])), tag(6, u8(2))])));
  const mp4a = box("mp4a", zero(6), u16(1), zero(8), u16(sides), u16(16), zero(4), u32(rate << 16 >>> 0), esds);
  const table = (from) => box("stbl", box("stsd", whole, u32(1), mp4a), box("stts", whole, u32(1), u32(packets.length), u32(PACKET)), box("stsc", whole, u32(1), u32(1), u32(packets.length), u32(1)), box("stsz", whole, u32(0), u32(packets.length), ...packets.map((p) => u32(p.length))), box("stco", whole, u32(1), u32(from)));
  const moov = (from) =>
    box("moov",
      box("mvhd", whole, zero(8), u32(rate), u32(long), u32(0x10000), u16(0x100), zero(10), MATRIX, zero(24), u32(2)),
      box("trak",
        box("tkhd", u32(7), zero(8), u32(1), zero(4), u32(long), zero(8), u16(0), u16(0), u16(0x100), u16(0), MATRIX, zero(8)),
        box("mdia",
          box("mdhd", whole, zero(8), u32(rate), u32(long), u16(0x55c4), u16(0)),
          box("hdlr", whole, zero(4), Buffer.from("soun"), zero(12), Buffer.from("sound\0")),
          box("minf", box("smhd", whole, zero(4)), box("dinf", box("dref", whole, u32(1), box("url ", u32(1)))), table(from)))));
  const start = box("ftyp", Buffer.from("M4A "), u32(0), Buffer.from("M4A mp42isom"));
  return Buffer.concat([start, moov(start.length + moov(0).length + 8), box("mdat", ...packets)]);
}
