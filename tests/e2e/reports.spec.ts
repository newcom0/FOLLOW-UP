import { expect, test } from "@playwright/test";
import { signInAs, menuLink } from "./helpers";

test("the CEO's dashboard: totals, projects that need a decision, teams, staff, bugs and announcements", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await (await menuLink(page, "لوحة التحكم")).click();
  await expect(page.getByRole("heading", { level: 1, name: "لوحة التحكم" })).toBeVisible();
  await expect(page.getByRole("link", { name: /مشاريع نشطة/ }).first()).toBeVisible();
  await expect(page.getByText("أخطاء مفتوحة")).toBeVisible();
  await expect(page.getByRole("region", { name: "مستوى الفرق" }).getByText("فريق التطوير")).toBeVisible();
  await expect(page.getByRole("region", { name: "ملخص الموظفين" }).getByText("سارة علي")).toBeVisible();
  await expect(page.getByRole("region", { name: "آخر الإعلانات" }).getByRole("link").first()).toBeVisible();
  // The first project that needs a decision is open; its link opens its board.
  const attention = page.getByRole("region", { name: "مشاريع تحتاج إلى قرار" });
  const first = attention.getByRole("link").first();
  if ((await first.count()) > 0) {
    await first.click();
    await expect(page).toHaveURL(/\/projects\/\d+$/);
  }
});

test("the CEO's dashboard opens like a landing page: its name, the greeting, today's numbers, the progress orb and the way to the reports", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/dashboard");
  const banner = page.getByRole("region", { name: /لوحة التحكم/ });
  await expect(banner.getByText("في مكان واحد.")).toBeVisible();
  await expect(banner.getByText(/نشطة:/)).toBeVisible();
  await expect(banner.getByRole("img", { name: /الإنجاز الكلي/ })).toBeVisible();
  await banner.getByRole("link", { name: "كل التقارير" }).click();
  await expect(page).toHaveURL(/\/reports$/);
});

test("the department manager's dashboard: the task calendar and the board over their projects; a card opens its task", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: "لوحة التحكم" })).toBeVisible();
  await expect(page.getByRole("region", { name: "تقويم المهام" }).getByText("اليوم")).toBeVisible();
  const board = page.getByRole("region", { name: "كل المهام" });
  for (const column of ["للتنفيذ", "قيد التنفيذ", "قيد المراجعة", "مكتملة"]) await expect(board.getByRole("list", { name: column })).toBeVisible();
  await board.getByRole("list", { name: "قيد التنفيذ" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
});

test("the department manager's dashboard opens with a greeting, its own line, the overall progress and readouts that open their lists", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/dashboard");
  const head = page.getByRole("region", { name: /لوحة التحكم/ });
  await expect(head.getByText("أحمد", { exact: true })).toBeVisible();
  await expect(head.getByText(/مشاريع قسمك تدور حول هدف واحد/)).toBeVisible();
  await expect(head.getByRole("progressbar", { name: "الإنجاز الكلي" })).toBeVisible();
  await head.getByRole("link", { name: /مشاريع نشطة/ }).click();
  await expect(page).toHaveURL(/\/\?show=active$/);
});

test("the team leader's dashboard opens with the team: its line, its progress and its numbers as readouts", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/dashboard");
  const head = page.getByRole("region", { name: /لوحة التحكم/ });
  await expect(head.getByText(/مهام فريق التطوير اليوم/)).toBeVisible();
  await expect(head.getByRole("progressbar", { name: "إنجاز فريق التطوير" })).toBeVisible();
  await expect(head.getByRole("link", { name: /قيد المراجعة/ })).toBeVisible();
  // The rest of the dashboard is still under it.
  await expect(page.getByRole("region", { name: "مشاريع تحتاج إلى قرار" })).toBeVisible();
});

test("the monitoring officer's dashboard: who is signed in, the summary cards, and every project against its plan with a filter and a search", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/dashboard");
  const top = page.getByRole("region", { name: "لوحة التحكم" });
  // The header greets her by her first name.
  await expect(top.getByText("هدى", { exact: true })).toBeVisible();
  await expect(page.getByText(/آخر تحديث للبيانات/)).toBeVisible();
  await expect(page.getByRole("link", { name: /مشاريع نشطة/ }).first()).toBeVisible();
  const list = page.getByRole("region", { name: "متابعة المشاريع" });
  await expect(list.getByRole("link", { name: /منصة الحجز الإلكتروني/ })).toBeVisible();
  await list.getByLabel("ابحث باسم المشروع").fill("المبيعات");
  await expect(list.getByRole("link")).toHaveCount(1);
  await list.getByLabel("ابحث باسم المشروع").fill("");
  await list.getByLabel("اعرض المشاريع").selectOption({ label: "متأخرة عن الخطة" });
  await expect(list.getByRole("link", { name: /تطبيق المبيعات/ })).toHaveCount(0);
  // Every row opens its project.
  await list.getByLabel("اعرض المشاريع").selectOption({ label: "كل المشاريع" });
  await list.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
});

test("the monitoring officer's dashboard opens with her line, the progress against the plan and the way to the reports", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/dashboard");
  const head = page.getByRole("region", { name: /لوحة التحكم/ });
  await expect(head.getByText(/المشاريع أمام خطتها/)).toBeVisible();
  await expect(head.getByRole("progressbar", { name: "الإنجاز الكلي" })).toBeVisible();
  await head.getByRole("link", { name: "كل التقارير" }).click();
  await expect(page).toHaveURL(/\/reports$/);
});

test("reports: by project, by team and person (filter), by sprint with velocity; each table downloads as CSV", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/reports");
  const projects = page.getByRole("table", { name: "تقرير المشاريع" });
  await expect(projects.getByRole("link", { name: "منصة الحجز الإلكتروني", exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "نزّل الجدول (CSV)" }).click();
  expect((await download).suggestedFilename()).toBe("projects-report.csv");

  await page.getByRole("tab", { name: "حسب الفريق والموظف" }).click();
  const people = page.getByRole("table", { name: "تقرير الموظفين" });
  await expect(people.getByText("سارة علي")).toBeVisible();
  await page.getByLabel("اختر الفريق").selectOption({ label: "بلا فريق" });
  await expect(people.getByText("سارة علي")).toHaveCount(0);

  await page.getByRole("tab", { name: "حسب الدورة" }).click();
  await expect(page.getByText("السرعة")).toBeVisible();
  await expect(page.getByRole("list", { name: "الدورات: المخطط والمنجز" }).getByText("الدورة 3")).toBeVisible();
});

test("employees don't have the dashboard or the reports", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByText("لوحة التحكم")).toHaveCount(0);
  await expect(nav.getByText("التقارير")).toHaveCount(0);
  await page.goto("/reports");
  await expect(page.getByText("التقارير للإدارة")).toBeVisible();
});

test("each dashboard greets the person by name, with the time and the date", async ({ page, isMobile }) => {
  for (const [who, first, path] of [
    [/هدى ناصر/, "هدى", "/dashboard"],
    [/مريم العبيدي/, "مريم", "/dashboard"],
    [/مصطفى جواد/, "مصطفى", "/dashboard"],
    [/أحمد كريم/, "أحمد", "/dashboard"],
    [/سارة علي/, "سارة", "/my-tasks"],
  ] as const) {
    // On a computer My tasks is the planets round its planet: the greeting is the phone's (my-tasks.spec.ts).
    if (first === "سارة" && !isMobile) continue;
    await signInAs(page, who);
    await page.goto(path);
    await expect(page.getByText(new RegExp(`(صباح الخير|نهارك سعيد|مساء الخير)، ${first}`))).toBeVisible();
    // The CEO's page (from the landing page Yasser chose, 19 December 2026) says the day in its line, with no clock.
    if (first === "مريم") await expect(page.getByText(/، حتى \d{1,2} /).first()).toBeVisible();
    else await expect(page.locator("time").filter({ hasText: /\d{1,2}:\d{2}/ }).first()).toBeVisible();
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  }
});
