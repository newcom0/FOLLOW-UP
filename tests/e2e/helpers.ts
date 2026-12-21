import { expect, type Page } from "@playwright/test";

/** Signs in with a demo account's one-tap button (the demo build only) and waits for the projects page. */
export async function signInAs(page: Page, name: string | RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

/**
 * Every sign-in opens on the galaxy map, the page it lands on waiting under it (Yasser, 21 December 2026: "always when
 * sign in make it show the main page"). As a person would, this presses "back to the page" and waits for the map to close.
 */
export async function toThePage(page: Page) {
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-galaxy-map", "open", { timeout: 20_000 });
  await page.getByRole("button", { name: /^(العودة إلى الصفحة|Back to the page)$/ }).click();
  await expect(html).not.toHaveAttribute("data-galaxy-map", "open");
}

/**
 * A page's planet in the main menu. The menu is the galaxy (drawn once its 3D scene has loaded): next to the page you
 * are on only the nearby planets show, so for any other page this opens the galaxy map first, as a person would, and
 * waits for the camera's flight to end before the planet is pressed.
 */
export async function menuLink(page: Page, name: string) {
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await nav.getByRole("link", { includeHidden: true }).first().waitFor({ state: "attached", timeout: 30_000 });
  const link = nav.getByRole("link", { name, exact: true });
  // The camera flies in to the page first.
  await page.waitForTimeout(1300);
  if (!(await link.isVisible())) {
    await page.getByTitle("خريطة المجرة").click();
    await expect(page.locator("html")).toHaveAttribute("data-galaxy-map", "open");
    await page.waitForTimeout(1300);
  }
  await expect(link).toBeVisible();
  return link;
}

/** Waits until the page has landed: its parts fly in when it opens (the galaxy design), so measure after that. */
export async function settled(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
}
