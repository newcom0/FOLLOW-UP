import { describe, expect, it } from "vitest";
import { clampPage, pageButtons, pageCount, pageItems } from "@/shared/lib/paging";

describe("pages of a list (16 December 2026)", () => {
  it("counts the pages; an empty list still has one", () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
    expect(pageCount(43, 10)).toBe(5);
  });

  it("makes a page number from the address safe", () => {
    expect(clampPage(Number("3"), 5)).toBe(3);
    expect(clampPage(Number("9"), 5)).toBe(5);
    expect(clampPage(Number("0"), 5)).toBe(1);
    expect(clampPage(Number("-2"), 5)).toBe(1);
    expect(clampPage(Number("abc"), 5)).toBe(1);
    expect(clampPage(Number("2.7"), 5)).toBe(2);
  });

  it("gives the items of one page, the last page shorter", () => {
    const list = Array.from({ length: 43 }, (_, i) => i + 1);
    expect(pageItems(list, 1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(pageItems(list, 5, 10)).toEqual([41, 42, 43]);
    expect(pageItems(list, 99, 10)).toEqual([41, 42, 43]);
    expect(pageItems([], 1, 10)).toEqual([]);
  });

  it("shows every page button up to 7 pages", () => {
    expect(pageButtons(1, 1)).toEqual([1]);
    expect(pageButtons(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("with more, keeps the first, the last and the pages around the current one, with gaps", () => {
    expect(pageButtons(1, 10)).toEqual([1, 2, "gap", 10]);
    expect(pageButtons(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageButtons(10, 10)).toEqual([1, "gap", 9, 10]);
    // A gap would hide only page 2: page 2 is shown instead.
    expect(pageButtons(4, 10)).toEqual([1, 2, 3, 4, 5, "gap", 10]);
  });
});
