import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";

/** Signs in with a demo account's one-tap button (the demo build only) and waits for the projects page. */
export async function signInAs(page: Page, name: string | RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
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
