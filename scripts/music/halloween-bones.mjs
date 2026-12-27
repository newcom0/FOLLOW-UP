// Halloween, the second piece: the bones dance. A xylophone, a clarinet that creeps, plucked basses on tiptoe and a few
// knocks, in A minor like the first. 126 beats a minute, thirty-two bars of four: A, A turned round, B, A together.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "halloween-bones";
// A minor with G and G sharp; B flat and E flat for the strange turns of the middle part.
export const scale = ["A", "B", "C", "D", "E", "F", "G", "G#", "Bb", "Eb"];
const BPM = 126, BARS = 32, spb = 60 / BPM;

const A = "A4/.5! -/.5 C5/.5 -/.5 E5/.5 -/.5 C5/.5 -/.5 | B4/.5 C5/.5 B4/.5 A4/.5 G#4/1 E4/1 | A4/.5! B4/.5 C5/.5 D5/.5 E5/1! F5/1 | E5/2 -/2 | D5/.5! -/.5 F5/.5 -/.5 A5/.5 -/.5 F5/.5 -/.5 | E5/.5 F5/.5 E5/.5 D5/.5 C5/1 A4/1 | B4/.5 C5/.5 D5/.5 B4/.5 G#4/.5 B4/.5 E5/1! |";
const TURNED = "A4/.5! E5/.5, C5/.5 E5/.5, A4/.5 E5/.5, C5/.5 E5/.5, | G#4/.5! E5/.5, B4/.5 E5/.5, G#4/1 E4/1 | A4/.5! C5/.5 E5/.5 A5/.5 G5/1! F5/1 | E5/2 -/1 E5/.5 E5/.5 | D5/.5! F5/.5, A5/.5 F5/.5, D5/.5 F5/.5, A5/.5 F5/.5, | C5/.5! E5/.5, A5/.5 E5/.5, C5/1 A4/1 | B4/.5! D5/.5 F5/.5 D5/.5 E5/.5 D5/.5 B4/.5 G#4/.5 | A4/1 C5/1 A4/1! -/1";
const CREEP = "F5/1.5! E5/.5 F5/1 D5/1 | E5/1.5 D5/.5 E5/1 C5/1 | D5/1.5 C5/.5 D5/1 Bb4/1 | C5/1 B4/1 A4/1 G#4/1 | F5/.5! F5/.5 F5/1 A5/1 F5/1 | E5/.5 E5/.5 E5/1 A5/1 E5/1 | Eb5/1! D5/1 C5/1 B4/1 | G#4/1 B4/1 E5/2";
export const lead = [`${A} A4/1 E5/1 A5/1! -/1`, TURNED, CREEP, `${A} A4/1 E5/1 A4/2!`].flatMap((t, i) => line(t, i * 32));
/** The harmony, bar by bar: the bass and its other note, then the chord. */
const CHORDS = {
  Am: ["A2", "E2", "A3", "C4", "E4"], E: ["E2", "B2", "G#3", "B3", "D4"], Dm: ["D3", "A2", "A3", "D4", "F4"], Bb: ["Bb2", "F2", "Bb3", "D4", "F4"],
  F: ["F2", "C3", "A3", "C4", "F4"], Bo: ["B2", "F2", "A3", "D4", "F4"],
};
export const harmony = "Am E Am Am Dm Am E Am  Am E Am Am Dm Am E Am  Dm Am Bb E F Am Bo E  Am E Am Am Dm Am E Am".split(/\s+/);

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(3110), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const bones = new Track(n), reed = new Track(n), bass = new Track(n), pizz = new Track(n), knocks = new Track(n), shiver = new Track(n);

  // A bar of the xylophone: short, dry wood.
  const wood = (m, vel) => struck(hz(m) * 2 ** ((rnd() * 6 - 3) / 1200), [[1, 0.8, 0.42], [3.01, 0.3 * vel, 0.16], [6.1, 0.18 * vel, 0.07], [9.7, 0.1 * vel, 0.04]], { attack: 0.0008, click: 0.35 * vel, clickAt: 2600 }, rnd);
  const creeping = (beat) => beat >= 64 && beat < 96;
  for (const note of lead) {
    if (creeping(note.beat)) continue;
    bones.add(wood(note.midi + 12, note.vel), at(note.beat) + off(5), note.vel, (note.midi - 72) * 0.025);
    // A second skeleton, an octave lower, in the turned part and at the end.
    if (note.beat >= 32) bones.add(wood(note.midi, note.vel * 0.7), at(note.beat) + 0.012 * SR + off(5), note.vel * 0.45, -0.35);
  }
  // While the clarinet creeps, the bones only rattle behind it.
  for (let bar = 16; bar < 24; bar++) for (const [k, m] of CHORDS[harmony[bar]].slice(2).map(midi).entries()) bones.add(wood(m + 24, 0.4), at(bar * 4 + 1.5 + k * 0.25) + off(6), 0.34, 0.2 + k * 0.12);

  // The clarinet: mostly the odd tones.
  const pipe = (p, f, open) => { let s = 0; const top = Math.min(15, Math.floor(5200 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p) / k ** 1.15) * (k % 2 ? 1 : 0.14 + 0.02 * k) * Math.exp(-(k - 1) * (0.2 - 0.1 * open)); return s; };
  const sings = (from, to, down, loud) => {
    const phrases = [];
    for (const note of lead.filter((x) => x.beat >= from && x.beat < to)) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1 && note.beat % 16) l.push(note); else phrases.push([note]); }
    for (const l of phrases) reed.add(voice(l.map((x) => ({ ...x, midi: x.midi - down })), spb, { tone: pipe, slide: 0.028, attack: 0.03, release: 0.06, tremble: 0.006, rate: 5, scoop: 0.03, breath: 0.1 }, rnd), at(l[0].beat), loud, 0.2);
  };
  sings(64, 96, 12, 0.5);
  sings(96, 128, 12, 0.34);

  harmony.forEach((c, bar) => {
    const [one, five, ...up] = CHORDS[c].map(midi), b = bar * 4, last = bar % 8 === 7;
    // One, two, three, four: a bass, the chord, the other bass, the chord. All of it short, on tiptoe.
    for (const [beat, m] of [[0, one], [2, five]]) bass.add(pluck(hz(m), 0.8, { bright: 0.28, at: 0.2, ring: 0.7, soft: 0.45, noise: 0.3 }, rnd), at(b + beat) + off(5), 1, -0.1);
    for (const beat of last ? [1] : [1, 3]) for (const [k, m] of up.entries()) pizz.add(pluck(hz(m), 0.5, { bright: 0.4, at: 0.22, ring: 0.42, soft: 0.42, noise: 0.25 }, rnd), at(b + beat) + off(5) + k * 0.004 * SR, 0.6, -0.4 + k * 0.12);
    // Knocks on a coffin's lid, and a dry shake between them.
    knocks.add(thump({ from: 190, to: 120, fall: 0.02, ring: 0.2, second: 0.5, skin: 0.5 }, rnd), at(b), bar % 4 ? 0.45 : 0.8, 0.1);
    if (last) for (const beat of [3, 3.5]) knocks.add(thump({ from: 210, to: 140, fall: 0.02, ring: 0.16, second: 0.5, skin: 0.6 }, rnd), at(b + beat), 0.85, 0.1);
    if (bar >= 8) for (let k = 0; k < 8; k++) knocks.add(hiss(0.035, "band", 5200, 1.2, rnd), at(b + k / 2) + off(4), k % 2 ? 0.7 : 0.3, 0.45);
  });

  // Violins that shiver on one high note under the creeping part.
  const bow = (p, f) => { let s = 0; const top = Math.min(12, Math.floor(6000 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.7) / k ** 1.2; return s; };
  const high = line("A5/8 | Bb5/4 G#5/4 | A5/8 | B5/4 G#5/4", 64).map((x) => ({ ...x, vel: 0.7 }));
  for (const [cents, pan] of [[-8, -0.6], [7, 0.6]]) shiver.add(voice(high.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: bow, slide: 0.05, attack: 0.3, release: 0.3, tremble: 0.01, rate: 7 + pan }, rnd), at(64), 0.3, pan);
  shiver.shaped((i) => 0.72 + 0.28 * Math.sin((6.283185307 * 13 * i) / SR));
  reed.through(() => biquad("low", 4200, 0.7));

  const dry = mix(n, { bones: [bones, -20.5], reed: [reed, -24], bass: [bass, -23.5], pizz: [pizz, -27.5], knocks: [knocks, -30], shiver: [shiver, -36] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 1.9, dark: 0.34, size: 1.1, wait: 0.022 }), -28.5] });
}
