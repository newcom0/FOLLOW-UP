import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Everyone has a profile (Yasser, 28 December 2026: "profiles for every member when we click on one, with bio and
// birthdate and stuff"): a press on a name anywhere opens it over the page, it has an address of its own, and one
// writes one's own.

const design = (page: Page, d: "nodes" | "dashboard") =>
  page.addInitScript((d) => {
    localStorage.setItem("p3.theme-reminder", "off");
    localStorage.setItem("p3.celebrations", "off");
    for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, d);
  }, d);
async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}
const profile = (page: Page) => page.getByRole("dialog", { name: "ملف العضو" });

test("a name opens the person over the page; a private message starts from there", async ({ page }) => {
  test.setTimeout(60_000);
  await design(page, "dashboard");
  await signInAs(page, /سارة علي/);
  await page.goto("/teams/1");
  await page.getByRole("link", { name: "مصطفى جواد" }).first().click();
  const win = profile(page);
  await expect(win.getByRole("heading", { name: "مصطفى جواد" })).toBeVisible();
  await expect(win.getByText(/أكتب البرامج منذ عشر سنوات/)).toBeVisible();
  await expect(win.getByRole("list", { name: "عن العضو" })).toContainText("PostgreSQL");
  await expect(win).toContainText("قائد الفريق");
  // The page under it did not change, and closing leaves one there.
  await expect(page).toHaveURL(/\/teams\/1$/);
  await page.keyboard.press("Escape");
  await expect(win).toBeHidden();
  await expect(page).toHaveURL(/\/teams\/1$/);

  await page.getByRole("link", { name: "مصطفى جواد" }).first().click();
  await win.getByRole("button", { name: "محادثة", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  await expect(win).toBeHidden();
});

test("it has an address of its own, and one that is wrong says so", async ({ page }) => {
  await design(page, "dashboard");
  await signInAs(page, /سارة علي/);
  await page.goto("/people/2");
  await expect(page.getByRole("heading", { name: "أحمد كريم" })).toBeVisible();
  // The CEO is not written to directly.
  await page.goto("/people/1");
  await expect(page.getByRole("heading", { name: "مريم العبيدي" })).toBeVisible();
  await expect(page.getByRole("button", { name: "محادثة", exact: true })).toHaveCount(0);
  await page.goto("/people/999");
  await expect(page.getByText("لم نجد هذا الشخص.")).toBeVisible();
});

test("one writes one's own profile, and colleagues read it without the year of birth", async ({ page }) => {
  test.setTimeout(90_000);
  await design(page, "dashboard");
  await signInAs(page, /سارة علي/);
  await page.goto("/people/5");
  await page.getByRole("button", { name: "عدّل ملفي" }).click();
  const mine = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await mine.getByLabel("نبذة", { exact: true }).fill("أحب الواجهات الهادئة.");
  await mine.getByLabel("تاريخ الميلاد").fill("1995-03-14");
  await mine.getByLabel("المهارات").fill("React، رسم");
  await mine.getByLabel("روابط").fill("javascript:alert(1)");
  await mine.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(mine.getByText(/هذا ليس رابطاً/)).toBeVisible();
  await mine.getByLabel("روابط").fill("example.com/me");
  await mine.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(page.getByText("حُفظ ملفك.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(mine).toBeHidden();
  const main = page.locator("main");
  await expect(main).toContainText("أحب الواجهات الهادئة.");
  await expect(main).toContainText("1995");
  await expect(main.getByRole("link", { name: "example.com/me" })).toHaveAttribute("href", "https://example.com/me");

  await signOut(page);
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/people/5");
  await expect(main).toContainText("أحب الواجهات الهادئة.");
  await expect(main).toContainText("14");
  await expect(main).not.toContainText("1995");
});

test("on the map a member of a team opens on their profile, with their work in the tab beside it", async ({ page }) => {
  test.setTimeout(60_000);
  await design(page, "nodes");
  await signInAs(page, /هدى ناصر/);
  await page.goto("/teams/1?person=5");
  const win = page.locator(".nd-win");
  await expect(win.getByText(/أبني الواجهات التي تراها كل يوم/)).toBeVisible({ timeout: 20_000 });
  await win.getByRole("tab", { name: "العمل" }).click();
  await expect(win.getByText(/أبني الواجهات/)).toHaveCount(0);

  // Their own address, for someone who may not follow their work: the profile, and no tabs.
  await signOut(page);
  await signInAs(page, /سارة علي/);
  await page.goto("/people/7");
  await expect(win.getByText(/أختبر كل شيء مرتين/)).toBeVisible({ timeout: 20_000 });
  await expect(win.getByRole("tab")).toHaveCount(0);
});
