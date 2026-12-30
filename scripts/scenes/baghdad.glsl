// Baghdad from a roof on the east bank: the Tigris, the suspension bridge, and the city on the other side, with the two
// halves of the turquoise dome, a mosque, the tower and the palms. In metres; the water is y = 0. The eye looks north-west
// (z), and north-east is to the right (x): the sun comes up behind us, crosses from the left the whole day, so that all
// that stands here throws its shadow across what we see, and goes down at the left edge of the city.
// The shapes were drawn the other way round: `map`, `skin` and `lamps` turn x over first.
// It has no light of its own: the site lights it, by the hour and the weather of Baghdad (shared/scenes/baghdad.ts). Here
// is only what does not change: 8 the colours of things; 9 which way they look, and what the wind moves; 10 how far they
// are, the water, the sky; 11 how much of the sky they see, what the street lamps light, the windows; 12 to 15 whether the
// sun reaches them, at twelve hours of the day.
const float FAR = 5200.0;
const float SHORE = 268.0;
/** The bridge: from the near bank to the far one. */
const vec2 FROM = vec2(-206.0, 48.0), TO = vec2(6.0, 282.0);
const float DECK = 11.0;

float cyl(vec3 p, float h, float r) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }

/* ── A palm ── q from its foot. `fine`: near enough to see its leaves. */
float palm(vec3 q, float h, float seed, bool fine, out int m) {
  m = 5;
  float lean = 0.05 * sin(seed * 9.1), y = clamp(q.y, 0.0, h);
  q.x -= lean * y * y / h * 1.6;
  q.z -= 0.03 * cos(seed * 5.3) * y;
  float r = mix(0.30, 0.21, y / h) + (fine ? 0.035 * abs(fract(q.y * 3.6 + atan(q.z, q.x) * 0.32) - 0.5) : 0.0) + 0.16 * exp(-abs(q.y - h) * 1.5);
  float d = (length(vec3(q.x, q.y - y, q.z)) - r) * 0.8;
  vec3 c = q - vec3(0.0, h, 0.0);
  float near = length(c - vec3(0, 0.2, 0)) - 5.6;
  if (near > 0.6) return min(d, near);
  int n = fine ? 62 : 15;
  for (int i = 0; i < n; i++) {
    float u = (float(i) + 0.5) / float(n), a = float(i) * 2.39996 + seed * 7.0, up = mix(1.25, -0.75, pow(u, 0.85)) + 0.12 * sin(float(i) * 3.7 + seed), long_ = mix(3.4, 4.9, sin(u * PI)) * (0.9 + 0.2 * hash(vec2(float(i), seed)));
    vec2 f = vec2(cos(a), sin(a));
    float s = dot(c.xz, f), w = abs(dot(c.xz, vec2(-f.y, f.x)));
    if (s < -0.3 || w > 1.2) { continue; }
    float run = max(s, 0.0) / max(0.35, cos(up)), k = clamp(run / long_, 0.0, 1.0);
    // It rises, bends over, and its end hangs.
    float yy = run * sin(up) - 0.105 * run * run * (0.55 + 0.45 * cos(up));
    float wide = (fine ? 0.36 + 0.15 * hash(vec2(seed, float(i))) : 0.62) * pow(sin(PI * clamp(k * 0.93 + 0.06, 0.0, 1.0)), 0.6) * (1.0 - 0.35 * k);
    float off = abs(c.y - yy + w * w * 0.75) * 0.62 - 0.012;
    float leaf = max(off, max(w - wide, run - long_));
    // Its leaves, side by side, all pointing out.
    if (fine) leaf = max(leaf, (abs(fract((run - w * 1.3) * 7.5 + float(i) * 0.37) - 0.5) - 0.15) * 0.10);
    float rib = max(length(vec2(w, c.y - yy)) - 0.035 * (1.0 - 0.7 * k), run - long_);
    leaf = min(leaf, rib * 0.8) * 0.55;
    if (leaf < d) { d = leaf; m = 6; }
  }
  // The dates, hanging under the crown.
  if (fine) for (int i = 0; i < 5; i++) {
    float a = float(i) * 1.257 + seed;
    vec3 b = c - vec3(cos(a) * 0.75, -0.75, sin(a) * 0.75);
    float x = (length(b * vec3(1.0, 0.48, 1.0)) - 0.24 - 0.03 * sin(b.y * 40.0) * sin(atan(b.z, b.x) * 9.0)) * 0.5;
    if (x < d) { d = x; m = 7; }
  }
  return d;
}

/* ── The bridge ── */
float bridge(vec3 p, out int m) {
  m = 4;
  vec2 way = TO - FROM, u = normalize(way), q = p.xz - FROM;
  float all = length(way), s = dot(q, u), w = abs(dot(q, vec2(-u.y, u.x)));
  float d = length(max(vec3(w - 7.6, abs(p.y - DECK) - 0.9, max(-s, s - all)), 0.0));
  if (d > 60.0) return d - 48.0;
  // The road's edge, and its rail.
  d = min(d, length(max(vec3(abs(w - 7.4) - 0.12, abs(p.y - DECK - 1.6) - 0.09, max(-s, s - all)), 0.0)));
  float t1 = all * 0.31, t2 = all * 0.78, mid = (t1 + t2) * 0.5, span_ = (t2 - t1) * 0.5;
  for (int i = 0; i < 2; i++) {
    float o = abs(s - (i == 0 ? t1 : t2));
    // Two legs that come a little nearer to each other, and the beams between them.
    float lean = 7.0 - 1.1 * clamp((p.y - DECK) / 34.0, -0.4, 1.0);
    float leg = length(max(vec3(o - 1.15, abs(w - lean) - 0.95, abs(p.y - 21.0) - 26.0), 0.0));
    float beam = length(max(vec3(o - 0.8, w - lean, min(min(abs(p.y - 44.0), abs(p.y - 30.0)), abs(p.y - 7.0)) - 1.0), 0.0));
    d = min(d, min(leg, beam) * 0.95);
  }
  // The cables, and what hangs on them.
  float x = (s - mid) / span_, y = abs(x) < 1.0 ? DECK + 3.0 + 31.0 * x * x : DECK + 34.0 - 34.0 * clamp((abs(x) - 1.0) * span_ / (x < 0.0 ? t1 : all - t2), 0.0, 1.0);
  float c = length(vec2(abs(w - 6.2), (p.y - y) * 0.86)) - 0.24;
  if (s > 0.0 && s < all) d = min(d, max(c, 0.0) * 0.86);
  float hang = length(vec2(abs(w - 6.2), abs(fract(s / 6.0) - 0.5) * 6.0)) - 0.055;
  if (abs(x) < 1.0 && p.y > DECK && p.y < y) d = min(d, hang * 0.9);
  return d;
}

/* ── The city on the other side ── */
/** A house in its square: half as wide and as deep as it is, how high, and a number of its own. */
vec4 house(vec2 cell) {
  float a = hash(cell), b = hash(cell + 31.7), c = hash(cell + 77.1);
  float floors = 2.0 + floor(3.6 * a * a + 0.5) + (b > 0.86 ? 3.0 + floor(6.0 * c) : 0.0);
  return vec4(6.4 + 4.4 * b, floors * 3.3 + 1.1, 6.4 + 4.4 * c, a);
}
const float PLOT = 25.0;
/** A place on one of its four walls: along it, up it, how far out of it, and half as long as it is. */
vec4 wall(vec3 q, vec4 h) {
  vec2 o = abs(q.xz) - h.xz;
  return o.x > o.y ? vec4(q.z, q.y, o.x, h.z) : vec4(q.x, q.y, o.y, h.x);
}
/** Its windows: x and y from the middle of the nearest, and z, w which one it is. How wide they are is the same all over a house. */
vec4 pane(vec4 w, vec2 cell, out vec2 size, out float room) {
  float kind = hash(cell + 11.0), wish = 2.3 + 2.0 * hash(cell + 5.5), n = max(2.0, floor(2.0 * w.w / wish));
  room = 2.0 * w.w / n;
  size = kind > 0.80 ? vec2(room * 0.44, 0.92) : vec2(room * (0.20 + 0.13 * hash(cell + 8.2)), 0.62 + 0.42 * hash(cell + 3.9));
  float i = floor((w.x + w.w) / room), f = floor(w.y / 3.3);
  return vec4((w.x + w.w) - (i + 0.5) * room, w.y - f * 3.3 - 1.75, i, f);
}
float town(vec3 p, out int m) {
  m = 1;
  // Only behind the road along the bank.
  float in_ = SHORE + 26.0 - p.z;
  if (in_ > 12.0 || p.z > 1500.0) return max(in_ - 2.0, p.z - 1490.0);
  if (p.y > 66.0) return p.y - 62.0;
  vec2 cell = floor(p.xz / PLOT), l = p.xz - (cell + 0.5) * PLOT;
  float gap = PLOT * 0.5 - max(abs(l.x), abs(l.y)) + 1.2;
  // Free ground round the dome, the mosque and the hotel.
  vec2 at_ = (cell + 0.5) * PLOT;
  if (length(at_ - vec2(130.0, 400.0)) < 70.0 || length(at_ - vec2(-54.0, 348.0)) < 34.0 || abs(at_.x + 128.0) < 66.0 && at_.y < 385.0 || at_.y < SHORE + 34.0) return gap;
  vec4 h = house(cell);
  vec3 q = vec3(l.x, p.y - 4.0, l.y);
  float d = box(q - vec3(0, h.y * 0.5, 0), vec3(h.x, h.y * 0.5, h.z), 0.03);
  // Low parts beside the high ones.
  if (h.w < 0.6) d = min(d, box(q - vec3(h.x * 0.55, 2.4, -h.z * 0.45), vec3(h.x * 0.75, 2.4, h.z * 0.75), 0.03));
  if (d < 1.6) {
    vec4 w = wall(q, h);
    vec2 size;
    float room;
    vec4 a = pane(w, cell, size, room);
    float style = hash(cell + 11.0), one = hash(cell * 3.1 + a.zw * 7.3), top = h.y - 1.2;
    if (w.y > 3.3 && w.y < top) {
      // The windows stand back in the wall.
      float hole = max(abs(a.x) - size.x, abs(a.y) - size.y);
      d = max(d, -max(hole, -w.z - 0.42));
      // Boxes that cool the rooms, hung on the wall wherever there was place.
      if (one > 0.60) { float ac = max(max(abs(a.x + (one - 0.8) * 1.6) - 0.46, abs(a.y + size.y + 0.42) - 0.30), abs(w.z - 0.24) - 0.24); if (ac < d) { d = ac; m = 15; } }
      // A floor juts out over the one below it.
      if (style > 0.35) d = min(d, max(abs(a.y + 1.60) - 0.10, abs(w.z - 0.10) - 0.12));
      // Balconies.
      if (style < 0.42 && mod(a.z, 3.0) == floor(3.0 * hash(cell + 2.0)) && w.z > -0.3) {
        float bal = max(max(abs(a.x) - room * 0.46, abs(a.y + 1.12) - 0.52), w.z - 1.25);
        bal = max(bal, -max(max(abs(a.x) - room * 0.46 + 0.10, -(a.y + 1.45)), w.z - 1.14));
        if (bal < d) { d = bal; m = 1; }
      }
    } else if (w.y < 3.3 && w.y > 0.0) {
      // Shops: a deep front, and an awning over some.
      float hole = max(abs(a.x) - room * 0.42, abs(w.y - 1.35) - 1.30);
      d = max(d, -max(hole, -w.z - 0.9));
      if (one > 0.45) { float aw = max(max(abs(a.x) - room * 0.45, abs(w.y - 2.95 + 0.42 * w.z) - 0.045), abs(w.z - 0.75) - 0.75) * 0.9; if (aw < d) { d = aw; m = 17; } }
    }
  } else d -= 1.3;
  // The wall round the roof, and what stands on it: a stair's head, water tanks, dishes, a sun roof.
  if (p.y > h.y + 0.5) {
    vec3 r = q - vec3(0, h.y, 0);
    d = max(d, -box(r, vec3(h.x - 0.30, 0.95, h.z - 0.30), 0.0));
    d = min(d, box(r - vec3(h.x * 0.45, 0.8, h.z * 0.3), vec3(1.7, 1.7, 2.1), 0.03));
    float tank = min(cyl(r - vec3(-h.x * 0.45, 1.3, -h.z * 0.35), 0.8, 0.75), cyl(r - vec3(-h.x * 0.45 + 1.9, 1.3, -h.z * 0.35 + 0.3), 0.8, 0.75));
    if (tank < d) { d = tank; m = 9; }
    vec3 k = r - vec3(-h.x * 0.1, 1.35, -h.z * 0.75);
    float dish = max(abs(length(k - vec3(0.0, 0.5, -0.9)) - 1.25) - 0.03, length(k) - 0.75);
    dish = min(dish, max(length(k.xz) - 0.05, abs(k.y + 0.9) - 0.9));
    if (dish < d) { d = dish; m = 15; }
    if (h.w > 0.72) d = min(d, min(box(r - vec3(0.0, 2.7, h.z * 0.1), vec3(h.x * 0.5, 0.06, h.z * 0.5), 0.0), max(max(length(vec2(abs(r.x) - h.x * 0.46, abs(r.z - h.z * 0.1) - h.z * 0.46)) - 0.09, r.y - 2.7), -r.y)));
  }
  return min(d, gap);
}
/** The hotel on the bank, built in terraces like the towers of old Babylon. */
float hotel(vec3 p, out int m) {
  m = 16;
  vec3 q = p - vec3(-128.0, 4.0, 344.0);
  float far = box(q - vec3(0, 19, 0), vec3(60.0, 20.0, 24.0), 0.0);
  if (far > 6.0) return far - 1.0;
  float d = 1e3;
  for (int k = -1; k < 2; k++) {
    float f = clamp(floor(q.y / 3.4) + float(k), 0.0, 10.0), hx = 56.0 - 4.4 * f, hz = 19.0 - 1.15 * f, y = q.y - f * 3.4 - 1.7;
    float b = box(vec3(q.x, y, q.z), vec3(hx, 1.7, hz), 0.0);
    // Every terrace: deep shade behind a white rail.
    vec2 o = abs(q.xz) - vec2(hx, hz);
    float along = o.x > o.y ? q.z : q.x, out_ = max(o.x, o.y);
    float bay = max(max(abs(fract(along / 4.2) - 0.5) * 4.2 - 1.86, abs(y - 0.35) - 1.05), -out_ - 1.5);
    d = min(d, max(b, -bay));
  }
  d = min(d, box(q - vec3(0, 38.6, 0), vec3(9.0, 1.4, 5.0), 0.0));
  return d * 0.9;
}
/** The martyrs' monument: a pointed dome cut in two, its halves pushed apart. */
float monument(vec3 p, out int m) {
  m = 2;
  vec3 q = p - vec3(130.0, 5.0, 400.0);
  float far = length(q - vec3(0, 26, 0)) - 62.0;
  if (far > 12.0) return far;
  q.xz *= rot(0.42);
  float d = max(box(q - vec3(0, -0.5, 0), vec3(58.0, 1.8, 58.0), 0.3), 0.0);
  if (d < 100.0) m = 8;
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? 1.0 : -1.0;
    vec3 c = q - vec3(side * 9.0, 1.0, side * 7.0);
    float h = clamp(c.y / 54.0, 0.0, 1.0);
    // The onion's outline: it swells a little, and closes in a point.
    float r = 26.5 * pow(max(0.0, 1.0 - pow(h, 2.35)), 0.72) * (1.0 + 0.055 * sin(h * 5.2)), a = atan(c.z, c.x);
    float skin = abs(length(c.xz) - r) - 0.55 - 0.16 * cos(a * 48.0);
    float half_ = max(max(skin, -side * c.z + 0.0), max(-c.y, c.y - 54.0)) * 0.62;
    if (half_ < d) { d = half_; m = 2; }
  }
  return d;
}
float mosque(vec3 p, out int m) {
  m = 3;
  vec3 q = p - vec3(-54.0, 4.0, 348.0);
  float far = length(q - vec3(4, 18, 0)) - 46.0;
  if (far > 8.0) return far;
  float d = box(q - vec3(0, 5.5, 0), vec3(17.0, 5.5, 14.0), 0.2);
  // Arches along the front.
  float ax = q.x - 5.4 * clamp(floor(q.x / 5.4 + 0.5), -2.0, 2.0);
  float arch = max(min(max(abs(ax) - 1.7, q.y - 5.6), length(vec2(ax * 1.0, max(q.y - 5.6, 0.0) * 0.8)) - 1.7), abs(q.z + 14.0) - 1.4);
  d = max(d, -arch);
  d = min(d, cyl(q - vec3(0, 12.6, 0), 2.6, 9.1));
  float h = clamp((q.y - 15.0) / 13.5, 0.0, 1.0), r = 9.6 * pow(max(0.0, 1.0 - pow(h, 2.2)), 0.66) * (1.0 + 0.10 * sin(h * 4.6));
  float dome = max(length(q.xz) - r, max(15.0 - q.y, q.y - 28.5)) * 0.62;
  if (dome < d) { d = dome; m = 2; }
  float fin = line(q, vec3(0, 28, 0), vec3(0, 32.5, 0), 0.22);
  if (fin < d) { d = fin; m = 10; }
  // The minaret, with its balcony.
  vec3 t = q - vec3(24.0, 0.0, -6.0);
  float mi = cyl(t - vec3(0, 17, 0), 17.0, 1.75 - 0.012 * t.y);
  mi = min(mi, cyl(t - vec3(0, 33.6, 0), 0.9, 2.9));
  mi = min(mi, cyl(t - vec3(0, 38, 0), 4.4, 1.15));
  if (mi < d) { d = mi; m = 3; }
  float cap = max(length(t.xz) - 1.5 * pow(max(0.0, 1.0 - pow(clamp((t.y - 42.0) / 4.2, 0.0, 1.0), 1.7)), 0.8), max(42.0 - t.y, t.y - 46.2)) * 0.6;
  if (cap < d) { d = cap; m = 2; }
  return d;
}
/** The tower: a stem, and the round house near its top. */
float tower(vec3 p) {
  vec3 q = p - vec3(262.0, 0.0, 1400.0);
  float far = length(q.xz) - 26.0;
  if (far > 14.0) return far;
  float d = cyl(q - vec3(0, 76, 0), 76.0, 6.6 - 0.020 * q.y);
  d = min(d, max(length((q - vec3(0, 158, 0)) * vec3(1.0, 1.75, 1.0)) - 19.0, abs(q.y - 158.0) - 8.0) * 0.6);
  d = min(d, cyl(q - vec3(0, 171, 0), 4.0, 6.5));
  return min(d, cyl(q - vec3(0, 190, 0), 16.0, 1.1 - 0.02 * (q.y - 190.0)));
}

/* ── An old house beside us, with its window of carved wood ── */
float lattice(vec2 p) {
  // Turned wood: beads on crossing sticks.
  vec2 c = fract(p * 9.0) - 0.5;
  return min(min(abs(c.x), abs(c.y)) - 0.09, length(c) - 0.20) / 9.0;
}
float shanasheel(vec3 p, out int m) {
  m = 11;
  float far = p.x + 7.2;
  if (far > 1.5) return far;
  float d = box(p - vec3(-19.4, 6.9, 14.4), vec3(9.6, 12.3, 5.4), 0.04);
  // Under the edge of its roof a row of small blind arches, as the masons of the city lay them.
  float z1 = (fract(p.z / 0.62) - 0.5) * 0.62, nook = max(min(max(abs(z1) - 0.18, abs(p.y - 18.22) - 0.30), length(vec2(z1, max(p.y - 18.52, 0.0) * 0.8)) - 0.18), -9.98 - p.x);
  d = max(d, -max(nook, 17.92 - p.y));
  d = min(d, min(box(p - vec3(-19.4, 19.08, 14.4), vec3(9.74, 0.13, 5.54), 0.01), box(p - vec3(-19.4, 17.78, 14.4), vec3(9.68, 0.05, 5.48), 0.01)));
  // The bay: it stands out of the wall over the street, on three beams.
  vec3 q = p - vec3(-9.0, 15.0, 14.2);
  vec3 b = vec3(1.15, 2.55, 3.5);
  float bay = box(q, b, 0.03);
  if (bay < 0.35) {
    // On its two faces that we see: panels, and above them arched windows with a lattice in their lower half.
    bool front_ = q.z < -b.z + 0.25 && abs(q.x) < b.x;
    float u = front_ ? q.x : q.z, n = front_ ? 0.575 : 0.875, c = u - n * (floor(u / n) + 0.5), dep = front_ ? -q.z - b.z : q.x - b.x;
    float w = n * 0.5 - 0.075, win = max(max(abs(c) - w, -(q.y + 1.0)), min(q.y - 1.15, length(vec2(c, max(q.y - 1.15, 0.0) * 0.85)) - w));
    win = max(win, abs(c) - w);
    float pan = max(abs(c) - w, abs(q.y + 1.72) - 0.42);
    bay = max(bay, -max(win, -dep - 0.16));
    bay = max(bay, -max(pan, -dep - 0.05));
    float rose = max(max(pan + 0.05, -dep - 0.05), dep + 0.004 - 0.03 * smoothstep(0.02, 0.0, abs(length(vec2(c, q.y + 1.72)) - 0.2)));
    bay = min(bay, max(rose, dep));
    float lat = max(max(win, q.y - 0.10), max(lattice(vec2(c, q.y)) , abs(dep + 0.07) - 0.022));
    bay = min(bay, lat * 0.8);
    float glass = max(win, abs(dep + 0.12) - 0.012);
    if (glass < bay) { bay = glass; m = 13; }
  }
  // The carved edge above and below.
  vec3 e = vec3(abs(q.x), q.y, abs(q.z));
  float edge = min(box(q - vec3(0, b.y + 0.08, 0), b * vec3(1, 0, 1) + vec3(0.16, 0.09, 0.16), 0.02), box(q + vec3(0, b.y + 0.06, 0), b * vec3(1, 0, 1) + vec3(0.12, 0.07, 0.12), 0.02));
  float fringe = max(box(q - vec3(0, b.y - 0.10, 0), b * vec3(1, 0, 1) + vec3(0.13, 0.13, 0.13), 0.0), -(length(vec2(fract((abs(q.x) > b.x ? q.z : q.x) * 4.0) - 0.5, (q.y - b.y + 0.24) * 4.0)) - 0.42) / 4.0);
  edge = min(edge, fringe);
  for (int i = 0; i < 3; i++) edge = min(edge, line(q, vec3(-1.2, -b.y - 0.75, float(i - 1) * 2.7), vec3(0.85, -b.y - 0.12, float(i - 1) * 2.7), 0.11));
  bay = min(bay, edge);
  if (bay < d) { d = bay; if (m != 13) m = 12; } else m = 11;
  return d;
}

float map(vec3 p, out int m) {
  p.x = -p.x;
  float d = p.y, x;
  int k;
  m = 0;
  // The banks: ours is under us; the other one has a wall, a road and a strip of green.
  x = max(SHORE + 1.4 * noise(vec3(p.x * 0.02, 0.0, 3.0)) - p.z + max(0.0, p.y) * 0.35, p.y - 4.6);
  if (x < d) { d = x * 0.9; m = 14; }
  x = min(box(vec3(fract(p.x / 2.4) - 0.5, p.y - 5.15, p.z - SHORE - 2.6) * vec3(2.4, 1.0, 1.0), vec3(0.06, 0.55, 0.06), 0.0), box(p - vec3(p.x, 5.65, SHORE + 2.6), vec3(1.0, 0.05, 0.06), 0.0));
  if (x < d) { d = x; m = 4; }
  x = town(p, k);
  if (x < d) { d = x; m = k; }
  x = monument(p, k);
  if (x < d) { d = x; m = k; }
  x = mosque(p, k);
  if (x < d) { d = x; m = k; }
  x = hotel(p, k);
  if (x < d) { d = x; m = k; }
  // Round trees between the palms, along the road.
  {
    float off = max(abs(p.z - SHORE - 14.5) - 6.0, p.y - 17.0);
    if (off > 5.0) d = min(d, off);
    else {
      float cell = floor(p.x / 13.0), h = hash(vec2(cell, 61.0));
      vec3 q = vec3(p.x - (cell + 0.5) * 13.0 - (h - 0.5) * 3.0, p.y - 4.6, p.z - SHORE - 14.5);
      x = 6.5 - abs(p.x - (cell + 0.5) * 13.0) + 1.0;
      if (h > 0.40) {
        float high = 4.2 + 4.2 * h, r = 2.2 + 1.5 * h, c = length((q - vec3(0, high, 0)) * vec3(1.0, 1.15, 1.0)) - r;
        if (c < 1.2) c += 1.3 * (noise(p * 1.15) - 0.45) + 0.55 * (noise(p * 3.3) - 0.5);
        c *= 0.55;
        if (c < x) { x = c; if (x < d) k = 18; }
        float stem = max(length(q.xz) - 0.22, q.y - high);
        if (stem < x) { x = stem; k = 5; }
        if (x < d) m = k;
      }
      d = min(d, x);
    }
  }
  x = tower(p);
  if (x < d) { d = x; m = 4; }
  x = bridge(p, k);
  if (x < d) { d = x; m = k; }
  // The palms of the other bank, in two rows.
  for (int row = 0; row < 2; row++) {
    float z0 = SHORE + (row == 0 ? 9.0 : 21.0), room = row == 0 ? 9.5 : 11.5;
    float off = max(abs(p.z - z0) - 6.0, p.y - 26.0);
    if (off > 6.0) { d = min(d, off); continue; }
    float cell = floor(p.x / room), h = hash(vec2(cell, float(row) * 7.0 + 2.0));
    vec3 q = vec3(p.x - (cell + 0.5) * room - (h - 0.5) * 1.4, p.y - 4.6, p.z - z0 - (hash(vec2(cell, 9.0)) - 0.5) * 3.0);
    x = room * 0.5 - abs(p.x - (cell + 0.5) * room) + 1.6;
    if (h > 0.16) { float t = palm(q, 8.0 + 7.0 * hash(vec2(cell, 4.0)), h * 6.0, false, k); if (t < x) { x = t; if (x < d) m = k; } }
    d = min(d, x);
  }
  // The ones on our side, near enough to touch.
  for (int i = 0; i < 3; i++) {
    vec3 at_ = i == 0 ? vec3(24.5, 21.2, 33.0) : i == 1 ? vec3(31.0, 15.6, 41.0) : vec3(33.5, 24.0, 47.0);
    x = palm(p - vec3(at_.x, 0.0, at_.z), at_.y, 1.7 + float(i) * 2.3, true, k);
    if (x < d) { d = x; m = k + 20; }
  }
  x = shanasheel(p, k);
  if (x < d) { d = x; m = k; }
  return d;
}

/* ── What it is made of ── */
struct Skin { vec3 color; float window; };
Skin skin(int m, vec3 p, vec3 n) {
  p.x = -p.x;
  n.x = -n.x;
  Skin s = Skin(vec3(0.4), 0.0);
  float old = fbm(p * 0.35), fine = fbm(p * 2.2);
  if (m == 0) s.color = vec3(0.05, 0.07, 0.06);
  else if (m == 1) {
    vec2 cell = floor(p.xz / PLOT), l = p.xz - (cell + 0.5) * PLOT;
    vec4 h = house(cell);
    vec3 q = vec3(l.x, p.y - 4.0, l.y);
    float c = hash(cell + 5.0), style = hash(cell + 11.0), tone_ = 0.86 + 0.28 * hash(cell + 19.0);
    // Yellow brick, plaster of many years, concrete, and pale stone.
    vec3 wall_ = (c < 0.30 ? vec3(0.55, 0.395, 0.24) : c < 0.62 ? vec3(0.65, 0.545, 0.40) : c < 0.82 ? vec3(0.48, 0.43, 0.37) : vec3(0.69, 0.62, 0.51)) * tone_;
    s.color = wall_ * (0.70 + 0.46 * old) * (0.90 + 0.20 * fine);
    if (n.y > 0.5) s.color = vec3(0.44, 0.40, 0.335) * (0.62 + 0.62 * old);
    else if (q.y < h.y + 0.2 && q.y > 0.0) {
      vec4 w = wall(q, h);
      vec2 size;
      float room;
      vec4 a = pane(w, cell, size, room);
      float one = hash(cell * 3.1 + a.zw * 7.3), two = hash(cell * 1.7 + a.zw * 3.9 + (n.x > 0.5 ? 9.0 : n.x < -0.5 ? 4.0 : 0.0));
      if (w.y > 3.3 && w.y < h.y - 1.2) {
        if (w.z < -0.36 && w.z > -0.60 && abs(a.x) < size.x && abs(a.y) < size.y) {
          // Glass, its frame, and behind some of it a curtain or a blind that is half down.
          s.color = vec3(0.040, 0.050, 0.058);
          s.window = 0.15 + 0.85 * two;
          if (two < 0.34) s.color = vec3(0.30, 0.27, 0.22) * (0.8 + 0.4 * one);
          else if (two < 0.55 && a.y > size.y * (one * 2.0 - 1.0)) s.color = vec3(0.34, 0.33, 0.30);
          if (abs(a.x) < 0.045 || abs(a.y - size.y * 0.35) < 0.035 || size.x - abs(a.x) < 0.06 || size.y - abs(a.y) < 0.06) { s.color = one > 0.5 ? vec3(0.42) : wall_ * 0.42; s.window = 0.0; }
        } else {
          // The rain has run down from every sill for years.
          s.color *= 1.0 - 0.34 * smoothstep(size.x + 0.1, size.x - 0.2, abs(a.x)) * smoothstep(-size.y - 1.5, -size.y, a.y) * step(a.y, -size.y) * (0.4 + 0.9 * noise(vec3(w.x * 4.0, w.y * 0.35, cell.x)));
          if (style > 0.35 && abs(a.y + 1.60) < 0.12) s.color = mix(s.color, vec3(0.55, 0.53, 0.49) * (0.7 + 0.4 * old), 0.7);
        }
      } else if (w.y < 3.3) {
        if (w.z < -0.5) { s.color = vec3(0.10, 0.085, 0.07) + 0.35 * hash(a.zw + floor(vec2(w.x, w.y) * 2.2) + cell) * vec3(0.8, 0.6, 0.45) * step(0.5, two); s.window = 0.55 + 0.45 * two; }
        else if (w.y > 2.62) { float g = hash(a.zz + cell); s.color = g < 0.25 ? vec3(0.45, 0.05, 0.04) : g < 0.45 ? vec3(0.03, 0.17, 0.38) : g < 0.6 ? vec3(0.05, 0.27, 0.13) : g < 0.75 ? vec3(0.62, 0.42, 0.05) : vec3(0.62, 0.60, 0.56); s.window = g < 0.75 ? 0.9 : 0.0; }
      }
    }
  } else if (m == 2) {
    // Turquoise tiles in rows, no two quite the same.
    vec2 t = vec2(atan(p.z, p.x) * 60.0, p.y * 1.6);
    s.color = vec3(0.030, 0.33, 0.375) * (0.78 + 0.34 * hash(floor(t)) + 0.2 * (old - 0.5));
  } else if (m == 3) {
    s.color = vec3(0.62, 0.53, 0.38) * (0.82 + 0.3 * old);
    vec3 q = p - vec3(-54.0, 4.0, 348.0);
    if (q.y > 9.2 && q.y < 10.6 && q.z < -13.0) s.color = mix(vec3(0.03, 0.20, 0.40), vec3(0.75, 0.70, 0.55), step(0.55, noise(vec3(q.x * 3.0, q.y * 4.0, 2.0))));
    if (q.y > 12.0 && q.y < 14.6 && length(q.xz) < 9.6) { float a = fract(atan(q.z, q.x) * 3.2); if (abs(a - 0.5) < 0.2) { s.color = vec3(0.05); s.window = 0.75; } }
  } else if (m == 15) s.color = vec3(0.60, 0.59, 0.55) * (0.75 + 0.4 * old);
  else if (m == 17) { vec2 c = floor(p.xz / PLOT); float g = hash(c + 23.0); s.color = mix(g < 0.4 ? vec3(0.42, 0.09, 0.06) : g < 0.7 ? vec3(0.05, 0.20, 0.36) : vec3(0.10, 0.30, 0.17), vec3(0.62, 0.59, 0.52), step(0.5, fract((p.x + p.z) * 0.9))); }
  else if (m == 18) s.color = mix(vec3(0.050, 0.078, 0.028), vec3(0.135, 0.160, 0.062), fbm(p * 1.4)) * (0.75 + 0.5 * hash(vec2(floor(p.x / 13.0), 3.0)));
  else if (m == 16) {
    // White concrete; in the shade of each terrace a wide window.
    vec3 q = p - vec3(-128.0, 4.0, 344.0);
    float f = clamp(floor(q.y / 3.4), 0.0, 10.0), y = q.y - f * 3.4 - 1.7;
    vec2 o = abs(q.xz) - vec2(56.0 - 4.4 * f, 19.0 - 1.15 * f);
    s.color = vec3(0.70, 0.665, 0.60) * (0.74 + 0.36 * old);
    if (max(o.x, o.y) < -1.2 && abs(n.y) < 0.5 && y > -0.75) {
      float along = o.x > o.y ? q.z : q.x, i = floor(along / 4.2);
      s.color = vec3(0.045, 0.055, 0.065);
      s.window = 0.15 + 0.85 * hash(vec2(i, f * 3.0 + (o.x > o.y ? 50.0 : 0.0)));
      if (s.window < 0.45) s.color = vec3(0.36, 0.32, 0.26);
    }
  } else if (m == 4) s.color = vec3(0.50, 0.50, 0.485) * (0.8 + 0.3 * old);
  else if (m == 5) s.color = mix(vec3(0.19, 0.135, 0.085), vec3(0.34, 0.255, 0.165), fine);
  else if (m == 6) s.color = mix(vec3(0.066, 0.092, 0.042), vec3(0.165, 0.190, 0.092), fbm(p * 1.7 + 4.0));
  else if (m == 7) s.color = mix(vec3(0.42, 0.18, 0.04), vec3(0.62, 0.36, 0.08), fine);
  else if (m == 8) s.color = vec3(0.66, 0.63, 0.57) * (0.85 + 0.2 * old);
  else if (m == 9) { float c = hash(floor(p.xz / PLOT) + 3.0); s.color = c < 0.4 ? vec3(0.58, 0.57, 0.54) : c < 0.7 ? vec3(0.10, 0.22, 0.42) : vec3(0.42, 0.09, 0.06); }
  else if (m == 10) s.color = vec3(0.75, 0.55, 0.18);
  else if (m == 11) {
    // Yellow brick, as everywhere in the old town.
    float side = abs(n.x) > 0.5 ? p.z : p.x;
    vec2 b = vec2(side / 0.25, p.y / 0.085);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 e = abs(fract(b) - 0.5);
    s.color = mix(vec3(0.50, 0.36, 0.215), vec3(0.60, 0.455, 0.29), hash(floor(b))) * (0.75 + 0.45 * old);
    if (max(e.x - 0.46, e.y - 0.40) > 0.0) s.color = vec3(0.40, 0.33, 0.25) * (0.8 + 0.3 * fine);
  } else if (m == 12) {
    float g = fbm(vec3(p.x * 9.0, p.y * 1.3, p.z * 9.0) * 3.0);
    s.color = mix(vec3(0.085, 0.040, 0.020), vec3(0.215, 0.115, 0.058), g);
  } else if (m == 13) {
    // Coloured glass in the arches, clear below.
    vec3 q = p - vec3(-9.0, 15.0, 14.2);
    float u = abs(n.x) > 0.5 ? q.z / 0.875 : q.x / 0.575, c = hash(vec2(floor(u * 3.0), floor(q.y * 4.0)));
    s.color = q.y > 0.55 ? (c < 0.3 ? vec3(0.45, 0.05, 0.03) : c < 0.55 ? vec3(0.03, 0.12, 0.40) : c < 0.8 ? vec3(0.55, 0.32, 0.04) : vec3(0.04, 0.26, 0.10)) : vec3(0.10, 0.09, 0.075);
    s.window = q.y > 0.55 ? 0.9 : 0.8;
  } else if (m == 14) {
    // The wall of the bank is stone; on top the road and the grass.
    s.color = p.y < 4.4 ? vec3(0.42, 0.38, 0.31) * (0.65 + 0.5 * old) * (0.55 + 0.45 * smoothstep(0.2, 1.4, p.y)) : p.z < SHORE + 6.0 || p.z > SHORE + 15.0 && p.z < SHORE + 19.0 ? vec3(0.30, 0.28, 0.255) : mix(vec3(0.10, 0.13, 0.045), vec3(0.24, 0.21, 0.11), old);
  }
  return s;
}

/* ── What the site needs to know of each point ── */
/** Where the sun stands at twelve hours of a day in November (shared/weather/sun.ts), seen from here: x north-east, y up, z north-west. */
const vec3 SUNS[12] = vec3[12](
  vec3(0.440, 0.038, -0.897), vec3(0.336, 0.179, -0.924), vec3(0.180, 0.345, -0.921), vec3(-0.015, 0.496, -0.868),
  vec3(-0.219, 0.605, -0.765), vec3(-0.418, 0.663, -0.621), vec3(-0.599, 0.667, -0.444), vec3(-0.749, 0.615, -0.247),
  vec3(-0.857, 0.513, -0.043), vec3(-0.918, 0.366, 0.153), vec3(-0.928, 0.204, 0.313), vec3(-0.908, 0.075, 0.413));
float seen(vec3 o, vec3 d, float far) {
  float t = 0.05;
  int m;
  for (int i = 0; i < 140; i++) {
    float s = map(o + d * t, m);
    if (s < 0.004 + t * 0.0004) return 0.0;
    t += s * 0.95;
    if (t > far || o.y + d.y * t > 215.0) break;
  }
  return 1.0;
}
/** What the street lamps throw on a place: along the bank, on the bridge, and at the foot of the dome and the mosque. */
float lamps(vec3 p, vec3 n) {
  p.x = -p.x;
  n.x = -n.x;
  float got = 0.0;
  vec3 q = vec3(p.x - 22.0 * floor(p.x / 22.0 + 0.5), p.y - 11.5, p.z - SHORE - 4.0);
  got += max(0.12, dot(n, normalize(-q))) * 26.0 / (8.0 + dot(q, q));
  vec2 u = normalize(TO - FROM), w = p.xz - FROM;
  float s = dot(w, u), all = length(TO - FROM);
  if (s > -10.0 && s < all + 10.0) { vec3 b = vec3(s - 24.0 * floor(s / 24.0 + 0.5), p.y - DECK - 7.5, dot(w, vec2(-u.y, u.x))); got += max(0.10, -normalize(b).y * n.y) * 22.0 / (8.0 + dot(b, b)); got += 0.9 * max(0.0, 1.0 - n.y) * exp(-abs(p.y - 30.0) * 0.05) * step(DECK + 2.0, p.y) * 0.5; }
  vec3 d = p - vec3(130.0, 6.0, 400.0);
  if (length(d.xz) < 62.0) got += 1.05 * exp(-max(0.0, d.y) * 0.030) * (0.55 + 0.45 * abs(n.x));
  d = p - vec3(-54.0, 4.0, 348.0);
  if (abs(p.x + 128.0) < 66.0 && abs(p.z - 344.0) < 30.0) got += 0.42 * exp(-max(0.0, p.y - 5.0) * 0.05);
  if (length(d.xz) < 34.0) got += 0.75 * exp(-max(0.0, d.y - 6.0) * 0.022);
  return got;
}
vec3 plain(vec3 o, vec3 d) {
  int m;
  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 420; i++) {
    float s = map(o + d * t, m);
    if (s < 0.0008 + t * 0.00012) { hit = true; break; }
    t += s * 0.92;
    if (t > FAR) break;
  }
  vec3 p = o + d * t;
  bool wet = hit && m == 0;
#if uLight == 10
  // How far: 0 near, 1 at two kilometres, finer in the near half.
  return vec3(hit ? sqrt(clamp(t / 2000.0, 0.0, 1.0)) : 1.0, wet ? 1.0 : 0.0, hit ? 0.0 : 1.0);
#endif
  if (!hit) return vec3(uLight == 9 ? 0.5 : 0.0, uLight == 9 ? 0.5 : 0.0, 0.0);
  float moved = m >= 20 && (m != 25 || p.y > 9.0) ? 1.0 : 0.0;
  if (m >= 20) m -= 20;
  vec2 e = vec2(1.0, -1.0) * (0.002 + t * 0.0004);
  int k;
  vec3 n = normalize(e.xyy * map(p + e.xyy, k) + e.yyx * map(p + e.yyx, k) + e.yxy * map(p + e.yxy, k) + e.xxx * map(p + e.xxx, k));
  if (dot(n, d) > 0.0) n = normalize(n - 2.0 * dot(n, d) * d * 0.5);
  Skin s = skin(m, p, n);
#if uLight == 8
  return s.color;
#elif uLight == 9
  return vec3(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, moved);
#elif uLight == 11
  if (wet) return vec3(1.0, 0.0, 0.0);
  vec3 up = around(n);
  return vec3(up.y > 0.0 ? seen(p + n * 0.05, up, 60.0) : 0.35, min(1.0, lamps(p, n) * 0.5), s.window);
#else
  vec3 got = vec3(0.0);
  if (wet) return vec3(1.0);
  for (int i = 0; i < 3; i++) {
    vec3 l = normalize(SUNS[i + (uLight - 12) * 3] + (vec3(rand(), rand(), rand()) - 0.5) * 0.022);
    got[i] = dot(n, l) > -0.15 ? seen(p + n * (0.04 + t * 0.0004), l, 900.0) : 0.0;
  }
  return got;
#endif
}
