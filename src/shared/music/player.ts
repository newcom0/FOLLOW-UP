// Plays one piece, round and round, under the site (Web Audio, so the volume works on an iPhone too).
// - Nothing is downloaded, and no sound is opened, before the music is on and the person has pressed something (browsers
//   allow no sound before that).
// - It fades, never stops short: another theme's piece comes in while the old one goes out.
// - It is quiet, and stands still where it was, while the tab is out of sight and while something else is heard: a voice
//   message or a video on the page, or a message being recorded (`hush`).
// - A piece that does not load is only silence; it is asked for again the next time something changes.
import type { MusicChoice } from "./choice";
import { LAP, type Piece } from "./pieces";

/** Seconds: a piece comes in, one goes out for another, and everything goes quiet. */
const IN = 1.6, OUT = 1.2, QUIET = 0.5;

let piece: Piece | null = null;
let choice: Pick<MusicChoice, "on" | "volume"> = { on: false, volume: 0 };
let pressed = false;
let audio: AudioContext | null = null;
let desk: GainNode | null = null;
let playing: { piece: Piece; source: AudioBufferSourceNode; gain: GainNode } | null = null;
let loading: Piece | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;

const hushes = new Set<symbol>();
/** The voice messages and videos of the page that are playing now. */
const heard = new Set<HTMLMediaElement>();

/** How loud the slider's place is: the ear needs a little less than half for "half as loud". */
export const loudOf = (volume: number) => volume ** 1.25;

const quiet = () => !choice.on || choice.volume === 0 || document.hidden || hushes.size > 0 || heard.size > 0;

function fade(gain: AudioParam, to: number, secs: number, now: number) {
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(to, now, secs / 4);
}

function stop(what: NonNullable<typeof playing>, now: number, secs: number) {
  fade(what.gain.gain, 0, secs, now);
  what.source.stop(now + secs * 1.5);
  what.source.onended = () => what.gain.disconnect();
}

async function load(next: Piece, into: AudioContext, out: AudioNode) {
  loading = next;
  try {
    const answer = await fetch(next.src);
    if (!answer.ok) return;
    const sound = await into.decodeAudioData(await answer.arrayBuffer());
    if (piece !== next) return;
    const source = into.createBufferSource(), gain = into.createGain(), now = into.currentTime;
    source.buffer = sound;
    source.loop = true;
    source.loopStart = LAP;
    source.loopEnd = LAP + next.secs;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(1, now, IN / 3);
    source.connect(gain).connect(out);
    source.start(now, LAP);
    playing = { piece: next, source, gain };
  } catch {
    // No connection, or a browser that can't read it: silence.
  } finally {
    if (loading === next) loading = null;
  }
}

/** Makes what is heard follow what is wanted. Called after everything that could change it. */
function follow() {
  const still = quiet();
  if (playing && playing.piece !== piece) {
    if (audio) stop(playing, audio.currentTime, still ? 0.05 : OUT);
    playing = null;
  }
  if (!piece || still) {
    if (!audio || !desk) return;
    fade(desk.gain, 0, QUIET, audio.currentTime);
    // Once it is quiet the sound card is let go, so it costs nothing.
    rest ??= setTimeout(() => {
      rest = undefined;
      if (!piece || quiet()) void audio?.suspend().catch(() => {});
    }, QUIET * 1000 + 700);
    return;
  }
  if (!pressed) return;
  clearTimeout(rest);
  rest = undefined;
  try {
    if (!audio || !desk) {
      audio = new AudioContext({ latencyHint: "playback" });
      desk = audio.createGain();
      desk.gain.value = 0;
      desk.connect(audio.destination);
    }
    if (audio.state !== "running") void audio.resume().catch(() => {});
    fade(desk.gain, loudOf(choice.volume), 0.3, audio.currentTime);
  } catch {
    return; // no sound in this browser
  }
  if (!playing && loading !== piece) void load(piece, audio, desk);
}

/** The piece to play (null: none) and the person's choice. */
export function tune(next: Piece | null, now: Pick<MusicChoice, "on" | "volume">) {
  piece = next;
  choice = now;
  follow();
}

/** Quiet, please, until the answer is called: a voice message is being recorded. */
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
/** A message is being recorded, or a voice message or a video is playing. */
export const inUse = () => hushed() || heard.size > 0;

/** Listens for the first press, for the tab going out of sight, and for whatever else plays on the page. Once. */
let listening = false;
export function listen() {
  if (listening) return;
  listening = true;
  // Pressing something can also be needed later: a phone takes the sound away for a call.
  const press = () => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    pressed = true;
    if (piece && !quiet() && (audio?.state !== "running" || !playing)) follow();
  };
  for (const what of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(what, press, { capture: true, passive: true });
  document.addEventListener("visibilitychange", follow);
  window.addEventListener("online", follow);

  // Sounds of the page say "play" and "pause" themselves; one that is taken off the page while it plays says nothing.
  let watch: ReturnType<typeof setInterval> | undefined;
  const check = () => {
    for (const el of heard) if (el.paused || el.ended || !el.isConnected) heard.delete(el);
    if (heard.size) watch ??= setInterval(check, 1000);
    else {
      clearInterval(watch);
      watch = undefined;
    }
    follow();
  };
  const sounds = (e: Event) => {
    if (!(e.target instanceof HTMLMediaElement)) return;
    if (e.type === "play" && !e.target.muted) heard.add(e.target);
    check();
  };
  for (const what of ["play", "pause", "ended"]) document.addEventListener(what, sounds, true);
}
