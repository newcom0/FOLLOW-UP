// The themes' music (shared/music): which themes have a piece, its file, and when it plays for someone who never asked.
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isMapWorld, LOOKS } from "@/shared/lib/look";
import { afterPick, musicNow, pickPiece, readChoice, SOFT } from "@/shared/music/choice";
import { LAP, pieceOf, piecesOf } from "@/shared/music/pieces";
import { loudOf } from "@/shared/music/player";
import { beatsOf, line } from "../../scripts/music/synth.mjs";
import * as babylon from "../../scripts/music/babylon.mjs";
import * as christmas from "../../scripts/music/christmas.mjs";
import * as cyberpunk from "../../scripts/music/cyberpunk.mjs";
import * as galaxy from "../../scripts/music/galaxy.mjs";
import * as drift from "../../scripts/music/galaxy-drift.mjs";
import * as tide from "../../scripts/music/galaxy-tide.mjs";
import * as halloween from "../../scripts/music/halloween.mjs";
import * as procession from "../../scripts/music/babylon-procession.mjs";
import * as bones from "../../scripts/music/halloween-bones.mjs";
import * as sleigh from "../../scripts/music/christmas-sleigh.mjs";
import * as rain from "../../scripts/music/cyberpunk-rain.mjs";
import * as mafia from "../../scripts/music/mafia.mjs";
import * as siciliana from "../../scripts/music/mafia-siciliana.mjs";
import * as baghdad from "../../scripts/music/baghdad.mjs";
import * as mutanabbi from "../../scripts/music/baghdad-mutanabbi.mjs";
import * as jurjina from "../../scripts/music/iraq-jurjina.mjs";

const never = readChoice(null);

describe("the music of the themes", () => {
  it("every theme that changes the whole site has two pieces to choose from, the galaxy three; the colours and the one that is only a dashboard are quiet", () => {
    for (const { key } of LOOKS) expect(piecesOf(key), key).toHaveLength(key === "galaxy" ? 3 : isMapWorld(key) ? 2 : 0);
    const all = LOOKS.flatMap((l) => piecesOf(l.key));
    for (const of of ["id", "src", "ar", "en"] as const) expect(new Set(all.map((p) => p[of])).size).toBe(all.length);
  });

  it("the chosen one plays; the first until something is chosen, or for a name nobody knows", () => {
    expect(pieceOf("babylon")?.id).toBe("babylon");
    expect(pieceOf("babylon", "babylon-procession")?.src).toBe("/music/babylon-procession.m4a");
    expect(pieceOf("babylon", "iraq")?.id).toBe("babylon");
    expect(pieceOf("ink", "babylon")).toBeNull();
  });

  it("each file is there, small, and as long as its round with a lap at both ends", () => {
    for (const piece of LOOKS.flatMap((l) => piecesOf(l.key))) {
      const path = `public${piece.src}`, file = readFileSync(path), at = file.indexOf("mvhd");
      expect(statSync(path).size).toBeLessThan(1.35 * 1024 * 1024);
      const secs = file.readUInt32BE(at + 20) / file.readUInt32BE(at + 16);
      expect(secs).toBeGreaterThanOrEqual(piece.secs + LAP * 2);
      expect(secs).toBeLessThan(piece.secs + LAP * 2 + 0.1);
    }
  });

  it("the tunes stay in their scales and fill their bars", () => {
    const round = { babylon: 64, halloween: 96, christmas: 120, cyberpunk: 80, "babylon-procession": 96, "halloween-bones": 128, "christmas-sleigh": 192, "cyberpunk-rain": 76, "iraq-jurjina": 320, galaxy: 115, "galaxy-drift": 76, "galaxy-tide": 88, mafia: 95, "mafia-siciliana": 185, baghdad: 96, "baghdad-mutanabbi": 128 };
    for (const tune of [babylon, christmas, cyberpunk, halloween, procession, bones, sleigh, rain, jurjina, galaxy, drift, tide, mafia, siciliana, baghdad, mutanabbi]) {
      const allowed = new Set(tune.scale.map((name: string) => line(`${name}4/1`)[0].midi % 12));
      expect(tune.lead.filter((n: { midi: number }) => !allowed.has(n.midi % 12))).toEqual([]);
      expect(Math.max(...tune.lead.map((n: { beat: number; long: number }) => n.beat + n.long))).toBeCloseTo(round[tune.name as keyof typeof round]);
    }
    expect(beatsOf("D4/1.5! Eb4/.5 -/2")).toBe(4);
    // The half flat of the Arabic scales: between the two keys of a piano.
    expect(line("Ed4/1")[0].midi).toBe(63.5);
  });
});

describe("when it plays", () => {
  it("never for someone who chose nothing; softly from the moment they pick a theme with music", () => {
    expect(never).toMatchObject({ on: false, volume: SOFT, asked: false });
    expect(afterPick(never, "babylon")).toEqual({ on: true });
    expect(afterPick(never, "christmas")).toEqual({ on: true });
    expect(afterPick(never, "ink")).toBeNull();
  });

  it("who turned it off keeps it off in every theme", () => {
    expect(afterPick(readChoice('{"on":false,"volume":0.6}'), "iraq")).toBeNull();
  });

  it("reads what was stored, and nothing it doesn't know", () => {
    expect(readChoice('{"on":true,"volume":0.6}')).toEqual({ on: true, volume: 0.6, pieces: {}, asked: true });
    expect(readChoice('{"on":true,"volume":7}')).toMatchObject({ on: true, volume: SOFT });
    for (const text of ["", "yes", "{}", "null", '{"on":"true"}']) expect(readChoice(text)).toBe(never);
  });

  it("keeps a piece for each theme, and forgets one that doesn't exist or belongs to another theme", () => {
    expect(readChoice('{"on":true,"volume":0.6,"pieces":{"iraq":"iraq-jurjina","babylon":"iraq","ink":"babylon","christmas":7}}').pieces).toEqual({ iraq: "iraq-jurjina" });
    expect(readChoice('{"on":true,"volume":0.6,"pieces":"iraq"}').pieces).toEqual({});
  });

  it("picking a piece plays it, softly if the volume was at nothing, and leaves the other themes as they were", () => {
    pickPiece("halloween", "halloween-bones");
    expect(musicNow()).toMatchObject({ on: true, volume: SOFT, pieces: { halloween: "halloween-bones" } });
    pickPiece("iraq", "iraq-jurjina");
    pickPiece("halloween", "halloween");
    expect(musicNow().pieces).toEqual({ halloween: "halloween", iraq: "iraq-jurjina" });
  });

  it("the slider: silent at the bottom, whole at the top, louder all the way", () => {
    expect(loudOf(0)).toBe(0);
    expect(loudOf(1)).toBe(1);
    expect(loudOf(0.35)).toBeLessThan(0.35);
    expect(loudOf(0.5)).toBeGreaterThan(loudOf(0.45));
  });
});
