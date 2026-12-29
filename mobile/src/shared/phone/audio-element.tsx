// <audio> of the website's code, on the phone's own player: `play()`, `pause()`, `currentTime`, `playbackRate`, and the
// events that go with them, so shared code that plays a sound (a voice message) works as it is. It draws nothing.
// The app gives it to the tag once:   giveHost("audio", (props) => <AudioElement {...props} />)
//
// - One element at a time has a player; another one that begins takes over, and the first keeps its place.
// - While it plays, the theme's music is quiet (`hush`) and another app's music waits (./sound-mode.ts).
// - Out of sight it pauses, like the rest of the app's sounds, and so it does when another page opens over its own.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { hush } from "@/shared/music/player";
import { useOnTop } from "./address";
import { isLocal, uriOf } from "./files";
import { takeSound } from "./sound-mode";

/** Whoever draws the time asks at every frame; it changes this many times a second, so a list is not drawn 60 times. */
const STEPS = 12;

type Told = "loadedmetadata" | "play" | "playing" | "pause" | "timeupdate" | "ended" | "error";
const HANDLER: Record<Told, string> = { loadedmetadata: "onLoadedMetadata", play: "onPlay", playing: "onPlaying", pause: "onPause", timeupdate: "onTimeUpdate", ended: "onEnded", error: "onError" };

/** The only one that has a player now. */
let holder: PhoneAudio | null = null;

export class PhoneAudio {
  src = "";
  paused = true;
  ended = false;
  /** 0: nothing is known of the sound yet; 4: it can be heard. */
  readyState = 0;
  duration = NaN;
  handlers: Record<string, unknown> = {};

  private player: AudioPlayer | null = null;
  private rate = 1;
  /** Where it was at `since`; from there it goes on with the clock, so nobody has to ask the player. */
  private at = 0;
  private since: number | null = null;
  private waiting: { ok: () => void; no: (e: Error) => void } | null = null;
  private quiet: (() => void) | null = null;
  /** Counts the starts: an older one that comes back late is no longer wanted. */
  private turn = 0;

  get currentTime() {
    if (this.since === null) return this.at;
    const now = this.at + ((performance.now() - this.since) / 1000) * this.rate;
    return Math.min(Math.floor(now * STEPS) / STEPS, this.duration || Infinity);
  }
  set currentTime(seconds: number) {
    this.at = Math.max(0, seconds);
    if (this.since !== null) this.since = performance.now();
    this.ended = false;
    void this.player?.seekTo(this.at).catch(() => {});
  }
  get playbackRate() {
    return this.rate;
  }
  set playbackRate(rate: number) {
    if (this.since !== null) [this.at, this.since] = [this.at + ((performance.now() - this.since) / 1000) * this.rate, performance.now()];
    this.rate = rate;
    this.player?.setPlaybackRate(rate);
  }

  play(): Promise<void> {
    if (!this.paused) return Promise.resolve();
    const mine = ++this.turn;
    this.paused = this.ended = false;
    this.tell("play");
    return new Promise<void>((ok, no) => {
      this.waiting = { ok, no };
      this.start(mine).catch((e: unknown) => mine === this.turn && this.fail(e));
    });
  }
  private async start(mine: number) {
    if (!this.src) throw new Error("There is nothing to play.");
    const sound = takeSound("voice"), loud = hush();
    this.quiet = () => {
      sound.leave();
      loud();
    };
    const uri = this.player ? "" : isLocal(this.src) ? await uriOf(this.src) : this.src;
    await sound.ready;
    if (mine !== this.turn) return;
    if (!this.player) {
      holder?.letGo();
      holder = this;
      const player = (this.player = createAudioPlayer({ uri }, { updateInterval: 250 }));
      player.addListener("playbackStatusUpdate", (s) => {
        if (this.player !== player) return;
        if (s.error) return this.fail(new Error(s.error));
        if (s.isLoaded && this.readyState < 4) {
          this.readyState = 4;
          this.duration = s.duration;
          this.tell("loadedmetadata");
        }
        if (this.paused) return;
        if (s.didJustFinish) return this.finish();
        if (s.playing) {
          [this.at, this.since] = [s.currentTime, performance.now()];
          if (this.waiting) {
            this.waiting.ok();
            this.waiting = null;
            this.tell("playing");
          }
          this.tell("timeupdate");
        } else if (this.since !== null && !s.isBuffering) this.pause(); // A call, or another app, took the sound.
      });
      player.setPlaybackRate(this.rate);
      if (this.at > 0) void player.seekTo(this.at).catch(() => {});
    }
    this.player.play();
  }

  pause() {
    if (this.paused) return;
    this.stand();
    this.player?.pause();
    this.waiting?.no(new DOMException("The play() request was interrupted by a call to pause().", "AbortError"));
    this.waiting = null;
    this.tell("pause");
  }
  private finish() {
    this.stand();
    this.ended = true;
    this.at = this.duration || this.at;
    // Its player rests at the beginning, so it doesn't start by itself when somebody moves it there.
    this.player?.pause();
    void this.player?.seekTo(0).catch(() => {});
    this.tell("pause");
    this.tell("ended");
  }
  private fail(e: unknown) {
    this.stand();
    this.letGo();
    this.waiting?.no(new DOMException(e instanceof Error ? e.message : String(e), "NotSupportedError"));
    this.waiting = null;
    this.tell("error");
  }
  /** No longer playing: it stands where it was, and the others may be heard again. */
  private stand() {
    this.turn++;
    if (this.since !== null) this.at += ((performance.now() - this.since) / 1000) * this.rate;
    this.since = null;
    this.paused = true;
    this.quiet?.();
    this.quiet = null;
  }
  /** Gives the player back; `play()` makes another one, at the same place. */
  letGo() {
    this.pause();
    if (holder === this) holder = null;
    this.player?.release();
    this.player = null;
  }
  /** Another sound in the same element. */
  load(src: string) {
    if (src === this.src) return;
    this.letGo();
    this.src = src;
    this.at = this.readyState = 0;
    this.duration = NaN;
    this.ended = false;
  }
  private tell(type: Told) {
    const handler = this.handlers[HANDLER[type]];
    if (typeof handler === "function") handler({ type, target: this, currentTarget: this });
  }
}

/** The tag itself, with the props the website writes on it. */
export function AudioElement({ ref, src, ...handlers }: { ref?: Ref<PhoneAudio>; src?: unknown; [more: string]: unknown }) {
  const [audio] = useState(() => new PhoneAudio());
  useImperativeHandle(ref, () => audio, [audio]);
  useEffect(() => {
    audio.handlers = handlers;
  });
  useEffect(() => audio.load(typeof src === "string" ? src : ""), [audio, src]);
  const top = useOnTop();
  useEffect(() => {
    if (!top) audio.pause();
  }, [audio, top]);
  useEffect(() => {
    const away = () => document.hidden && audio.pause();
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      audio.handlers = {};
      audio.letGo();
    };
  }, [audio]);
  return null;
}
