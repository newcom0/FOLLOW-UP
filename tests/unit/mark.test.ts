// The platform's mark is drawn in three places that can't share code: the pages, the browser tab's icon and the offline page.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { iconFile } from "@/shared/lib/brand";
import { DOTS, TIES } from "@/shared/ui/nodes/mark";

it.each(["src/app/icon.svg", "public/offline.html"])("%s draws the same mark as the site", (file) => {
  const text = readFileSync(file, "utf8");
  expect(text).toContain(`d="${TIES}"`);
  for (const d of DOTS) expect(text).toContain(`cx="${d.x}" cy="${d.y}" r="${d.r}"`);
});

it("the mark stays inside its circle, and inside what a phone's mask keeps of it", () => {
  const reach = Math.max(...DOTS.map((d) => Math.hypot(d.x - 12, d.y - 12) + d.r));
  expect(reach).toBeLessThan(10);
  expect(reach * 0.94).toBeLessThan(9.6);
});

it("a new icon has a new address, so no browser keeps the old one", () => {
  expect(iconFile("icon.svg")).toMatch(/^\/icon\.svg\?v=\d+$/);
  // The two files that can't import it ask for the same addresses.
  for (const file of ["public/sw.js", "public/offline.html"]) {
    const asked = readFileSync(file, "utf8").match(/\/(?:icon\.svg|icons\/[\w-]+\.png)[^"']*/g) ?? [];
    expect(asked.length, file).toBeGreaterThan(0);
    for (const a of asked) expect(a, file).toBe(iconFile(a.slice(1).split("?")[0]));
  }
});
