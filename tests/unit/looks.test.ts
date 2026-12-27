// The site's themes (shared/lib/look.ts): the list, and that each world has all its parts.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DARK_LOOKS, WORLDS } from "@/shared/lib/boot";
import { isWorld, LOOKS } from "@/shared/lib/look";
import { DRESS } from "@/shared/ui/nodes/dress";

describe("the themes", () => {
  it("everyone's, black on white first; space; the three special events; the members'", () => {
    expect(LOOKS.filter((l) => !l.special && !l.event && !l.space).map((l) => l.key)).toEqual(["ink", "night", "navy", "wine", "forest", "babylon"]);
    // "A new theme and a new category of themes" (27 December 2026), for everyone.
    expect(LOOKS.filter((l) => l.space).map((l) => l.key)).toEqual(["galaxy"]);
    // It says before it is chosen that it is only for showing; the others need no note.
    expect(LOOKS.filter((l) => l.note).map((l) => l.key)).toEqual(["galaxy"]);
    expect(LOOKS.filter((l) => [l.special, l.event, l.space].filter(Boolean).length > 1)).toEqual([]);
    expect(LOOKS.filter((l) => l.event).map((l) => l.key)).toEqual(["christmas", "halloween", "iraq"]);
    expect(LOOKS.filter((l) => l.special).map((l) => l.key)).toEqual(["cyberpunk", "onyx", "aurora"]);
    // The metro is gone (27 December 2026): who had it gets black on white.
    expect(LOOKS.some((l) => (l.key as string) === "metro")).toBe(false);
  });

  it("the start-up script and the list agree: which are worlds, and which colours have a dark paper", () => {
    expect(LOOKS.filter((l) => isWorld(l.key)).map((l) => l.key)).toEqual(WORLDS);
    const dark = LOOKS.filter((l) => !isWorld(l.key) && parseInt(l.paper.slice(1, 3), 16) < 128).map((l) => l.key);
    expect(DARK_LOOKS.filter((k) => !WORLDS.includes(k))).toEqual(dark);
  });

  it("each world has its styles, its small picture, and its own lines on the map", async () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(Object.keys(DRESS).sort()).toEqual([...WORLDS].sort());
    for (const key of WORLDS) {
      expect(layout).toContain(`world-${key}.css`);
      expect(readFileSync(`src/app/world-${key}.css`, "utf8")).toContain(`html[data-look="${key}"]`);
      expect(existsSync(`public/themes/${key}.webp`)).toBe(true);
      const { dress } = await DRESS[key as keyof typeof DRESS]();
      expect(dress.link).toBeTypeOf("function");
      expect(dress.knot).toBeTypeOf("function");
    }
  });
});
