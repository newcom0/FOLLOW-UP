// The site's themes (shared/lib/look.ts): the list, and that each world has all its parts.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOARDS, DARK_LOOKS, WORLDS } from "@/shared/lib/boot";
import { newOnes } from "@/shared/lib/new-looks";
import { isBoard, isMapWorld, isWorld, LOOKS } from "@/shared/lib/look";
import { DRESS } from "@/shared/ui/nodes/dress";

describe("the themes", () => {
  it("everyone's, black on white first; only a dashboard; the three special events; the members'", () => {
    expect(LOOKS.filter((l) => !l.special && !l.event && !l.board).map((l) => l.key)).toEqual(["ink", "night", "navy", "wine", "forest", "babylon", "baghdad"]);
    // It says before it is chosen that it is only for showing, or that it has no map; the others need no note.
    expect(LOOKS.filter((l) => l.note).map((l) => l.key)).toEqual(["baghdad", "glow", "galaxy"]);
    expect(LOOKS.filter((l) => l.board).map((l) => l.key)).toEqual(["glow"]);
    expect(LOOKS.filter((l) => l.board && (l.special || l.event))).toEqual([]);
    expect(LOOKS.filter((l) => l.special && l.event)).toEqual([]);
    expect(LOOKS.filter((l) => l.event).map((l) => l.key)).toEqual(["christmas", "halloween", "iraq"]);
    expect(LOOKS.filter((l) => l.special).map((l) => l.key)).toEqual(["galaxy", "cyberpunk", "noir", "onyx", "aurora"]);
    // The metro is gone (27 December 2026): who had it gets black on white.
    expect(LOOKS.some((l) => (l.key as string) === "metro")).toBe(false);
  });

  it("the start-up script and the list agree: which are worlds, and which colours have a dark paper", () => {
    expect(LOOKS.filter((l) => isWorld(l.key)).map((l) => l.key)).toEqual(WORLDS);
    const dark = LOOKS.filter((l) => !isWorld(l.key) && parseInt(l.paper.slice(1, 3), 16) < 128).map((l) => l.key);
    expect(DARK_LOOKS.filter((k) => !WORLDS.includes(k))).toEqual(dark);
    // The start-up script knows which are only a dashboard: they must never start as the map.
    expect(LOOKS.filter((l) => l.board).map((l) => l.key)).toEqual(BOARDS);
    expect(LOOKS.filter((l) => isBoard(l.key)).every((l) => isWorld(l.key) && !isMapWorld(l.key))).toBe(true);
  });

  it("each world has its styles and its small picture, and its own lines on the map when it has one", async () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(Object.keys(DRESS).sort()).toEqual(WORLDS.filter((k) => !BOARDS.includes(k)).sort());
    for (const key of WORLDS) {
      expect(layout).toContain(`world-${key}.css`);
      expect(readFileSync(`src/app/world-${key}.css`, "utf8")).toContain(`html[data-look="${key}"]`);
      expect(existsSync(`public/themes/${key}.webp`)).toBe(true);
      if (BOARDS.includes(key)) continue;
      const { dress } = await DRESS[key as keyof typeof DRESS]();
      expect(dress.link).toBeTypeOf("function");
      expect(dress.knot).toBeTypeOf("function");
    }
  });

  it("a theme that was added is new for a month, until it is pressed; the others never are", () => {
    const at = (day: string) => Date.parse(day);
    expect(newOnes(LOOKS, [], at("2026-12-31T09:00:00Z"))).toEqual(["noir"]);
    expect(newOnes(LOOKS, ["noir"], at("2026-12-31T09:00:00Z"))).toEqual([]);
    expect(newOnes(LOOKS, [], at("2027-01-29T09:00:00Z"))).toEqual(["noir"]);
    expect(newOnes(LOOKS, [], at("2027-01-30T09:00:00Z"))).toEqual([]);
    for (const l of LOOKS) if (l.since) expect(new Date(l.since).toISOString().slice(0, 10)).toBe(l.since);
  });
});
