// Baghdad: an evening on the Tigris, for the instruments of the old coffee houses of the city: an oud, a santur (struck
// strings that shimmer) and a joza (a small fiddle on a coconut shell). In maqam Lami on D (D, E flat, F, G, A flat,
// B flat, C), which a singer of Baghdad brought into the Iraqi song a hundred years ago; the tune is our own. 66 beats a
// minute, twenty-four bars of four: A, A with another end, B for the joza, C high for all, D low, A home.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "baghdad";
export const scale = ["D", "Eb", "F", "G", "Ab", "Bb", "C"];
const BPM = 66, BARS = 24, spb = 60 / BPM;

const A = "D4/1.5! Eb4/.5 F4/1 G4/1 | Ab4/1!^ G4/.5 F4/.5 G4/2~ | F4/1! Eb4/.5 F4/.5 G4/.5 F4/.5 Eb4/1^ | D4/2.5~ C4/.5, Bb3/.5, C4/.5,";
const A2 = "D4/1! F4/.5 G4/.5 Ab4/1^ G4/1 | F4/.5 G4/.5 Ab4/.5 Bb4/.5 Ab4/1^ G4/1 | F4/1!^ G4/.5 F4/.5 Eb4/.5 F4/.5 Eb4/.5 C4/.5 | D4/4~";
const B = "G4/1! Ab4/.5 Bb4/.5 C5/2 | D5/1! C5/.5 Bb4/.5 C5/1 Bb4/1 | Ab4/1! Bb4/.5 Ab4/.5 G4/1 F4/1 | G4/4";
const C = "D5/1.5! Eb5/.5 D5/1 C5/1 | Bb4/1 C5/.5 Bb4/.5 Ab4/2 | G4/1! Ab4/.5 G4/.5 F4/.5 G4/.5 F4/.5 Eb4/.5 | F4/2 Eb4/1 C4/1";
const D = "C4/1 D4/.5 Eb4/.5 F4/1! Eb4/1 | D4/.5 Eb4/.5 F4/.5 G4/.5 F4/1^ Eb4/1 | C4/1 Eb4/1^ D4/.5 C4/.5 Bb3/1 | C4/1.5 Bb3/.5 C4/1 Eb4/1^";
const A3 = "D4/1.5! Eb4/.5 F4/1 Ab4/1 | G4/1^ F4/.5 G4/.5 Ab4/2~ | G4/1! F4/.5 Eb4/.5 F4/.5 Eb4/.5 C4/1^ | D4/4~";
export const lead = [A, A2, B, C, D, A3].flatMap((t, i) => line(t, i * 16));
/** What the santur walks through under the tune, bar by bar. */
const GROUND = "D G D D  D G F D  C G F G  D Eb Eb F  C D C C  D G D D".split(/\s+/);
const WALK = { D: ["D3", "G3", "D4", "F4", "G4", "F4", "D4", "G3"], G: ["G2", "D3", "G3", "Bb3", "D4", "Bb3", "G3", "D3"], C: ["C3", "G3", "C4", "Eb4", "G4", "Eb4", "C4", "G3"], F: ["F2", "C3", "F3", "Ab3", "C4", "Ab3", "F3", "C3"], Eb: ["Eb3", "Bb3", "Eb4", "G4", "Bb4", "G4", "Eb4", "Bb3"] };

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1258), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const oud = new Track(n), santur = new Track(n), joza = new Track(n), low = new Track(n), drum = new Track(n), bows = new Track(n);
  const up = (m) => { const s = scale.map((x) => midi(`${x}4`) % 12); let k = m + 1; while (!s.includes(k % 12)) k++; return k; };

  const course = (m, when, vel, secs) => {
    for (const [cents, late, pan] of [[-2.5, 0, -0.2], [2.5, 0.004, -0.02]]) oud.add(pluck(hz(m) * 2 ** (cents / 1200), secs, { bright: 0.28 + vel * 0.55, at: 0.15, ring: 2.4, soft: 0.36, noise: 0.24 }, rnd), when + late * SR, vel * 0.5, pan);
  };
  // Four strings for each note of the santur, never quite together: that is its shimmer.
  const strike = (m, when, vel, pan) => {
    for (const [cents, late] of [[-4, 0], [-1, 0.0015], [2, 0.003], [5, 0.0045]]) santur.add(struck(hz(m) * 2 ** (cents / 1200), [[1, 0.5, 2.3], [2.003, 0.3, 1.5], [3.01, 0.17, 1], [4.03, 0.1, 0.7], [5.06, 0.06, 0.45], [7.1, 0.03, 0.2]], { click: 0.14, clickAt: 3800 }, rnd), when + late * SR, vel * 0.25, pan);
  };

  for (const note of lead) {
    const part = Math.floor(note.beat / 16), when = at(note.beat) + off(8), secs = Math.min(3.4, note.long * spb + 1.5);
    const mine = part !== 2 && part !== 3;
    if (mine) {
      if (note.grace) course(up(note.midi), when - 0.08 * SR, note.vel * 0.42, 0.4);
      course(note.midi, when, note.vel * (0.94 + rnd() * 0.12), secs);
      if (note.vel === 1) course(note.midi - 12, when + 0.012 * SR, 0.46, secs + 0.6);
      if (note.tremolo) for (let k = 4, last = note.long * 8 - 2; k < last; k++) course(note.midi, at(note.beat + k / 8) + off(5), 0.14 + 0.19 * Math.sin((Math.PI * (k - 3)) / (last - 3)) + (k % 2 ? 0 : 0.05), 0.9);
    }
    // The santur plays the high part an octave up, and answers the end of the tune.
    if (part === 3 || part === 5) {
      strike(note.midi + 12, when, note.vel * 0.62, 0.3);
      if (note.long >= 2) for (let k = 2; k < note.long * 6; k++) strike(note.midi + (k % 2 ? 0 : 12), at(note.beat + k / 6) + off(4), 0.1 + 0.12 * Math.sin((Math.PI * k) / (note.long * 6)), 0.3);
    }
  }
  oud.through(() => { const a = biquad("peak", 108, 2.2, 5), b = biquad("peak", 235, 2.5, 4), c = biquad("low", 8800, 0.6); return (x) => c(b(a(x))); });

  for (let bar = 0; bar < BARS; bar++) {
    const part = Math.floor(bar / 4), loud = [0.3, 0.62, 0.7, 0.42, 0.55, 0.6][part];
    WALK[GROUND[bar]].forEach((m, k) => {
      if (part === 0 && k % 2) return;
      strike(midi(m) + 12, at(bar * 4 + k / 2) + off(9), loud * (k % 4 === 0 ? 0.62 : 0.34 + rnd() * 0.12), 0.42 - k * 0.04);
    });
    // The lowest string of the oud, on the first of the bar and before the next.
    const foot = midi(WALK[GROUND[bar]][0]) - (GROUND[bar] === "D" || GROUND[bar] === "Eb" || GROUND[bar] === "C" ? 12 : 0);
    for (const [beat, v] of [[0, 0.8], [2.5, 0.42]]) low.add(pluck(hz(foot), 2.6, { bright: 0.26, at: 0.2, ring: 2.8, soft: 0.42, noise: 0.18 }, rnd), at(bar * 4 + beat) + off(7), v, -0.1);
  }

  // The joza: gut strings and a small shell that sings through its nose.
  const bow = (p, f, open) => { let s = 0; const top = Math.min(18, Math.floor(7200 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p + k * k * 0.5) / k ** 0.95) * Math.exp(-(k - 1) * (0.24 - 0.13 * open)); return s; };
  for (const [from, to, loud] of [[32, 48, 0.44], [48, 64, 0.34], [80, 96, 0.24]]) {
    const l = lead.filter((x) => x.beat >= from && x.beat < to);
    joza.add(voice(l, spb, { tone: bow, slide: 0.042, attack: 0.085, release: 0.14, tremble: 0.0105, rate: 5.1, scoop: 0.045, breath: 0.07 }, rnd), at(from), loud, 0.12);
  }
  joza.through(() => { const a = biquad("peak", 560, 2.4, 5), b = biquad("peak", 1450, 2, 4), c = biquad("low", 5200, 0.7); return (x) => c(b(a(x))); });

  // Bows far behind hold the ground from the second part on.
  const soft = (p, f) => { let s = 0; const top = Math.min(9, Math.floor(3200 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.6) / k ** 1.6; return s; };
  const held = GROUND.slice(4).map((g, i) => ({ beat: 16 + i * 4, long: 4, midi: midi(WALK[g][0]) + (g === "G" || g === "F" ? 12 : 0), vel: 0.7 })).reduce((all, x) => { const was = all.at(-1); if (was?.midi === x.midi) was.long += 4; else all.push(x); return all; }, []);
  for (const [cents, pan] of [[-7, -0.6], [7, 0.6]]) for (const oct of [0, 12]) bows.add(voice(held.map((x) => ({ ...x, midi: x.midi + oct + cents / 100 })), spb, { tone: soft, slide: 0.09, attack: 0.6, release: 0.5, tremble: 0.004, rate: 4.6 + pan * 0.4 }, rnd), at(16), oct ? 0.16 : 0.3, pan);

  // A drum under the fingers, hardly there, from the second part.
  const dum = () => thump({ from: 132, to: 84, fall: 0.03, ring: 0.6, second: 0.4, skin: 0.3 }, rnd), tak = () => struck(330, [[1, 0.42, 0.13], [1.59, 0.4, 0.1], [2.3, 0.3, 0.08], [3.2, 0.2, 0.05]], { click: 0.7, clickAt: 3400 }, rnd);
  for (let bar = 4; bar < BARS; bar++) {
    const thin = bar >= 16 && bar < 20;
    for (const [beat, what, v] of [[0, "d", 0.9], [1.5, "t", 0.36], [2, "d", thin ? 0 : 0.5], [3, "t", 0.6], ...(thin ? [] : [[2.5, "t", 0.16], [3.5, "t", 0.2]])]) if (v) { drum.add(what === "d" ? dum() : tak(), at(bar * 4 + beat) + off(6), what === "d" ? v : v * 0.5, what === "d" ? 0 : 0.2); if (what === "t") drum.add(hiss(0.1, "high", 6800, 0.7, rnd), at(bar * 4 + beat) + off(5), v * 0.07, 0.25); }
  }

  const dry = mix(n, { oud: [oud, -20], santur: [santur, -23], joza: [joza, -22], low: [low, -26], drum: [drum, -27.5], bows: [bows, -31] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 2.9, dark: 0.4, size: 1.3, wait: 0.026 }), -27.5] });
}
