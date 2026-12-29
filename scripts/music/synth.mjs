// The instruments and the mixing desk of the themes' music (scripts/music/make.mjs). Plain JavaScript that computes the
// sound sample by sample: no recordings, no library. Everything goes round: what rings past the end of a loop is laid
// over its beginning, and the echoes run round twice before they are kept, so a loop has no seam.

export const SR = 48000;
const TAU = Math.PI * 2;
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** The same "random" numbers every time, so the same music comes out. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "Eb4" → 63, and "Ed4" → 63.5: the E between the two, half flat, that most of the Arabic scales have. */
export function midi(name) {
  const [, letter, sign, octave] = /^([A-G])([#bd]?)(-?\d)$/.exec(name);
  return LETTERS[letter] + ({ "#": 1, b: -1, d: -0.5 }[sign] ?? 0) + (Number(octave) + 1) * 12;
}

/**
 * A line of music as text: "D4/1.5 Eb4/.5 -/1" is a D for a beat and a half, an E flat for half a beat and a rest.
 * After a note: ! louder, , softer, ~ played again and again (a tremolo), ^ with a quick note before it.
 */
export function line(text, from = 0) {
  let at = from;
  return text
    .replaceAll("|", " ")
    .trim()
    .split(/\s+/)
    .flatMap((word) => {
      const [, name, long, marks] = /^(-|[A-G][#bd]?-?\d)\/([\d.]+)([!,~^]*)$/.exec(word) ?? (() => { throw new Error(`not a note: ${word}`); })();
      const beat = at;
      at += Number(long);
      if (name === "-") return [];
      return [{ beat, long: Number(long), midi: midi(name), vel: marks.includes("!") ? 1 : marks.includes(",") ? 0.55 : 0.78, tremolo: marks.includes("~"), grace: marks.includes("^") }];
    });
}
export const beatsOf = (text) => text.replaceAll("|", " ").trim().split(/\s+/).reduce((n, w) => n + Number(/\/([\d.]+)/.exec(w)[1]), 0);

/** Two sides of sound, as long as the loop. */
export class Track {
  constructor(n) {
    this.n = n;
    this.L = new Float32Array(n);
    this.R = new Float32Array(n);
  }
  /** Lays a sound down at a moment (in samples); its end goes round to the beginning. pan: -1 left, 1 right. */
  add(sound, at, gain = 1, pan = 0) {
    const l = Math.cos(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2;
    const r = Math.sin(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2;
    let i = ((Math.round(at) % this.n) + this.n) % this.n;
    for (let k = 0; k < sound.length; k++) {
      this.L[i] += sound[k] * l;
      this.R[i] += sound[k] * r;
      if (++i === this.n) i = 0;
    }
    return this;
  }
  /** Each side through its own copy of a filter, twice round, so that the filter is already "warm" where the loop begins. */
  through(make) {
    for (const side of [this.L, this.R]) {
      const f = make();
      for (let i = 0; i < this.n; i++) f(side[i]);
      for (let i = 0; i < this.n; i++) side[i] = f(side[i]);
    }
    return this;
  }
  /** Louder and softer with time: `shape(i)`. */
  shaped(shape) {
    for (let i = 0; i < this.n; i++) {
      const g = shape(i);
      this.L[i] *= g;
      this.R[i] *= g;
    }
    return this;
  }
}

// ---------- filters ----------

/** The usual second-order filters (R. Bristow-Johnson's formulas). kind: low, high, band, peak (with gain in dB), shelf. */
export function biquad(kind, f, q = 0.707, gain = 0) {
  const w = (TAU * f) / SR, cos = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (kind === "low") [b0, b1, b2, a0, a1, a2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + al, -2 * cos, 1 - al];
  else if (kind === "high") [b0, b1, b2, a0, a1, a2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + al, -2 * cos, 1 - al];
  else if (kind === "band") [b0, b1, b2, a0, a1, a2] = [al, 0, -al, 1 + al, -2 * cos, 1 - al];
  else if (kind === "peak") [b0, b1, b2, a0, a1, a2] = [1 + al * A, -2 * cos, 1 - al * A, 1 + al / A, -2 * cos, 1 - al / A];
  else {
    // A high shelf.
    const s = 2 * Math.sqrt(A) * al;
    [b0, b1, b2, a0, a1, a2] = [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s), A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s];
  }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

/** A low-pass filter whose brightness can change with every sample (a synthesizer's): f(x, cutoff in Hz, 0 to 1 how much it rings). */
export function sweep() {
  let low = 0, band = 0;
  return (x, f, ring) => {
    const g = Math.tan((Math.PI * Math.min(f, SR * 0.45)) / SR), k = 2 - 1.9 * ring;
    const h = (x - (g + k) * band - low) / (1 + g * (g + k));
    const b = g * h + band, l = g * b + low;
    band = g * h + b;
    low = g * b + l;
    return l;
  };
}

// ---------- instruments: each gives one note ----------

/** A plucked string (Karplus and Strong's way): what the finger puts into the string goes round in it and dies away. */
export function pluck(f, secs, { bright = 0.5, at = 0.17, ring = 3, soft = 0.45, noise = 0.35 }, rnd) {
  const n = Math.round(secs * SR), out = new Float32Array(n);
  const period = SR / f, whole = Math.floor(period - soft - 0.3), rest = period - soft - whole;
  const tune = (1 - rest) / (1 + rest), keep = 10 ** (-3 / (f * ring));
  // The string pulled aside at one place: a step up there and a step down, with some of the finger's own noise.
  const string = new Float32Array(whole), touch = biquad("low", clamp(f * (2 + bright * 14), 400, 14000), 0.6);
  let mean = 0;
  for (let i = 0; i < whole * 2; i++) {
    const p = (i % whole) / whole;
    const v = touch((p < at ? 1 - at : -at) * (1 - noise) + (rnd() * 2 - 1) * noise);
    if (i >= whole) mean += string[i - whole] = v;
  }
  mean /= whole;
  let j = 0, last = 0, a1 = 0, b1 = 0;
  for (let i = 0; i < n; i++) {
    const y = string[j] - (i < whole ? mean : 0);
    const dull = keep * ((1 - soft) * y + soft * last);
    last = y;
    const t = tune * dull + a1 - tune * b1;
    a1 = dull; b1 = t;
    string[j] = t;
    if (++j === whole) j = 0;
    out[i] = y;
  }
  const end = Math.min(n, 0.06 * SR);
  for (let i = 0; i < end; i++) out[n - 1 - i] *= i / end;
  for (let i = 0; i < 40; i++) out[i] *= i / 40;
  return out;
}

/** Something struck: a few pure tones, each [times the pitch, how loud, how long it rings in seconds]. */
export function struck(f, parts, { attack = 0.001, click = 0, clickAt = 4000 } = {}, rnd = Math.random) {
  const long = Math.max(...parts.map((p) => p[2])) * 1.25, n = Math.round(long * SR), out = new Float32Array(n);
  for (const [times, loud, ring] of parts) {
    const w = (TAU * f * times) / SR, fall = Math.exp(-6.9 / (ring * SR));
    if (f * times > 17000) continue;
    let g = loud;
    const start = rnd() * 0.6;
    for (let i = 0; i < n; i++, g *= fall) out[i] += g * Math.sin(w * i + start);
  }
  if (click) {
    const f1 = biquad("band", clickAt, 1.2);
    for (let i = 0; i < 0.02 * SR; i++) out[i] += f1(rnd() * 2 - 1) * click * Math.exp(-i / (0.003 * SR));
  }
  const a = Math.max(8, attack * SR);
  for (let i = 0; i < a; i++) out[i] *= i / a;
  const end = 0.02 * SR;
  for (let i = 0; i < end; i++) out[n - 1 - i] *= i / end;
  return out;
}

/** A drum's low note, falling as the skin settles. */
export function thump({ from, to, fall = 0.03, ring = 0.35, second = 0.3, skin = 0.15 }, rnd) {
  const n = Math.round(ring * 1.5 * SR), out = new Float32Array(n), dull = biquad("low", 500, 0.7);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = to + (from - to) * Math.exp(-t / fall);
    phase += (TAU * f) / SR;
    const g = Math.exp((-6.9 * t) / ring) * Math.min(1, t / 0.0025);
    out[i] = g * (Math.sin(phase) + second * Math.sin(phase * 1.59) * Math.exp(-t * 14)) + dull(rnd() * 2 - 1) * skin * Math.exp(-t * 60) * Math.min(1, t / 0.001);
  }
  const end = 0.03 * SR;
  for (let i = 0; i < end; i++) out[n - 1 - i] *= i / end;
  return out;
}

/** A short hiss (a hat, the snare's wires, a drum's rings). */
export function hiss(ring, kind, f, q, rnd) {
  const n = Math.round(ring * 1.3 * SR), out = new Float32Array(n), a = biquad(kind, f, q), b = biquad(kind, f, q);
  for (let i = 0; i < n; i++) out[i] = b(a(rnd() * 2 - 1)) * Math.exp((-6.9 * i) / (ring * SR)) * Math.min(1, i / 30);
  return out;
}

/** A smooth saw: the jump is rounded over two samples, so it does not hiss with false tones. */
export function saw() {
  let p = 0;
  return (f, start) => {
    if (start !== undefined) p = start;
    const d = f / SR;
    p += d;
    if (p >= 1) p -= 1;
    let y = 2 * p - 1;
    if (p < d) { const t = p / d; y -= t + t - t * t - 1; }
    else if (p > 1 - d) { const t = (p - 1) / d; y -= t * t + t + t + 1; }
    return y;
  };
}

/**
 * One voice that sings a whole line: it slides from note to note, trembles on the long ones and breathes between them.
 * `tone(phase, f, open)` draws the wave from its phase (0 to 1); `open` is how loud it sings now.
 */
export function voice(notes, spb, { slide = 0.05, attack = 0.07, release = 0.18, tremble = 0.011, rate = 5.2, scoop = 0, tone, breath = 0 }, rnd) {
  const from = notes[0].beat, last = notes.at(-1), n = Math.round(((last.beat + last.long - from) * spb + release * 5) * SR), out = new Float32Array(n);
  let k = 0, f = Math.log2(hz(notes[0].midi)) - scoop, loud = 0, phase = 0, wait = 0;
  const air = biquad("band", hz(notes[0].midi) * 2, 2.2), top = biquad("high", 900, 0.7);
  for (let i = 0; i < n; i++) {
    const beat = from + i / SR / spb;
    while (k + 1 < notes.length && beat >= notes[k + 1].beat) { k++; wait = 0; }
    const note = notes[k], on = beat < note.beat + note.long - 0.04;
    const target = Math.log2(hz(note.midi));
    f += (target - f) * (1 - Math.exp(-1 / (slide * SR)));
    wait += 1 / SR;
    const shake = clamp((wait - 0.28) / 0.35, 0, 1) * tremble * Math.sin(TAU * rate * (i / SR));
    const aim = on ? note.vel * (0.86 + 0.14 * Math.min(1, wait / 0.4)) : 0;
    loud += (aim - loud) * (1 - Math.exp(-1 / ((aim > loud ? attack : release) * SR)));
    const now = 2 ** (f + shake);
    phase += now / SR;
    if (phase >= 1) phase -= 1;
    out[i] = loud * tone(phase, now, loud);
    if (breath) out[i] += top(air(rnd() * 2 - 1)) * breath * loud * (0.75 + 0.25 * Math.sin(phase * TAU));
  }
  return out;
}

// ---------- rooms ----------

/** A room: eight echoes that feed each other (a feedback delay network). Twice round, then kept. */
export function room(track, { long = 2, dark = 0.35, size = 1, wait = 0.018 }) {
  const N = 8, lens = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((x) => Math.round(x * size)), lines = lens.map((l) => new Float32Array(l));
  const at = new Int32Array(N), keep = lens.map((l) => 10 ** ((-3 * l) / (long * SR))), low = new Float64Array(N), out = new Track(track.n), gap = Math.round(wait * SR), v = new Float64Array(N);
  for (let turn = 0; turn < 2; turn++)
    for (let i = 0; i < track.n; i++) {
      const from = (i - gap + track.n) % track.n, l = track.L[from], r = track.R[from];
      let sum = 0;
      for (let k = 0; k < N; k++) {
        low[k] += (lines[k][at[k]] * keep[k] - low[k]) * (1 - dark);
        v[k] = low[k];
        sum += v[k];
      }
      sum *= 2 / N;
      for (let k = 0; k < N; k++) {
        lines[k][at[k]] = v[k] - sum + (k & 1 ? r : l) * (k & 2 ? -1 : 1) * 0.5;
        if (++at[k] === lens[k]) at[k] = 0;
      }
      if (turn) {
        out.L[i] = (v[0] - v[2] + v[4] - v[6]) * 0.7;
        out.R[i] = (v[1] - v[3] + v[5] - v[7]) * 0.7;
      }
    }
  return out;
}

/** An echo that goes from side to side. */
export function pingPong(track, secs, { back = 0.42, dull = 3200 }) {
  const d = Math.round(secs * SR), a = new Float32Array(d), b = new Float32Array(d), fa = biquad("low", dull), fb = biquad("low", dull), out = new Track(track.n);
  let j = 0;
  for (let turn = 0; turn < 2; turn++)
    for (let i = 0; i < track.n; i++) {
      const x = a[j], y = b[j];
      a[j] = fa((track.L[i] + track.R[i]) * 0.5 + y * back);
      b[j] = fb(x * back);
      if (turn) { out.L[i] = x; out.R[i] = y; }
      if (++j === d) j = 0;
    }
  return out;
}

// ---------- the desk ----------

/** How loud it sounds to a person (ITU-R BS.1770, in LUFS), leaving out the quiet moments. */
export function loudness(L, R, rate = SR) {
  const scale = (x) => (x * rate) / rate;
  const heard = [L, R].map((side) => {
    const shelf = biquad("shelf", scale(1681), 0.71, 4), high = biquad("high", scale(38), 0.5), out = new Float32Array(side.length);
    for (let i = 0; i < side.length; i++) out[i] = high(shelf(side[i]));
    return out;
  });
  const hop = Math.round(rate / 10), blocks = [];
  for (let i = 0; i + hop * 4 <= L.length; i += hop) {
    let s = 0;
    for (const side of heard) for (let k = i; k < i + hop * 4; k += 2) s += side[k] * side[k];
    blocks.push(s / (hop * 2));
  }
  const db = (p) => -0.691 + 10 * Math.log10(p + 1e-15);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const some = blocks.filter((p) => db(p) > -70);
  const gate = db(mean(some)) - 10;
  return db(mean(some.filter((p) => db(p) > gate)));
}

/** Puts the parts together, each as loud as asked ([track, LUFS]). */
export function mix(n, parts) {
  const out = new Track(n);
  for (const [track, level] of Object.values(parts)) {
    const g = 10 ** ((level - loudness(track.L, track.R)) / 20);
    for (let i = 0; i < n; i++) {
      out.L[i] += track.L[i] * g;
      out.R[i] += track.R[i] * g;
    }
  }
  return out;
}

/** The last step: as loud as asked, and no peak over the ceiling (what would be over it is held down gently, a little before). */
export function master(track, { level = -17.5, ceiling = -2 } = {}) {
  const n = track.n, top = 10 ** (ceiling / 20), look = Math.round(0.004 * SR);
  for (let turn = 0; turn < 3; turn++) {
    const g = 10 ** ((level - loudness(track.L, track.R)) / 20);
    for (let i = 0; i < n; i++) { track.L[i] *= g; track.R[i] *= g; }
    const need = new Float32Array(n);
    for (let i = 0; i < n; i++) need[i] = Math.min(1, top / Math.max(1e-9, Math.abs(track.L[i]), Math.abs(track.R[i])));
    // The lowest of what is needed just around each moment, let go slowly.
    const hold = new Float32Array(n);
    let g1 = 1;
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < n; i++) {
        g1 = Math.min(need[(i + look) % n], g1 + (1 - g1) * (1 / (0.12 * SR)));
        if (r) hold[i] = g1;
      }
    let sum = 0;
    for (let i = n - look; i < n; i++) sum += hold[i];
    for (let i = 0; i < n; i++) {
      sum += hold[i] - hold[(i - look + n) % n];
      const k = Math.min(1, sum / look);
      track.L[i] *= k;
      track.R[i] *= k;
    }
  }
  return track;
}
