// Now and then a shooting star crosses the sky behind the planets. On the website it is drawn on the page's flat canvas
// (scenes/galaxy.ts); here on the graphics card, between space and the planets.
import { program, type GL } from "@/shared/space/card";

/** One corner of the strip that a star and its tail are drawn on, in points from the left top. */
const AT = `
uniform vec2 uScreen;
uniform vec4 uStar;
uniform vec4 uHow;
out vec2 q;
void main() {
  q = vec2(mix(-uHow.x - 1.0, uHow.y, float(gl_VertexID & 1)), (float(gl_VertexID >> 1) * 2.0 - 1.0) * uHow.y);
  vec2 p = uStar.xy + uStar.zw * q.x + vec2(-uStar.w, uStar.z) * q.y;
  gl_Position = vec4(p / uScreen * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
/** Its tail, pointed and from white over blue to violet, and the light round its head. */
const IN = `
uniform vec4 uHow;
in vec2 q;
out vec4 color;
void main() {
  float back = clamp(-q.x / uHow.x, 0.0, 1.0), wide = uHow.z * (1.0 - back);
  vec4 tail = back < 0.15 ? mix(vec4(0.92, 0.95, 1.0, 1.0), vec4(0.67, 0.75, 1.0, 0.55), back / 0.15) : mix(vec4(0.67, 0.75, 1.0, 0.55), vec4(0.47, 0.35, 1.0, 0.0), (back - 0.15) / 0.85);
  tail.a *= q.x > 0.0 ? 0.0 : clamp(wide - abs(q.y) + 0.5, 0.0, 1.0);
  float far = min(1.0, length(q) / uHow.y);
  vec4 glow = far < 0.2 ? mix(vec4(1.0), vec4(0.78, 0.84, 1.0, 0.5), far / 0.2) : mix(vec4(0.78, 0.84, 1.0, 0.5), vec4(0.47, 0.47, 1.0, 0.0), (far - 0.2) / 0.8);
  vec4 c = vec4(tail.rgb * tail.a, tail.a);
  color = (vec4(glow.rgb * glow.a, glow.a) + c * (1.0 - glow.a)) * uHow.w;
}`;

interface Star {
  x: number;
  y: number;
  /** Which way, and how fast. */
  to: [number, number];
  fast: number;
  age: number;
  life: number;
  size: number;
}
const soft = (x: number, a: number, b: number) => {
  const v = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return v * v * (3 - 2 * v);
};

export function makeComets(gl: GL) {
  // Without it the sky is only quieter.
  const strip = program(gl, AT, IN, () => {});
  let star: Star | null = null, next = 3 + Math.random() * 5;
  return {
    /** True while one is on its way. */
    draw(dt: number, w: number, h: number, bright: number) {
      if (!strip.ready() || !dt) return false;
      if (!star && (next -= dt) < 0) {
        next = 7 + Math.random() * 11;
        const down = 0.32 + Math.random() * 0.3, way = Math.random() > 0.5 ? 1 : -1, part = -0.05 + 0.5 * Math.random();
        star = { x: w * (way > 0 ? part : 1 - part), y: h * 0.45 * Math.random(), to: [Math.cos(down) * way, Math.sin(down)], fast: (620 + 500 * Math.random()) * (Math.min(w, h) < 600 ? 0.7 : 1), age: 0, life: 0.9 + 0.6 * Math.random(), size: 0.7 + 0.5 * Math.random() };
      }
      if (!star) return false;
      star.age += dt;
      star.x += star.to[0] * star.fast * dt;
      star.y += star.to[1] * star.fast * dt;
      const { x, y, to, fast, age, life, size } = star;
      if (age > life) star = null;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      strip.use({ uScreen: [w, h], uStar: [x, y, ...to], uHow: [Math.max(1, fast * Math.min(0.24, age) * size), 9 * size, 1.5 * size, soft(age, 0, 0.12) * (1 - soft(age, life * 0.45, life)) * bright] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    },
  };
}
