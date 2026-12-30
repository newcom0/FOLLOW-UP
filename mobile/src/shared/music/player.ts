// The website's player (src/shared/music/player.ts) with the phone's own one: the same rules and the same names. One piece,
// round and round; it fades, never stops short; it is quiet, and stands still where it was, while the app is not on the
// screen and while something else is heard (`hush`: a voice message, a video, a recording).
// Two things differ. A phone asks for no first press, so the music of who left it on begins with the app. And there is no
// page to listen to: whatever plays a voice message or a video here calls `hush` itself.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { takeSound, type Turn } from "@/shared/phone/sound-mode";
import type { MusicChoice } from "./choice";
import { roundOf } from "./piece-files";
import type { Piece } from "./pieces";

/** Seconds: a piece comes in, one goes out for another, and everything goes quiet. */
const IN = 1.6, OUT = 1.2, QUIET = 0.5;
/** Milliseconds between two steps of a fade; the phone smooths each step. */
const STEP = 40;

/** A loudness on its way to another: quickly at first, then slower, as a browser fades. */
class Level {
  private from = 0;
  private since = 0;
  private soft = 1;
  constructor(private to = 0) {}
  go(to: number, secs: number) {
    const now = performance.now() / 1000;
    this.from = this.at(now);
    [this.to, this.since, this.soft] = [to, now, secs];
    return this;
  }
  at = (now: number) => this.to + (this.from - this.to) * Math.exp((this.since - now) / this.soft);
  moves = (now: number) => Math.abs(this.at(now) - this.to) > 0.002;
}
interface Playing {
  piece: Piece;
  player: AudioPlayer;
  gain: Level;
}

let piece: Piece | null = null;
let choice: Pick<MusicChoice, "on" | "volume"> = { on: false, volume: 0 };
const desk = new Level();
let playing: Playing | null = null;
/** Pieces that are going out for another. */
const leaving = new Set<Playing>();
/** Pieces that are being made ready. Chosen again meanwhile, one is not begun a second time: two copies would be heard. */
const loading = new Set<Piece>();
let rest: ReturnType<typeof setTimeout> | undefined;
let turn: Turn | null = null;
/** Turned off, a piece gives its player back; turned on again, it goes on from here. */
let left: { piece: Piece; at: number } | null = null;

const hushes = new Set<symbol>();

/** How loud the slider's place is: the ear needs a little less than half for "half as loud". */
export const loudOf = (volume: number) => volume ** 1.25;

const off = () => !piece || !choice.on || choice.volume === 0;
const quiet = () => off() || document.hidden || hushes.size > 0;

// A player is given back with release(): its remove() only takes it off a list, and it would play on, unheard.

/* ── Fades: a few steps while something changes, and nothing at all while it only plays ── */
let steps: ReturnType<typeof setInterval> | undefined;
function step() {
  const now = performance.now() / 1000, loud = desk.at(now);
  let moves = desk.moves(now);
  for (const p of playing ? [playing, ...leaving] : leaving) {
    p.player.volume = loud * p.gain.at(now);
    if (p.gain.moves(now)) moves = true;
    else if (leaving.delete(p)) p.player.release();
  }
  if (moves) steps ??= setInterval(step, STEP);
  else {
    clearInterval(steps);
    steps = undefined;
  }
}

async function load(next: Piece) {
  loading.add(next);
  turn ??= takeSound("music");
  try {
    const uri = await roundOf(next);
    if (piece !== next || quiet()) return;
    // (It was given back if everything was quiet for a while: taken again.)
    await (turn ??= takeSound("music")).ready;
    if (piece !== next || quiet()) return;
    const player = createAudioPlayer({ uri }, { updateInterval: 60_000 });
    const mine: Playing = { piece: next, player, gain: new Level().go(1, IN / 3) };
    player.addListener("playbackStatusUpdate", ({ error }) => {
      if (error) console.log("ERR", error);
      if (!error || playing !== mine) return;
      // The phone cleaned up under it, or can't read it: silence, until something changes.
      playing = null;
      player.release();
    });
    player.loop = true;
    player.volume = 0;
    if (left?.piece === next) void player.seekTo(left.at).catch(() => {});
    left = null;
    playing = mine;
    player.play();
    step();
  } catch {
    // It can't be read: silence.
  } finally {
    loading.delete(next);
  }
}

/** Quiet by now: the players stand still, and the phone's sound is given back to the others. */
function letGo() {
  clearTimeout(rest);
  rest = undefined;
  if (!quiet()) return;
  for (const p of leaving) p.player.release();
  leaving.clear();
  if (playing) {
    playing.player.volume = 0;
    playing.player.pause();
    if (off()) {
      left = { piece: playing.piece, at: playing.player.currentTime };
      playing.player.release();
      playing = null;
    }
  }
  turn?.leave();
  turn = null;
}

/** Makes what is heard follow what is wanted. Called after everything that could change it. */
function follow() {
  const still = quiet();
  if (playing && playing.piece !== piece) {
    playing.gain.go(0, (still ? 0.05 : OUT) / 4);
    leaving.add(playing);
    playing = null;
  }
  if (still) {
    desk.go(0, QUIET / 4);
    // Out of sight the phone stops our clocks too: at once, then.
    if (document.hidden) letGo();
    // The phone's sound is given back also when a piece was only on its way and nothing is heard yet.
    else if (playing || leaving.size || turn) rest ??= setTimeout(letGo, QUIET * 1000 + 700);
    return step();
  }
  clearTimeout(rest);
  rest = undefined;
  desk.go(loudOf(choice.volume), 0.3 / 4);
  if (playing) {
    const { player } = playing;
    turn ??= takeSound("music");
    // Also after another app took the sound away, for a call or for its own music.
    if (!player.playing) void turn.ready.then(() => playing?.player === player && !quiet() && player.play());
  } else if (!loading.has(piece!)) void load(piece!);
  step();
}

/** The piece to play (null: none) and the person's choice. */
export function tune(next: Piece | null, now: Pick<MusicChoice, "on" | "volume">) {
  piece = next;
  choice = now;
  follow();
}

/** Quiet, please, until the answer is called: a voice message is being recorded, or something else is heard. */
export function hush(): () => void {
  const mine = Symbol();
  hushes.add(mine);
  follow();
  return () => {
    if (hushes.delete(mine)) follow();
  };
}

/** Does something need quiet now (`hush`)? */
export const hushed = () => hushes.size > 0;
/** The same, for a theme that changes by itself. */
export const inUse = hushed;

/** Listens for the app going out of sight. Once. */
let listening = false;
export function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", follow);
}

/** What is heard now, for the test page. */
export const heardNow = () => playing && { id: playing.piece.id, at: playing.player.currentTime, playing: playing.player.playing, volume: playing.player.volume, leaving: leaving.size };
