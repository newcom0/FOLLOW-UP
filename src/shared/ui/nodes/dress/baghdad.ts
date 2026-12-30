// Baghdad: what hangs together is joined by a bridge, as the two sides of the city are: a deck on cables between two
// towers, with its lamps and what drives over it. The circles are glazed tiles in a rim of yellow brick, the open one
// makes rings on the water, and the ring of the home is the wall of the round city that al-Mansur built, with its towers
// and its four gates.
import { disc, span, TURN, type Dress, type G, type Knot } from "./base";

const BRICK = "#d9b178", SHADE = "#8a5f33", TILE = "#1f97a0", CREAM = "#f6ecd8", COPPER = "#c8743c", LAMP = "#ffd48a";

/** The cable: down from a tower to the middle and up to the next, `u` from one to the other; 1 at the towers, 0 in the middle. */
const hang = (u: number) => (2 * u - 1) ** 2;

/** An arch with a point, as in the old schools of the city, its foot at 0. */
const arch = (g: G, x: number, wide: number, tall: number) => {
  g.moveTo(x - wide / 2, 0);
  g.lineTo(x - wide / 2, -tall * 0.45);
  g.quadraticCurveTo(x - wide / 2, -tall * 0.82, x, -tall);
  g.quadraticCurveTo(x + wide / 2, -tall * 0.82, x + wide / 2, -tall * 0.45);
  g.lineTo(x + wide / 2, 0);
};
/** A rim of bricks: each a short piece with its joint. */
const bricks = (g: G, k: Knot, r: number, wide: number, color: string) => {
  const n = Math.max(12, Math.round((TURN * r) / 11)), one = (TURN * r) / n;
  g.lineCap = "butt";
  g.strokeStyle = SHADE;
  g.lineWidth = wide + 1.6;
  g.beginPath();
  g.arc(k.x, k.y, r, 0, TURN);
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.setLineDash([one * 0.84, one * 0.16]);
  g.beginPath();
  g.arc(k.x, k.y, r, 0, TURN);
  g.stroke();
  g.setLineDash([]);
};

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, 1, 1), { long } = s;
    if (long < 4) return;
    g.save();
    g.translate(s.x, s.y);
    g.rotate(Math.atan2(s.uy, s.ux));
    // The towers stand up, whichever way the bridge goes.
    if (s.ux < -0.06) g.scale(1, -1);
    g.lineCap = "round";
    if (b.role === "dot") {
      g.strokeStyle = "rgb(246 236 216 / 0.5)";
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(long, 0);
      g.stroke();
      g.restore();
      return;
    }
    if (kind === "dash") {
      // Not built yet: only where it will go.
      g.strokeStyle = CREAM;
      g.lineWidth = 2;
      g.setLineDash([3, 7]);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(long, 0);
      g.stroke();
      g.setLineDash([]);
      g.restore();
      return;
    }
    g.globalAlpha = kind === "soft" ? 0.5 : 1;
    // The deck, and its shadow on the water.
    const deck = (y: number, wide: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(long, y);
      g.stroke();
    };
    deck(4.5, 3, "rgb(0 0 0 / 0.3)");
    deck(0.8, 4.4, SHADE);
    deck(0, 3, kind === "soft" ? "#cdbd9f" : CREAM);
    if (long > 64) {
      const one = long * 0.23, two = long * 0.77, tall = Math.min(27, long * 0.17) * (0.62 + 0.38 * Math.abs(s.ux));
      g.strokeStyle = CREAM;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(3, 0);
      g.quadraticCurveTo(one * 0.62, -tall * 0.42, one, -tall);
      for (let i = 1; i <= 16; i++) g.lineTo(one + ((two - one) * i) / 16, -3 - (tall - 3) * hang(i / 16));
      g.quadraticCurveTo(long - one * 0.62, -tall * 0.42, long - 3, 0);
      g.stroke();
      // What the deck hangs on.
      const n = Math.max(5, Math.round((two - one) / 9));
      g.lineWidth = 0.8;
      g.globalAlpha *= 0.62;
      g.beginPath();
      for (let i = 1; i < n; i++) {
        const x = one + ((two - one) * i) / n;
        g.moveTo(x, 0);
        g.lineTo(x, -3 - (tall - 3) * hang(i / n));
      }
      g.stroke();
      g.globalAlpha = kind === "soft" ? 0.5 : 1;
      for (const x of [one, two]) {
        g.strokeStyle = SHADE;
        g.lineWidth = 4.6;
        g.beginPath();
        g.moveTo(x, 5);
        g.lineTo(x, -tall - 1.5);
        g.stroke();
        g.strokeStyle = COPPER;
        g.lineWidth = 2.8;
        g.stroke();
        disc(g, x, -tall - 3, 2, LAMP);
      }
      // A lamp on the cable, now this one a little brighter, now that one.
      if (kind === "ink") for (let i = 1; i < 6; i++) {
        g.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.7 + i * 1.9 + seed);
        disc(g, one + ((two - one) * i) / 6, -3 - (tall - 3) * hang(i / 6), 1.5, LAMP);
      }
    }
    // Somebody drives over it, one each way.
    if (kind === "ink" && long > 34) for (const [way, color] of [[1, "#fff4d6"], [-1, "#ff7a52"]] as const) {
      const u = (t * (0.09 + 0.02 * way) + seed * 0.37) % 1, x = way > 0 ? u * long : (1 - u) * long;
      g.globalAlpha = Math.min(1, u * 8, (1 - u) * 8);
      disc(g, x, -1.6, 1.9, color);
    }
    g.restore();
  },
  knot(g, k, _from, t, seed) {
    if (k.role === "dot") {
      disc(g, k.x, k.y, k.r, k.tone);
      return;
    }
    if (k.role === "leaf") {
      if (k.arm === "dash") {
        g.strokeStyle = BRICK;
        g.lineWidth = 1.8;
        g.setLineDash([5, 6]);
        g.beginPath();
        g.arc(k.x, k.y, k.r * 1.09, 0, TURN);
        g.stroke();
        g.setLineDash([]);
        return;
      }
      disc(g, k.x + 1.5, k.y + 5, k.r * 1.14, "rgb(0 0 0 / 0.34)");
      g.globalAlpha = k.arm === "soft" ? 0.55 : 1;
      bricks(g, k, k.r * 1.075, k.r * 0.11, BRICK);
      g.globalAlpha = 1;
      return;
    }
    const open = k.role === "hub";
    // The rings that it makes on the water.
    if (open) {
      g.strokeStyle = "#dff4f2";
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.17 + i / 3 + seed * 0.1) % 1;
        g.globalAlpha = 0.5 * (1 - u) ** 1.6 * Math.min(1, u * 7);
        g.lineWidth = 2.2 - 1.4 * u;
        g.beginPath();
        g.arc(k.x, k.y, k.r * (1.22 + 0.42 * u), 0, TURN);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    disc(g, k.x + 2, k.y + 7, k.r * 1.2, "rgb(0 0 0 / 0.34)");
    disc(g, k.x, k.y, k.r * 1.09, TILE);
    g.globalAlpha = open ? 1 : 0.7;
    bricks(g, k, k.r * 1.14, k.r * 0.1, BRICK);
    // The teeth of its wall.
    g.fillStyle = BRICK;
    const n = Math.max(16, Math.round((TURN * k.r) / 15));
    for (let i = 0; i < n; i++) {
      const from = (i / n) * TURN;
      g.beginPath();
      g.arc(k.x, k.y, k.r * 1.255, from, from + TURN / n / 2);
      g.arc(k.x, k.y, k.r * 1.185, from + TURN / n / 2, from, true);
      g.fill();
    }
    g.globalAlpha = 1;
  },
  ring(g, r, part, t) {
    // The wall, seen from above and its towers from the side, as in an old drawing. It is built from the top, both ways.
    const n = 72, there = (i: number) => Math.abs(((i / n + 0.5) % 1) - 0.5) * 2 <= part;
    for (let i = 0; i < n; i++) {
      if (!there(i)) continue;
      const gate = i % (n / 4) === n / 8, tower = i % 3 === 0;
      g.save();
      g.rotate((i / n) * TURN);
      g.translate(0, -r);
      const wide = (TURN * r) / n;
      if (gate) {
        // Of Khorasan, of Basra, of Kufa and of Syria: a high arch under a green dome, and a lamp inside.
        g.fillStyle = SHADE;
        g.fillRect(-wide * 0.95, -wide * 1.45, wide * 1.9, wide * 1.45);
        g.fillStyle = BRICK;
        g.fillRect(-wide * 0.88, -wide * 1.4, wide * 1.76, wide * 1.36);
        g.fillStyle = TILE;
        g.beginPath();
        g.moveTo(-wide * 0.7, -wide * 1.4);
        g.bezierCurveTo(-wide * 0.8, -wide * 2.1, -wide * 0.2, -wide * 2.35, 0, -wide * 2.75);
        g.bezierCurveTo(wide * 0.2, -wide * 2.35, wide * 0.8, -wide * 2.1, wide * 0.7, -wide * 1.4);
        g.fill();
        g.fillStyle = "#123743";
        g.beginPath();
        arch(g, 0, wide * 0.95, wide * 1.2);
        g.fill();
        g.globalAlpha = 0.72 + 0.28 * Math.sin(t * 2.3 + i);
        disc(g, 0, -wide * 0.5, wide * 0.15, LAMP);
        g.globalAlpha = 1;
      } else if (Math.abs((i % (n / 4)) - n / 8) > 1 || tower) {
        const high = tower ? wide * 0.86 : wide * 0.52;
        g.fillStyle = tower ? BRICK : "#c49a60";
        g.fillRect(tower ? -wide * 0.34 : -wide * 0.5, -high, tower ? wide * 0.68 : wide, high);
        // Its teeth, and a line of tiles at its foot.
        for (let k = -1; k <= 1; k++) g.fillRect(k * wide * (tower ? 0.25 : 0.33) - wide * 0.09, -high - wide * 0.15, wide * 0.18, wide * 0.16);
        g.fillStyle = TILE;
        g.fillRect(-wide * 0.5, -wide * 0.17, wide, wide * 0.12);
      }
      g.restore();
    }
    // The ditch before the wall, with the water of the river in it.
    g.lineCap = "butt";
    for (const [far, wide, color, strong] of [[7, 4.5, "#3fb4bb", 0.55], [7, 1.2, "#dff4f2", 0.6]] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.globalAlpha = strong;
      if (wide < 2) {
        g.setLineDash([16, 22]);
        g.lineDashOffset = -t * 9;
      }
      g.beginPath();
      g.arc(0, 0, r - far, -Math.PI / 2 - Math.PI * part, -Math.PI / 2 + Math.PI * part);
      g.stroke();
    }
    g.setLineDash([]);
    g.lineDashOffset = 0;
    g.globalAlpha = 1;
  },
};
