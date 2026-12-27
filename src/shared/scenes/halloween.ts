// Halloween: a hill under a huge moon. An old house with somebody still awake, bare trees, crooked stones, fog that
// crawls along the ground, pumpkins burning from inside, and bats: the one that is touched flees.
import { bareTree, drift, halo, mist, moonAt } from "./sky";
import { between, disc, ease, rnd, shape, touch, TURN, type Box, type Painter, type Stage } from "./stage";

const BLACK = "#08050d";
const MOON = "#f3dfb6";
const FIRE = "#ff9a2e";

interface Bat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  beat: number;
  /** One that a press let out: seconds until it is gone. */
  left?: number;
}

/** A bat from the front, wings at `flap` (-1 down, 1 up). */
function bat(g: CanvasRenderingContext2D, x: number, y: number, s: number, flap: number, lean: number) {
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  g.scale(s, s);
  g.beginPath();
  for (const side of [-1, 1]) {
    const up = -flap * 7;
    g.moveTo(0, -2);
    g.quadraticCurveTo(side * 5, -5 + up * 0.5, side * 9, -4 + up);
    g.quadraticCurveTo(side * 15, -3 + up * 1.1, side * 20, 3 + up * 0.7);
    g.quadraticCurveTo(side * 16, 1 + up * 0.55, side * 14, 5 + up * 0.4);
    g.quadraticCurveTo(side * 11, 1 + up * 0.35, side * 8, 5 + up * 0.2);
    g.quadraticCurveTo(side * 5, 2, side * 1.6, 5);
    g.lineTo(0, 2);
  }
  g.fill();
  g.beginPath();
  g.ellipse(0, 0.6, 2.1, 4, 0, 0, TURN);
  g.fill();
  g.beginPath();
  g.moveTo(-2, -2.4);
  g.lineTo(-1.9, -5.6);
  g.lineTo(-0.4, -3.7);
  g.lineTo(0.4, -3.7);
  g.lineTo(1.9, -5.6);
  g.lineTo(2, -2.4);
  g.fill();
  g.restore();
}

/** The body of a pumpkin: ribs, light from the moon's side, a stem. */
function pumpkin(g: CanvasRenderingContext2D, x: number, y: number, r: number, light: number) {
  for (const [u, wide] of [[-0.62, 0.5], [0.62, 0.5], [-0.34, 0.56], [0.34, 0.56], [0, 0.5]] as const) {
    const cx = x + u * r, rx = r * wide;
    const skin = g.createRadialGradient(cx + light * rx * 0.55, y - r * 0.98, r * 0.06, cx, y - r * 0.6, r * 0.95);
    skin.addColorStop(0, "#c9691f");
    skin.addColorStop(0.42, "#8f3f12");
    skin.addColorStop(1, "#2a0d0a");
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(cx, y - r * 0.62, rx, r * 0.66, 0, 0, TURN);
    g.fill();
  }
  g.strokeStyle = "#2b2a16";
  g.lineCap = "round";
  g.lineWidth = r * 0.16;
  g.beginPath();
  g.moveTo(x, y - r * 1.2);
  g.quadraticCurveTo(x + r * 0.04, y - r * 1.42, x + r * 0.2, y - r * 1.5);
  g.stroke();
}
/** Its face, cut out: `k` picks one. */
function face(g: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  const p = (points: [number, number][]) => {
    points.forEach(([u, v], i) => (i ? g.lineTo(x + u * r, y - r * 0.62 + v * r) : g.moveTo(x + u * r, y - r * 0.62 + v * r)));
    g.closePath();
  };
  g.beginPath();
  if (k % 2) {
    p([[-0.5, -0.1], [-0.16, -0.02], [-0.3, -0.3]]);
    p([[0.5, -0.1], [0.16, -0.02], [0.3, -0.3]]);
  } else {
    p([[-0.52, -0.26], [-0.14, -0.06], [-0.44, -0.02]]);
    p([[0.52, -0.26], [0.14, -0.06], [0.44, -0.02]]);
  }
  p([[0, 0], [0.07, 0.13], [-0.07, 0.13]]);
  p([[-0.6, 0.16], [-0.4, 0.24], [-0.33, 0.17], [-0.2, 0.28], [0.02, 0.29], [0.1, 0.2], [0.18, 0.28], [0.4, 0.24], [0.6, 0.15], [0.44, 0.4], [0.24, 0.48], [0.15, 0.39], [0.05, 0.5], [-0.22, 0.48], [-0.46, 0.38]]);
  g.fill();
}

export function halloween(stage: Stage): Painter {
  const { w, h, small, mirror } = stage;
  const door = stage.place === "door";
  /** The whole picture: on the sign-in page, and behind the circles of the map. */
  const full = stage.place !== "site";
  const unit = between(h / 945, 0.62, 1.25);
  /** The moon and the house: on the reading side; on a phone on the other one, beside the names. */
  const side = mirror === !small ? 1 : -1;
  let middle: Box | null = null;
  const moon = { x: w * (0.5 + side * (small ? 0.24 : 0.315)), y: small ? 122 : h * 0.3, r: small ? 34 : 150 * unit };
  /** The nearest ground, under the names. */
  const ground = () => (door && middle && !small ? between((middle.y + middle.h + 16 * unit) / h, 0.78, 0.94) : 0.9) * h;
  const land = (x: number, level: number) => ground() - [96, 46, 0][level] * unit * (full ? 1 : 0.7) - Math.sin(x * 0.0034 + level * 2.4) * 26 * unit * (level < 2 ? 1 : 0.3) - Math.sin(x * 0.011 + level) * 6 * unit;
  const hill = (g: CanvasRenderingContext2D, level: number, from: string, to: string) => {
    const top = ground() - 160 * unit;
    const color = g.createLinearGradient(0, top, 0, h);
    color.addColorStop(0, from);
    color.addColorStop(1, to);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, land(x, level));
    g.lineTo(w, h);
    g.fill();
  };
  const clouds = mist([24, 12, 34], 5, 0.52), wisps = mist([116, 82, 120], 9, 0.44), fog = mist([150, 132, 170], 13, 0.6);

  /* ── The house, against the moon ── */
  const s = (small ? 0.5 : 1) * unit;
  const house = { x: moon.x - side * 4 * unit, y: 0, windows: [[-50, -46, 11, 17], [-22, -46, 11, 17], [30, -52, 11, 18], [62, -46, 11, 17], [-37, -98, 11, 17], [36, -108, 12, 20], [4, -150, 9, 15], [-3, -44, 14, 0]] as const };
  const drawHouse = (g: CanvasRenderingContext2D) => {
    g.save();
    g.translate(house.x, house.y);
    g.scale(s, s);
    const at = (points: [number, number][]) => shape(g, points, BLACK);
    at([[-72, 10], [-72, -66], [84, -66], [84, 10]]);
    at([[-82, -64], [-44, -92], [-12, -64]]);
    at([[-58, -64], [-58, -114], [-14, -114], [-14, -64]]);
    at([[-66, -112], [-54, -148], [-36, -164], [-18, -148], [-6, -112]]);
    at([[-38, -160], [-36, -196], [-34, -160]]);
    at([[-10, -64], [-10, -160], [18, -160], [18, -64]]);
    at([[-17, -158], [4, -224], [25, -158]]);
    at([[2, -220], [4, -252], [6, -220]]);
    at([[20, -64], [20, -122], [58, -122], [58, -64]]);
    at([[12, -120], [26, -152], [52, -152], [66, -120]]);
    at([[50, -64], [90, -96], [94, -64]]);
    at([[66, -84], [66, -134], [77, -134], [77, -84]]);
    // The iron along the roofs.
    g.strokeStyle = BLACK;
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      g.moveTo(28 + i * 3, -152);
      g.lineTo(28 + i * 3, -160);
    }
    g.stroke();
    g.restore();
  };
  const stones = Array.from({ length: small ? 4 : 11 }, (_, i) => {
    const u = (i + 0.2 + rnd(i, 3) * 0.6) / (small ? 4 : 11);
    return { x: u * w, s: (0.8 + rnd(i, 5) * 0.7) * unit * (small ? 0.7 : 1), lean: (rnd(i, 6) - 0.5) * 0.3, kind: i % 3 };
  });
  const lamps = () => {
    const y = h - 14 * unit;
    if (small) return [{ x: mirror ? 104 : w - 104, y, r: 27 }, { x: mirror ? 150 : w - 150, y: y + 4, r: 16 }];
    const base = [{ u: 0.075, r: 74, d: 0 }, { u: 0.148, r: 46, d: 6 }, { u: 0.024, r: 40, d: 8 }, { u: 0.915, r: 58, d: 2 }, { u: 0.963, r: 38, d: 9 }];
    return (full ? base : base.slice(0, 3)).map((p) => ({ x: (mirror ? p.u : 1 - p.u) * w, y: y + p.d * unit, r: p.r * unit * (full ? 1 : 0.62) }));
  };

  /* ── The bats: they keep together, keep apart, and circle the moon ── */
  const bats: Bat[] = Array.from({ length: full ? (small ? 9 : 26) : small ? 5 : 13 }, (_, i) => ({ x: moon.x + (rnd(i, 1) - 0.5) * 700, y: moon.y + (rnd(i, 2) - 0.5) * 300, vx: (rnd(i, 3) - 0.5) * 200, vy: (rnd(i, 4) - 0.5) * 80, size: (0.6 + rnd(i, 5) ** 2 * 1.1) * unit * (small ? 0.8 : 1.15), beat: rnd(i, 6) * TURN }));
  /** Where a press frightened the bats, and how much of it is left. */
  const fear = { x: 0, y: 0, power: 0 };
  /** The hand on: the cloud, the house, the spider, each pumpkin. It comes and goes softly. */
  const on = { cloud: 0, house: 0 }, hot = [0, 0, 0, 0, 0];
  const spider = { x: w * (0.5 - side * (small ? 0.42 : door ? 0.215 : 0.36)), y: 0, away: 0 };

  return {
    back(g) {
      const sky = g.createLinearGradient(0, 0, 0, ground());
      for (const [at, c] of [[0, "#0d0716"], [0.45, "#1f0f2c"], [0.78, "#43182f"], [1, "#7c321f"]] as const) sky.addColorStop(at, c);
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < (small ? 40 : 110); i++) {
        g.globalAlpha = 0.15 + rnd(i, 13) * 0.5;
        disc(g, rnd(i, 11) * w, rnd(i, 12) ** 1.6 * h * 0.6, 0.5 + rnd(i, 14) * 0.8, "#efe3ff");
      }
      g.globalAlpha = 1;
      moonAt(g, moon.x, moon.y, moon.r, side, { face: MOON, sea: [150, 112, 78], edge: "rgb(120 52 30 / 0.55)", glow: "#e0934e" });

      hill(g, 0, "#2a1224", "#1a0b1a");
      // The house stands on a hill of its own, in front of the moon; on a narrow screen further out, beside the names.
      if (door && middle && !small) house.x = side < 0 ? Math.max(78 * s, Math.min(house.x, middle.x - 92 * s)) : Math.min(w - 78 * s, Math.max(house.x, middle.x + middle.w + 92 * s));
      house.y = (small ? h * 0.86 : Math.max(land(house.x, 1), moon.y + moon.r * 1.02)) - 6 * unit;
      const top = house.y, wide = 330 * s;
      g.fillStyle = "#150a18";
      g.beginPath();
      g.moveTo(house.x - wide, h);
      g.bezierCurveTo(house.x - wide * 0.5, h, house.x - wide * 0.42, top, house.x - 96 * s, top);
      g.lineTo(house.x + 96 * s, top + 2);
      g.bezierCurveTo(house.x + wide * 0.44, top, house.x + wide * 0.55, h, house.x + wide, h);
      g.fill();
      if (!small || full) {
        drawHouse(g);
        bareTree(g, house.x - 124 * s, top + 8 * s, 190 * s, 7, "#0c0611", 0.12);
      }
      hill(g, 1, "#170b19", "#0f0712");
      if (small) {
        hill(g, 2, "#0b0610", BLACK);
        if (full) for (const p of lamps()) pumpkin(g, p.x, p.y, p.r, -1);
        return;
      }
      bareTree(g, w * (0.5 - side * 0.44), ground() + 20 * unit, (full ? 560 : 330) * unit, 21, BLACK, side * 0.1);
      if (full) bareTree(g, w * (0.5 + side * 0.485), ground() + 26 * unit, 380 * unit, 33, BLACK, -side * 0.12);
      hill(g, 2, "#0c0711", BLACK);
      // Crooked stones and an iron fence.
      for (const o of stones) {
        // None behind the names.
        if (door && middle && o.x > middle.x + 20 && o.x < middle.x + middle.w - 20) continue;
        g.save();
        g.translate(o.x, land(o.x, 2) + 7 * unit);
        g.rotate(o.lean);
        g.scale(o.s, o.s);
        g.fillStyle = "#17101f";
        g.beginPath();
        if (o.kind === 2) {
          g.rect(-4, -46, 8, 48);
          g.rect(-15, -36, 30, 8);
        } else {
          g.moveTo(-14, 2);
          g.lineTo(-14, -24);
          g.bezierCurveTo(-14, -42, 14, -42, 14, -24);
          g.lineTo(14, 2);
        }
        g.fill();
        g.strokeStyle = "rgb(210 170 190 / 0.22)";
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }
      if (full) for (const p of lamps()) pumpkin(g, p.x, p.y, p.r, p.x < moon.x ? 1 : -1);
    },
    measure() {
      if (door) middle = stage.find('[data-dry="middle"]')[0] ?? null;
    },
    front(g, t, dt) {
      const come = ease(t, 0, 1);
      const hand = stage.hand();
      g.globalAlpha = come * 0.85;
      drift(g, wisps, t * 9, moon.y - 130 * unit, 1500 * unit, 250 * unit, w);
      g.globalAlpha = come * 0.7;
      drift(g, clouds, t * 15 + 400, moon.y - 30 * unit, 1900 * unit, 230 * unit, w);
      // Under the hand the cloud opens; the rest of it goes on its way.
      on.cloud += ((hand ? 1 : 0) - on.cloud) * Math.min(1, dt * 4);
      if (hand) {
        g.globalCompositeOperation = "destination-out";
        g.globalAlpha = on.cloud * 0.9;
        halo(g, hand.x, hand.y, 92 * unit, "#000000");
        g.globalCompositeOperation = "source-over";
      }
      g.globalAlpha = come;

      // Somebody walks from window to window with a candle. With the hand on the house every lamp is lit.
      on.house += (touch(hand, house.x, house.y - 90 * s, 125 * s) - on.house) * Math.min(1, dt * 5);
      g.save();
      g.translate(house.x, house.y);
      g.scale(s, s);
      house.windows.forEach(([x, y, wide, high], i) => {
        if (!high) return;
        const lit = Math.max(on.house, 0.24 + 0.76 * ease(Math.sin(t * 0.21 + i * 2.39), 0.25, 0.6));
        const shake = 0.88 + 0.12 * Math.sin(t * 8.3 + i) * Math.sin(t * 5.1 + i * 2);
        g.globalAlpha = come * lit * shake;
        g.fillStyle = "#ffb44d";
        g.beginPath();
        g.moveTo(x - wide / 2, y + high / 2);
        g.lineTo(x - wide / 2, y - high * 0.2);
        g.quadraticCurveTo(x, y - high * 0.85, x + wide / 2, y - high * 0.2);
        g.lineTo(x + wide / 2, y + high / 2);
        g.fill();
        g.fillStyle = BLACK;
        g.globalAlpha = come;
        g.fillRect(x - 0.7, y - high * 0.6, 1.4, high * 1.2);
        g.fillRect(x - wide / 2, y - 0.7, wide, 1.4);
      });
      g.restore();
      g.globalAlpha = come;

      fear.power *= Math.exp(-dt * 2.2);
      const home = { x: moon.x + Math.sin(t * 0.13) * w * (small ? 0.3 : 0.1), y: moon.y + Math.sin(t * 0.19) * 60 * unit };
      for (const b of bats) {
        let ax = (home.x - b.x) * 0.35, ay = (home.y - b.y) * 0.5;
        for (const o of bats) {
          const dx = b.x - o.x, dy = b.y - o.y;
          const d = dx * dx + dy * dy;
          if (o === b || d > 9000) continue;
          const push = 24000 / (d + 60);
          ax += dx * push * 0.02;
          ay += dy * push * 0.02;
          ax += (o.vx - b.vx) * 0.1;
          ay += (o.vy - b.vy) * 0.1;
        }
        // Only the bat that is touched flees, or those close to a press.
        for (const [at, power, reach] of [[hand, 1.5, 34 + b.size], [fear, fear.power, 150]] as const) {
          if (!at || power < 0.02) continue;
          const fx = b.x - at.x, fy = b.y - at.y, near = Math.hypot(fx, fy);
          if (near >= reach) continue;
          ax += (fx / (near + 1)) * 2600 * power * (1 - near / reach);
          ay += (fy / (near + 1)) * 2600 * power * (1 - near / reach);
        }
        b.vx += ax * dt;
        b.vy += ay * dt;
        const v = Math.hypot(b.vx, b.vy) || 1;
        const pace = between(v, 70, 420);
        b.vx = (b.vx / v) * pace;
        b.vy = (b.vy / v) * pace;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.beat += dt * (9 + pace * 0.03);
        if (b.left !== undefined) b.left -= dt;
        const over = middle && b.x > middle.x + 60 && b.x < middle.x + middle.w - 60 && b.y > middle.y && b.y < middle.y + middle.h;
        g.globalAlpha = come * (over ? 0.28 : 1);
        g.fillStyle = BLACK;
        bat(g, b.x, b.y, b.size * between(b.left ?? 1, 0, 1), Math.sin(b.beat), between(b.vx / 900, -0.4, 0.4));
      }
      g.globalAlpha = come;
      for (let i = bats.length - 1; i >= 0; i--) if ((bats[i].left ?? 1) <= 0) bats.splice(i, 1);

      if (full) {
        // The candles inside the pumpkins, and their light on the ground. The one under the hand flares up.
        lamps().forEach((p, i) => {
          hot[i] += (touch(hand, p.x, p.y - p.r * 0.5, p.r * 1.25) - hot[i]) * Math.min(1, dt * 7);
          const glow = 0.8 + hot[i] * 0.9 + 0.12 * Math.sin(t * 7.1 + i * 2) + 0.08 * Math.sin(t * 17.3 + i * 5);
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = come * 0.34 * glow;
          halo(g, p.x, p.y - p.r * 0.6, p.r * (2.7 + hot[i] * 0.6), FIRE);
          g.globalCompositeOperation = "source-over";
          g.globalAlpha = come;
          const inside = g.createRadialGradient(p.x, p.y - p.r * 0.42, p.r * 0.05, p.x, p.y - p.r * 0.5, p.r * 0.72);
          inside.addColorStop(0, "#fff0b8");
          inside.addColorStop(0.45, "#ffb63c");
          inside.addColorStop(1, "#e2560f");
          g.fillStyle = inside;
          g.globalAlpha = come * Math.min(1, 0.72 + 0.28 * glow);
          face(g, p.x, p.y, p.r, i);
          g.globalAlpha = come;
        });
        // A spider comes down on its thread, and goes up when it is touched.
        if (!small) {
          const low = h * (0.2 + 0.07 * Math.sin(t * 0.35));
          const felt = !!hand && Math.abs(hand.x - spider.x) < 30 && Math.abs(hand.y - spider.y) < 40;
          spider.away += ((felt ? 1 : 0) - spider.away) * Math.min(1, dt * (felt ? 6 : 0.4));
          spider.y = low * (1 - spider.away * 0.62);
          const x = spider.x + Math.sin(t * 0.8) * 5;
          g.strokeStyle = "rgb(225 210 235 / 0.4)";
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(spider.x, 0);
          g.lineTo(x, spider.y);
          g.stroke();
          g.strokeStyle = g.fillStyle = BLACK;
          g.lineWidth = 1.7;
          g.beginPath();
          for (const way of [-1, 1])
            for (let k = 0; k < 4; k++) {
              const a = -0.75 + k * 0.5, m = Math.sin(t * 3 + k) * 1.4;
              g.moveTo(x, spider.y + 4);
              g.quadraticCurveTo(x + way * 12, spider.y + 2 + a * 13 - 7, x + way * (16 - k), spider.y + 6 + a * 20 + m);
            }
          g.stroke();
          g.beginPath();
          g.ellipse(x, spider.y + 9, 6, 7.6, 0, 0, TURN);
          g.fill();
          disc(g, x, spider.y + 0.6, 3.7, BLACK);
        }
      }
      // The fog crawls in front of everything.
      const y = ground();
      g.globalAlpha = come * 0.3;
      drift(g, fog, -t * 13, y - 104 * unit, 1700 * unit, 190 * unit, w);
      g.globalAlpha = come * 0.24;
      drift(g, fog, t * 21 + 700, y - 44 * unit, 1250 * unit, 170 * unit, w);
      g.globalAlpha = 1;
    },
    press(at) {
      if (!at) return;
      Object.assign(fear, { ...at, power: 1.6 });
      // Three of them fly out from there, and are gone after a while.
      if (bats.length < 44) for (let i = 0; i < 3; i++) bats.push({ x: at.x, y: at.y, vx: (i - 1) * 260, vy: -260 - i * 40, size: (0.7 + rnd(i, at.x) * 0.5) * unit, beat: i * 2, left: 3.4 + i * 0.5 });
    },
    less() {
      bats.length = Math.ceil(bats.length / 2);
    },
  };
}
