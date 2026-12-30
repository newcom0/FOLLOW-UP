import { describe, expect, it } from "vitest";
import { matchName, SCORE, smartMatch } from "@/shared/lib/smart-match";

/** The matched letters themselves. */
const marked = (q: string, name: string) => matchName(q, name)?.marks.map(([a, b]) => name.slice(a, b)).join("|");
const score = (q: string, name: string) => matchName(q, name)?.score;

// The CEO, 30 December 2026 (TSK-1557): "when I want to search about ali hameed abdulhakeem just write aha".
describe("the smart search", () => {
  it("finds a name by the first letters of its words", () => {
    expect(matchName("aha", "Ali Hameed Abdulhakeem")).toEqual({ score: SCORE.letters, marks: [[0, 1], [4, 5], [11, 12]] });
    expect(score("fu", "FOLLOW_UP")).toBe(SCORE.letters);
    expect(score("fu", "FollowUp")).toBe(SCORE.letters);
    expect(marked("عحع", "علي حميد عبدالحكيم")).toBe("ع|ح|ع");
  });

  it("the Arabic \"the\" may be left out, and a title before the name", () => {
    expect(marked("عحه", "د.علي حميد الهاشمي")).toBe("ع|ح|ه");
    expect(marked("عحا", "علي حميد الهاشمي")).toBe("ع|ح|ا");
  });

  it("the first letters in English find a name that is written in Arabic, after everything else", () => {
    expect(matchName("aha", "علي حميد عبدالحكيم")).toMatchObject({ score: SCORE.sound });
    expect(marked("ahh", "د.علي حميد الهاشمي")).toBe("ع|ح|ه");
    expect(matchName("aha", "سارة علي")).toBeNull();
    expect(matchName("a", "علي حميد")).toBeNull();
  });

  it("takes more than one letter of a word", () => {
    expect(marked("alha", "Ali Hameed Abdulhakeem")).toBe("Al|H|A");
    expect(marked("folup", "FOLLOW_UP")).toBe("FOL|UP");
    expect(marked("ali ab", "Ali Hameed Abdulhakeem")).toBe("Ali|Ab");
  });

  it("passes over one word at most between two", () => {
    expect(score("aa", "Ali Hameed Abdulhakeem")).toBe(SCORE.parts);
    expect(matchName("ld", "Launch the new very dark theme")).toBeNull();
  });

  it("puts the nearest first: the name, its beginning, a word, first letters, a part", () => {
    expect(["ai", "AI team", "The AI team", "Apps in iOS", "Email"].map((n) => score("ai", n))).toEqual([SCORE.same, SCORE.start, SCORE.word, SCORE.letters, SCORE.inside]);
  });

  it("the forms of Arabic letters are the same", () => {
    expect(score("احمد", "أحمد كريم")).toBe(SCORE.start);
    expect(score("ساره", "سارة علي")).toBe(SCORE.start);
  });

  it("says which of the names it was", () => {
    expect(smartMatch("aha", "علي حميد عبدالحكيم", "Ali Hameed Abdulhakeem")).toMatchObject({ name: 1, score: SCORE.letters });
    expect(smartMatch("tsk-118", "تصميم شاشة", undefined, "TSK-118")).toMatchObject({ name: 2, score: SCORE.same });
    expect(smartMatch("zz", "Ali", null)).toBeNull();
    expect(smartMatch("", "Ali")).toBeNull();
  });

  it("stays quick with a long name and a long search", () => {
    const from = performance.now();
    matchName("a".repeat(79) + "b", "a a a a aaaa ".repeat(40));
    expect(performance.now() - from).toBeLessThan(200);
  });
});
