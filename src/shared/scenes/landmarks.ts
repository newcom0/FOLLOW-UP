// The landmarks of Iraq, from the citadel of the north to the reeds of the south, as they stand at night with lamps at
// their feet. Each is drawn with the middle of its foot at (0, 0), in the units of a wall about 200 high.
import { rnd, shape, TURN } from "./stage";

type G = CanvasRenderingContext2D;
/** The light of the lamps: warm at the foot, gone at the top, over whatever has just been drawn in `path`. */
function lit(g: G, path: Path2D, tall: number, wide: number, stone: string, dark: string, from = -0.5) {
  const up = g.createLinearGradient(0, 0, 0, -tall);
  up.addColorStop(0, stone);
  up.addColorStop(1, dark);
  g.fillStyle = up;
  g.fill(path);
  const round = g.createLinearGradient(-wide / 2, 0, wide / 2, 0);
  round.addColorStop(0, "rgb(8 12 24 / 0.55)");
  round.addColorStop(Math.min(0.98, Math.max(0.02, 0.5 + from * 0.5)), "rgb(8 12 24 / 0)");
  round.addColorStop(1, "rgb(8 12 24 / 0.72)");
  g.fillStyle = round;
  g.fill(path);
}
const poly = (points: readonly (readonly [number, number])[]) => {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};

/** The minaret of Samarra: a cone with its road winding round it five times. */
export function malwiya(g: G) {
  lit(g, poly([[-66, 0], [-66, -13], [66, -13], [66, 0]]), 30, 150, "#e8b877", "#a57643");
  lit(g, poly([[-60, -13], [-60, -25], [60, -25], [60, -13]]), 40, 140, "#dcaa69", "#956738");
  const turns = 5, foot = 25, tall = 168;
  for (let i = 0; i < turns; i++) {
    const at = (k: number) => 50 - (k / turns) * 35;
    const y = (k: number) => -foot - (k / turns) ** 0.94 * tall;
    // In front the road climbs from left to right; behind it comes round again.
    const body = poly([[-at(i) - 0.5, y(i)], [at(i + 0.5), y(i)], [at(i + 0.5), y(i + 0.5) + 2], [at(i + 1) - 3, y(i + 1) + 1], [-at(i + 1) + 1, y(i + 1) + 1], [-at(i) + 3, y(i) - 4]]);
    const light = 1 - i / turns;
    lit(g, body, tall + 30, at(i) * 2.1, `rgb(${200 * light + 70} ${146 * light + 58} ${84 * light + 50})`, "#5f4837", -0.35);
    g.strokeStyle = `rgb(255 224 168 / ${0.3 + light * 0.45})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-at(i), y(i) - 2);
    g.quadraticCurveTo(0, y(i + 0.2) - 1, at(i + 0.5), y(i + 0.5) + 2);
    g.stroke();
    g.strokeStyle = "rgb(20 14 20 / 0.6)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-at(i), y(i) + 1);
    g.quadraticCurveTo(0, y(i + 0.2) + 2.4, at(i + 0.5), y(i + 0.5) + 5);
    g.stroke();
  }
  const top = -foot - tall;
  lit(g, poly([[-9.5, top + 3], [-8.5, top - 17], [8.5, top - 17], [9.5, top + 3]]), 240, 20, "#e0ae6b", "#8a684a");
  g.fillStyle = "rgb(20 14 20 / 0.7)";
  for (const x of [-5.4, 0, 5.4]) {
    g.beginPath();
    g.roundRect(x - 1.5, top - 12, 3, 10, [1.5, 1.5, 0, 0]);
    g.fill();
  }
}

/** The monument of Baghdad: one dome, split in two halves that stand apart. */
export function dome(g: G) {
  lit(g, poly([[-150, 0], [-140, -7], [140, -7], [150, 0]]), 14, 300, "#cfd3cf", "#8e979a");
  const half = (x: number, side: 1 | -1, s: number) => {
    g.save();
    g.translate(x, -6);
    g.scale(s * side, s);
    // The hollow inside, seen past the edge.
    const hollow = new Path2D("M 0 -190 C -5 -158 -20 -138 -25 -104 C -29 -66 -20 -28 -11 0 L 8 0 L 10 -150 Z");
    const inside = g.createLinearGradient(0, 0, 0, -190);
    inside.addColorStop(0, "#8fc0bd");
    inside.addColorStop(0.5, "#2b5f69");
    inside.addColorStop(1, "#123440");
    g.fillStyle = inside;
    g.fill(hollow);
    const shell = new Path2D("M 0 -190 C 6 -158 34 -140 54 -112 C 74 -84 72 -34 52 0 L -11 0 C -20 -28 -29 -66 -25 -104 C -20 -138 -5 -158 0 -190 Z");
    const outer = new Path2D("M 0 -190 C 6 -158 34 -140 54 -112 C 74 -84 72 -34 52 0 L 2 0 C -8 -30 -13 -66 -9 -104 C -6 -138 -1 -158 0 -190 Z");
    void shell;
    const tile = g.createLinearGradient(0, 0, 0, -190);
    tile.addColorStop(0, "#7ff0e2");
    tile.addColorStop(0.35, "#27a3a4");
    tile.addColorStop(1, "#0f4f63");
    g.fillStyle = tile;
    g.fill(outer);
    g.save();
    g.clip(outer);
    // Its tiles, following the curve.
    g.strokeStyle = "rgb(4 34 46 / 0.3)";
    g.lineWidth = 0.7;
    g.beginPath();
    for (let y = -6; y > -186; y -= 7) {
      g.moveTo(-14, y);
      g.quadraticCurveTo(30, y + 7, 78, y - 3);
    }
    for (let i = 1; i < 9; i++) {
      const u = i / 9;
      g.moveTo(0, -190);
      g.bezierCurveTo(-1 + 7 * u, -158, -6 + 40 * u, -138 - 2 * u, -9 + 63 * u, -104 - 8 * u);
      g.bezierCurveTo(-13 + 87 * u, -66 - 18 * u, -8 + 80 * u, -30 - 4 * u, 2 + 50 * u, 0);
    }
    g.stroke();
    const round = g.createLinearGradient(-12, 0, 72, 0);
    round.addColorStop(0, "rgb(230 255 250 / 0.28)");
    round.addColorStop(0.32, "rgb(3 22 34 / 0)");
    round.addColorStop(1, "rgb(3 18 32 / 0.8)");
    g.fillStyle = round;
    g.fillRect(-30, -195, 120, 200);
    g.restore();
    g.strokeStyle = "rgb(214 255 247 / 0.75)";
    g.lineWidth = 1.4;
    g.stroke(new Path2D("M 0 -190 C -1 -158 -6 -138 -9 -104 C -13 -66 -8 -30 2 0"));
    g.restore();
  };
  half(-30, -1, 0.94);
  half(26, 1, 1);
}

/** The temple of Ur: three steps of brick, and the long stair. */
export function ziggurat(g: G) {
  const step = (x: number, w: number, y: number, tall: number, stone: string, dark: string) => {
    const lean = tall * 0.13;
    lit(g, poly([[x - w / 2, y], [x - w / 2 + lean, y - tall], [x + w / 2 - lean, y - tall], [x + w / 2, y]]), 118, w, stone, dark, -0.2);
    g.fillStyle = "rgb(24 14 14 / 0.3)";
    const n = Math.round(w / 13);
    for (let i = 1; i < n; i++) {
      const u = i / n - 0.5;
      g.fillRect(x + u * (w - lean) - 1.4, y - tall + 2, 2.8, tall - 2);
    }
    g.fillStyle = "rgb(255 226 176 / 0.4)";
    g.fillRect(x - w / 2 + lean, y - tall - 1, w - lean * 2, 1.4);
  };
  step(0, 268, 0, 52, "#eab574", "#a06e40");
  step(4, 178, -52, 28, "#c48e55", "#86603e");
  step(6, 104, -80, 26, "#a07246", "#6a4e38");
  // The stairs: one straight at us, one along the wall on each side.
  g.fillStyle = "#d59f60";
  shape(g, [[-116, 0], [-98, 0], [-7, -53], [-13, -56]], "#cf9757");
  shape(g, [[116, 0], [98, 0], [7, -53], [13, -56]], "#a87342");
  shape(g, [[-17, 0], [17, 0], [8, -56], [-8, -56]], "#f2c283");
  g.strokeStyle = "rgb(70 40 20 / 0.5)";
  g.lineWidth = 0.9;
  g.beginPath();
  for (let i = 0; i < 17; i++) {
    const y = -i * 3.3, half = 17 - (i / 17) * 9;
    g.moveTo(-half, y);
    g.lineTo(half, y);
  }
  g.stroke();
}

/** The arch of Ctesiphon, with the one wing that still stands. */
export function taq(g: G) {
  const wall = new Path2D("M -122 0 L -122 -118 L -112 -121 L -98 -117 L -60 -122 L -40 -128 L 36 -128 L 44 -119 L 52 -88 L 60 -80 L 64 -34 L 72 -26 L 74 0 Z");
  lit(g, wall, 135, 210, "#dfab6c", "#7b5b41", -0.3);
  g.save();
  g.clip(wall);
  g.fillStyle = "rgb(26 15 18 / 0.5)";
  for (const [y, tall, gap] of [[-8, 26, 13], [-42, 24, 11], [-73, 18, 11], [-98, 13, 9]] as const)
    for (let x = -116; x < 70; x += gap) {
      if (x > -48 && x < 42) continue;
      g.beginPath();
      g.roundRect(x, y - tall, gap * 0.56, tall, [gap * 0.28, gap * 0.28, 0, 0]);
      g.fill();
    }
  g.restore();
  const arch = new Path2D("M -40 0 L -40 -44 C -40 -88 -22 -112 0 -112 C 22 -112 40 -88 40 -44 L 40 0 Z");
  const deep = g.createLinearGradient(0, 0, 0, -112);
  deep.addColorStop(0, "#a8652f");
  deep.addColorStop(0.5, "#49281f");
  deep.addColorStop(1, "#170f1a");
  g.fillStyle = deep;
  g.fill(arch);
  g.strokeStyle = "rgb(255 222 168 / 0.5)";
  g.lineWidth = 1.6;
  g.stroke(arch);
}

/** The citadel of Erbil: a town on its hill. */
export function citadel(g: G) {
  const mound = new Path2D("M -190 0 C -160 -10 -142 -40 -120 -46 L 118 -46 C 142 -40 162 -10 190 0 Z");
  lit(g, mound, 60, 380, "#a87a4a", "#6b5140", -0.1);
  for (let i = 0, x = -124; x < 116; i++) {
    const wide = 13 + rnd(i, 71) * 13, tall = 15 + rnd(i, 72) * 11;
    lit(g, poly([[x, -44], [x, -44 - tall], [x + wide, -44 - tall], [x + wide, -44]]), 80, 300, "#e2b071", "#94704e", -0.1);
    g.fillStyle = "rgb(30 18 18 / 0.65)";
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      g.roundRect(x + wide * (0.18 + k * 0.42), -44 - tall * 0.72, wide * 0.2, tall * 0.42, [wide * 0.1, wide * 0.1, 0, 0]);
      g.fill();
    }
    x += wide;
  }
  const gate = poly([[-17, -8], [-17, -74], [17, -74], [17, -8]]);
  lit(g, gate, 90, 40, "#efbe7d", "#a57c50");
  g.fillStyle = "#2a1717";
  g.beginPath();
  g.roundRect(-9, -52, 18, 44, [9, 9, 0, 0]);
  g.fill();
}

/** A guest house of the marshes, built of reeds, with its lamps on inside. */
export function mudhif(g: G) {
  const front = new Path2D("M -62 0 L -62 -52 C -62 -104 -34 -122 0 -122 C 34 -122 62 -104 62 -52 L 62 0 Z");
  lit(g, front, 128, 130, "#d8a55f", "#6f5337", -0.1);
  g.save();
  g.clip(front);
  // The woven wall lets the light through.
  g.strokeStyle = "rgb(255 208 120 / 0.55)";
  g.lineWidth = 1;
  g.beginPath();
  for (let i = -14; i < 30; i++) {
    g.moveTo(-70 + i * 8, 0);
    g.lineTo(-70 + i * 8 + 60, -122);
    g.moveTo(70 - i * 8, 0);
    g.lineTo(70 - i * 8 - 60, -122);
  }
  g.stroke();
  g.restore();
  for (const x of [-46, -17, 17, 46]) {
    const tall = 134 - Math.abs(x) * 0.62;
    lit(g, poly([[x - 6, 0], [x - 4, -tall], [x + 4, -tall], [x + 6, 0]]), 150, 13, "#e9b974", "#7c5d3d");
    g.strokeStyle = "rgb(50 28 14 / 0.6)";
    g.lineWidth = 1.2;
    g.beginPath();
    for (let y = -10; y > -tall; y -= 11) {
      g.moveTo(x - 6, y);
      g.lineTo(x + 6, y);
    }
    g.stroke();
  }
  g.fillStyle = "#ffe0a0";
  g.beginPath();
  g.roundRect(-9, -40, 18, 40, [9, 9, 0, 0]);
  g.fill();
}

/** A date palm, leaf by leaf. */
export function palm(g: G, x: number, y: number, tall: number, seed: number, trunk: string, leaf: string) {
  const lean = (rnd(seed, 3) - 0.5) * tall * 0.16;
  const tx = x + lean, ty = y - tall;
  g.lineCap = "round";
  const n = 26;
  for (let i = 0; i < n; i++) {
    const at = (u: number) => [x + lean * u * u, y - tall * u] as const;
    const [ax, ay] = at(i / n), [bx, by] = at((i + 1) / n);
    g.strokeStyle = trunk;
    g.lineWidth = tall * (0.042 - 0.014 * (i / n)) * (i % 2 ? 1.12 : 1);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  g.strokeStyle = leaf;
  const leaves = 21;
  for (let i = 0; i < leaves; i++) {
    const a = -Math.PI / 2 + ((i / (leaves - 1)) * 2 - 1) * 2.05 + (rnd(i, seed) - 0.5) * 0.2;
    const long = tall * (0.4 + rnd(i, seed + 1) * 0.12);
    const ex = tx + Math.cos(a) * long, ey = ty + Math.sin(a) * long * 0.78 + long * 0.34 * Math.abs(Math.cos(a));
    const cx = tx + Math.cos(a) * long * 0.56, cy = ty + Math.sin(a) * long * 0.82 - long * 0.1;
    const spot = (u: number) => [(1 - u) ** 2 * tx + 2 * u * (1 - u) * cx + u * u * ex, (1 - u) ** 2 * ty + 2 * u * (1 - u) * cy + u * u * ey] as const;
    g.lineWidth = Math.max(0.8, tall * 0.008);
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo(cx, cy, ex, ey);
    g.stroke();
    g.lineWidth = Math.max(0.5, tall * 0.0042);
    g.beginPath();
    for (let k = 2; k < 22; k++) {
      const u = k / 22;
      const [px, py] = spot(u), [qx, qy] = spot(Math.min(1, u + 0.04));
      const turn = Math.atan2(qy - py, qx - px);
      const size = long * 0.21 * Math.sin(Math.PI * (0.16 + u * 0.78));
      for (const s of [-1, 1]) {
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(turn + s * 0.72) * size, py + Math.sin(turn + s * 0.72) * size + size * 0.12);
      }
    }
    g.stroke();
  }
  // Its dates.
  g.fillStyle = trunk;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(tx + s * tall * 0.036, ty + tall * 0.055, tall * 0.017, tall * 0.042, s * -0.3, 0, TURN);
    g.fill();
  }
}
