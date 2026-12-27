// The national day of Iraq, 3 October: the evening on the Tigris. On the far bank stand the landmarks of the whole
// country, from Erbil to the marshes; candles float down the river as people send them, and the sky answers in red, white
// and green over the black palms. A press on the page sends up one more.
import { citadel, dome, malwiya, mudhif, palm, taq, ziggurat } from "./landmarks";
import { halo } from "./sky";
import { between, disc, ease, rnd, touch, TURN, type Box, type Painter, type Stage } from "./stage";

const RED = "#ff3b41", WHITE = "#fff6e6", GREEN = "#2fd980", GOLD = "#ffc45e";
const COLORS = [RED, WHITE, GREEN];

interface Rocket {
  born: number;
  /** Where it starts on the water, and where it opens. */
  from: number;
  x: number;
  y: number;
  size: number;
  color: string;
  /** peony: round. star: the eight points of the old star of Mesopotamia. palm: gold, hanging down for long. */
  kind: "peony" | "star" | "palm";
  seed: number;
}
const CLIMB = 1.15;

export function iraq(stage: Stage): Painter {
  const { w, h, small } = stage;
  const door = stage.place === "door";
  /** The whole picture: on the sign-in page, and behind the circles of the map. */
  const full = stage.place !== "site";
  const unit = between(h / 945, 0.6, 1.25);
  let middle: Box | null = null;
  /** The river's far edge. */
  const bank = () => Math.round(h * (door ? (small ? 0.87 : between(((middle ? middle.y + middle.h : h * 0.78) + 52 * unit) / h, 0.78, 0.92)) : 0.88));
  let land: HTMLCanvasElement | null = null;
  let scale = 1;
  const rockets: Rocket[] = [];
  let next = 0.4, count = 0, now = 0, few = false;
  const ripples: { x: number; y: number; born: number }[] = [];
  const candles = Array.from({ length: full ? (small ? 9 : 26) : small ? 5 : 14 }, (_, i) => ({ u: rnd(i, 51), v: 0.14 + 0.8 * rnd(i, 52), pace: 0.5 + rnd(i, 53) * 0.6, push: 0 }));

  /** The far bank, drawn once: it is shown again upside down in the water. */
  const build = () => {
    const y = bank();
    scale = Math.min(1.5, window.devicePixelRatio || 1);
    const c = Object.assign(document.createElement("canvas"), { width: Math.ceil(w * scale), height: Math.ceil(y * scale) });
    const g = c.getContext("2d");
    if (!g) return null;
    g.scale(scale, scale);
    const put = (draw: (g: CanvasRenderingContext2D) => void, x: number, size: number, up = 0) => {
      g.save();
      g.translate(x, y - up);
      g.scale(size, size);
      draw(g);
      g.restore();
    };
    // Roofs of the city, with a light on here and there.
    const roofs = (from: number, to: number, tall: number, color: string, seed: number) => {
      for (let i = 0, x = from; x < to; i++) {
        const wide = (16 + rnd(i, seed) * 34) * unit, high = (0.35 + rnd(i, seed + 1) * 0.65) * tall;
        g.fillStyle = color;
        g.fillRect(x, y - high, wide + 1, high);
        for (let k = 0; k < (wide * high) / 210; k++) {
          if (rnd(k, i + seed) < 0.62) continue;
          g.fillStyle = "rgb(255 200 118 / 0.7)";
          g.fillRect(x + 3 + Math.floor(rnd(k, i + 3) * (wide / 7 - 1)) * 7, y - high + 5 + Math.floor(rnd(k, i + 4) * (high / 9 - 1)) * 9, 2.2, 3.2);
        }
        x += wide;
      }
    };
    roofs(0, w, (small ? 26 : 34) * unit, "#1c1a2b", 81);
    // The hanging bridge of Baghdad, behind the names.
    const bridge = (x0: number, x1: number) => {
      const deck = y - 13 * unit, top = y - 54 * unit, a = x0 + (x1 - x0) * 0.22, b = x1 - (x1 - x0) * 0.22;
      g.strokeStyle = "#c9b79a";
      g.lineWidth = 1.2;
      const cable = (p: number, q: number, from: number, to: number, low: number) => {
        g.beginPath();
        g.moveTo(p, from);
        g.quadraticCurveTo((p + q) / 2, low, q, to);
        g.stroke();
      };
      cable(x0, a, deck, top, deck - 12 * unit);
      cable(a, b, top, top, y + 34 * unit);
      cable(b, x1, top, deck, deck - 12 * unit);
      g.strokeStyle = "rgb(201 183 154 / 0.45)";
      g.lineWidth = 0.8;
      g.beginPath();
      for (let i = 1; i < 40; i++) {
        const u = i / 40, x = a + (b - a) * u;
        const cy = (1 - u) ** 2 * top + 2 * u * (1 - u) * (y + 34 * unit) + u * u * top;
        g.moveTo(x, Math.min(cy, deck));
        g.lineTo(x, deck);
      }
      g.stroke();
      g.fillStyle = "#d8c4a2";
      for (const x of [a, b]) for (const s of [-4, 2.5]) g.fillRect(x + s * unit, top - 3 * unit, 2.4 * unit, y - top + 3 * unit);
      g.fillStyle = "#3a3140";
      g.fillRect(x0, deck, x1 - x0, 3.4 * unit);
      for (let x = x0 + 6; x < x1; x += 15 * unit) {
        g.fillStyle = "rgb(255 214 140 / 0.9)";
        g.fillRect(x, deck - 3, 1.8, 1.8);
      }
    };
    if (small) {
      put(dome, w * (stage.mirror ? 0.2 : 0.8), 0.4);
      palm(g, w * (stage.mirror ? 0.07 : 0.93), y + 2, 70, 3, "#0d0f1a", "#0d0f1a");
      return c;
    }
    const size = full ? between((w - (middle?.w ?? w * 0.46)) / 2 / 500, 0.55, 1) * unit : 0.72 * unit;
    const side = full ? Math.min(w * 0.3, ((middle?.x ?? w * 0.27) + 20) * 1.02) : w * 0.3;
    bridge(side * 1.12, w - side * 1.12);
    // North on the reading side, south at the end.
    const place = (u: number) => (stage.mirror ? w - u * side : u * side);
    const other = (u: number) => (stage.mirror ? u * side : w - u * side);
    for (const [x, r, warm] of [[place(0.42), 230, "#ffb060"], [other(0.62), 250, "#5fd6d0"], [other(0.16), 170, "#ffb060"]] as const) {
      g.globalAlpha = 0.34;
      halo(g, x, y - 40 * unit, r * size, warm);
      g.globalAlpha = 1;
    }
    put(citadel, place(0.81), 0.54 * size);
    put(malwiya, place(0.44), 1.24 * size);
    put(taq, other(0.89), 0.56 * size);
    put(dome, other(0.62), 1.08 * size);
    put(ziggurat, other(0.12), 0.86 * size);
    put(mudhif, place(0.08), 0.8 * size);
    // Black palms along the water.
    const palms = [[place(0.24), 150, 1], [place(0.19), 112, 2], [place(0.66), 96, 5], [place(0.72), 128, 6], [other(0.36), 134, 7], [other(0.31), 98, 8], [other(0.76), 84, 9], [place(-0.02), 196, 4], [other(-0.03), 176, 11]] as const;
    for (const [x, tall, seed] of palms) palm(g, x, y + 3, tall * size, seed, "#0b0d18", "#0b0d18");
    // The wall of the bank.
    g.fillStyle = "#0e101c";
    g.fillRect(0, y - 5 * unit, w, 5 * unit);
    return c;
  };

  const over = (x: number, y: number) => (middle && x > middle.x - 40 && x < middle.x + middle.w + 40 && y > middle.y - 40 && y < middle.y + middle.h ? 0.22 : 1);
  const send = (x: number, y: number, size: number, seed: number) => {
    const kind = seed % 5 === 3 ? "palm" : seed % 4 === 1 ? "star" : "peony";
    rockets.push({ born: now, from: x + (rnd(seed, 61) - 0.5) * 120 * unit, x, y, size, kind, color: kind === "palm" ? GOLD : COLORS[seed % 3], seed });
    if (rockets.length > 9) rockets.shift();
  };
  /** One rocket: its climb, then the sparks, each a short line along its way. `flip`: how it looks in the water. */
  const burst = (g: CanvasRenderingContext2D, r: Rocket, y0: number, flip: boolean) => {
    const age = now - r.born;
    const to = (y: number) => (flip ? y0 + (y0 - y) * 0.42 : y);
    const dim = (flip ? 0.34 : 1) * (door ? over(r.x, r.y) : full ? 0.85 : 0.55);
    g.lineCap = "round";
    if (age < CLIMB) {
      const u = 1 - (1 - age / CLIMB) ** 2.2;
      const at = (k: number) => [r.from + (r.x - r.from) * k, y0 + (r.y - y0) * k] as const;
      const [x, y] = at(u), [px, py] = at(Math.max(0, u - 0.09));
      g.strokeStyle = GOLD;
      g.globalAlpha = dim * 0.8;
      g.lineWidth = 1.6 * unit;
      g.beginPath();
      g.moveTo(px, to(py));
      g.lineTo(x, to(y));
      g.stroke();
      return;
    }
    const life = r.kind === "palm" ? 3.6 : 2.9;
    const a = age - CLIMB;
    if (a > life) return;
    if (!flip && a < 0.5) {
      g.globalAlpha = dim * (1 - a / 0.5) * 0.55;
      halo(g, r.x, r.y, r.size * 1.5, r.color);
    }
    const drag = r.kind === "palm" ? 1.5 : 2.3;
    const n = Math.round((r.kind === "star" ? 96 : r.kind === "palm" ? 46 : 110) * (few || flip ? 0.55 : 1) * (small ? 0.7 : 1));
    const spot = (time: number, vx: number, vy: number) => {
      const k = (1 - Math.exp(-drag * time)) / drag;
      return [r.x + vx * k, r.y + vy * k + (r.kind === "palm" ? 30 : 17) * unit * time * time] as const;
    };
    const fade = (1 - a / life) ** 1.3;
    for (const [part, color] of [[0, r.color], [1, r.kind === "palm" ? GOLD : r.color === WHITE ? RED : WHITE]] as const) {
      g.strokeStyle = color;
      g.lineWidth = (r.kind === "palm" ? 1.7 : 2) * unit * (0.5 + fade * 0.6);
      g.beginPath();
      for (let i = part; i < n; i += 2) {
        const turn = (i / n) * TURN + r.seed;
        let far = Math.sqrt(1 - (rnd(i, r.seed) * 2 - 1) ** 2) * 0.35 + rnd(i, r.seed + 2) * 0.65;
        if (r.kind === "star") far = part ? 0.34 : 0.4 + 0.6 * Math.abs(Math.cos(((i / n) * TURN * 8) / 2)) ** 3;
        if (r.kind === "palm") far = 0.55 + rnd(i, r.seed) * 0.45;
        const v = r.size * drag * far;
        // Late sparks twinkle.
        if (a > life * 0.55 && Math.sin(a * 26 + i * 3.7) < 0) continue;
        const tail = r.kind === "palm" ? 0.3 : 0.085;
        const [x, y] = spot(a, Math.cos(turn) * v, Math.sin(turn) * v);
        const [px, py] = spot(Math.max(0, a - tail), Math.cos(turn) * v, Math.sin(turn) * v);
        g.moveTo(px, to(py));
        g.lineTo(x, to(y) + (flip ? 5 : 0));
      }
      g.globalAlpha = dim * fade * (part && r.kind !== "palm" ? 0.75 : 1);
      g.stroke();
    }
  };

  return {
    back(g) {
      const y = bank();
      const sky = g.createLinearGradient(0, 0, 0, y);
      for (const [at, c] of [[0, "#060d1a"], [0.42, "#0d2033"], [0.72, "#263548"], [0.9, "#694444"], [1, "#a8623f"]] as const) sky.addColorStop(at, c);
      g.fillStyle = sky;
      g.fillRect(0, 0, w, y + 1);
      for (let i = 0; i < (small ? 50 : 150); i++) {
        g.globalAlpha = 0.12 + rnd(i, 24) * 0.5;
        disc(g, rnd(i, 21) * w, rnd(i, 22) ** 1.5 * y * 0.75, 0.5 + rnd(i, 23) * 0.7, "#dfeaff");
      }
      g.globalAlpha = 1;
      const water = g.createLinearGradient(0, y, 0, h);
      water.addColorStop(0, "#5a3a3c");
      water.addColorStop(0.22, "#1f2c3d");
      water.addColorStop(1, "#070f1b");
      g.fillStyle = water;
      g.fillRect(0, y, w, h - y);
      land = build();
      if (land) g.drawImage(land, 0, 0, w, y);
    },
    measure() {
      if (door) middle = stage.find('[data-dry="middle"]')[0] ?? null;
    },
    front(g, t, dt) {
      now = t;
      const y = bank();
      const come = ease(t, 0, 0.9);
      // Two or three at a time, then the sky is quiet for a breath.
      if (t > next && dt > 0) {
        count += 1;
        const left = count % 2 === 0;
        const room = door && middle && !small ? middle.x : w * 0.34;
        const x = small ? w * (0.15 + 0.7 * rnd(count, 62)) : count % 5 === 4 ? w * (0.4 + 0.2 * rnd(count, 62)) : left ? room * (0.12 + 0.78 * rnd(count, 62)) : w - room * (0.12 + 0.78 * rnd(count, 62));
        const top = count % 5 === 4 && !small ? 0.1 : 0.14 + 0.24 * rnd(count, 63);
        send(x, h * (small ? 0.12 + 0.05 * rnd(count, 63) : top), (small ? 62 : 135 + 105 * rnd(count, 64)) * unit, count);
        next = t + (count % 4 === 0 ? 2 : 0.45) * (full ? 1 : 2.4) + rnd(count, 65) * 0.8;
      }
      // Stopped, it is the picture of the best moment.
      if (dt === 0 && !rockets.length) {
        for (const [i, [u, v, s]] of ([[0.12, 0.24, 150], [0.87, 0.2, 170], [0.75, 0.36, 100]] as const).entries()) {
          send(w * u, h * (small ? 0.13 : v), (small ? 0.4 : 1) * s * unit, i + 1);
          rockets[i].born = t - CLIMB - 0.55 - i * 0.2;
        }
      }
      while (rockets.length && t - rockets[0].born > CLIMB + 3.7) rockets.shift();

      g.globalCompositeOperation = "lighter";
      for (const r of rockets) burst(g, r, y, false);
      g.globalCompositeOperation = "source-over";
      // The bank stands before the fireworks.
      g.globalAlpha = 1;
      if (land) {
        const from = Math.max(0, y - 280 * unit);
        g.drawImage(land, 0, from * scale, land.width, (y - from) * scale, 0, from, w, y - from);
        // The same bank in the river, strip by strip, more broken the nearer it comes.
        const strip = few ? 5 : 3, deep = Math.min(h - y, 170 * unit);
        for (let d = 0; d < deep; d += strip) {
          const near = d / deep;
          const shift = Math.sin(d * 0.33 - t * 2.1) * (0.6 + near * 5) + Math.sin(d * 0.12 + t * 1.3) * near * 5;
          g.globalAlpha = come * 0.62 * (1 - near) ** 1.4;
          const at = y - (d + strip) * 1.5;
          if (at < 0) break;
          g.drawImage(land, 0, at * scale, land.width, strip * 1.5 * scale, shift, y + d, w, strip);
        }
      }
      g.globalCompositeOperation = "lighter";
      for (const r of rockets) burst(g, r, y, true);
      g.globalCompositeOperation = "source-over";

      // Short bright waves.
      g.strokeStyle = "#ffd9a8";
      g.lineWidth = 1;
      for (let i = 0; i < (small ? 26 : 90); i++) {
        const v = rnd(i, 71) ** 1.4, x = ((rnd(i, 72) * 1.1 + t * 0.004 * (1 + v)) % 1.1) * w - 0.05 * w;
        const long = (8 + v * 46) * unit;
        g.globalAlpha = come * Math.max(0, Math.sin(t * (0.6 + rnd(i, 73)) + i)) * 0.2 * (1 - v * 0.5);
        g.beginPath();
        g.moveTo(x, y + 4 + v * (h - y));
        g.lineTo(x + long, y + 4 + v * (h - y));
        g.stroke();
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const a = t - ripples[i].born;
        if (a > 1.6) ripples.splice(i, 1);
        else {
          g.globalAlpha = (1 - a / 1.6) * 0.3;
          g.beginPath();
          g.ellipse(ripples[i].x, ripples[i].y, 6 + a * 46, 2 + a * 13, 0, 0, TURN);
          g.stroke();
        }
      }
      // The candles go down the river, each with its light under it. The one under the hand burns higher.
      const hand = stage.hand();
      const down = stage.mirror ? -1 : 1;
      for (const [i, c] of candles.entries()) {
        c.push *= Math.exp(-dt * 0.9);
        c.u = (c.u + dt * (0.0042 * c.pace * (0.6 + c.v) + c.push) + 1) % 1;
        const x = (down > 0 ? c.u : 1 - c.u) * (w + 60) - 30, s = (0.45 + c.v * 0.9) * unit;
        const cy = y + 6 + c.v * (h - y - 14) + Math.sin(t * 1.4 + i) * 1.2;
        const felt = touch(hand, x, cy - 8 * s, 44 * unit);
        const burn = 0.82 + felt * 0.5 + 0.18 * Math.sin(t * 9 + i * 3) * Math.sin(t * 5.3 + i);
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = come * 0.42 * burn;
        halo(g, x, cy - 7 * s, 34 * s, "#ffae4a");
        g.globalAlpha = come * 0.5 * burn;
        const under = g.createLinearGradient(0, cy, 0, cy + 44 * s);
        under.addColorStop(0, "#ffb65a");
        under.addColorStop(1, "transparent");
        g.fillStyle = under;
        g.fillRect(x - 1.6 * s + Math.sin(t * 3 + i) * s, cy + 2, 3.2 * s, 44 * s);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = come;
        // A little boat of palm wood with a white candle.
        g.fillStyle = "#3b2418";
        g.beginPath();
        g.moveTo(x - 11 * s, cy - 2 * s);
        g.quadraticCurveTo(x, cy + 6 * s, x + 11 * s, cy - 2 * s);
        g.fill();
        g.fillStyle = "#fbe9c8";
        g.fillRect(x - 1.7 * s, cy - 9 * s, 3.4 * s, 8.5 * s);
        g.fillStyle = "#fff3c4";
        g.beginPath();
        g.ellipse(x + Math.sin(t * 7 + i) * 0.5 * s, cy - 12.6 * s, 1.7 * s, 3.8 * s * burn, 0, 0, TURN);
        g.fill();
      }
      g.globalAlpha = 1;
    },
    stir(at, vx) {
      const y = bank();
      if (at.y < y) return;
      if (!ripples.length || now - ripples[ripples.length - 1].born > 0.12) ripples.push({ x: at.x, y: at.y, born: now });
      const down = stage.mirror ? -1 : 1;
      for (const c of candles) {
        const x = (down > 0 ? c.u : 1 - c.u) * (w + 60) - 30;
        if (Math.hypot(x - at.x, y + 6 + c.v * (h - y - 14) - at.y) < 60 * unit) c.push = between(c.push + vx * down * 0.00001, -0.05, 0.05);
      }
    },
    press(at) {
      if (!at) return;
      const y = bank();
      if (at.y > y) ripples.push({ x: at.x, y: at.y, born: now });
      else if (at.y < y - 60) send(at.x, at.y, (small ? 60 : 130) * unit, (count += 1));
    },
    less() {
      few = true;
    },
  };
}
