// What each page planet carries, so it looks like its name (Yasser, 17 December 2026: "the planets, make them suit
// their names: redesign them to add something that suits the name of each planet"). Each page has its own surface,
// its own colour and one small thing round it, drawn with plain three.js shapes:
//   projects       a dashed building ring with three milestone blocks on it
//   chat           speech bubbles on their orbits
//   teams, users   a crew of small moons holding one ring
//   dashboard      a gauge: a 270° dial, its needle arc and ticks
//   reports        a crown of bars rising and falling like a chart
//   announcements  beacon rings going out from it
//   my-tasks       tick marks on an orbit
//   performance    a comet climbing, with its trail
//   ratings        five stars round it, twinkling
//   admin/advanced a slow cog ring
//   audit          a scanning band moving up and down over it
//   monitoring     a radar: rings and a turning sweep
//   inbox/requests envelopes on their orbits
//   quick-actions  lightning bolts going round fast
//   bugs           little bugs crawling over it
// Everything is in the planet's own group, so it grows, hides and lights up with it. Nothing here reads the page.

import * as THREE from "three";

export type GearKind =
  | "blueprint"
  | "chat"
  | "crew"
  | "gauge"
  | "bars"
  | "beacon"
  | "checks"
  | "trail"
  | "stars"
  | "cogs"
  | "scan"
  | "radar"
  | "letter"
  | "sparks"
  | "bugs";

/** A page planet's look: its surface (0 bands, 1 land and seas, 2 ice), its colour (one of the six) and its gear. */
export interface Look {
  kind: number;
  tone: number;
  gear: GearKind;
}

export const LOOK: Record<string, Look> = {
  projects: { kind: 0, tone: 2, gear: "blueprint" },
  chat: { kind: 1, tone: 4, gear: "chat" },
  teams: { kind: 1, tone: 3, gear: "crew" },
  users: { kind: 2, tone: 3, gear: "crew" },
  dashboard: { kind: 2, tone: 1, gear: "gauge" },
  reports: { kind: 0, tone: 0, gear: "bars" },
  announcements: { kind: 0, tone: 1, gear: "beacon" },
  "my-tasks": { kind: 2, tone: 2, gear: "checks" },
  performance: { kind: 1, tone: 5, gear: "trail" },
  ratings: { kind: 0, tone: 1, gear: "stars" },
  admin: { kind: 2, tone: 2, gear: "cogs" },
  advanced: { kind: 2, tone: 0, gear: "cogs" },
  audit: { kind: 1, tone: 0, gear: "scan" },
  monitoring: { kind: 1, tone: 2, gear: "radar" },
  inbox: { kind: 2, tone: 4, gear: "letter" },
  requests: { kind: 2, tone: 4, gear: "letter" },
  "quick-actions": { kind: 0, tone: 1, gear: "sparks" },
  bugs: { kind: 1, tone: 1, gear: "bugs" },
};

export interface Gear {
  group: THREE.Group;
  /** Its materials: the scene sets their colour and blending with the theme. `dim` ones are drawn fainter. */
  mats: { mat: THREE.MeshBasicMaterial; dim: boolean }[];
  /** Moves it: t in seconds, hi 0–1 (the planet is in focus or under the mouse), face turns a shape to the camera. */
  tick(t: number, hi: number, face: (o: THREE.Object3D) => void): void;
}

type Keep = <T extends { dispose(): void }>(x: T) => T;

/** A ring with only some of its pieces: `n` dashes, each `fill` (0–1) of its share. */
function dashedRing(inner: number, outer: number, n: number, fill: number, start = 0, length = Math.PI * 2) {
  const per = 8;
  const g = new THREE.RingGeometry(inner, outer, n * per, 1, start, length);
  const idx = g.getIndex()!.array;
  const keepIdx: number[] = [];
  for (let i = 0; i < n * per; i++) if (i % per < Math.max(1, Math.round(fill * per))) for (let k = 0; k < 6; k++) keepIdx.push(idx[i * 6 + k]);
  g.setIndex(keepIdx);
  return g;
}

/** A five-point star, about 1 across. */
function starShape() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? 0.2 : 0.5;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}

/** A tick mark, about 1 across. */
function tickShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0.05);
  s.lineTo(-0.32, 0.22);
  s.lineTo(-0.12, 0.0);
  s.lineTo(0.36, 0.48);
  s.lineTo(0.52, 0.3);
  s.lineTo(-0.12, -0.36);
  s.closePath();
  return s;
}

/** A lightning bolt, about 1 tall. */
function boltShape() {
  const s = new THREE.Shape();
  s.moveTo(0.08, 0.5);
  s.lineTo(-0.26, -0.04);
  s.lineTo(-0.02, -0.04);
  s.lineTo(-0.12, -0.5);
  s.lineTo(0.26, 0.08);
  s.lineTo(0.02, 0.08);
  s.closePath();
  return s;
}

/** A speech bubble with its tail, about 1 across. */
function bubbleShape() {
  const s = new THREE.Shape();
  const w = 0.5, h = 0.32, c = 0.16;
  s.moveTo(-w + c, h);
  s.lineTo(w - c, h);
  s.quadraticCurveTo(w, h, w, h - c);
  s.lineTo(w, -h + c);
  s.quadraticCurveTo(w, -h, w - c, -h);
  s.lineTo(-0.1, -h);
  s.lineTo(-0.3, -h - 0.2);
  s.lineTo(-0.26, -h);
  s.lineTo(-w + c, -h);
  s.quadraticCurveTo(-w, -h, -w, -h + c);
  s.lineTo(-w, h - c);
  s.quadraticCurveTo(-w, h, -w + c, h);
  return s;
}

/** An envelope's face with its flap drawn as a gap, about 1 across. */
function envelopeShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.32);
  s.lineTo(0.5, -0.32);
  s.lineTo(0.5, 0.32);
  s.lineTo(-0.5, 0.32);
  s.closePath();
  const flap = new THREE.Path();
  flap.moveTo(-0.4, 0.26);
  flap.lineTo(0.4, 0.26);
  flap.lineTo(0, -0.04);
  flap.closePath();
  s.holes.push(flap);
  return s;
}

/** A cog ring: `teeth` teeth between `root` and `tip`, a hole of `hole`. */
function cogShape(hole: number, root: number, tip: number, teeth: number) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = [
      [a, root],
      [a + step * 0.12, tip],
      [a + step * 0.45, tip],
      [a + step * 0.57, root],
    ];
    pts.forEach(([ang, rr], j) => {
      if (i === 0 && j === 0) s.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else s.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    });
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(h);
  return s;
}

/** A ring part whose see-through grows along it (for trails and the radar sweep): alpha from 0 to `top`. */
function fadingArc(inner: number, outer: number, length: number, top: number) {
  const g = new THREE.RingGeometry(inner, outer, 48, 1, 0, length);
  const pos = g.getAttribute("position");
  const col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getY(i), pos.getX(i));
    const f = Math.max(0, Math.min(1, (a < -0.001 ? a + Math.PI * 2 : a) / length));
    col.set([1, 1, 1, f * f * top], i * 4);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 4));
  return g;
}

export function buildGear(gear: GearKind, size: number, keep: Keep): Gear {
  // A little wider than the planet's own size, so its gear reads on the whole map too.
  const r = size * 1.15;
  const group = new THREE.Group();
  const mats: Gear["mats"] = [];
  const mat = (dim = false, opts: THREE.MeshBasicMaterialParameters = {}) => {
    const m = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...opts }));
    mats.push({ mat: m, dim });
    return m;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group) => {
    const x = new THREE.Mesh(keep(g), m);
    parent.add(x);
    return x;
  };
  /** A flat orbit, tipped like a ring round a planet. */
  const orbit = (tipX: number, tipZ = 0) => {
    const o = new THREE.Group();
    o.rotation.set(Math.PI / 2 - tipX, 0, tipZ);
    group.add(o);
    return o;
  };
  let tick: Gear["tick"] = () => {};

  switch (gear) {
    case "blueprint": {
      const o = orbit(0.38);
      const dashes = mesh(dashedRing(r * 1.52, r * 1.64, 32, 0.55), mat());
      mesh(new THREE.RingGeometry(r * 1.36, r * 1.375, 96), mat(true), o);
      o.add(dashes);
      const blocks = [0, 1, 2].map((i) => {
        const b = mesh(new THREE.BoxGeometry(r * 0.2, r * 0.2, r * 0.2), mat(), o);
        b.userData.a = (i * Math.PI * 2) / 3;
        return b;
      });
      tick = (t, hi) => {
        dashes.rotation.z = t * 0.12;
        blocks.forEach((b) => {
          const a = b.userData.a + t * 0.25;
          b.position.set(Math.cos(a) * r * 1.585, Math.sin(a) * r * 1.585, 0);
          b.rotation.set(t * 0.7, t * 0.5, 0);
          b.scale.setScalar(1 + hi * 0.25);
        });
      };
      break;
    }
    case "chat": {
      const orbits = [orbit(0.5, 0.3), orbit(0.9, -0.6)];
      orbits.forEach((o) => mesh(new THREE.RingGeometry(r * 1.6, r * 1.612, 96), mat(true), o));
      const shape = keep(new THREE.ShapeGeometry(bubbleShape(), 6));
      const bubbles = [0, 1, 2].map((i) => {
        const b = new THREE.Mesh(shape, mat());
        b.scale.setScalar(r * (i === 1 ? 0.62 : 0.5));
        b.scale.x *= i === 2 ? -1 : 1;
        orbits[i % 2].add(b);
        b.userData.a = i * 2.1;
        return b;
      });
      tick = (t, hi, face) => {
        bubbles.forEach((b, i) => {
          const a = b.userData.a + t * (0.32 + i * 0.06);
          b.position.set(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, 0);
          face(b);
          const s = r * (i === 1 ? 0.62 : 0.5) * (1 + hi * 0.2 + Math.sin(t * 2 + i) * 0.04);
          b.scale.set(i === 2 ? -s : s, s, s);
        });
      };
      break;
    }
    case "crew": {
      const o = orbit(0.42, 0.15);
      mesh(new THREE.RingGeometry(r * 1.52, r * 1.535, 96), mat(true), o);
      const ball = keep(new THREE.SphereGeometry(1, 16, 12));
      const crew = [0, 1, 2, 3, 4].map((i) => {
        const b = new THREE.Mesh(ball, mat());
        b.scale.setScalar(r * (i === 0 ? 0.17 : 0.13));
        o.add(b);
        return b;
      });
      tick = (t, hi) => {
        crew.forEach((b, i) => {
          const a = t * 0.22 + (i * Math.PI * 2) / crew.length;
          b.position.set(Math.cos(a) * r * 1.53, Math.sin(a) * r * 1.53, 0);
          b.scale.setScalar(r * (i === 0 ? 0.17 : 0.13) * (1 + hi * 0.25));
        });
      };
      break;
    }
    case "gauge": {
      // Facing us, like a dial: its track, the filled part and its ticks, open at the bottom.
      const dial = new THREE.Group();
      group.add(dial);
      const from = -Math.PI * 0.25, span = Math.PI * 1.5;
      mesh(new THREE.RingGeometry(r * 1.38, r * 1.5, 90, 1, from, span), mat(true), dial);
      const fill = new THREE.RingGeometry(r * 1.38, r * 1.5, 90, 1, from, span);
      mesh(fill, mat(), dial);
      mesh(dashedRing(r * 1.56, r * 1.68, 12, 0.22, from, span), mat(true), dial);
      const needle = mesh(new THREE.SphereGeometry(r * 0.11, 12, 8), mat(), dial);
      tick = (t, hi, face) => {
        face(dial);
        // The dial fills from its right end (the start of the arc) round to the left; how far moves slowly.
        const f = 0.62 + 0.14 * Math.sin(t * 0.6) + hi * 0.12;
        const n = Math.round(90 * f);
        fill.setDrawRange(0, n * 6);
        const a = from + span * (n / 90);
        needle.position.set(Math.cos(a) * r * 1.435, Math.sin(a) * r * 1.435, 0);
      };
      break;
    }
    case "bars": {
      const box = keep(new THREE.BoxGeometry(1, 1, 1));
      const m = mat();
      const bars = Array.from({ length: 22 }, (_, i) => {
        const b = new THREE.Mesh(box, m);
        const a = (i * Math.PI * 2) / 22;
        b.userData.a = a;
        b.position.set(Math.cos(a) * r * 1.3, 0, Math.sin(a) * r * 1.3);
        b.rotation.y = -a;
        group.add(b);
        return b;
      });
      tick = (t, hi) => {
        bars.forEach((b, i) => {
          const h = r * (0.18 + 0.32 * (0.5 + 0.5 * Math.sin(t * 1.1 + i * 0.9) * Math.cos(i * 0.37)) + hi * 0.12);
          b.scale.set(r * 0.09, h, r * 0.09);
          b.position.y = h / 2 - r * 0.05;
        });
        group.rotation.y = t * 0.1;
      };
      break;
    }
    case "beacon": {
      const waves = new THREE.Group();
      group.add(waves);
      const ring = keep(new THREE.RingGeometry(1, 1.05, 96));
      const rings = [0, 1, 2].map(() => {
        const w = new THREE.Mesh(ring, mat());
        waves.add(w);
        return w;
      });
      tick = (t, hi, face) => {
        face(waves);
        rings.forEach((w, i) => {
          const p = (t * 0.35 + i / 3) % 1;
          w.scale.setScalar(r * (1.15 + p * 1.3));
          (w.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (0.5 + hi * 0.4);
        });
      };
      break;
    }
    case "checks": {
      const o = orbit(0.45, -0.2);
      mesh(new THREE.RingGeometry(r * 1.55, r * 1.562, 96), mat(true), o);
      const shape = keep(new THREE.ShapeGeometry(tickShape()));
      const ticks = [0, 1, 2, 3].map((i) => {
        const k = new THREE.Mesh(shape, mat());
        k.userData.a = (i * Math.PI) / 2;
        o.add(k);
        return k;
      });
      tick = (t, hi, face) => {
        ticks.forEach((k, i) => {
          const a = k.userData.a + t * 0.28;
          k.position.set(Math.cos(a) * r * 1.555, Math.sin(a) * r * 1.555, 0);
          face(k);
          k.scale.setScalar(r * 0.44 * (1 + hi * 0.25 + 0.06 * Math.sin(t * 2.4 + i)));
        });
      };
      break;
    }
    case "trail": {
      const o = orbit(0.25, 0.45);
      const spin = new THREE.Group();
      o.add(spin);
      const len = Math.PI * 0.9;
      mesh(fadingArc(r * 1.48, r * 1.62, len, 0.95), mat(false, { vertexColors: true }), spin);
      const head = mesh(new THREE.SphereGeometry(r * 0.15, 16, 12), mat(), spin);
      head.position.set(Math.cos(len) * r * 1.55, Math.sin(len) * r * 1.55, 0);
      mesh(dashedRing(r * 1.86, r * 1.875, 30, 0.4), mat(true), o);
      tick = (t, hi) => {
        spin.rotation.z = t * 0.55;
        head.scale.setScalar(1 + hi * 0.3 + 0.1 * Math.sin(t * 3));
      };
      break;
    }
    case "stars": {
      const o = orbit(0.4, 0.1);
      mesh(new THREE.RingGeometry(r * 1.58, r * 1.592, 96), mat(true), o);
      const shape = keep(new THREE.ShapeGeometry(starShape()));
      const stars = [0, 1, 2, 3, 4].map((i) => {
        const s = new THREE.Mesh(shape, mat());
        s.userData.a = (i * Math.PI * 2) / 5;
        o.add(s);
        return s;
      });
      tick = (t, hi, face) => {
        stars.forEach((s, i) => {
          const a = s.userData.a + t * 0.18;
          s.position.set(Math.cos(a) * r * 1.585, Math.sin(a) * r * 1.585, 0);
          face(s);
          s.rotateZ(t * 0.4 + i);
          s.scale.setScalar(r * 0.52 * (1 + hi * 0.25 + 0.12 * Math.sin(t * 3 + i * 1.7)));
        });
      };
      break;
    }
    case "cogs": {
      const o = orbit(0.36);
      const cog = mesh(new THREE.ShapeGeometry(cogShape(r * 1.36, r * 1.5, r * 1.68, 22), 2), mat(), o);
      mesh(new THREE.RingGeometry(r * 1.24, r * 1.255, 96), mat(true), o);
      tick = (t, hi) => {
        cog.rotation.z = t * (0.12 + hi * 0.25);
      };
      break;
    }
    case "scan": {
      // A band going up and down over it, like a scanner reading it; and a thin orbit round it.
      const band = mesh(new THREE.RingGeometry(0.97, 1.08, 96), mat());
      const o = orbit(0.3);
      mesh(dashedRing(r * 1.5, r * 1.515, 48, 0.6), mat(true), o);
      tick = (t, hi) => {
        const lat = Math.sin(t * (0.8 + hi * 0.6)) * 1.05;
        const rr = Math.cos(lat) * r * 1.04;
        band.position.y = Math.sin(lat) * r * 1.04;
        band.rotation.x = -Math.PI / 2;
        band.scale.setScalar(Math.max(0.001, rr));
      };
      break;
    }
    case "radar": {
      const dish = new THREE.Group();
      group.add(dish);
      mesh(new THREE.RingGeometry(r * 1.45, r * 1.465, 96), mat(true), dish);
      mesh(new THREE.RingGeometry(r * 1.9, r * 1.912, 96), mat(true), dish);
      const sweep = new THREE.Group();
      dish.add(sweep);
      mesh(fadingArc(r * 1.12, r * 1.9, Math.PI * 0.5, 0.55), mat(false, { vertexColors: true }), sweep);
      const blip = mesh(new THREE.CircleGeometry(r * 0.1, 12), mat(), dish);
      blip.position.set(Math.cos(2.2) * r * 1.62, Math.sin(2.2) * r * 1.62, 0);
      tick = (t, hi, face) => {
        face(dish);
        const a = -t * (0.9 + hi * 0.6);
        sweep.rotation.z = a;
        // The blip lights up as the sweep passes it, then fades.
        const since = ((2.2 - (a + Math.PI * 0.5)) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        (blip.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - since / 2.5);
      };
      break;
    }
    case "letter": {
      const o = orbit(0.55, 0.35);
      mesh(new THREE.RingGeometry(r * 1.58, r * 1.592, 96), mat(true), o);
      const shape = keep(new THREE.ShapeGeometry(envelopeShape()));
      const notes = [0, 1].map((i) => {
        const e = new THREE.Mesh(shape, mat());
        e.userData.a = i * Math.PI;
        o.add(e);
        return e;
      });
      tick = (t, hi, face) => {
        notes.forEach((e, i) => {
          const a = e.userData.a + t * 0.3;
          e.position.set(Math.cos(a) * r * 1.585, Math.sin(a) * r * 1.585, 0);
          face(e);
          e.rotateZ(Math.sin(t * 1.3 + i) * 0.15);
          e.scale.setScalar(r * 0.6 * (1 + hi * 0.2));
        });
      };
      break;
    }
    case "sparks": {
      const o = orbit(0.5, -0.3);
      mesh(dashedRing(r * 1.55, r * 1.565, 24, 0.5), mat(true), o);
      const shape = keep(new THREE.ShapeGeometry(boltShape()));
      const bolts = [0, 1, 2].map((i) => {
        const b = new THREE.Mesh(shape, mat());
        b.userData.a = (i * Math.PI * 2) / 3;
        o.add(b);
        return b;
      });
      tick = (t, hi, face) => {
        bolts.forEach((b, i) => {
          const a = b.userData.a + t * (0.9 + hi * 0.8);
          b.position.set(Math.cos(a) * r * 1.56, Math.sin(a) * r * 1.56, 0);
          face(b);
          b.scale.setScalar(r * 0.6 * (1 + hi * 0.2));
          // A quick flicker, like a spark.
          (b.material as THREE.MeshBasicMaterial).opacity = 0.65 + 0.35 * (Math.sin(t * 11 + i * 4) > -0.6 ? 1 : 0);
        });
      };
      break;
    }
    case "bugs": {
      const ball = keep(new THREE.SphereGeometry(1, 12, 8));
      const m = mat();
      const bugs = Array.from({ length: 6 }, (_, i) => {
        const path = new THREE.Group();
        path.rotation.set(i * 1.1, i * 0.7, i * 0.45);
        group.add(path);
        const b = new THREE.Mesh(ball, m);
        b.scale.set(r * 0.08, r * 0.055, r * 0.13);
        path.add(b);
        return { path, b, speed: 0.25 + (i % 3) * 0.12, at: i * 1.3 };
      });
      tick = (t, hi) => {
        bugs.forEach(({ b, speed, at }) => {
          const a = at + t * speed * (1 + hi);
          b.position.set(0, Math.sin(a) * r * 1.03, Math.cos(a) * r * 1.03);
          // Head along the way it crawls, with a little wiggle.
          b.rotation.x = -(a + Math.PI / 2) + Math.sin(t * 9 + at) * 0.25;
        });
      };
      break;
    }
  }
  return { group, mats, tick };
}
