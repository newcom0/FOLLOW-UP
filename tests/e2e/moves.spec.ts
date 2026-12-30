import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The small movements from Animate UI (shared/ui/animate, Yasser, 30 December 2026). What matters here is what is there
// when they end: the same page as without them.
test.skip(({ isMobile }) => !!isMobile, "the menu beside the page and its names are a computer's");

test("the narrow menu says the name of the page pointed at, and no longer when the mouse leaves", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await signInAs(page, /هدى ناصر/);
  const link = page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "التقارير" });
  await expect(link).not.toHaveAttribute("title"); // the tag says it, not the browser too
  await link.hover();
  const tag = page.locator(".nb-tip");
  await expect(tag).toHaveText("التقارير");
  await expect(tag).toHaveCSS("opacity", "1");
  await page.getByRole("main").hover();
  await expect(tag).toHaveCSS("opacity", "0");
});

test("the mark glides to the filter chosen and leaves nothing behind", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  const row = page.locator(".choices").first();
  await expect(row.locator(".slide-mark")).toHaveCount(1); // the movements are here
  const other = row.getByRole("button").nth(2);
  const plain = await row.getByRole("button", { pressed: true }).evaluate((b) => getComputedStyle(b).backgroundColor);
  await other.click();
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await expect(row.locator(".slide-mark")).toBeHidden();
  await expect(other).toHaveCSS("background-color", plain);
});

test.describe("with less movement", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("nothing moves: the narrow menu's names are the browser's own", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await signInAs(page, /هدى ناصر/);
    await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "التقارير" })).toHaveAttribute("title", "التقارير");
    await expect(page.locator(".nb-tip, .slide-mark, .roll")).toHaveCount(0);
  });
});
