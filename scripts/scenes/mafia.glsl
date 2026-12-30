// The back room after midnight: a mahogany desk with a green lamp, a hat, whisky, a cigar and four cards; a leather chair,
// and blinds that cut the light of the street into strips. In metres; the desk's top is y = 0, the eye looks along z.
// Its lights: 0 the lamp, 1 the street through a window beside the picture, 2 the red sign outside, 3 the cigar's ember.
// 8: only the colours of things; 9: how far things are, the lit haze of the room, and where the window's glass is.
const float FAR = 9.0;
const vec3 HAT = vec3(-0.64, 0.0, 0.04), CUP = vec3(0.35, 0.0, -0.05), JUG = vec3(0.50, 0.0, 0.30), LAMP = vec3(0.80, 0.355, 0.20), ASH = vec3(0.07, 0.0, 0.10);
const vec3 LIT = vec3(0.103, 0.0465, 0.052), BUTT = vec3(0.012, 0.030, 0.156);
const float WALL = 1.6;

/* ── The things ── */
float hat(vec3 q, out int m) {
  q.xz *= rot(0.5);
  q.yz *= rot(-0.05);
  float r = length(q.xz * vec2(1.0, 0.87)), side = abs(q.x) / max(r, 0.001), front = smoothstep(0.2, 1.0, -q.z / max(r, 0.001));
  float out_ = smoothstep(0.09, 0.165, r);
  float rise = 0.010 + 0.034 * out_ * out_ * side * side + 0.012 * out_ * (1.0 - front) - 0.010 * out_ * front;
  float brim = max(abs(q.y - rise) - 0.0022, r - 0.163);
  brim = smin(brim, length(vec2(r - 0.162, q.y - rise)) - 0.0031, 0.003) * 0.62;
  float h = clamp(q.y / 0.118, 0.0, 1.0);
  float crown = max(r - mix(0.0985, 0.0835, h * h), q.y - 0.120 + 0.10 * r * r);
  crown = smax(r - mix(0.0985, 0.0825, h * h), q.y - 0.122, 0.036);
  // The crease along the top, and the two pinches in front.
  float dent = length((q - vec3(0.0, 0.142, 0.004)) * vec3(1.0, 0.92, 0.36)) - 0.034;
  crown = smax(crown, -dent, 0.030);
  for (int i = 0; i < 2; i++) crown = smax(crown, -(length((q - vec3(i == 0 ? 0.084 : -0.084, 0.104, -0.066)) * vec3(1.0, 0.62, 0.72)) - 0.032), 0.030);
  crown = max(crown, 0.004 - q.y);
  float band = max(r - mix(0.0985, 0.0835, h * h) - 0.0016, abs(q.y - 0.0275) - 0.0145);
  // The bow on its side.
  band = min(band, box(q - vec3(0.0965, 0.028, 0.012), vec3(0.0045, 0.0125, 0.024), 0.003));
  float d = smin(crown, brim, 0.012);
  m = band < d ? 10 : 9;
  return min(d, band) * 0.8;
}
float shade(vec3 q) {
  // Half a tube of green glass, open below, its ends rounded.
  float body = line(q * vec3(1.0, 1.0, 0.86), vec3(-0.085, 0, 0), vec3(0.085, 0, 0), 0.070);
  return max(abs(body + 0.0022) - 0.0022, -q.y - 0.012);
}
float lampStand(vec3 q) {
  // q from the lamp's foot.
  float d = rod(q - vec3(0, 0.010, 0), 0.010, 0.078, 0.006);
  d = smin(d, rod(q - vec3(0, 0.024, 0), 0.006, 0.052, 0.005), 0.006);
  d = smin(d, length((q - vec3(0, 0.044, 0)) * vec3(1.0, 0.8, 1.0)) - 0.016, 0.010);
  d = min(d, rod(q - vec3(0, 0.20, 0.0), 0.17, 0.0065, 0.001));
  d = smin(d, length(q - vec3(0, 0.215, 0)) - 0.0125, 0.008);
  d = min(d, ring(q - vec3(0, 0.330, 0), 0.0, 0.012));
  d = min(d, length(q - vec3(0, 0.440, 0)) - 0.011);
  d = min(d, line(q, vec3(0, 0.425, 0), vec3(0, 0.44, 0), 0.006));
  // The rim of the shade, and the little chain that lights it.
  vec3 s = q - vec3(0, LAMP.y, 0);
  float rim = abs(line(s * vec3(1.0, 1.0, 0.86), vec3(-0.085, 0, 0), vec3(0.085, 0, 0), 0.071)) - 0.0022;
  d = min(d, max(rim, abs(s.y + 0.012) - 0.0035));
  vec3 c = q - vec3(0.045, 0.0, -0.045);
  float y = clamp(floor((c.y - 0.245) / 0.007 + 0.5), 0.0, 12.0) * 0.007 + 0.245;
  d = min(d, length(c - vec3(0, y, 0)) - 0.0026);
  return min(d, length((c - vec3(0, 0.232, 0)) * vec3(1.0, 0.7, 1.0)) - 0.0065);
}
float ashtray(vec3 q) {
  float r = length(q.xz), a = atan(q.z, q.x);
  float d = smax(rod(q - vec3(0, 0.0175, 0), 0.0175, 0.073, 0.007), -(length((q - vec3(0, 0.078, 0)) * vec3(1.0, 1.0, 1.0)) - 0.0735), 0.006);
  float k = floor(a / (2.0 * PI / 3.0) + 0.21) * (2.0 * PI / 3.0) + PI * 0.248;
  vec3 g = q - vec3(0, 0.041, 0);
  g.xz *= rot(-k);
  return smax(d, -max(length(g.yz) - 0.0115, -g.x), 0.004);
}
float cigar(vec3 p, out float along) {
  vec3 a = ASH + LIT, b = ASH + BUTT, d = b - a;
  along = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  float thick = 0.0088 - 0.0030 * smoothstep(0.90, 1.0, along) - 0.0008 * smoothstep(0.03, 0.0, along);
  float x = length(p - a - d * along) - thick;
  return x - 0.0012 * noise(p * 420.0) * smoothstep(0.13, 0.09, along);
}
float cards(vec3 p, out int which, out vec2 on) {
  float d = 9.0;
  which = 0;
  on = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 q = p - vec3(-0.235 + float(i) * 0.034, 0.0011 + float(i) * 0.0009, -0.165 + abs(float(i) - 1.2) * 0.006);
    q.xz *= rot(0.42 - float(i) * 0.19);
    float c = box(q, vec3(0.0315, 0.00036, 0.044), 0.0002);
    if (c < d) { d = c; which = i; on = q.xz / vec2(0.0315, 0.044); }
  }
  return d;
}
float chair(vec3 p, out int m) {
  vec3 q = p - vec3(0.02, 0.10, 1.10);
  q.z += q.x * q.x * 0.22;
  float a = (q.x + q.y * 1.05) * 19.6, b = (q.x - q.y * 1.05) * 19.6;
  float puff = pow(abs(sin(a) * sin(b)) + 0.002, 0.34);
  float back = box(q, vec3(0.41, 0.40, 0.075), 0.07) - 0.024 * puff * smoothstep(0.42, 0.33, abs(q.x)) * smoothstep(0.42, 0.34, abs(q.y));
  float roll = line(q, vec3(-0.40, 0.42, 0.012), vec3(0.40, 0.42, 0.012), 0.066) - 0.004 * pow(abs(sin(q.x * 19.6)), 0.5);
  float d = smin(back, roll, 0.02);
  for (int i = 0; i < 2; i++) {
    vec3 s = q - vec3(i == 0 ? 0.47 : -0.47, 0.10, -0.12);
    d = smin(d, smin(box(s, vec3(0.055, 0.30, 0.24), 0.05), line(s, vec3(0, 0.28, -0.22), vec3(0, 0.28, 0.2), 0.072), 0.03), 0.03);
  }
  m = 14;
  // The buttons, deep in the folds.
  vec2 g = vec2(a, b) / PI, w = floor(g + 0.5);
  vec2 at_ = vec2(w.x + w.y, (w.x - w.y) / 1.05) * PI / 39.2;
  float button = length(vec3(q.xy - at_, (q.z + 0.077) * 1.6)) - 0.0105;
  if (abs(at_.x) < 0.36 && abs(at_.y) < 0.36 && button < d) { d = button; m = 20; }
  return d * 0.55;
}
float slats(vec3 p) {
  vec3 q = p - vec3(-1.05, 0.0, WALL - 0.034);
  float y = q.y - 0.052 * clamp(floor(q.y / 0.052 + 0.5), 6.0, 31.0);
  vec2 s = rot(-0.62) * vec2(q.z, y);
  s.y -= 5.0 * s.x * s.x - 0.002;
  float d = length(max(abs(vec3(q.x, s.y, s.x)) - vec3(0.485, 0.0006, 0.0245), 0.0)) - 0.0005;
  for (int i = 0; i < 2; i++) d = min(d, max(length(vec2(abs(q.x + (i == 0 ? 0.33 : -0.33)) , abs(q.z) - 0.025)) - 0.0012, abs(q.y - 0.97) - 0.68));
  return d * 0.85;
}
float room(vec3 p, out int m) {
  float d = 9.0;
  m = 2;
  // The wall with its window.
  vec3 w = p - vec3(-1.05, 0.98, WALL);
  float hole = box(w, vec3(0.50, 0.68, 0.5), 0.0);
  // As thick as a hand is long: past it is the open street.
  float wall = max(abs(p.z - WALL - 0.06) - 0.06, -hole);
  if (wall < d) { d = wall; m = 2; }
  // The panelling below, and its rail.
  if (p.z > WALL - 0.2) {
    float panel = WALL - 0.022 - p.z;
    vec2 cell = vec2(p.x - 0.46 * floor(p.x / 0.46 + 0.5), p.y + 0.02);
    float in_ = max(abs(cell.x) - 0.17, abs(cell.y) - 0.175);
    panel += 0.013 * smoothstep(-0.012, 0.0, -in_) - 0.012 * smoothstep(0.018, 0.045, -in_);
    panel = max(panel, p.y - 0.235);
    panel = min(panel, box(p - vec3(0, 0.243, WALL - 0.02), vec3(4.0, 0.014, 0.032), 0.007));
    panel = min(panel, box(p - vec3(0, 0.222, WALL - 0.014), vec3(4.0, 0.012, 0.022), 0.006));
    if (panel * 0.7 < d) { d = panel * 0.7; m = 3; }
    float frame = max(box(w - vec3(0, 0, -0.012), vec3(0.565, 0.745, 0.030), 0.008), -box(w, vec3(0.495, 0.675, 1.0), 0.0));
    frame = min(frame, box(w - vec3(0, -0.735, -0.05), vec3(0.62, 0.016, 0.075), 0.007));
    frame = min(frame, max(min(abs(w.x) - 0.012, abs(w.y + 0.02) - 0.012), abs(w.z - 0.07) - 0.012));
    if (frame < d) { d = frame; m = 4; }
    float s = max(slats(p), -9.0);
    if (s < d) { d = s; m = 5; }
    // A picture in a gold frame, over where the light of the street goes.
    vec3 q = p - vec3(1.28, 0.92, WALL - 0.016);
    float gold = max(box(q, vec3(0.30, 0.37, 0.024), 0.010), -box(q, vec3(0.235, 0.305, 0.5), 0.0));
    float e = max(abs(q.x) - 0.235, abs(q.y) - 0.305);
    gold -= 0.004 * sin(e * 190.0) * step(0.0, e) + 0.0015 * noise(q * 160.0);
    if (gold * 0.6 < d) { d = gold * 0.6; m = 17; }
    float art = box(q - vec3(0, 0, 0.012), vec3(0.238, 0.308, 0.004), 0.0);
    if (art < d) { d = art; m = 18; }
  }
  // The other walls, the floor and the ceiling.
  float shell = min(min(p.x + 2.3, 2.5 - p.x), min(min(p.y + 0.76, 2.5 - p.y), p.z + 3.2));
  // Outside, past the window, there is no room.
  if (p.z > WALL + 0.12) shell = 9.0;
  if (shell < d) { d = shell; m = 16; }
  return d;
}
float solid(vec3 p, out int m) {
  float d = room(p, m), x;
  int k;
  vec3 t = p - vec3(0.0, -0.022, 0.18);
  x = box(t, vec3(1.42, 0.022, 0.62), 0.008);
  x = min(x, box(t - vec3(0, -0.34, 0.03), vec3(1.34, 0.32, 0.54), 0.01));
  if (x < d) { d = x; m = 1; }
  x = length(p - HAT - vec3(0, 0.05, 0)) - 0.21;
  if (x < d) { if (x < 0.02) x = hat(p - HAT, k); else k = 9; if (x < d) { d = x; m = k; } }
  x = length((p - LAMP * vec3(1, 0.6, 1)) * vec3(1.0, 0.72, 1.0)) - 0.20;
  if (x < d) {
    if (x < 0.02) {
      x = lampStand(p - LAMP * vec3(1, 0, 1));
      k = 6;
      float s = shade(p - LAMP), b = line(p - LAMP, vec3(-0.05, 0.006, 0), vec3(0.05, 0.006, 0), 0.0135);
      if (s < x) { x = s; k = 7; }
      if (b < x) { x = b; k = 8; }
    } else k = 6;
    if (x < d) { d = x; m = k; }
  }
  x = length(p - ASH - vec3(0, 0.02, 0.03)) - 0.17;
  if (x < d) {
    if (x < 0.02) {
      float al;
      x = ashtray(p - ASH) * 0.85;
      k = 11;
      float c = cigar(p, al) * 0.8;
      if (c < x) { x = c; k = 12; }
    } else k = 11;
    if (x < d) { d = x; m = k; }
  }
  x = length(p - vec3(-0.18, 0.0, -0.16)) - 0.14;
  if (x < d) { vec2 on; if (x < 0.02) x = cards(p, k, on); if (x < d) { d = x; m = 13; } }
  x = length(p - vec3(0.02, 0.1, 1.05)) - 0.85;
  if (x < d) { if (x < 0.02) x = chair(p, k); else k = 14; if (x < d) { d = x; m = k; } }
  // A ledger, and a pen on it.
  vec3 q = p - vec3(-1.02, 0.0, 0.22);
  q.xz *= rot(-0.35);
  x = length(q) - 0.24;
  if (x < d) {
    if (x < 0.02) {
      x = max(box(q - vec3(0, 0.022, 0), vec3(0.115, 0.022, 0.155), 0.004), -max(box(q - vec3(0.01, 0.022, 0), vec3(0.115, 0.0175, 0.2), 0.0), 0.150 - abs(q.z)));
      k = 19;
      float leaves = box(q - vec3(-0.002, 0.022, 0), vec3(0.108, 0.0175, 0.149), 0.001);
      if (leaves < x) { x = leaves; k = 21; }
      float pen = line(q, vec3(-0.05, 0.050, -0.07), vec3(0.045, 0.050, 0.05), 0.0056);
      if (pen < x) { x = pen; k = 22; }
    } else k = 19;
    if (x < d) { d = x; m = k; }
  }
  return d;
}

/* ── What light goes through ── */
float sides(vec2 p, float n, float r) { float a = atan(p.y, p.x), s = 2.0 * PI / n; a = mod(a + s * 0.5, s) - s * 0.5; return length(p) * cos(a) - r; }
float cup(vec3 q) { float o = rod(q - vec3(0, 0.0475, 0), 0.0475, 0.0405, 0.004); return max(smax(o, sides(q.xz, 9.0, 0.0385) - smoothstep(0.045, 0.062, q.y) * 0.02, 0.002), -rod(q - vec3(0, 0.063, 0), 0.050, 0.0345, 0.006)); }
float drink(vec3 q) { return max(rod(q - vec3(0, 0.063, 0), 0.0503, 0.0348, 0.006), q.y - 0.043); }
float ice(vec3 q, int i) {
  q -= i == 0 ? vec3(-0.009, 0.036, -0.006) : vec3(0.014, 0.041, 0.012);
  q.xz *= rot(i == 0 ? 0.5 : -0.4);
  q.xy *= rot(i == 0 ? 0.35 : -0.6);
  return box(q, vec3(0.0135), 0.0035);
}
float jugShape(vec3 q) {
  float body = smax(rod(q - vec3(0, 0.062, 0), 0.062, 0.058, 0.012), sides(q.xz, 10.0, 0.0555) - smoothstep(0.085, 0.11, q.y) * 0.02, 0.003);
  float neck = rod(q - vec3(0, 0.150, 0), 0.034, 0.0165, 0.002);
  float lip = ring(q - vec3(0, 0.184, 0), 0.0165, 0.0045);
  return smin(smin(body, neck, 0.036), lip, 0.004);
}
float jugIn(vec3 q) { return smin(rod(q - vec3(0, 0.066, 0), 0.052, 0.0485, 0.010), rod(q - vec3(0, 0.160, 0), 0.050, 0.0115, 0.001), 0.024); }
float jug(vec3 q) { return max(jugShape(q), -jugIn(q)); }
float jugDrink(vec3 q) { return max(jugIn(q) - 0.0003, q.y - 0.086); }
float stopper(vec3 q) {
  vec3 s = q - vec3(0, 0.222, 0);
  s.xz *= rot(0.4);
  float cut = dot(abs(s), vec3(0.577)) - 0.0205;
  return min(max(cut, length(s) - 0.027), rod(q - vec3(0, 0.186, 0), 0.016, 0.0108, 0.001));
}
void nearer(inout float d, float x) { if (abs(x) < abs(d)) d = x; }
float clear(vec3 p) {
  float d = 9.0;
  vec3 q = p - CUP;
  float far = length(q - vec3(0, 0.047, 0)) - 0.066;
  if (far > 0.02) d = far;
  else { nearer(d, cup(q)); nearer(d, drink(q)); nearer(d, ice(q, 0)); nearer(d, ice(q, 1)); }
  q = p - JUG;
  far = length((q - vec3(0, 0.12, 0)) * vec3(1.0, 0.62, 1.0)) - 0.086;
  if (far > 0.02) nearer(d, far);
  else { nearer(d, jug(q) * 0.9); nearer(d, jugDrink(q) * 0.9); nearer(d, stopper(q) * 0.9); }
  return d;
}
Medium inside(vec3 p) {
  const vec3 GLASS = vec3(1.4, 0.7, 1.0), MALT = vec3(2.6, 17.0, 62.0);
  vec3 q = p - CUP;
  if (dot(q, q) < 0.02) {
    if (ice(q, 0) < 0.0 || ice(q, 1) < 0.0) return Medium(1.31, vec3(0.8, 0.4, 0.3));
    if (drink(q) < 0.0) return Medium(1.355, MALT);
    if (cup(q) < 0.0) return Medium(1.52, GLASS);
  }
  q = p - JUG;
  if (dot(q, q) < 0.07) {
    if (jugDrink(q) < 0.0) return Medium(1.355, MALT);
    if (jug(q) < 0.0 || stopper(q) < 0.0) return Medium(1.52, GLASS);
  }
  return Medium(1.0, vec3(0.0));
}
float map(vec3 p, out int m) {
  float d = solid(p, m), c = clear(p);
  if (abs(c) < d) { m = 15; return c; }
  return d;
}
/** A lamp's light through the glasses: a little less of it, and the colour of what is in them. */
vec3 veil(vec3 o, vec3 d, float far) {
  vec3 left = vec3(1.0);
  for (int i = 0; i < 2; i++) {
    vec3 c = i == 0 ? CUP : JUG;
    float r = i == 0 ? 0.038 : 0.054, top = i == 0 ? 0.095 : 0.12, fill = i == 0 ? 0.043 : 0.086;
    vec2 q = c.xz - o.xz, e = d.xz;
    float t = dot(q, e) / max(dot(e, e), 1e-5), y = o.y + d.y * t, off = length(o.xz + e * t - c.xz);
    if (t > 0.0 && t < far && off < r && y > 0.0 && y < top) left *= (y < fill ? vec3(0.86, 0.46, 0.13) : vec3(0.84)) * mix(1.25, 0.55, smoothstep(r * 0.5, r, off));
  }
  return left;
}

/* ── What they are made of ── */
vec3 timber(vec3 p, vec3 dark, vec3 light) {
  float v = fbm(vec3(p.x * 1.1, p.y * 5.0, p.z * 5.0) + 3.0), g = fbm(vec3(p.x * 3.0, p.y * 60.0, p.z * 60.0) + v * 6.0);
  float rings = 0.5 + 0.5 * sin((p.z * 26.0 + p.y * 26.0 + v * 15.0) * 2.2);
  return mix(dark, light, clamp(rings * 0.42 + g * 0.75 - 0.18, 0.0, 1.0));
}
float spade(vec2 p) {
  p.x = abs(p.x);
  float heart = length((p - vec2(0.21, -0.14)) * vec2(1.0, 1.0)) - 0.235;
  float tip = max(p.x * 0.80 + p.y * 0.52 - 0.262, -p.y - 0.02);
  float stem = max(p.x - 0.035 - max(0.0, -p.y - 0.22) * 0.5, abs(p.y + 0.34) - 0.15);
  return min(min(heart, tip), stem);
}
float diamond(vec2 p) { return abs(p.x) * 1.25 + abs(p.y) - 0.44; }
vec3 damask(vec2 p) {
  vec2 q = p * vec2(20.0, 14.0);
  float a = cos(q.x) * cos(q.y), b = cos(q.x * 2.0) * cos(q.y), c = sin(q.x * 3.0) * sin(q.y * 3.0) * 0.35;
  float f = a + b * 0.55 + c + (noise(vec3(p * 230.0, 1.0)) - 0.5) * 0.16;
  return vec3(smoothstep(0.18, 0.30, abs(f)) - smoothstep(0.80, 0.95, abs(f)) * 0.8);
}
Stuff look(int m, vec3 p, vec3 n, vec3 d) {
  Stuff s = Stuff(vec3(0.2), 0.6, 0.04, 0.0, 0, vec3(0.0), vec3(0.0));
  if (m == 1) {
    s.color = timber(p, vec3(0.050, 0.013, 0.006), vec3(0.19, 0.062, 0.026));
    s.rough = 0.24 + 0.14 * noise(p * vec3(18.0, 1.0, 18.0)) + 0.05 * noise(p * 210.0);
    s.shine = 0.05;
    // Leather let into the top, with a gold line round it.
    vec2 e = abs(p.xz - vec2(-0.10, -0.08)) - vec2(0.62, 0.27);
    float in_ = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
    if (n.y > 0.9 && in_ < 0.0) {
      s.color = vec3(0.022, 0.034, 0.026) * (0.75 + 0.5 * fbm(p * 60.0));
      s.rough = 0.44 + 0.12 * noise(p * 300.0);
      float gold = abs(in_ + 0.016) - 0.0016;
      gold = min(gold, max(abs(in_ + 0.026) - 0.0035, abs(fract((p.x + p.z) * 60.0) - 0.5) - 0.24));
      if (gold < 0.0) { s.color = vec3(0.80, 0.55, 0.22); s.metal = 1.0; s.rough = 0.36; }
    }
  } else if (m == 2) {
    float f = damask(p.xy).x;
    s.color = mix(vec3(0.095, 0.016, 0.020), vec3(0.175, 0.034, 0.036), f) * (0.85 + 0.3 * noise(p * 6.0));
    s.rough = mix(0.80, 0.46, f);
    s.shine = mix(0.03, 0.05, f);
  } else if (m == 3 || m == 4) {
    s.color = timber(p.yxz * vec3(1.0, 1.0, 1.0), vec3(0.036, 0.010, 0.005), vec3(0.135, 0.044, 0.019));
    s.rough = 0.34;
  } else if (m == 5) { s.color = vec3(0.30, 0.25, 0.19); s.rough = 0.42; }
  else if (m == 6 || m == 22) {
    s.color = m == 6 ? vec3(0.90, 0.64, 0.30) : vec3(0.02);
    s.metal = m == 6 ? 1.0 : 0.0;
    s.rough = m == 6 ? 0.20 + 0.16 * noise(p * 90.0) : 0.12;
  } else if (m == 7) {
    // Green over white glass: dark from outside, white within, and the lamp shines through it.
    bool within = dot(n, p - LAMP) < 0.0;
    s.color = within ? vec3(0.82, 0.86, 0.78) : vec3(0.010, 0.125, 0.062);
    s.rough = within ? 0.4 : 0.07;
    s.shine = 0.05;
    s.kind = 2;
    s.through = vec3(0.012, 0.200, 0.075);
  } else if (m == 8) { s.color = vec3(0.8); s.glow = uLight == 0 ? vec3(14.0, 10.0, 5.6) : vec3(0.0); }
  else if (m == 9) { s.color = vec3(0.052, 0.050, 0.055) * (0.75 + 0.5 * fbm(p * 130.0)); s.rough = 0.92; s.shine = 0.025; }
  else if (m == 10) { s.color = vec3(0.20, 0.010, 0.016) * (0.8 + 0.4 * step(0.5, fract(p.y * 900.0))); s.rough = 0.36; s.shine = 0.05; }
  else if (m == 11) {
    float v = fbm(p * 26.0), w = 1.0 - abs(2.0 * fbm(p * 17.0 + v * 2.2) - 1.0);
    s.color = mix(vec3(0.020, 0.022, 0.024), vec3(0.42, 0.38, 0.32), smoothstep(0.94, 1.0, w));
    s.rough = 0.10;
    s.shine = 0.05;
  } else if (m == 12) {
    float al;
    cigar(p, al);
    float leaf = fbm(vec3(al * 9.0, p.y * 160.0, p.x * 160.0));
    s.color = mix(vec3(0.080, 0.034, 0.013), vec3(0.155, 0.070, 0.028), leaf);
    s.rough = 0.62;
    if (abs(al - 0.72) < 0.055) { float g = abs(abs(al - 0.72) - 0.043); s.color = g < 0.006 ? vec3(0.75, 0.52, 0.2) : vec3(0.32, 0.012, 0.014); s.rough = 0.32; }
    if (al < 0.105) { s.color = vec3(0.34, 0.33, 0.32) * (0.55 + 0.7 * noise(p * 700.0)); s.rough = 0.95; }
    // The ember lives between the ash and the leaf.
    float hot = exp(-pow((al - 0.112) / 0.014, 2.0)) * smoothstep(0.30, 0.72, noise(p * 520.0) + 0.16);
    if (uLight == 3) s.glow = vec3(9.0, 1.9, 0.22) * hot;
  } else if (m == 13) {
    int i;
    vec2 q;
    cards(p, i, q);
    s.color = vec3(0.74, 0.70, 0.61);
    s.rough = 0.34;
    bool red = i == 1 || i == 3;
    vec2 a = vec2(q.x, q.y * 1.4), b = q.y < 0.0 ? -q : q;
    float pip = red ? diamond(a * 0.9) : spade(a * vec2(1.0, 1.0) * 0.95 + vec2(0.0, 0.04));
    vec2 c = (b - vec2(-0.76, 0.80)) * vec2(1.0, 1.4) * 3.4;
    float corner = red ? diamond(c) : spade(c);
    // A bar over the small sign, for the card's letter.
    float letter = max(abs(b.x + 0.76) - 0.085, abs(b.y - 0.62) - 0.055);
    if (min(min(pip, corner), letter) < 0.0) s.color = red ? vec3(0.42, 0.012, 0.018) : vec3(0.018);
  } else if (m == 14) {
    float w = fbm(p * 95.0), big = fbm(p * 7.0);
    s.color = vec3(0.062, 0.021, 0.013) * (0.6 + 0.7 * big);
    s.rough = 0.33 + 0.20 * w;
    s.shine = 0.045;
  } else if (m == 15) { s.kind = 1; }
  else if (m == 16) { s.color = vec3(0.055, 0.030, 0.026); s.rough = 0.8; }
  else if (m == 17) { s.color = vec3(0.78, 0.54, 0.23) * (0.55 + 0.6 * noise(p * 60.0)); s.metal = 1.0; s.rough = 0.38; }
  else if (m == 18) {
    // An old painting: a coast under a low sun.
    vec2 q = (p.xy - vec2(1.28, 0.92)) / vec2(0.235, 0.305);
    float hill = -0.18 + 0.30 * exp(-pow((q.x - 0.45) / 0.55, 2.0)) + 0.05 * fbm(vec3(q * 5.0, 1.0));
    vec3 air = mix(vec3(0.34, 0.17, 0.07), vec3(0.09, 0.10, 0.10), smoothstep(-0.2, 0.9, q.y + 0.2 * fbm(vec3(q * 3.0, 4.0)))) + vec3(0.42, 0.22, 0.07) * exp(-dot(q - vec2(-0.35, 0.06), q - vec2(-0.35, 0.06)) * 9.0);
    vec3 sea = mix(vec3(0.05, 0.07, 0.07), vec3(0.32, 0.17, 0.07), exp(-pow((q.x + 0.35) * 3.0, 2.0)) * 0.7 * noise(vec3(q.x * 8.0, q.y * 60.0, 0.0)));
    s.color = q.y < -0.22 ? sea : q.y < hill ? vec3(0.035, 0.030, 0.018) + 0.03 * fbm(vec3(q * 14.0, 9.0)) : air;
    s.color *= 0.8 + 0.3 * noise(vec3(q * 60.0, 3.0));
    s.rough = 0.3;
  } else if (m == 19) { s.color = vec3(0.085, 0.012, 0.014) * (0.7 + 0.6 * fbm(p * 90.0)); s.rough = 0.46; }
  else if (m == 20) { s.color = vec3(0.05, 0.017, 0.011); s.rough = 0.3; }
  else if (m == 21) { s.color = vec3(0.55, 0.47, 0.33) * (0.75 + 0.35 * step(0.5, fract(p.y * 700.0))); s.rough = 0.9; }
  return s;
}

/* ── The lights ── */
/** The window beside the picture, with its blinds: how much light comes through it to p, from the side of `l`. */
float beside(vec3 p, vec3 l) {
  float t = (-2.3 - p.x) / l.x;
  vec3 q = p + l * t;
  float in_ = smoothstep(0.0, 0.02, q.z - 0.10) * smoothstep(0.0, 0.02, 1.42 - q.z) * smoothstep(0.0, 0.02, q.y - 0.62) * smoothstep(0.0, 0.02, 2.02 - q.y);
  // The bar in its middle.
  in_ *= smoothstep(0.018, 0.028, abs(q.z - 0.76));
  float s = abs(fract(q.y / 0.082) - 0.5);
  return t > 0.0 ? in_ * smoothstep(0.20, 0.25, s) : 0.0;
}
const vec3 STREET = vec3(-0.868, 0.352, -0.350);
void lamp(vec3 p, out vec3 to, out float far, out vec3 much) {
  if (uLight == 0) {
    vec3 q = LAMP + vec3((rand() - 0.5) * 0.10, 0.006, 0.0) - p;
    far = length(q);
    to = q / far;
    far -= 0.0155;
    much = vec3(1.0, 0.70, 0.38) * 0.62 / max(far * far, 0.0008);
  } else if (uLight == 1) {
    to = normalize(STREET + (vec3(rand(), rand(), rand()) - 0.5) * 0.016);
    far = (-2.3 - p.x) / to.x - 0.02;
    much = vec3(0.46, 0.66, 1.0) * 2.6 * beside(p, to);
  } else if (uLight == 2) {
    vec3 q = vec3(-1.35 + (rand() - 0.5) * 0.9, 1.5 + (rand() - 0.5) * 0.5, 3.1) - p;
    far = length(q);
    to = q / far;
    much = vec3(1.0, 0.045, 0.030) * 26.0 * max(0.0, to.z) / (far * far);
  } else {
    vec3 q = ASH + mix(LIT, BUTT, 0.11) + vec3(0.0, 0.0095, 0.0) + (vec3(rand(), rand(), rand()) - 0.5) * 0.010 - p;
    far = length(q);
    to = q / far;
    much = vec3(1.0, 0.26, 0.045) * 0.0032 / max(far * far, 0.00012);
    far = max(0.0, far - 0.012);
  }
}
/** The town outside, out of focus. */
vec3 sky(vec3 o, vec3 d, bool straight) {
  if (d.z < 0.05) return vec3(0.0);
  vec2 q = d.xy / d.z;
  if (uLight == 1) {
    vec3 c = mix(vec3(0.030, 0.050, 0.095), vec3(0.008, 0.014, 0.034), smoothstep(-0.1, 0.5, q.y));
    for (int k = 0; k < 3; k++) {
      vec2 g = q * (9.0 + float(k) * 5.0) + float(k) * 7.7, i = floor(g), f = fract(g) - 0.5;
      float a = hash(i + float(k) * 31.0), r = 0.16 + 0.20 * hash(i + 9.0);
      vec2 off = (vec2(hash(i + 3.0), hash(i + 5.0)) - 0.5) * 0.3;
      float low = smoothstep(0.42, 0.0, q.y + 0.06 * float(k));
      vec3 tint = a > 0.92 ? vec3(0.4, 0.7, 1.0) : vec3(1.0, 0.62, 0.26);
      c += tint * step(0.60, a) * low * smoothstep(r, r * 0.82, length(f - off)) * (0.35 + 0.65 * smoothstep(0.4, 1.0, length(f - off) / r)) * 0.42;
    }
    return c;
  }
  if (uLight == 2) {
    // The sign of the bar across the street.
    vec2 s = q - vec2(-0.30, 0.255);
    float w = abs(length(max(abs(s) - vec2(0.085, 0.022), 0.0)) - 0.020);
    float bar = max(abs(s.x) - 0.070, abs(s.y) - 0.0045);
    return vec3(1.0, 0.05, 0.035) * (3.4 * smoothstep(0.011, 0.002, w) + 2.6 * smoothstep(0.008, 0.0, bar) + 0.5 * exp(-w * 22.0) + 0.07);
  }
  return vec3(0.0);
}

/* ── What is not light ── */
vec3 plain(vec3 o, vec3 d) {
  int m;
  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 260; i++) {
    float s = solid(o + d * t, m);
    if (s < 0.0002 + t * 0.00006) { hit = true; break; }
    t += s * 0.9;
    if (t > FAR) break;
  }
  vec3 p = o + d * t;
  if (uLight == 8) return hit ? look(m, p, normal(p), d).color : vec3(0.0);
  // The lit air between the eye and the wall.
  float haze = 0.0, far = hit ? t : 3.6;
  for (int i = 0; i < 6; i++) { vec3 q = o + d * far * (float(i) + rand()) / 6.0; haze += beside(q, STREET); }
  return vec3(t / 6.0, haze / 6.0, hit ? 0.0 : 1.0);
}
