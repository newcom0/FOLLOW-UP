// Christmas: a clear winter night after the snow. The moon lies on the hills, mist stands between the firs, a village has
// its lamps on, and a tall tree is lit from inside by its strings of lights. Snow falls in three depths, the wind changes,
// the mouse pushes the flakes it meets, and snow gathers on the sign-in bar until someone types, on the circles of the map
// and on the sheet of a page until they move. Now and then a sleigh passes.
import { drift, fir, halo, mist, moonAt } from "./sky";
import { between, disc, ease, rnd, shape, sparks, touch, TURN, type Box, type Painter, type Point, type Stage } from "./stage";

const SNOW = "#f3f9fc";
/** The hills, far to near: their snow at the top, and where it goes into the shade. */
const HILLS = [["#2d5b68", "#1c4350"], ["#4b7a88", "#1f4a58"], ["#d3e6ee", "#5f8b9b"]] as const;
/** Where words may stand on them. */
const HILL_DARK = ["#234a56", "#0e2a34"] as const;
const HILL_SHADE = ["#86aab8", "#2b5c6b"] as const;
/** The firs of each depth: the side in the dark, and the one in the moon. */
const FIRS = [["#1d4552", "#2b5a67"], ["#123642", "#1f4e59"], ["#06201f", "#113c37"]] as const;
const TREE = ["#07261f", "#14483a"] as const;
const WIRE = "#061a20";
export const LIGHTS = ["#ff4a3d", "#ffc24a", "#5cc8ff", "#62e07f", "#ff7fb8"];
const RED = "#a81f33";
const GOLD = "#f7c65a";

interface Flake {
  x: number;
  y: number;
  /** 0 far, 1 near. */
  z: number;
  r: number;
  vx: number;
  phase: number;
}
/** A part of the page that snow can lie on: how deep it is, from its one side to the other. */
interface Ledge {
  box: Box;
  /** How round its corners are. */
  r: number;
  deep: Float32Array;
}
const STEP = 6;

export function christmas(stage: Stage): Painter {
  const { w, h, small, mirror } = stage;
  const door = stage.place === "door";
  /** The whole picture: on the sign-in page, and behind the circles of the map. */
  const full = stage.place !== "site";
  const side = mirror ? 1 : -1;
  // The moon on the reading side, the tree opposite, the village under the moon.
  const moon = { x: w * (0.5 + side * (small ? 0.3 : 0.33)), y: h * (small ? 0.14 : 0.24), r: small ? 34 : between(h * 0.075, 40, 74) };
  const unit = between(h / 945, 0.6, 1.25);
  let middle: Box | null = null;
  let dry: Box[] = [];
  let ledges: Ledge[] = [];

  /* ── The hills ── */
  /** The nearest hill is white: its top stays under the names of the page. */
  const white = () => between(h - (middle ? middle.y + middle.h : h * 0.8) - 6, 22, h * 0.115);
  const ridge = (level: number, x: number) => {
    const tall = level === 2 && full && !small ? white() : [0.3, 0.2, 0.115][level] * h * (full ? 1 : 0.62);
    const s = [0.0042, 0.0031, 0.0024][level] * (small ? 1.8 : 1);
    return h - tall - Math.sin(x * s + level * 2.1 + 0.6) * tall * 0.2 - Math.sin(x * s * 2.3 + level) * tall * 0.09;
  };
  const hill = (g: CanvasRenderingContext2D, level: number, [top, low]: readonly [string, string]) => {
    const y = Math.min(ridge(level, moon.x), ridge(level, w - moon.x)) - 20;
    const snow = g.createLinearGradient(0, y, 0, Math.min(h, y + h * 0.26));
    snow.addColorStop(0, top);
    snow.addColorStop(1, low);
    g.fillStyle = snow;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, ridge(level, x));
    g.lineTo(w, h);
    g.fill();
    // The moon on the snow.
    g.save();
    g.clip();
    g.globalAlpha = 0.3;
    halo(g, moon.x, y + 30, w * 0.4, "#e8f6ff", 0.8);
    g.restore();
  };

  /* ── The village: each house, and its windows (which go on and off) ── */
  const village = () => Array.from({ length: full && !small ? 5 : 0 }, (_, i) => {
    const s = (54 + rnd(i, 3) * 26) * unit;
    // Beside the names, on the moon's side.
    const near = middle ? (side > 0 ? middle.x + middle.w : w - middle.x) : w * 0.74;
    const free = w - near;
    const n = between(Math.floor(free / (92 * unit)), 2, 5);
    const from = near + (free * (i + 0.5)) / n;
    return { x: i < n ? (side > 0 ? from : w - from) : -999, y: 0, s, wall: ["#6b5040", "#58463c", "#745a45", "#5d4a40", "#6b5040"][i], phase: rnd(i, 9) * 9 };
  }).filter((o) => o.x > 0).map((o) => ({ ...o, y: ridge(1, o.x) + 10 * unit }));
  let houses: ReturnType<typeof village> = [];
  const house = (g: CanvasRenderingContext2D, o: (typeof houses)[number]) => {
    const { x, y, s } = o;
    const wall = g.createLinearGradient(x - side * -s * 0.42, 0, x - side * s * 0.42, 0);
    wall.addColorStop(0, o.wall);
    wall.addColorStop(1, "#2b2424");
    g.fillStyle = wall;
    g.fillRect(x - s * 0.42, y - s * 0.52, s * 0.84, s * 0.54);
    shape(g, [[x - s * 0.42, y - s * 0.5], [x + s * 0.42, y - s * 0.5], [x, y - s * 0.92]], "#3a2f2c");
    shape(g, [[x + s * 0.18, y - s * 0.66], [x + s * 0.3, y - s * 0.55], [x + s * 0.3, y - s], [x + s * 0.18, y - s]], "#4a3028");
    // Snow on the roof, thick at its edge, bright on the moon's side.
    for (const way of [-1, 1])
      shape(g, [[x, y - s * 0.99], [x + way * s * 0.55, y - s * 0.5], [x + way * s * 0.55, y - s * 0.43], [x + way * s * 0.46, y - s * 0.44], [x, y - s * 0.86]], way === side ? "#e6f2f7" : "#86aebd");
    shape(g, [[x + s * 0.16, y - s * 1.05], [x + s * 0.32, y - s * 1.05], [x + s * 0.32, y - s * 0.98], [x + s * 0.16, y - s * 0.98]], "#dcebf1");
    shape(g, [[x - s * 0.07, y], [x + s * 0.07, y], [x + s * 0.07, y - s * 0.25], [x - s * 0.07, y - s * 0.25]], "#7d2a26");
    g.fillStyle = "#c9dfe8";
    g.beginPath();
    g.ellipse(x, y + s * 0.03, s * 0.62, s * 0.07, 0, 0, TURN);
    g.fill();
  };

  /* ── The big tree ── */
  const room = () => (middle ? Math.max(0, middle.x) : w * 0.24);
  const tree = () => {
    const tall = full ? between(h * (door ? 0.62 : 0.55), 260, 620) : between(h * 0.27, 150, 270);
    const wide = Math.min(tall * 0.36, full ? Math.max(room() * 0.52, 90) : 200);
    const x = full ? Math.max(wide * 0.62, Math.min(room() * 0.5, wide + 60)) : wide + 34;
    return { x: mirror ? x : w - x, y: h - (full ? h * 0.065 : 26), tall, wide };
  };
  const half = (o: ReturnType<typeof tree>, v: number) => o.wide * (1 - v) ** 0.88;
  const bigTree = (g: CanvasRenderingContext2D) => {
    const o = tree();
    // Its shadow on the snow, and its own light round it.
    g.save();
    g.translate(o.x, o.y + 8);
    g.scale(1, 0.11);
    g.globalAlpha = 0.8;
    halo(g, 0, 0, o.wide * 1.9, "#0b2f3f");
    g.restore();
    fir(g, o.x, o.y + 6, o.tall, o.wide, 5, TREE[0], TREE[1], side, 0.86);
    if (!full) return;
    // Presents under it.
    ([[-0.74, 0.2, "#d9d2bf", RED], [0.6, 0.23, RED, GOLD], [0.95, 0.15, "#1f5f6e", "#dfeaf0"], [-0.42, 0.13, "#b98a34", "#6d1624"]] as const).forEach(([u, s, box, band]) => {
      const x = o.x + o.wide * u, a = o.wide * s, y = o.y + 14, top = y - a * 1.25;
      g.fillStyle = box;
      g.fillRect(x - a, top, a * 2, a * 1.25);
      g.fillStyle = band;
      g.fillRect(x - a * 0.13, top, a * 0.26, a * 1.25);
      for (const way of [-1, 1]) {
        g.beginPath();
        g.ellipse(x + way * a * 0.27, top - a * 0.09, a * 0.28, a * 0.12, way * -0.45, 0, TURN);
        g.fill();
      }
      const shade = g.createLinearGradient(x - a, 0, x + a, 0);
      shade.addColorStop(side < 0 ? 0 : 1, "rgb(4 20 30 / 0.05)");
      shade.addColorStop(side < 0 ? 1 : 0, "rgb(4 20 30 / 0.62)");
      g.fillStyle = shade;
      g.fillRect(x - a, top, a * 2, a * 1.25);
      g.fillStyle = "rgb(255 255 255 / 0.16)";
      g.fillRect(x - a, top, a * 2, a * 0.16);
    });
  };
  /** The lights on the tree: strings that go down across it. */
  const treeLights = () => {
    const o = tree();
    const all: Point[] = [];
    const rows = full ? 9 : 6;
    for (let i = 0; i < rows; i++) {
      const v = 0.04 + (i / rows) * 0.9, wide = half(o, v) * 0.86;
      const n = Math.max(2, Math.round(wide / (full ? 15 : 12)));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        all.push({ x: o.x + (u - 0.5) * 2 * wide, y: o.y - o.tall * (0.07 + v * 0.9) + (Math.sin(u * Math.PI) * 0.028 + (u - 0.5) * (i % 2 ? 0.05 : -0.05)) * o.tall });
      }
    }
    return all;
  };

  /* ── The string of lights across the top ── */
  const swags = small ? 2 : 4;
  let swing = 0, swingV = 0;
  const string = () => {
    // Between the page's top row and its big words.
    const words = dry[0] ? dry[0].y + 6 : h * 0.3;
    const sag = between(words - (small ? 76 : 88) - 26, 7, small ? 26 : 46 * unit);
    const y = Math.min(small ? 76 : 88, words - 26 - sag);
    const per = small ? 6 : 9;
    const bulbs: { x: number; y: number }[] = [];
    const wire: (Point & { first: boolean })[] = [];
    for (let i = 0; i < swags; i++) {
      // On the map the middle is free for the circles: it hangs at both sides.
      if (!door && i > 0 && i < swags - 1) continue;
      for (let k = 0; k <= per * 3; k++) {
        const u = k / (per * 3);
        const p = { x: ((i + u) / swags) * (w + 40) - 20, y: y + 4 * u * (1 - u) * sag };
        wire.push({ ...p, first: k === 0 && !door });
        if (k % 3 === 1) bulbs.push(p);
      }
    }
    return { wire, bulbs };
  };
  const bulb = (g: CanvasRenderingContext2D, x: number, y: number, i: number, t: number, s: number, lean: number, felt: number) => {
    // They blink in turn: each colour together, one after the other, and now and then all of them.
    const turn = (t * 0.9 + (i % LIGHTS.length) / LIGHTS.length) % 1;
    const on = felt > 0.1 || turn < 0.62 || Math.floor(t / 7) % 3 === 2;
    g.save();
    g.translate(x, y);
    // The one that is touched swings and shines.
    g.rotate(lean + Math.sin(t * 1.6 + i) * 0.07 + Math.sin(t * 8) * 0.4 * felt);
    if (on) {
      g.globalCompositeOperation = "lighter";
      halo(g, 0, s * 1.6, s * (5.4 + felt * 3), LIGHTS[i % LIGHTS.length], 0.7 + felt * 0.3);
      g.globalCompositeOperation = "source-over";
    }
    g.fillStyle = WIRE;
    g.fillRect(-s * 0.4, -s * 0.1, s * 0.8, s * 0.8);
    g.globalAlpha = on ? 1 : 0.42;
    g.fillStyle = LIGHTS[i % LIGHTS.length];
    g.beginPath();
    g.moveTo(-s * 0.55, s * 0.6);
    g.bezierCurveTo(-s * 1.15, s * 1.7, -s * 0.5, s * 2.5, 0, s * 2.8);
    g.bezierCurveTo(s * 0.5, s * 2.5, s * 1.15, s * 1.7, s * 0.55, s * 0.6);
    g.fill();
    if (on) disc(g, 0, s * 1.6, s * 0.42, "#fff6e2");
    g.restore();
  };

  /* ── The sleigh ── */
  const EVERY = 24;
  const deer = (g: CanvasRenderingContext2D, run: number) => {
    g.lineWidth = 3.2;
    g.beginPath();
    for (const [x, off] of [[-11, 0], [-8, 1.6], [9, 0.9], [12, 2.5]]) {
      const a = Math.sin(run + off);
      g.moveTo(x, 3);
      g.lineTo(x + a * 7, 12);
      g.lineTo(x + a * 11 - 2, 20);
    }
    g.stroke();
    g.beginPath();
    g.ellipse(0, 0, 15, 6.6, -0.06, 0, TURN);
    g.fill();
    shape(g, [[8, -3], [16, -17], [22, -16], [15, 3]], g.fillStyle as string);
    g.beginPath();
    g.ellipse(22, -17, 7, 3.6, 0.32, 0, TURN);
    g.fill();
    g.lineWidth = 1.7;
    g.beginPath();
    for (const s of [0, 4]) {
      g.moveTo(18 - s, -19);
      g.quadraticCurveTo(12 - s, -26, 15 - s, -34);
      g.moveTo(13.6 - s, -26);
      g.lineTo(8 - s, -31);
      g.moveTo(13.4 - s, -29);
      g.lineTo(19 - s, -33);
    }
    g.stroke();
    shape(g, [[-14, -3], [-20, -7], [-15, 1]], g.fillStyle as string);
  };
  const sleigh = (g: CanvasRenderingContext2D, t: number) => {
    const u = ((t - 2.5) % EVERY) / 8.5;
    if (t < 2.5 || u > 1) return;
    const way = mirror ? -1 : 1;
    const x = w / 2 - way * (w / 2 + 190) + way * u * (w + 380);
    // Over the hills, up past the moon.
    const y = h * (small ? 0.2 : 0.3) - Math.sin(u * Math.PI) * h * (small ? 0.1 : 0.15);
    const lean = -Math.cos(u * Math.PI) * 0.16;
    const s = small ? 0.5 : 0.78 * unit;
    // Its trail of small stars.
    for (let i = 0; i < 26; i++) {
      const back = i * 13 + ((t * 60) % 13);
      const a = 1 - i / 26;
      disc(g, x - way * (60 * s + back), y + 14 * s + Math.sin(i * 1.7 + t * 2) * (4 + i * 0.7) + back * -way * lean * way * 0.4, (0.8 + rnd(i, 5) * 1.5) * a, GOLD);
    }
    g.save();
    g.translate(x, y);
    g.scale(way * s, s);
    g.rotate(lean);
    g.fillStyle = g.strokeStyle = "#071c21";
    g.lineCap = "round";
    // The reins, then two deer, then the sleigh and who drives it.
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-34, -14);
    g.quadraticCurveTo(20, -2, 92, -12);
    g.stroke();
    [[40, 0], [88, 1.3]].forEach(([dx, off]) => {
      g.save();
      g.translate(dx, Math.sin(t * 9 + off) * 1.6);
      deer(g, t * 10 + off);
      g.restore();
    });
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-78, 15);
    g.lineTo(-26, 15);
    g.quadraticCurveTo(-12, 15, -14, 3);
    g.stroke();
    shape(g, [[-76, -14], [-68, -12], [-62, -4], [-34, -4], [-24, -14], [-20, -12], [-28, 9], [-68, 9]], "#071c21");
    disc(g, -50, -13, 10, "#071c21");
    disc(g, -46, -27, 6, "#071c21");
    shape(g, [[-52, -30], [-40, -30], [-54, -41]], "#071c21");
    disc(g, -68, -18, 9.5, "#071c21");
    // The nose of the first one.
    disc(g, 88 + 29, -15, 2.6, "#ff5a52");
    g.restore();
  };

  /* ── The snow ── */
  /** How far from the hand a flake still feels it. */
  const REACH = 80;
  const flakes: Flake[] = Array.from({ length: Math.round((full ? (small ? 90 : 210) : small ? 34 : 80) * between((w * h) / (1920 * 945), 0.7, 1.3)) }, (_, i) => {
    const z = rnd(i, 1) ** 1.7;
    return { x: rnd(i, 2) * w, y: rnd(i, 3) * h * 1.1 - h * 0.1, z, r: 1 + z * (small ? 2.4 : 3.2), vx: 0, phase: rnd(i, 4) * TURN };
  });
  const puffs = sparks((g, p) => disc(g, p.x, p.y, p.r, SNOW), { fall: 190, life: 1.6 });
  const wind = (t: number) => Math.sin(t * 0.21) * 16 + Math.sin(t * 0.07 + 2) * 24;

  /** The top edge of a part with round corners, at `x` from its left. */
  const edge = (l: Ledge, x: number) => {
    const d = x < l.r ? l.r - x : x > l.box.w - l.r ? x - (l.box.w - l.r) : 0;
    return l.box.y + (d ? l.r - Math.sqrt(Math.max(0, l.r * l.r - d * d)) : 0);
  };
  const lie = (x: number, was: number, y: number, r: number) => {
    for (const l of ledges) {
      const at = x - l.box.x;
      if (at < 3 || at > l.box.w - 3) continue;
      const i = between(Math.round(at / STEP), 0, l.deep.length - 1);
      const top = edge(l, at) - l.deep[i];
      if (was > top || y < top) continue;
      // Steep at the round corners: there it slides off.
      const steep = at < l.r || at > l.box.w - l.r ? 1 - Math.min(1, Math.abs(at < l.r ? l.r - at : at - (l.box.w - l.r)) / l.r) ** 2 : 1;
      const most = (l.box.w > 120 ? 13 : 7) * steep;
      for (const [k, share] of [[0, 1], [-1, 0.6], [1, 0.6], [-2, 0.25], [2, 0.25]]) {
        const n = i + k;
        if (n >= 0 && n < l.deep.length) l.deep[n] = Math.min(most, l.deep[n] + r * 0.42 * share);
      }
      return true;
    }
    return false;
  };
  const lying = (g: CanvasRenderingContext2D) => {
    g.fillStyle = SNOW;
    for (const l of ledges) {
      g.beginPath();
      for (let i = 0; i < l.deep.length; i++) {
        const x = Math.min(i * STEP, l.box.w);
        const d = (l.deep[Math.max(0, i - 1)] + l.deep[i] * 2 + l.deep[Math.min(l.deep.length - 1, i + 1)]) / 4;
        g.lineTo(l.box.x + x, edge(l, x) - d + 1);
      }
      for (let i = l.deep.length - 1; i >= 0; i--) g.lineTo(l.box.x + Math.min(i * STEP, l.box.w), edge(l, Math.min(i * STEP, l.box.w)) + 3);
      g.fill();
    }
  };
  /** Somebody types, or it is moved: what lies there falls. */
  const shake = (from = ledges) => {
    for (const l of from)
      l.deep.forEach((d, i) => {
        if (d < 1.2) return;
        const x = i * STEP;
        if (i % 2 === 0) puffs.add({ x: l.box.x + x, y: edge(l, x) - d, vx: (rnd(i, d) - 0.5) * 70, vy: -30 - rnd(i, 7) * 60, r: 1.4 + rnd(i, 8) * 2.2, color: SNOW });
        l.deep[i] = d * 0.12;
      });
  };
  /**
   * Inside the site: the circles of the map that have their name under them, or the sheet of the page. They move, so this
   * is asked often: the snow of the one that moved falls, and it begins again.
   */
  let looked = 0;
  const lay = () => {
    const parts = full ? stage.find('.nd-node[data-role="leaf"]:not([data-up="true"], [data-kid]) > .nd-circle .nd-disc') : stage.find(".nb-sheet");
    const was = ledges;
    ledges = parts.filter((b) => b.w > 40 && b.y > 8 && b.y < h).map((box) => {
      const old = was.find((l) => Math.abs(l.box.x - box.x) < 2.5 && Math.abs(l.box.y - box.y) < 2.5 && Math.abs(l.box.w - box.w) < STEP);
      return old ?? { box, r: full ? box.w / 2 : 30, deep: new Float32Array(Math.ceil(box.w / STEP) + 1) };
    });
    shake(was.filter((l) => !ledges.includes(l)));
  };
  /** Near the eye a flake is soft; far away it is a point. */
  const flake = (g: CanvasRenderingContext2D, f: Flake) => (f.z > 0.6 ? halo(g, f.x, f.y, f.r * 1.9, SNOW) : disc(g, f.x, f.y, f.r * 0.8, SNOW));

  const stars = Array.from({ length: small ? 26 : 60 }, (_, i) => ({ x: rnd(i, 21) * w, y: rnd(i, 22) ** 1.5 * h * 0.55, r: 0.7 + rnd(i, 23) * 1.1, phase: rnd(i, 24) * TURN }));
  let lights: Point[] = [];

  return {
    back(g) {
      const sky = g.createLinearGradient(0, 0, 0, h * (full ? 0.86 : 1));
      for (const [at, color] of [[0, "#04121c"], [0.4, "#0b2c39"], [0.75, "#1b4c5a"], [1, "#2f6572"]] as const) sky.addColorStop(at, color);
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      moonAt(g, moon.x, moon.y, moon.r, side, { face: "#eef4f2", sea: [132, 156, 166], edge: "rgb(40 84 104 / 0.5)", glow: "#7fb9cc" });
      const haze = mist([170, 208, 220], 17, 0.62);
      const firs = (level: 0 | 1 | 2, n: number, size: number) => {
        for (let i = 0; i < n; i++) {
          const x = ((i + rnd(i, level + 30) * 0.9) / n) * w;
          // Low where the names stand.
          const low = door && middle && !small && x > middle.x - 40 && x < middle.x + middle.w + 40;
          const tall = size * (0.65 + rnd(i, level + 40) * 0.7) * unit * (low ? 0.5 : 1);
          if (low && level === 2 && middle && ridge(level, x) + 7 - tall < middle.y + middle.h) continue;
          fir(g, x, ridge(level, x) + 7, tall, tall * (0.2 + rnd(i, level + 50) * 0.07), i + level * 40, FIRS[level][0], FIRS[level][1], side, [0.14, 0.34, 0.8][level]);
        }
      };
      const veil = (level: 0 | 1, power: number) => {
        g.globalAlpha = power;
        drift(g, haze, level * 700, ridge(level, w / 2) - 60 * unit, 1700 * unit, 190 * unit, w);
        g.globalAlpha = 1;
      };
      const n = Math.ceil(w / 100);
      firs(0, Math.round(n * 2.4), 62);
      hill(g, 0, full && !small ? HILLS[0] : HILL_DARK);
      veil(0, 0.3);
      firs(1, Math.round(n * 1.5), 104);
      hill(g, 1, full && !small ? HILLS[1] : HILL_DARK);
      veil(1, 0.24);
      houses = village();
      houses.forEach((o) => house(g, o));
      if (full && !small) firs(2, Math.round(n * 0.9), 168);
      // The nearest hill is white on the sign-in page of a computer. On the map a name may stand on it, so it is in the
      // shade; behind pages of words it is dark.
      hill(g, 2, small || !full ? HILL_DARK : door ? HILLS[2] : HILL_SHADE);
      if (!small) bigTree(g);
    },
    measure() {
      if (!door) {
        lights = small ? [] : treeLights();
        lay();
        return;
      }
      const was = middle?.x;
      middle = stage.find('[data-dry="middle"]')[0] ?? null;
      dry = stage.find('[data-dry="line"], .door-demo h2, .door-name, .door-job');
      if (!small && (was !== middle?.x || !lights.length)) lights = treeLights();
      // Snow lies on the bar, on its button's row of a phone, and on the people's circles.
      const parts = [...stage.find(".door-bar"), ...stage.find('.door-demo [role="img"]')].filter((b) => b.y > 0 && b.y < h + 40);
      ledges = parts.map((box, i) => {
        const old = ledges[i];
        const n = Math.ceil(box.w / STEP) + 1;
        return { box, r: Math.min(box.h / 2, i ? box.w / 2 : small ? 33 : box.h / 2), deep: old?.deep.length === n ? old.deep : new Float32Array(n) };
      });
    },
    front(g, t, dt) {
      const come = ease(t, 0, 0.8);
      const hand = stage.hand();
      g.globalAlpha = come;
      for (const s of stars) if (Math.hypot(s.x - moon.x, s.y - moon.y) > moon.r + 8) disc(g, s.x, s.y, s.r * (0.65 + 0.35 * Math.sin(t * 1.7 + s.phase)), "#dcecf5");
      if (full) sleigh(g, t);
      // At home: the windows, and smoke from the chimneys.
      for (const o of houses) {
        // Someone is home where the hand is: both windows, and brighter.
        const warm = touch(hand, o.x, o.y - o.s * 0.4, o.s * 0.95);
        for (const [k, dx] of [-0.24, 0.24].entries()) {
          const off = warm < 0.2 && Math.sin(t * 0.23 + o.phase + k * 2.4) < -0.8;
          const x = o.x + dx * o.s, y = o.y - o.s * 0.28;
          if (!off) {
            g.globalCompositeOperation = "lighter";
            halo(g, x, y, o.s * (0.5 + warm * 0.4), "#ffab45", 0.6 + warm * 0.4);
            g.globalCompositeOperation = "source-over";
          }
          g.fillStyle = off ? "#33291f" : "#ffd98a";
          g.fillRect(x - o.s * 0.07, y - o.s * 0.08, o.s * 0.14, o.s * 0.16);
          g.fillStyle = "#3a2c26";
          g.fillRect(x - o.s * 0.008, y - o.s * 0.08, o.s * 0.016, o.s * 0.16);
          g.fillRect(x - o.s * 0.07, y - o.s * 0.008, o.s * 0.14, o.s * 0.016);
        }
        for (let i = 0; i < 4; i++) {
          const u = (t * 0.16 + i / 4 + o.phase) % 1;
          g.globalAlpha = come * (1 - u) * 0.4;
          halo(g, o.x + o.s * 0.24 + Math.sin(u * 5 + o.phase) * 5 + wind(t) * u * 0.5, o.y - o.s * (1.04 + u * 0.8), o.s * (0.12 + u * 0.24), "#b9d3dc");
        }
        g.globalAlpha = come;
      }
      if (!small) {
        const o = tree();
        lights.forEach((p, i) => {
          const felt = touch(hand, p.x, p.y, 70 * unit);
          const near = Math.max(felt, Math.sin(t * 2.2 + i * 1.9));
          const color = LIGHTS[i % LIGHTS.length];
          if (near > -0.45) {
            g.globalCompositeOperation = "lighter";
            halo(g, p.x, p.y, (full ? 25 : 16) * unit * (0.8 + near * 0.2 + felt * 0.5), color, 0.62 + felt * 0.3);
            g.globalCompositeOperation = "source-over";
          }
          g.globalAlpha = come * (near > -0.45 ? 1 : 0.4);
          disc(g, p.x, p.y, (full ? 3.1 : 2.3) * unit, near > -0.45 ? "#fff2dc" : color);
          g.globalAlpha = come;
        });
        // The star on top.
        const y = o.y - o.tall * 1.0, s = (full ? 19 : 11) * unit * (1 + Math.sin(t * 2.4) * 0.05);
        g.globalCompositeOperation = "lighter";
        halo(g, o.x, y, s * 4.4, GOLD, 0.75);
        g.globalCompositeOperation = "source-over";
        shape(g, Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * TURN - Math.PI / 2 + Math.sin(t * 0.7) * 0.09, r = i % 2 ? s * 0.44 : s;
          return [o.x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
        }), GOLD);
      }

      // The string of lights hangs, and swings with the wind.
      const push = wind(t) * 0.0032;
      swingV += ((push - swing) * 30 - swingV * 2.2) * dt;
      swing += swingV * dt;
      if (door || (full && !small)) {
        const { wire, bulbs } = string();
        g.strokeStyle = WIRE;
        g.lineWidth = 2;
        g.beginPath();
        wire.forEach((p) => (p.first ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
        g.stroke();
        bulbs.forEach((p, i) => bulb(g, p.x, p.y, i, t, small ? 4.6 : 6.4 * unit, -swing, touch(hand, p.x, p.y + 10 * unit, 46 * unit)));
      }

      if (full && !door && t - looked > 0.09) {
        looked = t;
        lay();
      }
      lying(g);
      const blow = wind(t);
      for (const f of flakes) {
        const was = f.y;
        f.vx += (blow * (0.35 + f.z) - f.vx) * Math.min(1, dt * 1.6);
        f.x += (f.vx + Math.sin(t * 0.9 + f.phase) * (6 + f.z * 12)) * dt;
        f.y += (24 + f.z * 62) * dt;
        const landed = f.z > 0.25 && dt > 0 && lie(f.x, was, f.y, f.r);
        if (landed || f.y > h + 8) {
          f.y = -8 - rnd(f.x, t) * 30;
          f.x = rnd(f.phase, t) * w;
        }
        if (f.x < -10) f.x += w + 20;
        else if (f.x > w + 10) f.x -= w + 20;
        // Thin where there are words.
        const over = dry.some((b) => f.x > b.x - 4 && f.x < b.x + b.w + 4 && f.y > b.y - 4 && f.y < b.y + b.h + 4);
        g.globalAlpha = come * (over ? 0.16 : full ? 0.5 + f.z * 0.5 : 0.3 + f.z * 0.35);
        flake(g, f);
      }
      g.globalAlpha = come;
      puffs.front(g, dt, h, come);
      g.globalAlpha = 1;
    },
    stir(at, vx, vy) {
      // Only the flakes that the hand goes through go with it.
      const push = between(Math.hypot(vx, vy) / 900, 0, 1);
      for (const f of flakes) {
        const d = Math.hypot(f.x - at.x, f.y - at.y);
        if (d > REACH) continue;
        const near = (1 - d / REACH) * push;
        f.vx += between(vx, -900, 900) * near * 0.32;
        f.y += between(vy, -900, 900) * near * 0.012;
      }
    },
    press(at) {
      if (!at) return shake();
      const on = ledges.filter(({ box }) => at.x > box.x && at.x < box.x + box.w && at.y > box.y - 14 && at.y < box.y + box.h);
      shake(door && on.length ? ledges : on);
      // A press on the open air, or on a circle of the map: a handful of snow.
      if (!on.length || full && !door) puffs.burst(at, 22, 150, () => SNOW);
    },
    less() {
      flakes.length = Math.ceil(flakes.length / 2);
    },
  };
}
