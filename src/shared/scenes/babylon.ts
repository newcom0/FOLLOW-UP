// Babylon: the wall of the Ishtar Gate as it stands in a museum, lit from below. The bricks are glazed blue, and the lions,
// the rosettes and the frame of the arch stand out of them: the graphics card works out how the light falls on each
// (SHADER), and the mouse carries a small lamp for the bricks under it. Through the arch are the stars its astronomers
// wrote down.
import { grain, soften, type Pane } from "./pane";
import { between, disc, ease, rnd, TURN, type Box, type Painter, type Stage } from "./stage";

const CREAM = "#eadfbe", OCHRE = "#c4872a", TEAL = "#2b8579", GOLD = "#d9a94f";

/** uColor: the glaze of what stands out (its alpha: how much of it). uForm: how high it stands, and where the arch is open. */
const SHADER = `
uniform sampler2D uColor, uForm, uGrain;
uniform vec3 uLamps[4];
uniform float uTall, uRoam, uHand, uDim, uCome;
void main() {
  vec2 p = at;
  vec2 uv = p / uSize;
  vec3 g1 = texture(uGrain, p / 190.0).rgb;
  vec3 g2 = texture(uGrain, p / 611.0 + 0.37).rgb;

  // The bricks: each a little crooked, with worn edges and its own firing.
  float tall = uTall, wide = uTall * 3.05;
  vec2 q = p + (g1.gg - 0.5) * 1.6;
  float row = floor(q.y / tall);
  q.x += mod(row, 2.0) * wide * 0.5;
  vec2 cell = vec2(floor(q.x / wide), row);
  vec2 f = vec2(fract(q.x / wide) * wide, fract(q.y / tall) * tall);
  vec2 far = min(f, vec2(wide, tall) - f);
  float edge = min(far.x, far.y) + (g1.r - 0.5) * 2.6;
  float brick = smoothstep(0.7, 2.3, edge);
  vec2 lean = vec2(hash(cell + 3.1), hash(cell + 9.7)) - 0.5;
  vec2 bevel = vec2(f.x < wide * 0.5 ? -1.0 : 1.0, f.y < tall * 0.5 ? -1.0 : 1.0) * smoothstep(5.0, 1.0, far);

  // What stands out of the wall, from the field of heights.
  vec2 e = 1.5 / uSize;
  vec2 form = texture(uForm, uv).rg;
  vec2 slope = vec2(texture(uForm, uv + vec2(e.x, 0.0)).r - texture(uForm, uv - vec2(e.x, 0.0)).r, texture(uForm, uv + vec2(0.0, e.y)).r - texture(uForm, uv - vec2(0.0, e.y)).r);
  vec4 glaze = texture(uColor, uv);
  glaze.rgb = pow(glaze.rgb, vec3(2.2));
  glaze.a = smoothstep(0.25, 0.8, glaze.a) * min(1.0, glaze.a * 4.0);

  vec2 waves = (texture(uGrain, (p + vec2(3.0, 0.0)) / 190.0).gb - g1.gb) * vec2(1.6, 0.0) + (texture(uGrain, (p + vec2(0.0, 3.0)) / 190.0).gb - g1.gb) * vec2(0.0, 1.6);
  vec3 n = normalize(vec3(bevel * 0.55 * (1.0 - form.r * 0.5) + lean * 0.15 - slope * 8.5 + waves * 1.3 + (g1.rg - 0.5) * 0.09, 1.0));

  float fire = hash(cell);
  vec3 blue = mix(vec3(0.012, 0.042, 0.17), vec3(0.022, 0.105, 0.36), fire);
  blue = mix(blue, vec3(0.018, 0.15, 0.27), step(0.91, hash(cell + 21.0)) * 0.6);
  blue *= 0.72 + 0.56 * g2.g;
  vec3 base = mix(blue, glaze.rgb * (0.7 + 0.5 * g2.g), glaze.a);
  // Where the glaze is worn off, the clay shows and does not shine.
  float worn = smoothstep(0.66, 0.77, g1.r * 0.5 + g2.r * 0.5 + (1.0 - smoothstep(0.0, 5.0, edge)) * 0.16);
  base = mix(base, vec3(0.19, 0.115, 0.068) * (0.6 + g1.g), worn * 0.8);
  base = mix(vec3(0.010, 0.014, 0.026), base, brick);
  float shine = brick * (1.0 - worn * 0.85);

  vec3 light = base * vec3(0.24, 0.30, 0.46) * (0.55 + 0.45 * n.z) * uDim;
  for (int i = 0; i < 4; i++) {
    // The last one is the lamp in the hand: it reaches only the bricks round it.
    if (i == 3 && uHand < 0.01) break;
    vec3 lamp = uLamps[i];
    float power = i == 3 ? uHand * smoothstep(uTall * 5.5, uTall, length(lamp.xy - p)) : i == 2 ? uRoam : (0.94 + 0.06 * sin(uTime * (1.3 + float(i)) + float(i) * 2.0));
    vec3 to = vec3(lamp.xy - p, lamp.z);
    float d = length(to);
    to /= d;
    float reach = i == 3 ? 120.0 : i == 2 ? 230.0 : uSize.y * 0.5;
    float fall = power / (1.0 + (d * d) / (reach * reach) * 2.6);
    vec3 warm = i > 1 ? vec3(1.0, 0.90, 0.74) * 2.1 : vec3(1.0, 0.76, 0.46) * 4.6;
    float into = max(dot(n, to), 0.0);
    vec3 half_ = normalize(to + vec3(0.0, 0.0, 1.0));
    float gleam = pow(max(dot(n, half_), 0.0), 46.0) * 0.55 * shine;
    light += (base * into + gleam * 0.16) * warm * fall * uDim;
  }
  // A thin shadow where the relief meets the wall.
  light *= 1.0 - 0.45 * smoothstep(0.02, 0.2, form.r) * (1.0 - smoothstep(0.2, 0.55, form.r));

  // Through the arch: the night.
  vec3 night = mix(vec3(0.0012, 0.0028, 0.011), vec3(0.004, 0.0125, 0.042), smoothstep(0.1, 1.0, uv.y)) * (0.75 + 0.5 * g2.b);
  light = mix(light, night, form.g);
  light *= mix(1.0, 0.34, smoothstep(0.95, 0.05, uv.y)) * mix(1.0, 0.6, smoothstep(0.3, 0.62, abs(uv.x - 0.5)));
  light = light / (1.0 + light * 0.55);
  color = vec4(pow(light, vec3(1.0 / 2.2)) * uCome + (hash(p + fract(uTime)) - 0.5) / 160.0, 1.0);
}`;

type Ink = (part: "body" | "mane" | "line" | "low") => string;

/** The striding lion of the processional way, facing right: its feet at (0, 0), 150 units long. */
function lion(g: CanvasRenderingContext2D, ink: Ink) {
  g.lineCap = g.lineJoin = "round";
  const limb = (points: [number, number, number][], color: string) => {
    g.strokeStyle = color;
    points.slice(1).forEach(([x, y, r], i) => {
      const [px, py, pr] = points[i];
      const n = 7;
      for (let k = 0; k < n; k++) {
        g.lineWidth = pr + ((r - pr) * (k + 0.5)) / n;
        g.beginPath();
        g.moveTo(px + ((x - px) * k) / n, py + ((y - py) * k) / n);
        g.lineTo(px + ((x - px) * (k + 1)) / n, py + ((y - py) * (k + 1)) / n);
        g.stroke();
      }
    });
  };
  const paw = (x: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x + 4, -3.6, 9.5, 4, 0, 0, TURN);
    g.fill();
  };
  // The far legs, lower in the wall.
  limb([[-34, -38, 21], [-22, -23, 11], [-27, -10, 8], [-24, -5, 7]], ink("low"));
  paw(-23, ink("low"));
  limb([[34, -40, 17], [24, -22, 10], [18, -6, 7]], ink("low"));
  paw(19, ink("low"));
  // The tail.
  limb([[-56, -56, 7], [-70, -54, 6], [-78, -42, 5], [-80, -27, 5], [-86, -17, 5]], ink("body"));
  g.fillStyle = ink("mane");
  g.beginPath();
  g.ellipse(-90, -12, 9, 5.2, -0.7, 0, TURN);
  g.fill();
  // The body: a deep chest and a lean waist.
  g.fillStyle = ink("body");
  g.beginPath();
  g.moveTo(-60, -52);
  g.bezierCurveTo(-54, -67, -34, -65, -14, -61);
  g.bezierCurveTo(6, -58, 24, -66, 42, -68);
  g.bezierCurveTo(60, -58, 58, -36, 44, -26);
  g.bezierCurveTo(26, -20, 6, -28, -14, -33);
  g.bezierCurveTo(-28, -36, -40, -26, -52, -30);
  g.bezierCurveTo(-62, -34, -64, -44, -60, -52);
  g.fill();
  // The near legs.
  limb([[-48, -44, 27], [-46, -27, 14], [-58, -15, 9], [-54, -5, 8]], ink("body"));
  paw(-52, ink("body"));
  limb([[42, -42, 22], [48, -23, 12], [55, -6, 8]], ink("body"));
  paw(56, ink("body"));
  // The mane, lock by lock.
  g.fillStyle = ink("mane");
  g.beginPath();
  g.moveTo(26, -70);
  g.bezierCurveTo(32, -92, 58, -98, 68, -86);
  g.bezierCurveTo(74, -74, 70, -58, 62, -44);
  g.bezierCurveTo(54, -30, 42, -24, 36, -30);
  g.bezierCurveTo(26, -42, 22, -56, 26, -70);
  g.fill();
  g.strokeStyle = ink("line");
  g.lineWidth = 1.7;
  g.beginPath();
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 4; k++) {
      const x = 30 + k * 8.5 + i * 0.9, y = -80 + i * 9 + k * 1.4;
      if (y > -34 + k * 2 || (i === 0 && k === 0)) continue;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 1, y + 7, x + 7, y + 7.5);
    }
  // The shoulder, the ribs and the thigh.
  g.moveTo(26, -50);
  g.bezierCurveTo(20, -42, 24, -32, 34, -28);
  for (let i = 0; i < 4; i++) {
    g.moveTo(14 - i * 8, -52 + i * 0.6);
    g.quadraticCurveTo(9 - i * 8, -44, 12 - i * 8, -36 - i * 0.4);
  }
  g.moveTo(-36, -56);
  g.bezierCurveTo(-26, -48, -30, -36, -40, -30);
  g.stroke();
  // The head, roaring.
  g.fillStyle = ink("body");
  g.beginPath();
  g.moveTo(58, -90);
  g.bezierCurveTo(68, -97, 80, -93, 90, -86);
  g.bezierCurveTo(95, -83, 95, -78, 92, -76);
  g.lineTo(78, -74);
  g.lineTo(87, -65);
  g.bezierCurveTo(84, -59, 72, -58, 64, -64);
  g.bezierCurveTo(56, -72, 54, -82, 58, -90);
  g.fill();
  g.beginPath();
  g.ellipse(58, -93, 6.4, 5, -0.5, 0, TURN);
  g.fill();
  g.beginPath();
  g.moveTo(79, -86);
  g.quadraticCurveTo(75, -89, 71, -86);
  g.moveTo(88, -84);
  g.quadraticCurveTo(82, -80, 76, -80);
  g.moveTo(70, -76);
  g.quadraticCurveTo(66, -72, 68, -66);
  g.stroke();
  disc(g, 75, -85, 1.6, ink("line"));
}

/** Its signs: the stars as Babylon drew them, each a chain of points in a square of one. */
const SKY = [
  { x: 0.13, y: 0.3, s: 0.2, way: [[0, 0.5], [0.3, 0.35], [0.55, 0.42], [0.8, 0.1], [1, 0.2], [0.8, 0.1], [0.62, 0.7], [0.34, 0.86], [0.3, 0.35]] },
  { x: 0.7, y: 0.22, s: 0.19, way: [[0, 0.2], [0.26, 0.05], [0.5, 0.3], [0.44, 0.62], [0.7, 0.9], [1, 0.8], [0.7, 0.9], [0.5, 0.3], [0.9, 0.1]] },
  { x: 0.42, y: 0.08, s: 0.15, way: [[0, 0.7], [0.24, 0.4], [0.5, 0.55], [0.74, 0.2], [1, 0.3]] },
];

export function babylon(stage: Stage): Painter {
  const { w, h, small } = stage;
  const door = stage.place === "door";
  const unit = between(h / 945, 0.62, 1.25);
  const tall = Math.round((small ? 22 : 31) * unit);
  let middle: Box = { x: w * 0.27, y: h * 0.26, w: w * 0.46, h: h * 0.5 };
  let pane: Pane | null = null;
  const hand = { x: w * 0.5, y: h * 0.3, on: 0 };
  const sparks = Array.from({ length: small ? 14 : 34 }, (_, i) => i);
  let few = false;

  const arch = () => {
    const half = small ? w / 2 - 9 : Math.min(middle.w / 2 + 42 * unit, w / 2 - 40);
    const top = small ? 80 : Math.max(24, middle.y - 112 * unit);
    const rise = small ? 116 : Math.min(half * 0.94, h * 0.5);
    const foot = small ? h + 40 : h - between(h - middle.y - middle.h - 6, 40 * unit, 118 * unit);
    return { x: w / 2, half, top, rise, foot, wide: (small ? 15 : 40) * unit };
  };
  type Arch = ReturnType<typeof arch>;
  const opening = (g: CanvasRenderingContext2D, o: Arch, grow = 0) => {
    g.beginPath();
    g.moveTo(o.x - o.half - grow, o.foot);
    g.lineTo(o.x - o.half - grow, o.top + o.rise);
    g.ellipse(o.x, o.top + o.rise, o.half + grow, o.rise + grow, 0, Math.PI, TURN);
    g.lineTo(o.x + o.half + grow, o.foot);
  };
  const along = (o: Arch, grow: number, gap: number) => {
    const all: { x: number; y: number; turn: number }[] = [];
    const n = Math.round((Math.PI * (o.half + o.rise + grow * 2)) / 2 / gap);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      all.push({ x: o.x - Math.cos(a) * (o.half + grow), y: o.top + o.rise - Math.sin(a) * (o.rise + grow), turn: a });
    }
    for (let y = o.top + o.rise + gap; y < o.foot - gap * 0.4; y += gap) for (const side of [-1, 1]) all.push({ x: o.x + side * (o.half + grow), y, turn: 0 });
    return all;
  };
  const rosette = (g: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, eye: string, turn = 0) => {
    g.fillStyle = petal;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TURN + turn;
      const px = x + Math.cos(a) * r * 0.66, py = y + Math.sin(a) * r * 0.66;
      g.moveTo(px + Math.cos(a) * r * 0.34, py + Math.sin(a) * r * 0.34);
      g.ellipse(px, py, r * 0.34, r * 0.14, a, 0, TURN);
    }
    g.fill();
    disc(g, x, y, r * 0.3, eye);
  };

  /** Everything that stands out of the wall: drawn once in the colours of its glaze, and once in greys for its height. */
  const relief = (g: CanvasRenderingContext2D, height: boolean) => {
    const pick = (glaze: string, high: number) => (height ? `rgb(${high} ${high} ${high})` : glaze);
    const band = (y: number, high: number) => {
      g.fillStyle = pick("#0a1a3d", 70);
      g.fillRect(0, y, w, high);
      for (const at of [y, y + high - 5 * unit]) {
        g.fillStyle = pick(OCHRE, 190);
        g.fillRect(0, at, w, 5 * unit);
      }
      const r = high * 0.3, n = Math.round(w / (r * 3.1));
      for (let i = 0; i <= n; i++) rosette(g, (i / n) * w, y + high / 2, r, pick(CREAM, 200), pick(OCHRE, 255));
    };
    const animal = (x: number, y: number, s: number, way: number, other: boolean) => {
      g.save();
      g.translate(x, y);
      g.scale(s * way, s);
      const [body, mane] = other ? [OCHRE, TEAL] : [CREAM, OCHRE];
      lion(g, (part) => (part === "body" ? pick(body, 205) : part === "mane" ? pick(mane, 245) : part === "low" ? pick(body, 140) : pick("#6d5326", 120)));
      g.restore();
    };
    if (!door) {
      // Behind the pages the wall is quiet: one band at the top of the screen's foot, and lions in the wall's own blue.
      if (!small) for (let i = 0, gap = 330 * unit; i * gap < w + gap; i++) animal(i * gap + 60 * unit, h - 34 * unit, 1.32 * unit, stage.mirror ? -1 : 1, i % 2 === 1);
      return;
    }
    const o = arch();
    if (!small) {
      const side = o.x - o.half - o.wide;
      const s = Math.min(1.75 * unit, side / 232);
      if (side > 210 * unit)
        for (const way of [1, -1])
          for (const [i, y] of (h > 760 ? [0.43, 0.74] : [0.68]).entries()) animal(o.x - way * (o.half + o.wide + side * 0.5), h * y, s, way, i === 1);
      band(o.foot, 46 * unit);
    }
    // The frame of the arch: a round bar, rosettes, a round bar.
    g.lineWidth = o.wide;
    g.strokeStyle = pick("#0a1a3d", 60);
    opening(g, o, o.wide / 2);
    g.stroke();
    if (!small) for (const [i, p] of along(o, o.wide / 2, o.wide * 1.02).entries()) rosette(g, p.x, p.y, o.wide * 0.3, pick(CREAM, 205), pick(i % 2 ? OCHRE : TEAL, 255), p.turn);
    g.strokeStyle = pick(OCHRE, 235);
    g.lineWidth = (small ? 4 : 6.5) * unit;
    for (const grow of [g.lineWidth / 2, o.wide - g.lineWidth / 2]) {
      opening(g, o, grow);
      g.stroke();
    }
  };

  const carve = () => {
    if (!pane) return;
    const canvas = (scale: number) => {
      const c = Object.assign(document.createElement("canvas"), { width: Math.ceil(w * scale), height: Math.ceil(h * scale) });
      const g = c.getContext("2d", { willReadFrequently: scale < 1 });
      g?.scale(scale, scale);
      return { c, g };
    };
    const paint = canvas(1);
    if (!paint.g) return;

    relief(paint.g, false);
    if (!door) {
      // One layer of colour, however many shapes lie over each other.
      paint.g.globalAlpha = 1;
      paint.g.globalCompositeOperation = "source-in";
      paint.g.fillStyle = "rgb(150 178 224 / 0.34)";
      paint.g.fillRect(0, 0, w, h);
    }
    pane.picture("uColor", paint.c);
    // Heights at half the size, as real numbers: whole ones would show steps in the light.
    const half = canvas(0.5);
    if (!half.g) return;
    half.g.fillStyle = "#000";
    half.g.fillRect(0, 0, w, h);
    relief(half.g, true);
    const { width: fw, height: fh } = half.c;
    const raw = half.g.getImageData(0, 0, fw, fh).data;
    const sharp = new Float32Array(fw * fh), round = new Float32Array(fw * fh);
    for (let i = 0; i < sharp.length; i++) round[i] = sharp[i] = raw[i * 4] / 255;
    soften(sharp, fw, fh, 1, 2);
    soften(round, fw, fh, Math.max(3, Math.round(8 * unit)), 2);
    const field = new Float32Array(fw * fh * 2);
    if (door) {
      half.g.fillStyle = "#000";
      half.g.fillRect(0, 0, w, h);
      half.g.fillStyle = "#fff";
      opening(half.g, arch());
      half.g.fill();
    }
    const open = door ? half.g.getImageData(0, 0, fw, fh).data : null;
    for (let i = 0; i < sharp.length; i++) {
      field[i * 2] = door ? sharp[i] * 0.3 + round[i] * 0.7 : sharp[i] * 0.62 + round[i] * 0.2;
      field[i * 2 + 1] = open ? open[i * 4] / 255 : 0;
    }
    pane.picture("uForm", { w: fw, h: fh, parts: 2, data: field });
  };

  const stars = Array.from({ length: small ? 40 : 130 }, (_, i) => ({ x: rnd(i, 31), y: rnd(i, 32), r: 0.4 + rnd(i, 33) ** 3 * 1.3, phase: rnd(i, 34) * TURN }));

  return {
    back(g) {
      pane = stage.pane(SHADER);
      if (pane) {
        pane.picture("uGrain", grain(), true);
        carve();
        return;
      }
      // Without a graphics card: the same wall, flat and dark.
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#081a3e");
      sky.addColorStop(1, "#12315f");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgb(4 12 32 / 0.5)";
      for (let row = 0; row * tall < h; row++) {
        g.fillRect(0, row * tall, w, 1.5);
        for (let x = (row % 2) * tall * 1.5; x < w; x += tall * 3.05) g.fillRect(x, row * tall, 1.5, tall);
      }
      if (door) relief(g, false);
      if (!door) return;
      g.fillStyle = "#050d22";
      opening(g, arch());
      g.fill();
    },
    measure() {
      if (!door) return;
      const was = middle;
      middle = stage.find('[data-dry="middle"]')[0] ?? middle;
      if (!small && pane && (Math.abs(was.y - middle.y) > 1 || Math.abs(was.h - middle.h) > 1)) carve();
    },
    front(g, t, dt) {
      const come = ease(t, 0, 1.1);
      const at = stage.hand();
      if (at) Object.assign(hand, { x: at.x, y: at.y });
      hand.on += ((at ? 1 : 0) - hand.on) * Math.min(1, dt * 4);
      const o = arch();
      const out = door && !small ? o.half + o.wide + (o.x - o.half - o.wide) * 0.5 : w * 0.34;
      // A lamp goes along the wall by itself.
      const lamp = { x: w * (0.5 + 0.44 * Math.sin(t * 0.17)), y: h * (0.4 + 0.2 * Math.sin(t * 0.11)) };
      pane?.draw({
        uTime: t % 600,
        uTall: tall,
        uCome: come,
        uDim: door ? 1 : 0.5,
        uRoam: door ? 0.35 : 0.5,
        uHand: hand.on * 1.5,
        "uLamps[0]": [w / 2 - out, h + 50 * unit, 105 * unit, w / 2 + out, h + 50 * unit, 105 * unit, lamp.x, lamp.y, 78, hand.x, hand.y, 60],
      });
      if (!door) return;
      g.save();
      opening(g, o);
      g.clip();
      const high = o.foot - o.top;
      for (const s of stars) {
        g.globalAlpha = come * (0.35 + 0.35 * Math.sin(t * 0.9 + s.phase));
        disc(g, o.x + (s.x - 0.5) * 2 * o.half, o.top + s.y * high, s.r, CREAM);
      }
      if (!small) {
        // The signs come one after the other: a line is drawn from star to star, stays, and goes.
        const size = o.half * 2;
        SKY.forEach((sign, i) => {
          const u = ((t * 0.07 + i / SKY.length) % 1) * 1.25;
          const part = ease(u, 0.02, 0.42), seen = part * (1 - ease(u, 0.8, 1.02));
          if (seen <= 0.01) return;
          const points = sign.way.map(([x, y]) => ({ x: o.x - o.half + (sign.x + x * sign.s) * size, y: o.top + (sign.y + y * sign.s * 0.8) * high * 0.9 }));
          const upTo = part * (points.length - 1);
          g.strokeStyle = GOLD;
          g.lineWidth = 0.9;
          g.globalAlpha = come * seen * 0.34;
          g.beginPath();
          points.forEach((p, k) => {
            if (k === 0) return g.moveTo(p.x, p.y);
            const share = between(upTo - k + 1, 0, 1);
            if (share > 0) g.lineTo(points[k - 1].x + (p.x - points[k - 1].x) * share, points[k - 1].y + (p.y - points[k - 1].y) * share);
          });
          g.stroke();
          g.globalAlpha = come * seen * 0.8;
          points.forEach((p, k) => k <= upTo + 0.5 && disc(g, p.x, p.y, 1.7, CREAM));
        });
      }
      g.restore();
      // Dust in the light of the lamps.
      if (few) return;
      for (const i of sparks) {
        const u = (t * (0.03 + rnd(i, 5) * 0.03) + rnd(i, 6)) % 1;
        const side = i % 2 ? 1 : -1;
        const x = w / 2 + side * (out + (rnd(i, 7) - 0.5) * 380 * unit) + Math.sin(t * 0.5 + i) * 14;
        g.globalAlpha = come * Math.sin(u * Math.PI) * 0.5;
        disc(g, x, h - u * h * 0.75, 0.6 + rnd(i, 8) * 0.9, "#ffd9a0");
      }
      g.globalAlpha = 1;
    },
    less() {
      few = true;
    },
  };
}
