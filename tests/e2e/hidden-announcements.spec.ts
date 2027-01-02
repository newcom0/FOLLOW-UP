import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Old announcements can be put out of one's own sight, after a question (Yasser, 2 January 2027: "a button here to hide
// older ads but with a confirmation"). The demo has two: Sara has read the one about the servers, not the meeting.
const READ = "صيانة الخوادم ليلة السبت", UNREAD = "اجتماع عام يوم الخميس";
/** Both were posted long ago, from the next page on. */
const longAgo = (page: Page) =>
  page.addInitScript(() => {
    const raw = localStorage.getItem("p3.mock.db");
    if (!raw) return;
    const all = JSON.parse(raw);
    for (const a of all.db.announcements) a.created_at = new Date(Date.now() - (9 + a.id) * 86_400_000).toISOString();
    localStorage.setItem("p3.mock.db", JSON.stringify(all));
  });

test("old announcements are hidden after a question, only the ones that were read, and come back", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /سارة علي/);
  await page.goto("/announcements");
  const card = (title: string) => page.getByRole("link", { name: new RegExp(title) });
  await expect(card(READ)).toBeVisible();
  // Posted this week: nothing is old.
  const button = page.getByRole("button", { name: /أخفِ القديمة/ });
  await expect(button).toHaveCount(0);

  await longAgo(page);
  await page.reload();
  await expect(button).toHaveText(/1/);
  await button.click();
  const ask = page.getByRole("dialog", { name: "إخفاء الإعلانات القديمة" });
  await expect(ask).toContainText(READ);
  await expect(ask).not.toContainText(UNREAD);
  await ask.getByRole("button", { name: "إلغاء" }).click();
  await expect(ask).toBeHidden();
  await expect(card(READ)).toBeVisible();

  await button.click();
  await ask.getByRole("button", { name: "أخفِ الإعلان" }).click();
  await expect(card(READ)).toHaveCount(0);
  await expect(card(UNREAD)).toBeVisible();
  await expect(button).toHaveCount(0);

  // On another device too: this browser forgets its own copy, and her account still has it.
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("p3.mock.db")!).db.hidden_announcements?.[5] ?? {}))).toEqual(["2"]);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("p3.hidden-announcements")) localStorage.removeItem(k);
  });
  await page.reload();
  await page.getByRole("tab", { name: /المخفية/ }).click();
  await card(READ).click();
  await expect(page.getByRole("heading", { level: 1, name: READ })).toBeVisible();
  await page.getByRole("button", { name: "أظهره" }).click();
  await expect(page.getByRole("button", { name: "أخفِه" })).toBeVisible();
  await page.goto("/announcements");
  await expect(card(READ)).toBeVisible();
  await expect(page.getByRole("tab", { name: /المخفية/ })).toHaveCount(0);
});

test("the same on the map: a circle asks, another holds the hidden ones", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /سارة علي/);
  await page.evaluate(() => localStorage.setItem("p3.design.5", "nodes"));
  await longAgo(page);
  await page.goto("/announcements");
  const leaf = page.locator('.nd-node[data-role="leaf"] > .nd-circle');
  const circle = (key: string) => page.locator(`.nd-node[data-role="leaf"] > .nd-circle[data-node="${key}"]`);
  await expect(leaf.filter({ hasText: READ })).toHaveCount(1, { timeout: 20_000 });
  await expect(circle("hidden")).toHaveCount(0);
  await circle("hide-old").dispatchEvent("click");
  await page.getByRole("dialog", { name: "إخفاء الإعلانات القديمة" }).getByRole("button", { name: "أخفِ الإعلان" }).click();
  await expect(leaf.filter({ hasText: READ })).toHaveCount(0);
  await expect(leaf.filter({ hasText: UNREAD })).toHaveCount(1);

  await circle("hidden").dispatchEvent("click");
  await expect(page).toHaveURL(/tab=hidden/);
  await leaf.filter({ hasText: READ }).dispatchEvent("click");
  await page.locator(".nd-win").getByRole("button", { name: "أظهره" }).click();
  await expect(page).toHaveURL(/tab=hidden/);
  await page.goto("/announcements");
  await expect(leaf.filter({ hasText: READ })).toHaveCount(1, { timeout: 20_000 });
  await expect(circle("hidden")).toHaveCount(0);
});
