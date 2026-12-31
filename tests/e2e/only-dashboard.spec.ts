import { expect, type Page, test } from "@playwright/test";
import { menuLink, settled, signInAs } from "./helpers";

// The theme that is only a dashboard (Yasser, 30 December 2026: "a pure dashboard without a map, so when I press it, it
// only has a dashboard"): its own frame, one page with the whole day for every job, and never the map.

/** Signs in with a one-tap button, and wears the theme from the next page on. */
async function wear(page: Page, who: RegExp, look = "glow") {
  await signInAs(page, who);
  await page.evaluate((l) => localStorage.setItem("p3.look", l), look);
}
const tile = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("it is in a part of its own in the themes, for everyone; choosing it opens the day, and there is no map", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  // She used the map until now.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("p3.design.")) localStorage.setItem(k, "nodes");
  });
  await page.goto("/projects/1");
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  const only = page.getByRole("dialog", { name: "المظهر" }).getByRole("radiogroup", { name: "لوحة التحكم فقط" });
  await expect(only.getByRole("radio")).toHaveCount(1);
  await only.getByRole("radio", { name: /^اللوحة المتوهّجة/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator(".bd-panel")).toBeVisible();
  await expect(page.locator(".nodes-panel, .nd-map, .nb-side")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1, name: /لوحة التحكم/ })).toBeVisible();
  // The design cannot be changed here: there is only one.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await expect(page.getByRole("menuitem", { name: /^التصميم/ })).toHaveCount(0);
});

test("after it, she is on her map again", async ({ page }) => {
  await wear(page, /سارة علي/);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("p3.design.")) localStorage.setItem(k, "nodes");
  });
  await page.goto("/dashboard");
  await expect(page.locator(".gl")).toBeVisible();
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^بابل/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "nodes");
  // The board's page is not one of hers there.
  await expect(page).not.toHaveURL(/\/dashboard$/);
});

test("Sara's day: what to start with, her tasks, her week; each opens what is behind it", async ({ page }) => {
  await wear(page, /سارة علي/);
  await page.goto("/dashboard");
  await expect(tile(page, "ابدأ بهذه").getByRole("listitem")).toHaveCount(2);
  const mine = tile(page, "مهامي");
  const first = mine.getByRole("list").first().getByRole("link").first();
  const name = await first.locator(".gl-row-name").textContent();
  await first.click();
  await expect(page).toHaveURL(/\/tasks\/\d+/);
  await expect(page.getByRole("heading", { name: name!.trim() }).first()).toBeVisible();
  await page.goBack();
  // The rest of a tile opens its page.
  await tile(page, "متأخرة").click({ position: { x: 12, y: 60 } });
  await expect(page).toHaveURL(/\/my-tasks\?state=late/);
  // Nothing of everyone's work: she doesn't see the reports.
  await page.goto("/dashboard");
  await expect(mine).toBeVisible();
  await expect(tile(page, "المشاريع أمام خطتها")).toHaveCount(0);
});

test("the CEO sees everyone's work, and the teams as a wheel", async ({ page }) => {
  await wear(page, /مريم العبيدي/);
  await page.goto("/dashboard");
  for (const name of ["تحتاج إلى قرار", "ملاحظات المتابعة", "المشاريع أمام خطتها", "حركة الأسبوع", "مهام متأخرة", "أين العمل الآن", "مستوى الفرق", "أخطاء مفتوحة"]) await expect(tile(page, name)).toBeVisible();
  await expect(tile(page, "مهامي")).toHaveCount(0);
  await tile(page, "المشاريع أمام خطتها").getByRole("list").first().getByRole("link").first().click();
  await expect(page).toHaveURL(/\/projects\/\d+/);
});

test("the pages are in one pill: as many as fit, and all of them in a window", async ({ page, isMobile }) => {
  await wear(page, /مريم العبيدي/);
  await page.goto("/dashboard");
  const menu = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(menu.getByRole("link", { name: "لوحة التحكم", exact: true })).toHaveAttribute("aria-current", "page");
  await (await menuLink(page, "المشاريع")).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(menu.getByRole("link", { name: "المشاريع", exact: true })).toHaveAttribute("aria-current", "page");
  await menu.getByRole("button", { name: /كل الصفحات$/ }).click();
  const all = page.getByRole("dialog", { name: "كل الصفحات" });
  // The open window is not something beside the pill: it keeps its pages.
  await expect(menu.getByRole("link", { name: "الإعلانات", exact: true, includeHidden: true })).toHaveCount(1);
  if (!isMobile) await expect(menu.locator('[data-page="announcements"]')).not.toHaveClass(/is-out/);
  await all.getByRole("link", { name: "سجل العمليات", exact: true }).click();
  await expect(page).toHaveURL(/\/audit/);
  // Not in the pill: its last button says where we are.
  if (!isMobile) await expect(menu.getByRole("button", { name: "سجل العمليات، كل الصفحات" })).toBeVisible();
});

for (const lang of ["ar", "en"]) {
  test(`nothing is wider than the window, and no tile cuts its words (${lang})`, async ({ page }) => {
    await wear(page, /أحمد كريم/);
    await page.evaluate((l) => localStorage.setItem("p3.locale", l), lang);
    await page.goto("/dashboard");
    await expect(page.locator(".gl-tile").nth(8)).toBeVisible();
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const out = await page.locator(".gl-tile").evaluateAll((all) => all.filter((t) => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1).map((t) => t.textContent!.slice(0, 40)));
    expect(out).toEqual([]);
  });
}
