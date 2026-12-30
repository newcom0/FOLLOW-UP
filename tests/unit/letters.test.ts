import { describe, expect, it } from "vitest";
import { lettersFor } from "@/features/shortcuts/letters";

describe("a letter on every button", () => {
  it("one letter each while there are enough, then two; none is the beginning of another", () => {
    expect(lettersFor(3)).toEqual(["S", "D", "F"]);
    for (const many of [0, 1, 25, 26, 60, 200, 625]) {
      const words = lettersFor(many);
      expect(words).toHaveLength(many);
      expect(new Set(words).size).toBe(many);
      expect(words.filter((w) => words.some((o) => o !== w && o.startsWith(w)))).toEqual([]);
    }
    expect(lettersFor(26).filter((w) => w.length === 1)).toHaveLength(24);
  });
  it("more buttons than words: the first ones have theirs", () => {
    expect(lettersFor(2000)).toHaveLength(625);
  });
  it("J is not among them: it is what opened them", () => {
    expect(lettersFor(25)).not.toContain("J");
  });
});
