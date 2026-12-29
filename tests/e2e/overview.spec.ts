import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The overview (Yasser, 27 December 2026): a second main circle for the CEO, the monitor and the system admin: who is
// online, who works on what, what each person did today and what happened in every project.

const nodes = (page: Page) =>
  page.addInitScript(() => {
    for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, "nodes");
  });
async function home(page: Page, name: RegExp) {
  await nodes(page);
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.locator('.nd-node[data-role="leaf"] > .nd-circle').first()).toBeVisible({ timeout: 20_000 });
}
const main = (page: Page) => page.locator('.nd-circle[data-node="overview"]');
/** The map never stands quite still, so not click(), which waits for that. */
const press = (page: Page, key: string) => page.locator(`.nd-node:not([data-role="dot"]) > [data-node="${key}"]`).dispatchEvent("click");

for (const [name, who] of [["the CEO", /مريم/], ["the monitor", /هدى/], ["the system admin", /حسن/]] as const)
  test(`${name} has the second main circle beside their own`, async ({ page, isMobile }) => {
    await home(page, who);
    await expect(main(page)).toBeVisible();
    // Beside the first one where there is room; on a phone it is one of the circles round it.
    await expect(page.locator('.nd-node[data-role="second"]')).toHaveCount(isMobile ? 0 : 1);
    if (isMobile) return;
    // Once they have flown to their places.
    await expect(async () => {
      const [me, it] = [(await page.locator('.nd-node[data-role="hub"] > .nd-circle').boundingBox())!, (await main(page).boundingBox())!];
      expect(it.x).toBeGreaterThan(me.x + me.width);
      expect(it.x + it.width).toBeLessThan(page.viewportSize()!.width);
    }).toPass({ timeout: 10_000 });
    for (const part of ["online", "work", "did", "updates"]) await expect(page.locator(`.nd-circle[href="/overview?see=${part}"]`)).toBeVisible();
  });

test("an employee and a project manager have neither the circle nor the page", async ({ page }) => {
  await home(page, /أحمد/);
  await expect(main(page)).toHaveCount(0);
  await page.goto("/overview");
  await expect(page.locator(".nd-say", { hasText: "النظرة العامة للمدير التنفيذي والمتابعة ومسؤول النظام." })).toBeVisible({ timeout: 20_000 });
});

test("from the circle to a person's day and to a project's updates", async ({ page }) => {
  await home(page, /مريم/);
  await press(page, "overview");
  await expect(page).toHaveURL(/\/overview$/);
  await press(page, "did");
  await press(page, "u6");
  await expect(page).toHaveURL(/see=did&person=6/);
  const day = page.getByRole("dialog", { name: "علي حسين" });
  await expect(day.getByText("ما فعله اليوم")).toBeVisible();
  await expect(day.getByText(/قيد الاختبار/).first()).toBeVisible();
  await day.getByRole("button", { name: "إغلاق" }).click();
  await expect(page).toHaveURL(/see=did$/);
  await page.goto("/overview?see=updates&project=1");
  await expect(page.getByRole("dialog", { name: "منصة الحجز الإلكتروني" }).getByText("ما حدث فيه")).toBeVisible({ timeout: 20_000 });
});

test("in the dashboard it is a page: people, projects, and a whole row opens the day", async ({ page }) => {
  await signInAs(page, /هدى/);
  await page.goto("/overview");
  await expect(page.getByRole("heading", { level: 1, name: "نظرة عامة" })).toBeVisible();
  const row = page.locator('[data-kind="people"] > li').filter({ hasText: "أحمد كريم" });
  const at = (await row.boundingBox())!;
  await row.click({ position: { x: 30, y: at.height - 6 } });
  await expect(page.getByRole("dialog", { name: "أحمد كريم" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("radio", { name: "آخر 7 أيام" }).or(page.getByRole("button", { name: "آخر 7 أيام" })).first().click();
  await expect(page).toHaveURL(/when=week/);
  // Nothing wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
