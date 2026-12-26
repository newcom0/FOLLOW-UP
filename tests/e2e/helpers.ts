import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";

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
  if ((await html.getAttribute("data-design")) === "nodes") {
    // One map there, no page under it: its projects are a node. It never stands quite still, so no click() that waits for that.
    await page.locator('.nd-circle[data-node="projects"]').dispatchEvent("click");
    return expect(html).not.toHaveAttribute("data-galaxy-map", "open");
  }
  await page.getByRole("button", { name: /^(العودة إلى الصفحة|Back to the page)$/ }).click();
  await expect(html).not.toHaveAttribute("data-galaxy-map", "open");
}

/**
 * A page's link in the main menu: the side menu on a computer, the bar along the bottom on a phone. A page the phone's
 * bar has no room for is on the galaxy map, which its last button ("all pages") opens.
 */
export async function menuLink(page: Page, name: string) {
  const link = page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name, exact: true });
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" }).filter({ visible: true }).first()).toBeVisible();
  if (!(await link.isVisible())) {
    await page.getByRole("button", { name: "كل الصفحات" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-galaxy-map", "open");
    // The map is drawn and its camera flies in before its planets can be pressed.
    await expect(link).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1300);
  }
  return link;
}

/** Waits until the page has landed: its parts fly in when it opens (the galaxy design), so measure after that. */
export async function settled(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
}

/** The window that shows a PDF, called `title`, once the file is in it (a browser with no PDF viewer says so instead). */
export async function pdfWindow(page: Page, title: string): Promise<Locator> {
  const box = page.getByRole("dialog", { name: title, exact: true });
  await expect(box.locator('iframe[src^="blob:"]').or(box.getByText("هذا المتصفح لا يعرض ملفات PDF"))).toBeVisible();
  return box;
}

/** Presses the window's Download button: the file's name and bytes. The site stays where it is. */
export async function downloadFrom(page: Page, box: Locator) {
  const address = page.url();
  const wait = page.waitForEvent("download");
  await box.getByRole("button", { name: "نزّل", exact: true }).click();
  const got = await wait;
  expect(page.url()).toBe(address);
  return { name: got.suggestedFilename(), bytes: readFileSync(await got.path()) };
}
