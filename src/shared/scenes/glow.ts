// The board's light (Yasser's video of 30 December 2026: a planner on a dark laptop, with a green light behind its tiles).
// Its colour is the person's own when they chose one (shared/lib/glow-colour.ts), and changes while it moves.
// Near black, and a few large lights that wander over it slowly; the tiles of the page are glass, so they go dark and
// bright as the light passes under them. The gaps between the tiles stay dark (app/world-glow.css).
import { tinted } from "@/shared/lib/glow-colour";
import { between, ease, type MakePainter, type Point, TURN } from "./stage";

/** One light: where it wanders round (parts of the screen), how far, how large, how strong, and its own two clocks. */
interface Light {
  x: number;
  y: number;
  far: [number, number];
  size: number;
  strong: number;
  turns: [number, number];
  from: number;
}
const LIGHTS: Light[] = [
  // The bright one, behind the day's tile, on the reading side.
  { x: 0.12, y: 0.12, far: [0.12, 0.1], size: 0.42, strong: 1, turns: [67, 53], from: 0.4 },
  // Its answer across the page, at the foot.
  { x: 0.86, y: 0.92, far: [0.16, 0.13], size: 0.46, strong: 0.95, turns: [79, 61], from: 2.1 },
  { x: 0.5, y: 0.55, far: [0.3, 0.26], size: 0.3, strong: 0.42, turns: [97, 71], from: 4.2 },
  { x: 0.2, y: 0.85, far: [0.18, 0.12], size: 0.3, strong: 0.36, turns: [59, 83], from: 1.2 },
  { x: 0.8, y: 0.2, far: [0.14, 0.16], size: 0.26, strong: 0.3, turns: [73, 47], from: 5.3 },
];

/** The ground without light, which stays nearly black, and then the light from its far edge to its middle, in the green it came in. */
const NIGHT = [0.026, 0.05, 0.066] as const;
const TONES = [[0.03, 0.118, 0.094], [0.082, 0.3, 0.152], [0.255, 0.64, 0.29], [0.34, 0.73, 0.36]] as const;

const SHADER = `
uniform vec3 uTones[4];
uniform vec3 uLights[5];
uniform float uStrong[5];
uniform vec3 uPress;
void main() {
  // The edges of the lights are not round: the ground they fall on bends them a little, and slowly.
  vec2 p = at + 46.0 * vec2(sin(at.y * 0.0052 + uTime * 0.09) + 0.5 * sin(at.y * 0.013 - uTime * 0.05), cos(at.x * 0.0041 - uTime * 0.07) + 0.5 * cos(at.x * 0.011 + uTime * 0.06));
  float f = 0.0;
  for (int i = 0; i < 5; i++) {
    float d = distance(p, uLights[i].xy) / uLights[i].z;
    f += uStrong[i] * exp(-d * d * 1.7);
  }
  // A press: a ring of light that opens and is gone.
  float ring = (distance(at, uPress.xy) - uPress.z * 520.0) / 70.0;
  f += 0.34 * exp(-ring * ring) * (1.0 - uPress.z) * step(0.001, uPress.z);
  vec3 c = mix(vec3(${NIGHT.map((v) => v.toFixed(3)).join(", ")}), uTones[0], smoothstep(0.0, 0.3, f));
  c = mix(c, uTones[1], smoothstep(0.2, 0.62, f));
  c = mix(c, uTones[2], smoothstep(0.52, 1.02, f));
  c = mix(c, uTones[3], smoothstep(0.98, 1.5, f));
  // Fine grain, so that such slow changes of light show no steps.
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016;
  color = vec4(c, 1.0);
}`;

export const glow: MakePainter = ({ w, h, small, mirror, place, pane }) => {
  // On the sign-in page there are no tiles to read through: the light is a little lower there.
  const power = place === "door" ? 0.82 : 1;
  const wide = Math.max(w, h * 0.9);
  const where = (l: Light, t: number) => {
    const x = l.x + l.far[0] * Math.sin((t / l.turns[0]) * TURN + l.from), y = l.y + l.far[1] * Math.cos((t / l.turns[1]) * TURN + l.from * 1.7);
    return { x: (mirror ? 1 - x : x) * w, y: y * h, r: l.size * wide * (small ? 1.25 : 1) };
  };
  const glass = pane(SHADER.replace("uniform float uStrong[5];", `const float uStrong[5] = float[5](${LIGHTS.map((l) => (l.strong * power).toFixed(3)).join(", ")});`));
  let press: (Point & { age: number }) | null = null;

  return {
    back(g) {
      if (glass) return;
      // Without a graphics card: the same lights, standing still.
      g.fillStyle = "#07100f";
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "lighter";
      const light = tinted([0.275, 0.667, 0.306]).map((v) => Math.round(v * 255)).join(" ");
      for (const l of LIGHTS) {
        const { x, y, r } = where(l, 30);
        const soft = g.createRadialGradient(x, y, 0, x, y, r * 1.25);
        for (const [stop, much] of [[0, 1], [0.35, 0.62], [0.7, 0.16], [1, 0]] as const) soft.addColorStop(stop, `rgb(${light} / ${(much * l.strong * power * 0.8).toFixed(3)})`);
        g.fillStyle = soft;
        g.fillRect(0, 0, w, h);
      }
      g.globalCompositeOperation = "source-over";
    },
    front(_, t, dt) {
      if (!glass) return;
      if (press && (press.age += dt / 1.1) >= 1) press = null;
      const grown = press ? ease(press.age, -0.25, 1) : 0;
      glass.draw({
        uTime: t,
        "uTones[0]": TONES.flatMap((c) => tinted(c)),
        "uLights[0]": LIGHTS.flatMap((l) => Object.values(where(l, t))),
        uPress: press ? [press.x, press.y, between(grown, 0.002, 1)] : [0, 0, 0],
      });
    },
    press: (at) => {
      if (at) press = { ...at, age: 0 };
    },
  };
};
