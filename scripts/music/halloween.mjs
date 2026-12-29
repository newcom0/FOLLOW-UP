// Halloween: an old music box in A minor over a low organ, far strings, a bell and a little wind. A slow waltz, 96 beats
// a minute, thirty-two bars of three: A, A with another end, B (further away), A.
import { biquad, dice, hz, line, midi, mix, room, SR, struck, Track, voice } from "./synth.mjs";

export const name = "halloween";
// A minor with the raised seventh (G sharp), and B flat for the strange turn in the middle part.
export const scale = ["A", "B", "C", "D", "E", "F", "G#", "Bb"];
const BPM = 96, BARS = 32, spb = 60 / BPM;

const TUNE = [
  "A5/1.5! B5/.5 C6/1 | E6/2 C6/1 | D6/1.5 C6/.5 A5/1 | C6/2 A5/1, | F5/1 A5/1 D6/1! | B5/1.5 D6/.5 F6/1 | E6/1 D6/1 B5/1 | G#5/2 E5/1,",
  "A5/1.5! B5/.5 C6/1 | E6/1 C6/1 G#5/1 | A5/1.5 C6/.5 F6/1! | E6/1 D6/1 A5/1 | D6/1.5 C6/.5 B5/1 | G#5/1 B5/1 D6/1 | C6/1 A5/2 | -/2 E5/1,",
  "F6/1.5! E6/.5 D6/1 | B5/1 D6/1 F6/1 | E6/1.5 D6/.5 C6/1 | A5/2 C6/1, | D6/1.5! C6/.5 Bb5/1 | F5/1 Bb5/1 D6/1 | B5/1 G#5/1 E5/1 | E5/.5, G#5/.5, B5/.5 D6/.5 E6/1",
  "A5/1.5! B5/.5 C6/1 | E6/2 C6/1 | D6/1.5 C6/.5 A5/1 | F6/1 D6/1 A5/1 | B5/1.5 D6/.5 F6/1! | E6/1 D6/.5 B5/.5 G#5/1 | A5/3 | -/1 C6/1, E6/1,",
];
export const lead = TUNE.flatMap((t, i) => line(t, i * 24));
/** The harmony, bar by bar: the bass, then the notes above it. */
const CHORDS = {
  Am: ["A2", "C4", "E4", "A4"], F: ["F2", "C4", "F4", "A4"], Dm: ["D3", "A3", "D4", "F4"], Bo: ["B2", "D4", "F4", "B4"], E: ["E2", "B3", "D4", "G#4"],
  Au: ["C3", "C4", "E4", "G#4"], Go: ["G#2", "B3", "D4", "F4"], Bb: ["Bb2", "D4", "F4", "Bb4"],
};
export const harmony = "Am Am F F Dm Bo E E  Am Au F Dm Bo E Am Am  Dm Go Am F Bb Bb E E  Am Am F Dm Bo E Am Am".split(/\s+/);

export function render() {
  const n = Math.round(BARS * 3 * spb * SR), rnd = dice(1031), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const box = new Track(n), comb = new Track(n), organ = new Track(n), strings = new Track(n), bell = new Track(n), wind = new Track(n);

  // A tooth of the music box: its own tone, and the high ones of a small steel bar that die at once.
  const tooth = (m, vel) => struck(hz(m) * 2 ** ((rnd() * 5 - 2.5) / 1200), [[1, 0.62, 2.1], [2.003, 0.1, 0.9], [6.267, 0.26 * vel, 0.26], [17.55, 0.09 * vel, 0.06]], { attack: 0.0012, click: 0.16 * vel, clickAt: 5200 }, rnd);
  for (const note of lead) {
    // The drum of the box turns a little unevenly, and slows down before each new part.
    const slow = [23, 47, 71, 95].some((b) => note.beat >= b - 1 && note.beat <= b) ? 0.012 * SR : 0;
    const when = at(note.beat) + off(9) + slow;
    box.add(tooth(note.midi, note.vel), when, note.vel, 0.12 + (note.midi - 81) * 0.015);
    if (note.vel === 1) box.add(tooth(note.midi - 12, 0.6), when + 0.012 * SR, 0.4, -0.1);
  }
  harmony.forEach((c, bar) => {
    const [low, ...up] = CHORDS[c].map(midi);
    // One, two, three: the bass tooth, then two of the chord.
    comb.add(tooth(low + 12, 0.5), at(bar * 3) + off(8), 0.85, -0.3);
    comb.add(tooth(up[0], 0.4), at(bar * 3 + 1) + off(8), 0.5, -0.2);
    comb.add(tooth(up[1], 0.4), at(bar * 3 + 1) + off(8), 0.42, -0.12);
    comb.add(tooth(up[2], 0.4), at(bar * 3 + 2) + off(8), 0.46, -0.05);
  });

  // The organ: a few pipes on each note of the chord, held under the bar and a little into the next.
  const pipe = (m, secs, loud) => {
    const long = Math.round((secs + 0.7) * SR), out = new Float32Array(long), f = hz(m), pipes = [[0.5, 0.35], [1, 1], [2, 0.42], [3, 0.12], [4, 0.1]].map(([k, g]) => [(f * k * 6.283185307) / SR, g, rnd() * 6.28]);
    for (let i = 0; i < long; i++) {
      const t = i / SR, g = Math.min(1, t / 0.32) * Math.min(1, (long - i) / (0.65 * SR)), air = 1 + 0.045 * Math.sin(6.283185307 * 4.1 * t + m);
      let s = 0;
      for (const [w, h, p] of pipes) s += h * Math.sin(w * i + p);
      out[i] = s * g * g * (3 - 2 * g) * air * loud;
    }
    return out;
  };
  harmony.forEach((c, bar) => {
    // The same chord twice is one long chord.
    if (harmony[bar - 1] === c && bar % 8) return;
    const bars = harmony[bar + 1] === c && (bar + 1) % 8 ? 2 : 1;
    CHORDS[c].map(midi).forEach((m, k) => organ.add(pipe(k ? m - (m > 67 ? 12 : 0) : m, bars * 3 * spb, k ? 0.42 : 0.8), at(bar * 3), 1, (k - 1.5) * 0.2));
  });
  organ.through(() => biquad("low", 1500, 0.6));

  // Far strings hold one high line in the second and the third part.
  const far = [line("E5/6 | F5/3 A5/3 | B5/3 G#5/3 | A5/6", 24), line("D5/3 F5/3 | E5/3 C5/3 | D5/3 F5/3 | G#5/3 B5/3", 48)].map((l) => l.map((x) => ({ ...x, vel: 0.7 })));
  const bow = (p, f) => { let s = 0; const top = Math.min(12, Math.floor(5200 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.7) / k ** 1.25; return s; };
  for (const l of far)
    for (const [cents, pan] of [[-7, -0.6], [0, 0.1], [8, 0.6]])
      strings.add(voice(l.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: bow, slide: 0.09, attack: 0.5, release: 0.5, tremble: 0.007, rate: 5 + pan }, rnd), at(l[0].beat) + off(20), 0.33, pan);

  // One bell, far away, where a part begins.
  for (const [beat, note] of [[0, "A3"], [48, "D4"], [72, "A3"]]) bell.add(struck(hz(midi(note)), [[0.5, 0.3, 5], [1, 0.5, 4], [1.19, 0.26, 2.6], [1.5, 0.12, 2.2], [2, 0.3, 2], [2.52, 0.12, 1.2], [3.01, 0.1, 0.9], [4.1, 0.06, 0.5]], { attack: 0.004 }, rnd), at(beat), 1, 0.25);

  // Wind: hiss through a narrow opening that slowly changes (a whole number of times in the loop).
  const loop = n / SR;
  for (const [side, turn] of [[wind.L, 0], [wind.R, 1.7]]) {
    const air = Float32Array.from({ length: n }, () => rnd() * 2 - 1);
    let low = 0, band = 0;
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < n; i++) {
        const w = (6.283185307 * i) / SR / loop, f = 520 + 210 * Math.sin(3 * w + turn) + 120 * Math.sin(7 * w + 2 * turn), g = Math.tan((Math.PI * f) / SR), k = 0.16;
        const h = (air[i] - (g + k) * band - low) / (1 + g * (g + k)), b = g * h + band, l = g * b + low;
        band = g * h + b; low = g * b + l;
        if (r) side[i] = b * k * (0.42 + 0.3 * Math.sin(2 * w + 0.6 + turn * 0.4) + 0.24 * Math.sin(5 * w + turn));
      }
  }

  const dry = mix(n, { box: [box, -20], comb: [comb, -26], strings: [strings, -32], bell: [bell, -31] });
  const hall = room(dry, { long: 3.1, dark: 0.3, size: 1.3, wait: 0.03 });
  return mix(n, { dry: [dry, -18], hall: [hall, -26], organ: [organ, -28], wind: [wind, -37] });
}
