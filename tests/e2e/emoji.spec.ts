// Every emoji is Apple's (Yasser, 29 December 2026: "the emojis should all be the apple ones"), also in the box one writes in,
// which can't hold pictures: there they come from a font (scripts/make-emoji-font.mjs).
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("an emoji in the box one writes in is Apple's, and only its part of the font is loaded", async ({ page }) => {
  const parts: string[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/emoji-font/")) parts.push(`${r.status()} ${r.url().replace(/^.*\/emoji-font\/|\..*$/g, "")}`);
  });
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/d-1");
  const box = page.getByLabel("اكتب رسالة");
  await expect(box).toBeVisible();
  const before = parts.length;
  await box.fill("أحسنت 😎");
  await expect.poll(() => parts.length).toBeGreaterThan(before);
  await page.waitForTimeout(400);
  expect(parts.slice(before)).toEqual([expect.stringMatching(/^200 everyday-/)]);
  // The browser took the font: a refused one stays "error" and Windows' own emoji would show.
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.family.includes("P3 Emoji") && f.status !== "unloaded").map((f) => f.status);
  });
  expect(loaded.length).toBeGreaterThan(0);
  expect(new Set(loaded)).toEqual(new Set(["loaded"]));
});
