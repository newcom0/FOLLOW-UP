// The sound of a pressed circle: which one a theme has, and whether it is on.
import { describe, expect, it } from "vitest";
import { readPress } from "@/shared/music/press-choice";
import { pressOf, pressSoundOf } from "@/shared/music/press-notes";
import type { Look } from "@/shared/lib/look";

const WORLDS: Look[] = ["christmas", "halloween", "babylon", "iraq", "cyberpunk", "galaxy", "mafia", "baghdad"];

describe("the press sound", () => {
  it("is on until it is turned off", () => {
    expect([null, "on", "off", "something"].map(readPress)).toEqual([true, true, false, true]);
  });

  it("every theme has its own, with a name in both languages; the plain looks share the drop", () => {
    const voices = WORLDS.map((w) => pressSoundOf(w).voice);
    expect(new Set([...voices, pressSoundOf("ink" as Look).voice]).size).toBe(WORLDS.length + 1);
    for (const w of WORLDS) {
      const { ar, en, notes } = pressSoundOf(w);
      expect(ar).toMatch(/[؀-ۿ]/);
      expect(en).toMatch(/^[A-Z]/);
      expect(notes).toHaveLength(5);
      expect([...notes].sort((a, b) => a - b)).toEqual(notes);
    }
  });

  it("a press on nothing is silent", () => {
    // No page here: whatever is not an element of one is no circle.
    globalThis.Element ??= class {} as unknown as typeof Element;
    expect(pressOf(null)).toBeNull();
    expect(pressOf({} as EventTarget)).toBeNull();
  });
});
