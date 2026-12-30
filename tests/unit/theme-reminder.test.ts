// When the reminder of the themes comes, how long it stays, and which themes it shows.
import { describe, expect, it } from "vitest";
import { isOpening, partOf, SECONDS, themesToShow, WAIT } from "@/shared/shell/reminder";

const site = "https://example.org";

describe("is somebody opening the site?", () => {
  it.each([
    ["from the address bar or a bookmark", "", true],
    ["from another site", "https://mail.example.com/inbox", true],
    ["in a new tab, from a page of the site", `${site}/projects/8`, false],
    ["from an address nobody can read", "about:blank#blocked", true],
  ])("%s", (_, from, yes) => expect(isOpening({ off: false, from, site, again: false })).toBe(yes));

  it("a page loaded again is an opening, whatever the browser says about the page before it", () => expect(isOpening({ off: false, from: `${site}/`, site, again: true })).toBe(true));

  it("never for somebody who asked not to be reminded", () => expect(isOpening({ off: true, from: "", site, again: true })).toBe(false));
});

it("it waits a moment, counts its seconds, leaves and is gone", () => {
  const parts = Array.from({ length: SECONDS + WAIT + 2 }, (_, i) => partOf(SECONDS + WAIT - i));
  expect(parts.filter((p) => p === "waiting")).toHaveLength(WAIT);
  expect(parts.filter((p) => p === "shown")).toHaveLength(SECONDS);
  expect(parts.slice(-2)).toEqual(["leaving", "gone"]);
});

describe("the themes in small", () => {
  it("not the one in use", () => {
    expect(themesToShow("ink", true).map((l) => l.key)).toEqual(["babylon", "mafia", "baghdad", "glow", "christmas", "halloween", "iraq", "galaxy", "cyberpunk"]);
    expect(themesToShow("christmas", true).map((l) => l.key)).not.toContain("christmas");
  });
  it("nor one this person can't choose", () => expect(themesToShow("ink", false).some((l) => l.special)).toBe(false));
});
