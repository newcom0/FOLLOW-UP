// Makes public/art/babylon-lion.webp from the museum's photo: node scripts/art/babylon-lion.mjs <DT891.jpg>
// The photo: "Panel with striding lion", Babylon, ca. 604–562 BCE, The Metropolitan Museum of Art 31.13.1, public domain
// (metmuseum.org/art/collection/search/322585). The lion is cut out of its wall, the gaps between its bricks are filled
// (the wall of the theme has its own, shared/scenes/babylon.ts), and three pictures of it stand one under the other: with a
// white coat, with a yellow coat (the wall in Babylon had both), and how high each point of it stands.
import sharp from "sharp";

const W = 1900, H = 824, LEFT = 262, TOP = 30, WIDE = 1586, TALL = 730, OUT = 900;
/** Its outline on the photo at 1900 wide, from the nose over its back. */
const LION = [
  282, 206, 292, 192, 300, 180, 313, 166, 330, 155, 350, 143, 385, 122, 418, 104, 424, 90, 432, 77, 441, 64, 454, 54, 476, 47, 500, 46, 522, 51, 546, 61, 566, 74, 600, 84, 620, 98, 642, 114, 664, 134, 684, 145, 704, 156, 722, 167, 738, 182, 756, 200, 772, 212, 810, 226,
  850, 231, 900, 232, 950, 233, 1000, 228, 1050, 221, 1085, 216, 1130, 214, 1180, 215, 1230, 221, 1270, 228, 1310, 237, 1350, 247, 1380, 257, 1405, 270, 1427, 285, 1447, 300, 1467, 320, 1487, 345, 1511, 375, 1530, 398, 1546, 415, 1572, 440, 1602, 465, 1632, 485, 1662, 499, 1700, 507, 1738, 504, 1756, 492,
  1766, 478, 1762, 456, 1770, 438, 1790, 430, 1815, 436, 1828, 455, 1831, 480, 1823, 500, 1806, 511, 1784, 519, 1760, 528, 1730, 535, 1700, 535, 1665, 528, 1640, 516, 1615, 499, 1590, 486, 1565, 470, 1545, 450, 1525, 426, 1505, 406, 1489, 390, 1469, 366, 1450, 350, 1433, 338, 1410, 325, 1396, 309, 1376, 300, 1348, 296, 1320, 291,
  1322, 320, 1330, 350, 1346, 362, 1351, 400, 1352, 425, 1355, 455, 1358, 484, 1362, 503, 1377, 526, 1396, 545, 1428, 555, 1446, 563, 1454, 578, 1461, 600, 1463, 622, 1466, 650, 1471, 680, 1479, 702, 1481, 730, 1478, 746, 1440, 747, 1400, 747, 1362, 745, 1354, 735, 1366, 725, 1386, 714, 1400, 697, 1403, 680, 1400, 665, 1385, 641, 1366, 618, 1341, 608, 1310, 590, 1281, 566, 1258, 548, 1240, 525,
  1228, 536, 1214, 548, 1200, 562, 1190, 582, 1186, 610, 1185, 632, 1180, 660, 1168, 682, 1145, 700, 1120, 715, 1101, 728, 1090, 741, 1078, 747, 1012, 747, 967, 745, 964, 731, 976, 718, 1001, 700, 1030, 691, 1060, 686, 1082, 680, 1089, 660, 1094, 632, 1100, 608, 1100, 580, 1098, 550, 1093, 520, 1091, 498, 1086, 479, 1060, 474, 1000, 479, 950, 482, 880, 483, 822, 482, 782, 484,
  790, 520, 801, 546, 816, 580, 836, 610, 851, 640, 858, 665, 853, 680, 851, 700, 849, 730, 843, 747, 800, 747, 742, 747, 739, 735, 751, 722, 766, 710, 790, 696, 799, 685, 795, 670, 785, 655, 770, 630, 751, 610, 736, 590, 721, 566, 708, 550, 694, 535, 670, 515, 655, 501, 648, 492,
  638, 501, 625, 513, 610, 526, 596, 545, 581, 566, 566, 590, 551, 607, 535, 621, 516, 640, 501, 665, 490, 681, 470, 701, 451, 721, 441, 738, 430, 747, 352, 747, 322, 745, 306, 736, 318, 725, 331, 712, 351, 702, 376, 698, 401, 695, 415, 690, 420, 679, 426, 664, 440, 638, 446, 614, 456, 590, 470, 561, 480, 536, 490, 514, 499, 490, 500, 468, 499, 446, 496, 428, 490, 410, 487, 390, 485, 366, 486, 350,
  480, 340, 463, 338, 449, 328, 446, 308, 436, 296, 422, 294, 413, 303, 411, 320, 401, 331, 386, 326, 375, 312, 370, 298, 371, 285, 387, 282, 389, 264, 378, 250, 368, 236, 358, 236, 352, 258, 346, 236, 330, 232, 315, 236, 305, 228, 296, 217,
];
/** Where its mane is (it goes on under the belly), the shoulder that comes out of it, and its two far legs, lower in the wall. */
const MANE = "M424 92L440 36L566 36L712 128L782 214L800 262L802 312L826 348L890 362L960 366L1030 352L1092 344L1072 404L1012 462L950 490L700 490L664 508L600 536L592 500L520 492L496 470L482 400L478 344L440 344L452 296L474 246L456 200L448 150L432 140Z";
const SHOULDER = "M584 372C612 350 652 352 672 392C690 428 694 462 690 500L600 540L540 500C540 450 556 404 584 372Z";
const FAR = "M1318 286L1330 340L1306 420L1244 524L1300 640L1340 760L1500 760L1500 560L1370 480L1360 350ZM642 486L700 478L800 478L880 640L870 760L720 760L760 660Z";
const ROWS = [77, 145, 212, 280, 346, 414, 481, 548, 614, 681];
/** The upright gaps: which row of bricks, and where. */
const GAPS = [[77, 145, 543], [145, 212, 409], [145, 212, 681], [212, 280, 543], [212, 280, 819], [212, 280, 1087], [212, 280, 1354], [280, 346, 413], [280, 346, 681], [280, 346, 953], [280, 346, 1221], [280, 346, 1488], [346, 414, 543], [346, 414, 817], [346, 414, 1087], [346, 414, 1354], [414, 481, 684], [414, 481, 953], [414, 481, 1224], [414, 481, 1488], [481, 548, 551], [481, 548, 1088], [481, 548, 1355], [481, 548, 1619], [614, 681, 553], [614, 681, 818], [614, 681, 1353], [681, 747, 419], [681, 747, 1218]];

const photo = await sharp(process.argv[2]).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer();
const px = Float32Array.from(photo);
const at = (x, y) => (y * W + x) * 3;

// Its outline as a smooth line.
const P = Array.from({ length: LION.length / 2 }, (_, i) => [LION[i * 2], LION[i * 2 + 1]]);
const n = P.length;
let path = `M${P[0]}`;
for (let i = 0; i < n; i++) {
  const [a, b, c, d] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
  path += `C${b[0] + (c[0] - a[0]) / 7} ${b[1] + (c[1] - a[1]) / 7} ${c[0] - (d[0] - b[0]) / 7} ${c[1] - (d[1] - b[1]) / 7} ${c}`;
}
const shape = async (soft, d = `${path}Z`, less = "M0 0") => {
  const all = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%"/><path d="${d}" fill="#fff"/><path d="${less}" fill="#000"/></svg>`)).blur(soft).toColourspace("b-w").raw().toBuffer();
  return Float32Array.from(all, (v) => v / 255);
};
const mask = await shape(1.4);

// The gaps between the bricks: filled from one side to the other.
const bridge = (from, to, step, across) => {
  for (let k = from; k < to; k++) for (let c = 0; c < 3; c++) {
    const read = (o) => { let s = 0; for (let j = 0; j < 4; j++) s += px[across(k, o + Math.sign(o) * j) + c]; return s / 4; };
    const a = read(-step), b = read(step);
    for (let o = -step + 1; o < step; o++) { const i = across(k, o) + c, grain = photo[across(k, o > 0 ? o + step : o - step) + c] - (o > 0 ? b : a); px[i] = a + ((b - a) * (o + step)) / (2 * step) + grain * 0.5; }
  }
};
for (const y of ROWS) bridge(LEFT, LEFT + WIDE, 8, (k, o) => at(k, y + o));
for (const [y0, y1, x] of GAPS) bridge(y0, y1, 8, (k, o) => at(x + o, k));

const blurred = async (from, r) => Float32Array.from(await sharp(Buffer.from(Uint8Array.from(from, (v) => Math.max(0, Math.min(255, v)))), { raw: { width: W, height: H, channels: 1 } }).blur(r).toColourspace("b-w").raw().toBuffer());
const light = new Float32Array(W * H), gold = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  light[i] = 0.3 * r + 0.59 * g + 0.11 * b;
  // The locks of the mane keep their yellow glaze: much more red than blue.
  gold[i] = Math.max(0, Math.min(255, ((r - b) / Math.max(40, r) - 0.36) * 900));
}
const [wide, mid, near, locks] = await Promise.all([blurred(light, 26), blurred(light, 7), blurred(light, 1.2), blurred(gold, 4)]);
const [mane, far, edge] = await Promise.all([shape(7, MANE, SHOULDER), shape(4, FAR), shape(9)]);
// Its light: the whole form and the fine cracks as they are; between the two are the patches of old repairs, made quiet
// (not on the face, where they are its eye and its lips).
const lit = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const face = Math.max(0, Math.min(1, (520 - (i % W)) / 80));
  lit[i] = wide[i] * 0.45 + 172 * 0.55 + (mid[i] - wide[i]) * (0.35 + 0.75 * face) + (light[i] - mid[i]) * (1.25 + mane[i] * 0.75);
}

const mix = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.max(0, Math.min(1, v));
const coat = (body, locksOf) => {
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
    // Where the glaze of its mane is gone it is a little paler.
    const m = mane[i] * (0.72 + 0.28 * clamp(locks[i] / 255)), v = light[i];
    const shade = Math.pow(clamp(lit[i] / 205), 1.05) * 1.16;
    for (let c = 0; c < 3; c++) {
      const own = [r, g, b][c] / Math.max(30, v), glaze = mix(body[c], locksOf[c], m);
      out[i * 4 + c] = Math.max(0, Math.min(255, glaze * shade * mix(1, own, c === 2 ? 0.08 : 0.2)));
    }
    // What is left of the blue wall along its edge is not part of it.
    const blue = clamp((Math.min(g, b) - r - 22) / 26);
    out[i * 4 + 3] = 255 * mask[i] * (mask[i] < 0.999 || edge[i] < 0.86 ? 1 - blue : 1);
  }
  return out;
};
const rounds = [[await shape(5), 0.2], [await shape(14), 0.2], [await shape(32), 0.24]];
// The muscles stand out by themselves: the shoulder, the thigh, the locks of the mane over the back.
const muscles = await Promise.all([shape(12, SHOULDER), shape(16, "M1110 290C1180 262 1290 270 1316 330C1322 400 1290 470 1240 520L1100 520C1080 440 1070 350 1110 290Z"), shape(9, MANE)]);
const high = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  let h = 0.12;
  for (const [s, share] of rounds) h += share * clamp((s[i] - 0.42) / 0.58);
  h += muscles[0][i] * 0.12 + muscles[1][i] * 0.12 + muscles[2][i] * 0.08 - far[i] * 0.2 + ((near[i] - mid[i]) / 255) * (0.9 + mane[i] * 0.6) + ((lit[i] - 165) / 255) * 0.25;
  high[i * 4] = high[i * 4 + 1] = high[i * 4 + 2] = 255 * clamp(h);
  high[i * 4 + 3] = 255 * mask[i];
}
const cut = (raw) => sharp(raw, { raw: { width: W, height: H, channels: 4 } }).extract({ left: LEFT, top: TOP, width: WIDE, height: TALL }).resize(OUT).png().toBuffer();
const all = await Promise.all([cut(coat([240, 228, 198], [206, 138, 44])), cut(coat([226, 164, 66], [70, 146, 128])), cut(high)]);
const { height } = await sharp(all[0]).metadata();
const done = await sharp({ create: { width: OUT, height: height * 3, channels: 4, background: "#0000" } }).composite(all.map((input, i) => ({ input, left: 0, top: i * height }))).webp({ quality: 82, alphaQuality: 80, effort: 6 }).toFile(process.argv[3] ?? "public/art/babylon-lion.webp");
console.log(`${OUT}×${height} each, ${Math.round(done.size / 1024)} KB`);
