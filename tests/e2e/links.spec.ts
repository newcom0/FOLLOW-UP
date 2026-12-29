import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// "Press on anything and it takes you somewhere": numbers, rows and names open their pages, and a page opened from a
// link is already on the right tab or filter (kept in the address).

test("the CEO's dashboard: a number opens the bugs already filtered, a team opens its page and its people, a person their profile", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/dashboard");
  // With late bugs it opens the late ones, else the open ones (the demo data has late bugs): the totals by project.
  await page.getByRole("link", { name: "أخطاء مفتوحة" }).click();
  await expect(page).toHaveURL(/\/bugs(\?show=late)?$/);
  const filter = page.url().includes("show=late") ? "متأخرة" : "مفتوحة";
  await expect(page.getByRole("button", { name: filter, exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/dashboard");
  // A team opens its own page; its report button opens the people report already on that team.
  await page.getByRole("region", { name: "مستوى الفرق" }).getByRole("link", { name: /فريق التطوير/ }).click();
  await expect(page).toHaveURL(/\/teams\/1$/);
  await page.getByRole("link", { name: "تقرير الفريق" }).click();
  await expect(page).toHaveURL(/\/reports\?tab=people&team=1/);
  await expect(page.getByRole("tab", { name: "حسب الفريق والموظف" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("اختر الفريق")).toHaveValue("1");
  // The whole row opens the person, over the report; from there their work in numbers.
  await page.getByRole("row", { name: /سارة علي/ }).getByRole("link", { name: "سارة علي" }).click();
  const profile = page.getByRole("dialog", { name: "ملف العضو" });
  await expect(profile.getByRole("heading", { name: "سارة علي" })).toBeVisible();
  await expect(page).toHaveURL(/\/reports\?tab=people&team=1/);
  await profile.getByRole("link", { name: "صفحة الأداء" }).click();
  await expect(page).toHaveURL(/\/performance\/5/);
});

test("on the bugs totals a number box keeps the projects with those bugs, and the admin's cards switch tabs on the same page", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/bugs");
  await page.getByRole("button", { name: "مغلقة", exact: true }).click();
  await expect(page).toHaveURL(/show=closed/);
  await expect(page.getByRole("button", { name: "مغلقة", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Only project 1 has a closed bug; its row opens its closed bugs.
  const byProject = page.getByRole("region", { name: "حسب المشروع" });
  await expect(byProject.getByRole("link", { name: "تطبيق المبيعات" })).toHaveCount(0);
  await byProject.getByRole("link", { name: "منصة الحجز الإلكتروني" }).click();
  await expect(page).toHaveURL(/\/projects\/1\/bugs\?show=closed$/);
  await expect(page.getByRole("button", { name: /^المغلقة/ })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/admin?tab=teams");
  await expect(page.getByRole("tab", { name: "الفرق" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "الحسابات", exact: true }).click();
  await expect(page.getByRole("tab", { name: "المستخدمون والأدوار" })).toHaveAttribute("aria-selected", "true");
});

test("an employee opens their own performance from the account menu; other people's names open their profile only", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "أدائي" }).click();
  await expect(page).toHaveURL(/\/performance\/5/);
  // A task of hers: the PM who created it has a profile for her, and no way to his work in numbers.
  await page.goto("/my-tasks");
  await page.getByRole("link", { name: /TSK-118/ }).first().click();
  await page.getByRole("link", { name: "أحمد كريم", exact: true }).first().click();
  const profile = page.getByRole("dialog", { name: "ملف العضو" });
  await expect(profile.getByRole("button", { name: "محادثة", exact: true })).toBeVisible();
  await expect(profile.getByRole("link", { name: "صفحة الأداء" })).toHaveCount(0);
});

test("quick search: Ctrl+K, type a task code, Enter opens the task", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.keyboard.press("Control+K");
  const box = page.getByRole("combobox", { name: /ابحث عن صفحة/ });
  await box.fill("TSK-118");
  await expect(page.getByRole("option", { name: /تصميم شاشة تسجيل الدخول/ })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/tasks\/\d+/);
  await expect(page.getByRole("heading", { level: 1, name: "تصميم شاشة تسجيل الدخول" })).toBeVisible();
});
