// A small path tracer: light is followed backwards from the eye, through glass and off every surface, as in a photograph.
// A scene file (mafia.glsl, baghdad.glsl) says what there is: `map` (distance and material), `look` (what a material is made of),
// `inside` (what a point is inside of: air, glass, a drink), `lamp` (a point on the light of this layer) and `sky`.
// trace.mjs runs it on the graphics card, once for each light, and keeps the pictures (public/scenes).
precision highp float;
precision highp int;
uniform vec2 uSize, uLens;
uniform vec3 uEye, uAim;
uniform float uZoom;
uniform int uSeed, uEach;
// uLight: the light of this picture. A number that trace.mjs writes in, so that each program holds only what it needs.
uniform sampler2D uSum;
out vec4 sum;

const float PI = 3.14159265;
uint state;
float rand() {
  state = state * 747796405u + 2891336453u;
  uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float((w >> 22u) ^ w) / 4294967296.0;
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float rod(vec3 p, float h, float r, float e) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h) + e; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }
float line(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
float ring(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

/** Some way off a rough surface. */
vec3 around(vec3 n) {
  float a = rand() * 2.0 * PI, z = rand() * 2.0 - 1.0, r = sqrt(max(0.0, 1.0 - z * z));
  return normalize(n + vec3(r * cos(a), r * sin(a), z) * 0.9999);
}

/** What a surface is: how it throws light back. `kind` 0: a solid thing, 1: clear (glass, a drink, ice), 2: thin and lets light through. */
struct Stuff { vec3 color; float rough; float shine; float metal; int kind; vec3 glow; vec3 through; };
struct Medium { float n; vec3 eats; };

vec3 normal(vec3 p);

//SCENE

vec3 normal(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.00035;
  int m;
  return normalize(e.xyy * map(p + e.xyy, m) + e.yyx * map(p + e.yyx, m) + e.yxy * map(p + e.yxy, m) + e.xxx * map(p + e.xxx, m));
}
// From here on only what follows light; the pictures from 8 on are only what things are, and a scene may have no more than those.
#if uLight < 8
/** How far to the next surface; -1: none. */
float march(vec3 o, vec3 d, float far, out int m) {
  float t = 0.0;
  for (int i = 0; i < 260; i++) {
    float s = abs(map(o + d * t, m));
    if (s < 0.00018 + t * 0.00006) return t;
    t += s * 0.9;
    if (t > far) break;
  }
  return -1.0;
}
/** What is left of the light between two points. Clear things only dim it. */
vec3 open_(vec3 o, vec3 d, float far) {
  float t = 0.002;
  int m;
  for (int i = 0; i < 200; i++) {
    float s = solid(o + d * t, m);
    if (s < 0.00025) return vec3(0.0);
    t += s * 0.92;
    if (t > far) break;
  }
  return veil(o, d, far);
}
vec3 glossy(vec3 v, vec3 n, float rough) {
  float a = rough * rough, u = rand(), f = rand() * 2.0 * PI;
  float c = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), s = sqrt(max(0.0, 1.0 - c * c));
  vec3 up = abs(n.z) < 0.99 ? vec3(0, 0, 1) : vec3(1, 0, 0), x = normalize(cross(up, n)), y = cross(n, x);
  return normalize(x * s * cos(f) + y * s * sin(f) + n * c);
}
/** The light that a lamp throws on a rough surface, with its shine. */
vec3 shaded(Stuff s, vec3 n, vec3 v, vec3 l) {
  float nl = max(0.0, dot(n, l)), nv = max(0.001, dot(n, v));
  if (nl <= 0.0) return vec3(0.0);
  vec3 h = normalize(l + v);
  float a = max(0.02, s.rough * s.rough), nh = max(0.0, dot(n, h)), q = nh * nh * (a * a - 1.0) + 1.0;
  float D = a * a / (PI * q * q), k = a * 0.5, G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
  vec3 f0 = mix(vec3(s.shine), s.color, s.metal), F = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(h, v)), 5.0);
  return ((1.0 - F) * (1.0 - s.metal) * s.color / PI + F * D * G) * nl;
}

vec3 path(vec3 o, vec3 d) {
  vec3 got = vec3(0.0), left = vec3(1.0);
  bool straight = true;
  for (int bounce = 0; bounce < 9; bounce++) {
    int m;
    float t = march(o, d, FAR, m);
    vec3 p = o + d * (t < 0.0 ? FAR : t);
    if (t < 0.0) { got += left * sky(o, d, straight); break; }
    left *= exp(-inside(o + d * min(t * 0.5, 0.004)).eats * t);
    vec3 n = normal(p);
    if (dot(n, d) > 0.0) n = -n;
    Stuff s = look(m, p, n, d);
    if (straight || bounce == 0) got += left * min(s.glow, vec3(14.0));
    if (s.kind == 1) {
      // Clear: some of it is thrown back, the rest is bent and goes on.
      Medium a = inside(p + n * 0.0011), b = inside(p - n * 0.0011);
      float eta = a.n / b.n, c = -dot(n, d), k = 1.0 - eta * eta * (1.0 - c * c), f = 1.0;
      if (k > 0.0) {
        float c2 = sqrt(k), r1 = (a.n * c - b.n * c2) / (a.n * c + b.n * c2), r2 = (b.n * c - a.n * c2) / (b.n * c + a.n * c2);
        f = 0.5 * (r1 * r1 + r2 * r2);
      }
      if (rand() < f) { d = reflect(d, n); o = p + n * 0.0011; }
      else { d = normalize(eta * d + (eta * c - sqrt(max(k, 0.0))) * n); o = p - n * 0.0011; }
      continue;
    }
    if (s.kind == 2 && rand() < 0.35) {
      left *= s.through / 0.35;
      n = -n;
      o = p + n * 0.007;
      d = around(n);
      straight = false;
      continue;
    }
    o = p + n * 0.0009;
    // Straight to the lamp of this layer.
    vec3 much, to;
    float far;
    lamp(p, to, far, much);
    if (dot(n, to) > 0.0 && dot(much, much) > 0.0) got += min(left * shaded(s, n, -d, to) * much * open_(o, to, far), vec3(9.0));
    // And on, off the surface: from its shine, or from its colour.
    vec3 f0 = mix(vec3(s.shine), s.color, s.metal), F = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(n, -d)), 5.0) * (1.0 - s.rough * 0.8);
    float chance = clamp(max(F.r, max(F.g, F.b)), 0.08, 0.96);
    if (s.metal > 0.5 || rand() < chance) {
      vec3 h = glossy(-d, n, s.rough);
      d = reflect(d, h);
      if (dot(d, n) <= 0.0) break;
      left *= F / (s.metal > 0.5 ? 1.0 : chance);
      straight = s.rough < 0.12;
    } else {
      d = around(n);
      left *= s.color * (1.0 - F) / (1.0 - chance);
      straight = false;
    }
    float stay = min(0.97, max(left.r, max(left.g, left.b)));
    if (bounce > 2) { if (rand() > stay) break; left /= stay; }
  }
  return got;
}
#endif

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  state = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(uSeed) * 26699u + 1u;
  rand(); rand();
  vec3 z = normalize(uAim - uEye), x = normalize(cross(vec3(0, 1, 0), z)), y = cross(z, x);
  vec4 all = texelFetch(uSum, px, 0);
  for (int i = 0; i < uEach; i++) {
    // A soft point, and a lens that is sharp at one distance.
    vec2 q = (vec2(px) + vec2(rand() + rand(), rand() + rand()) * 0.75 - 0.25 - uSize * 0.5) / uSize.y * 2.0;
    vec3 d = normalize(x * q.x + y * q.y + z * uZoom);
    float a = rand() * 2.0 * PI, r = sqrt(rand()) * uLens.x;
    vec3 o = uEye + (x * cos(a) + y * sin(a)) * r, sharp = uEye + d * (uLens.y / dot(d, z));
#if uLight >= 8
    vec3 c = plain(uEye, d);
#else
    vec3 c = path(o, normalize(sharp - o));
#endif
    if (!any(isnan(c)) && !any(isinf(c))) all += vec4(min(c, vec3(24.0)), 1.0);
  }
  sum = all;
}
