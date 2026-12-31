// What each theme does round the mark while it travels along the menu's line (./menu-run.ts): a drop that lets go, lights
// that go on, a spider that lets it down, a rocket's tail, a golden star, a signal that breaks up, a planet with its rings.
import type { WayKey } from "./menu-way";

type G = CanvasRenderingContext2D;
const TURN = Math.PI * 2;

export interface Shot {
  /** The line's place from the left, the ends of the way, and the mark's size (half of it). */
  x: number;
  /** The circles of the menu: what stays lit behind the mark stands between them, never on their icons. */
  icons: { at: number[]; r: number };
  from: number;
  to: number;
  r: number;
  /** Which way the names are: 1 to the right, -1 to the left. */
  side: 1 | -1;
  /** How long the way takes, in milliseconds. */
  ms: number;
  ink: string;
  /** Where the mark is at a moment (0 to 1). */
  at: (p: number) => number;
}
/** Draws the picture of one moment, `ms` after the start. */
export type Paint = (g: G, ms: number) => void;
/** Milliseconds after the mark has arrived that something still moves. */
export const TAIL: Record<WayKey, number> = { ink: 0, christmas: 620, halloween: 560, iraq: 620, babylon: 620, cyberpunk: 160, noir: 520, galaxy: 640, baghdad: 700 };

const disc = (g: G, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TURN);
  g.fill();
};
/** Bits that fly from a place at a moment: where each is follows from the time, so nothing is kept between pictures. */
function bits(n: number, colors: string[], speed: number, fall: number, life: number, size: number) {
  const all = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TURN + Math.sin(i * 7.3) * 0.5, v: speed * (0.45 + 0.55 * Math.abs(Math.sin(i * 12.9))), c: colors[i % colors.length], s: size * (0.6 + 0.4 * Math.abs(Math.cos(i * 3.7))) }));
  return (g: G, x: number, y: number, ms: number) => {
    if (ms <= 0 || ms >= life) return;
    const t = ms / 1000, left = 1 - ms / life;
    // The air slows them.
    const far = (1 - Math.exp(-4 * t)) / 4;
    g.globalAlpha = Math.min(1, left * 1.8);
    for (const b of all) disc(g, x + Math.cos(b.a) * b.v * far, y + Math.sin(b.a) * b.v * far + (fall * t * t) / 2, b.s * (0.5 + left / 2), b.c);
    g.globalAlpha = 1;
  };
}
/** The moment the mark passed each place of its way, for what stays lit behind it. */
function passed(s: Shot, every: number) {
  const places: { y: number; ms: number; i: number }[] = [];
  const dir = Math.sign(s.to - s.from) || 1;
  let next = s.from;
  for (let k = 0; k <= 90; k++) {
    const y = s.at(k / 90);
    while ((y - next) * dir >= 0 && (s.to - next) * dir >= 0) {
      places.push({ y: next, ms: (k / 90) * s.ms, i: places.length });
      next += every * dir;
    }
  }
  return places;
}
/** The same, for what stays on the line itself: in every gap between two circles, at least one and about `every` apart. */
function gaps(s: Shot, every: number) {
  const low = Math.min(s.from, s.to), high = Math.max(s.from, s.to), all = [...s.icons.at].sort((a, b) => a - b), at: number[] = [];
  all.slice(1).forEach((y, i) => {
    const start = all[i] + s.icons.r, room = y - s.icons.r - start, n = Math.max(1, Math.floor(room / every));
    if (room > 2 && start > low && start < high) for (let k = 0; k < n; k++) at.push(start + (room * (k + 0.5)) / n);
  });
  if (s.to < s.from) at.reverse();
  const way = passed(s, 2);
  return at.map((y, i) => ({ y, i, ms: way.find((q) => (q.y - y) * (s.to - s.from) >= 0)?.ms ?? s.ms }));
}
/** The bridge between two drops that have not let go of each other yet. */
function neck(g: G, x: number, y1: number, r1: number, y2: number, r2: number, reach: number) {
  const d = Math.abs(y2 - y1);
  if (d < 1 || d > reach) return;
  const thin = Math.min(r1, r2) * (1 - d / reach), mid = (y1 + y2) / 2;
  g.beginPath();
  g.moveTo(x - r1, y1);
  g.quadraticCurveTo(x - thin, mid, x - r2, y2);
  g.lineTo(x + r2, y2);
  g.quadraticCurveTo(x + thin, mid, x + r1, y1);
  g.fill();
}

const MAKE: Record<WayKey, (s: Shot) => Paint> = {
  ink: (s) => (g, ms) => {
    const p = ms / s.ms, y = s.at(p);
    g.fillStyle = s.ink;
    neck(g, s.x, s.from, s.r * 0.86, y, s.r, 128);
    neck(g, s.x, s.to, s.r * 0.86, y, s.r, 128);
    // The tail behind it, as long as it is quick.
    const back = s.at(Math.max(0, p - 0.1));
    g.beginPath();
    g.moveTo(s.x - s.r * 0.94, y);
    g.quadraticCurveTo(s.x - s.r * 0.3, (y + back) / 2, s.x, back);
    g.quadraticCurveTo(s.x + s.r * 0.3, (y + back) / 2, s.x + s.r * 0.94, y);
    g.fill();
  },
  christmas: (s) => {
    const lights = gaps(s, 9), colors = ["#ff4a3d", "#ffc24a", "#5cc8ff", "#62e07f"];
    const snow = bits(22, ["#ffffff", "#dff1ff", "#ffffff"], 230, 420, 620, 3.2);
    return (g, ms) => {
      for (const l of lights) {
        const age = ms - l.ms;
        if (age < 0 || age > 700) continue;
        const on = 1 - age / 700;
        g.globalAlpha = on * 0.35;
        disc(g, s.x, l.y, 5 + 7 * on, colors[l.i % 4]);
        g.globalAlpha = on;
        disc(g, s.x, l.y, 3.4, colors[l.i % 4]);
      }
      g.globalAlpha = 1;
      const y = s.at(ms / s.ms);
      if (ms < s.ms * 0.86) {
        // The cap it hangs by, and the shine of the glass.
        g.fillStyle = "#f2bf4b";
        g.fillRect(s.x - 5, y - s.r - 5, 10, 6);
        g.strokeStyle = "#f2bf4b";
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(s.x, y - s.r - 7.5, 3.2, 0, TURN);
        g.stroke();
      }
      snow(g, s.x + s.side * s.r, s.to + s.r * 0.6, ms - s.ms * 0.62);
    };
  },
  halloween: (s) => {
    const glow = bits(14, ["#f0831e", "#ffd27a"], 90, -60, 520, 2.2);
    return (g, ms) => {
      const y = s.at(ms / s.ms), gone = Math.max(0, (ms - s.ms) / 480);
      // She lets the lantern down on her thread, and runs up again when it hangs.
      const at = y - s.r - 9 - (gone > 0 ? smoothUp(gone) * (y + 40) : 0);
      g.strokeStyle = "#efe6f5";
      g.lineWidth = 1.4;
      g.globalAlpha = 0.9 * (1 - gone);
      g.beginPath();
      g.moveTo(s.x, 0);
      g.lineTo(s.x, y - s.r);
      g.stroke();
      g.globalAlpha = 1;
      if (gone < 1) spider(g, s.x, at, ms / 1000);
      if (ms < s.ms) {
        const light = g.createRadialGradient(s.x, y, s.r * 0.9, s.x, y, s.r * 2.1);
        light.addColorStop(0, "rgb(255 168 64 / 0.55)");
        light.addColorStop(1, "rgb(255 140 30 / 0)");
        g.fillStyle = light;
        g.beginPath();
        g.arc(s.x, y, s.r * 2.1, 0, TURN);
        g.arc(s.x, y, s.r * 0.98, 0, TURN, true);
        g.fill();
      }
      glow(g, s.x, s.to, ms - s.ms * 0.8);
    };
  },
  iraq: (s) => {
    const colors = ["#ce1126", "#ffffff", "#0b8a4a", "#ffffff"];
    const burst = bits(34, [...colors, "#e3b457"], 330, 300, 620, 3), hot = passed(s, 7);
    return (g, ms) => {
      const p = ms / s.ms;
      if (p < 0.95) {
        // Its tail is the ribbon of the flag, in the wind.
        const y = s.at(p), end = s.at(Math.max(0, p - 0.34)), steps = 18;
        for (const [across, color, wide] of [[-4.6, "#ce1126", 4.4], [0, "#ffffff", 4.4], [4.6, "#0a0b0e", 4.4]] as const) {
          g.strokeStyle = color;
          g.lineWidth = wide;
          g.beginPath();
          for (let k = 0; k <= steps; k++) {
            const u = k / steps;
            g.lineTo(s.x + across * (1 - u * 0.5) + Math.sin(u * 9 - ms / 45) * 7 * u, y + (end - y) * u);
          }
          g.stroke();
        }
      }
      for (const h of hot) {
        const age = ms - h.ms;
        if (age < 0 || age > 420) continue;
        g.globalAlpha = 1 - age / 420;
        const out = Math.sin(h.i * 5.1) * (4 + age * 0.05);
        disc(g, s.x + out, h.y + age * 0.03, 2.1, colors[h.i % 4]);
      }
      g.globalAlpha = 1;
      burst(g, s.x, s.to, ms - s.ms * 0.78);
    };
  },
  babylon: (s) => {
    const stones = gaps(s, 14), dust = bits(24, ["#f4d794", "#d3a24a", "#fff3cf"], 170, 150, 620, 2.4);
    return (g, ms) => {
      for (const l of stones) {
        const age = ms - l.ms;
        if (age < 0 || age > 760) continue;
        const on = 1 - age / 760;
        g.globalAlpha = on;
        disc(g, s.x, l.y, 4 + on * 3, "#f4d794");
        disc(g, s.x, l.y, 2.4, "#2c5fb3");
      }
      const p = ms / s.ms, y = s.at(p), out = p > 0.8 ? Math.max(0, 1 - (p - 0.8) / 0.35) : Math.min(1, p / 0.14);
      if (out > 0) {
        g.save();
        g.translate(s.x, y);
        g.rotate(((y - s.from) / 90) * 0.7);
        g.globalAlpha = out;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TURN, far = s.r * (i % 2 ? 1.28 : 1.62) * (0.8 + 0.2 * out), wide = i % 2 ? 0.07 : 0.2;
          g.fillStyle = i % 2 ? "#d3a24a" : "#f4d794";
          g.beginPath();
          g.moveTo(Math.cos(a - wide) * s.r * 0.98, Math.sin(a - wide) * s.r * 0.98);
          g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
          g.lineTo(Math.cos(a + wide) * s.r * 0.98, Math.sin(a + wide) * s.r * 0.98);
          g.fill();
        }
        g.restore();
      }
      g.globalAlpha = 1;
      dust(g, s.x, s.to, ms - s.ms * 0.76);
    };
  },
  galaxy: (s) => {
    // A small planet on its way: its rings lean into the flight, and it leaves a trail of ice that goes out behind it.
    const ice = passed(s, 5), dust = bits(20, ["#cfe4ff", "#a98bf0", "#f3dcc3"], 150, 0, 640, 2);
    return (g, ms) => {
      const p = ms / s.ms, y = s.at(p), dir = Math.sign(s.to - s.from) || 1;
      for (const h of ice) {
        const age = ms - h.ms;
        if (age < 0 || age > 640) continue;
        const left = 1 - age / 640, off = Math.sin(h.i * 7.9) * s.r * 0.55 * (1 + age / 900);
        g.globalAlpha = left * (0.35 + 0.6 * Math.abs(Math.sin(h.i * 3.1 + ms / 90)));
        disc(g, s.x + off, h.y - dir * age * 0.012, 0.7 + 1.1 * left * Math.abs(Math.cos(h.i * 5.7)), h.i % 3 ? "#dcebff" : "#b79cff");
      }
      g.globalAlpha = 1;
      const out = p < 1 ? Math.sin(Math.PI * Math.min(1, p)) : 0;
      if (out > 0.02) {
        const back = s.at(Math.max(0, p - 0.16)), tail = g.createLinearGradient(0, y, 0, back);
        tail.addColorStop(0, `rgb(190 170 255 / ${0.5 * out})`);
        tail.addColorStop(1, "rgb(120 90 255 / 0)");
        g.fillStyle = tail;
        g.beginPath();
        g.moveTo(s.x - s.r * 0.95, y);
        g.quadraticCurveTo(s.x - s.r * 0.4, (y + back) / 2, s.x, back);
        g.quadraticCurveTo(s.x + s.r * 0.4, (y + back) / 2, s.x + s.r * 0.95, y);
        g.fill();
        for (const [far, wide, color] of [[1.45, 3, "rgb(169 139 240 / 0.8)"], [1.75, 1.2, "rgb(214 230 255 / 0.95)"], [2, 0.8, "rgb(214 230 255 / 0.6)"]] as const) {
          g.strokeStyle = color;
          g.lineWidth = wide;
          g.globalAlpha = out;
          g.beginPath();
          g.ellipse(s.x, y, s.r * far, s.r * far * 0.28, -0.35 * dir, 0, TURN);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      dust(g, s.x, s.to, ms - s.ms * 0.8);
    };
  },
  baghdad: (s) => {
    // The paper kite that is flown from the roofs: two colours on a cross of reed, on its string, with a tail of bows that
    // follows every turn it takes. When it has arrived the wind lets it go.
    const flight = (ms: number) => {
      const p = Math.min(1, Math.max(0, ms / s.ms)), wide = Math.sin(Math.PI * p);
      return { x: s.x + Math.sin(ms / 105) * s.r * 0.5 * wide, y: s.at(p) };
    };
    const dir = Math.sign(s.to - s.from) || 1, r = s.r * 1.24;
    return (g, ms) => {
      const over = Math.max(0, ms - s.ms) / 700, gone = Math.max(0, 1 - over * 1.25);
      if (gone <= 0) return;
      const now = flight(ms), was = flight(ms - 26), lean = Math.max(-0.7, Math.min(0.7, (now.x - was.x) * 0.16)), lift = over * over * 70, away = over * 24 * s.side;
      const x = now.x + away, y = now.y - lift;
      g.globalAlpha = gone;
      g.strokeStyle = "rgb(248 241 226 / 0.75)";
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(s.x, s.from);
      g.quadraticCurveTo(s.x + 9 * Math.sin(ms / 140), (s.from + y) / 2, x, y);
      g.stroke();
      // Its tail, where it was a moment ago.
      const tail = Array.from({ length: 9 }, (_, i) => {
        const at = flight(ms - i * 24), swing = Math.sin(ms / 70 - i * 0.9) * i * 0.75;
        return { x: at.x + away + swing, y: (ms > s.ms ? now.y : at.y) - lift * (1 - i * 0.05) - (ms > s.ms ? -1 : dir) * i * (ms > s.ms ? 5 : 1.6) + (i ? 0 : 0) };
      });
      g.strokeStyle = "#f8f1e2";
      g.lineWidth = 1.2;
      g.beginPath();
      tail.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.stroke();
      for (let i = 2; i < 9; i += 2) {
        g.fillStyle = i % 4 ? "#e2ba7c" : "#d9543a";
        g.save();
        g.translate(tail[i].x, tail[i].y);
        g.rotate(Math.sin(ms / 60 + i));
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-3.8, -2.4);
        g.lineTo(-3.8, 2.4);
        g.moveTo(0, 0);
        g.lineTo(3.8, -2.4);
        g.lineTo(3.8, 2.4);
        g.fill();
        g.restore();
      }
      g.save();
      g.translate(x, y);
      g.rotate(lean);
      for (const [side, color] of [[-1, "#1f97a0"], [1, "#d9543a"]] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, -r);
        g.lineTo(side * r * 0.86, -r * 0.12);
        g.lineTo(0, r);
        g.fill();
      }
      g.strokeStyle = "#f8f1e2";
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(0, r);
      g.moveTo(-r * 0.86, -r * 0.12);
      g.quadraticCurveTo(0, -r * 0.34, r * 0.86, -r * 0.12);
      g.stroke();
      g.restore();
      g.globalAlpha = 1;
    };
  },
  // The lift: its cables run from the page it left to the cabin, the floors it passes light up, and where it stops the
  // moon's rings go out from it.
  noir: (s) => {
    const floors = gaps(s, 17);
    return (g, ms) => {
      const p = Math.min(1, ms / s.ms), y = s.at(p), over = Math.max(0, ms - s.ms) / TAIL.noir, left = 1 - over, dir = Math.sign(s.to - s.from) || 1;
      g.globalAlpha = left;
      for (const [off, color, wide] of [[-5, "#fbf5e6", 1.6], [5, "#fbf5e6", 1.6], [0, "#f5b915", 1]] as const) {
        g.fillStyle = color;
        g.fillRect(s.x + off - wide / 2, Math.min(s.from, y), wide, Math.abs(y - s.from));
      }
      for (const f of floors) {
        const since = ms - f.ms;
        if (since < 0) continue;
        g.globalAlpha = left * Math.max(0.25, 1 - since / 420);
        g.fillStyle = f.i % 2 ? "#fbf5e6" : "#f5b915";
        g.fillRect(s.x - 8, f.y - 2, 16, 4);
      }
      // Strokes of speed, behind it.
      const fast = Math.sin(Math.PI * p);
      if (p < 1) {
        g.globalAlpha = 0.9 * fast;
        g.fillStyle = "#fbf5e6";
        for (let i = 0; i < 7; i++) {
          const off = (i - 3) * (s.r / 3) * 1.15, long = (14 + 40 * Math.abs(Math.sin(i * 5.1 + Math.floor(ms / 50)))) * fast;
          g.fillRect(s.x + off, dir > 0 ? y - s.r - 6 - long : y + s.r + 6, 1.3, long);
        }
      }
      if (ms > s.ms * 0.86)
        for (let i = 0; i < 3; i++) {
          const u = (ms - s.ms * 0.86) / (s.ms * 0.14 + TAIL.noir) - i * 0.16;
          if (u <= 0 || u >= 1) continue;
          g.globalAlpha = 0.8 * (1 - u);
          g.strokeStyle = i ? "#fbf5e6" : "#f5b915";
          g.lineWidth = i ? 1.2 : 2.6;
          g.beginPath();
          g.arc(s.x, s.to, s.r + 3 + u * 30, 0, TURN);
          g.stroke();
        }
      g.globalAlpha = 1;
    };
  },
  cyberpunk: (s) => (g, ms) => {
    const p = ms / s.ms, y = s.at(p), tick = Math.floor(ms / 38);
    const cell = (at: number, r: number, color: string, off: number) => {
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(s.x + off + Math.cos((i / 6) * TURN) * r, at + Math.sin((i / 6) * TURN) * r);
      g.closePath();
      g.stroke();
    };
    if (p < 1) {
      // The current, from where it was to where it is.
      g.lineJoin = "miter";
      for (const [color, off, wide] of [["#ff2a86", 3, 2], ["#19e3ff", -3, 2], ["#ffffff", 0, 1.4]] as const) {
        g.strokeStyle = color;
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(s.x + off, s.from);
        const steps = Math.max(2, Math.round(Math.abs(y - s.from) / 13));
        for (let k = 1; k < steps; k++) g.lineTo(s.x + off + Math.sin(k * 41.7 + tick * 13.1) * 8, s.from + ((y - s.from) * k) / steps);
        g.lineTo(s.x + off, y);
        g.stroke();
      }
      cell(y, s.r + 7, "#19e3ff", -3);
      cell(y, s.r + 7, "#ff2a86", 3);
    }
    // It comes together out of slices.
    const late = p - 0.76;
    if (late > 0 && late < 0.5)
      for (let i = 0; i < 6; i++) {
        const shift = Math.sin(i * 23.3 + tick * 7.7);
        g.globalAlpha = 0.85 * (1 - late * 2);
        g.fillStyle = i % 3 ? "#19e3ff" : "#ff2a86";
        const long = 34 + 74 * Math.abs(shift);
        g.fillRect(s.side > 0 ? s.x + shift * 26 : s.x + shift * 26 - long, s.to - s.r + i * ((s.r * 2) / 6), long, 3);
      }
    g.globalAlpha = 1;
  },
};
const smoothUp = (u: number) => u * u;
function spider(g: G, x: number, y: number, t: number) {
  g.strokeStyle = g.fillStyle = "#0a0610";
  g.lineWidth = 1.8;
  g.lineCap = "round";
  g.beginPath();
  for (const side of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const out = (k - 1.5) * 5.4 + Math.sin(t * 22 + k * 1.7 + side) * 2;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + side * 9, y + out * 0.4, x + side * 13, y + out);
    }
  g.stroke();
  g.beginPath();
  g.ellipse(x, y - 4, 5.6, 6.6, 0, 0, TURN);
  g.moveTo(x + 3.6, y + 4);
  g.arc(x, y + 4, 3.6, 0, TURN);
  g.fill();
  // An orange back, so that it is seen on the night.
  disc(g, x, y - 4, 2.2, "#f0831e");
}
export const paintFor = (key: WayKey, shot: Shot): Paint => MAKE[key](shot);
