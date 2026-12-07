// The CEO's folder cards (features/reports/desk.ts): which pages he keeps and in what order, and which card is in front.
import { describe, expect, it } from "vitest";
import { DESK_DEFAULT, DESK_KEYS, deskChoice, moveKey, nearestTo } from "@/features/reports/desk";

describe("deskChoice: the saved choice, cleaned", () => {
  it("nothing saved, or something unreadable, gives the default cards", () => {
    expect(deskChoice(null)).toEqual(DESK_DEFAULT);
    expect(deskChoice("projects")).toEqual(DESK_DEFAULT);
    expect(deskChoice({ keys: ["projects"] })).toEqual(DESK_DEFAULT);
  });

  it("keeps his order, drops unknown pages and repeats", () => {
    expect(deskChoice(["bugs", "nope", "projects", "bugs", 3])).toEqual(["bugs", "projects"]);
  });

  it("an empty choice gives the default: the desk is never empty", () => {
    expect(deskChoice([])).toEqual(DESK_DEFAULT);
    expect(deskChoice(["nope"])).toEqual(DESK_DEFAULT);
  });

  it("the default cards are all known pages, each once", () => {
    expect(DESK_DEFAULT.every((k) => DESK_KEYS.includes(k))).toBe(true);
    expect(new Set(DESK_DEFAULT).size).toBe(DESK_DEFAULT.length);
  });
});

describe("moveKey: one place earlier or later", () => {
  const keys = deskChoice(["projects", "inbox", "bugs"]);

  it("swaps with the neighbour", () => {
    expect(moveKey(keys, "inbox", -1)).toEqual(["inbox", "projects", "bugs"]);
    expect(moveKey(keys, "inbox", 1)).toEqual(["projects", "bugs", "inbox"]);
  });

  it("at an end, or for a card not shown, nothing moves", () => {
    expect(moveKey(keys, "projects", -1)).toBe(keys);
    expect(moveKey(keys, "bugs", 1)).toBe(keys);
    expect(moveKey(keys, "chat", 1)).toBe(keys);
  });

  it("never changes the list it was given", () => {
    moveKey(keys, "inbox", 1);
    expect(keys).toEqual(["projects", "inbox", "bugs"]);
  });
});

describe("nearestTo: the card in front", () => {
  it("is the card whose middle is nearest the strip's middle", () => {
    expect(nearestTo(500, [100, 420, 760])).toBe(1);
    expect(nearestTo(700, [100, 420, 760])).toBe(2);
  });

  it("the first card with one card, or with none", () => {
    expect(nearestTo(500, [900])).toBe(0);
    expect(nearestTo(500, [])).toBe(0);
  });
});
