// The themes' music (shared/music): which themes have a piece, its file, and when it plays for someone who never asked.
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOOKS } from "@/shared/lib/look";
import { afterPick, readChoice, SOFT } from "@/shared/music/choice";
import { LAP, pieceOf } from "@/shared/music/pieces";
import { loudOf } from "@/shared/music/player";
import { beatsOf, line } from "../../scripts/music/synth.mjs";
import * as babylon from "../../scripts/music/babylon.mjs";
import * as cyberpunk from "../../scripts/music/cyberpunk.mjs";
import * as halloween from "../../scripts/music/halloween.mjs";

const never = readChoice(null);

describe("the music of the themes", () => {
  it("Babylon, Halloween, the National Day and Cyberpunk have a piece; the others are quiet", () => {
    expect(LOOKS.filter((l) => pieceOf(l.key)).map((l) => l.key)).toEqual(["babylon", "halloween", "iraq", "cyberpunk"]);
  });

  it("each file is there, small, and as long as its round with a lap at both ends", () => {
    for (const { key } of LOOKS) {
      const piece = pieceOf(key);
      if (!piece) continue;
      const path = `public${piece.src}`, file = readFileSync(path), at = file.indexOf("mvhd");
      expect(statSync(path).size).toBeLessThan(1.35 * 1024 * 1024);
      const secs = file.readUInt32BE(at + 20) / file.readUInt32BE(at + 16);
      expect(secs).toBeGreaterThanOrEqual(piece.secs + LAP * 2);
      expect(secs).toBeLessThan(piece.secs + LAP * 2 + 0.1);
    }
  });

  it("the recording says who plays it", () => {
    expect(pieceOf("iraq")?.byEn).toContain("United States Navy Band");
  });

  it("the tunes stay in their scales and fill their bars", () => {
    const round = { babylon: 64, halloween: 96, cyberpunk: 80 };
    for (const tune of [babylon, cyberpunk, halloween]) {
      const allowed = new Set(tune.scale.map((name: string) => line(`${name}4/1`)[0].midi % 12));
      expect(tune.lead.filter((n: { midi: number }) => !allowed.has(n.midi % 12))).toEqual([]);
      expect(Math.max(...tune.lead.map((n: { beat: number; long: number }) => n.beat + n.long))).toBeCloseTo(round[tune.name as keyof typeof round]);
    }
    expect(beatsOf("D4/1.5! Eb4/.5 -/2")).toBe(4);
  });
});

describe("when it plays", () => {
  it("never for someone who chose nothing; softly from the moment they pick a theme with music", () => {
    expect(never).toMatchObject({ on: false, volume: SOFT, asked: false });
    expect(afterPick(never, "babylon")).toEqual({ on: true });
    expect(afterPick(never, "christmas")).toBeNull();
    expect(afterPick(never, "ink")).toBeNull();
  });

  it("who turned it off keeps it off in every theme", () => {
    expect(afterPick(readChoice('{"on":false,"volume":0.6}'), "iraq")).toBeNull();
  });

  it("reads what was stored, and nothing it doesn't know", () => {
    expect(readChoice('{"on":true,"volume":0.6}')).toEqual({ on: true, volume: 0.6, asked: true });
    expect(readChoice('{"on":true,"volume":7}')).toMatchObject({ on: true, volume: SOFT });
    for (const text of ["", "yes", "{}", "null", '{"on":"true"}']) expect(readChoice(text)).toBe(never);
  });

  it("the slider: silent at the bottom, whole at the top, louder all the way", () => {
    expect(loudOf(0)).toBe(0);
    expect(loudOf(1)).toBe(1);
    expect(loudOf(0.35)).toBeLessThan(0.35);
    expect(loudOf(0.5)).toBeGreaterThan(loudOf(0.45));
  });
});
