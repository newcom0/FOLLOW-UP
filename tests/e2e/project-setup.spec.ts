import { expect, test, type Page } from "@playwright/test";
import { dayFromNow, moreTools, signInAs } from "./helpers";

const column = (page: Page, name: string) => page.getByRole("region", { name: `عمود ${name}` });
const card = (page: Page, code: string) => page.getByRole("link", { name: new RegExp(code) });

test("a PM creates a project, and its board opens with the seven base statuses", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(dialog.getByText("اكتب اسم المشروع.")).toBeVisible();

  await dialog.getByLabel("اسم المشروع").fill("تطبيق الحضور");
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  // The deadline is optional: tick its box first (14 December 2026).
  await dialog.getByLabel("له موعد إنجاز").check();
  await dialog.getByLabel("الإنجاز المتوقع").fill(dayFromNow(30));
  // The whole row is the checkbox's label (click anywhere).
  await dialog.getByRole("checkbox", { name: /سارة علي/ }).check();
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();

  await expect(page).toHaveURL(/\/projects\/5$/); // 4 is the demo's completed project
  await expect(page.getByRole("heading", { level: 1, name: /تطبيق الحضور/ })).toBeVisible();
  for (const name of ["جديدة", "قيد الانتظار", "قيد التنفيذ", "قيد المراجعة", "قيد الاختبار", "مكتملة", "متوقفة"]) {
    await expect(column(page, name)).toBeVisible();
  }
});

test("the PM adds a project status; it becomes a board column and is in the project's history", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await moreTools(page);
  await page.getByRole("link", { name: "الإعدادات" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "إعدادات المشروع" })).toBeVisible();

  await page.getByRole("tab", { name: "الحالات" }).click();
  await page.getByRole("button", { name: "أضف حالة" }).click();
  await page.getByRole("textbox", { name: "اسم الحالة" }).fill("بانتظار العميل");
  await page.getByRole("button", { name: "احفظ الحالات" }).click();
  await expect(page.getByText("حُفظت الحالات.")).toBeVisible();

  await page.getByRole("tab", { name: "سجل المشروع" }).click();
  await expect(page.getByRole("tabpanel").getByText(/عدّل حالات المهام/)).toBeVisible();

  await page.getByRole("link", { name: "منصة الحجز الإلكتروني" }).click();
  await expect(column(page, "بانتظار العميل")).toBeVisible();
});

test("someone with open tasks can't be removed from the project; the message says why", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1/settings");
  await page.getByRole("tab", { name: "الأعضاء" }).click();
  await page.getByRole("checkbox", { name: /سارة علي/ }).uncheck();
  await page.getByRole("button", { name: "احفظ الأعضاء" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /لدى سارة علي مهام مفتوحة/ })).toBeVisible();
});

test("the board shows one phase at a time", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("tab", { name: "لوحة المهام" }).click();
  await expect(card(page, "TSK-118")).toBeVisible();
  await page.getByLabel("عرض مرحلة").selectOption({ label: "الإطلاق" });
  await expect(card(page, "TSK-092")).toBeVisible();
  await expect(card(page, "TSK-118")).toHaveCount(0);
});

test("an employee can't create projects or open a project's settings", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await expect(page.getByRole("button", { name: "مشروع جديد" })).toHaveCount(0);
  await page.goto("/projects/1");
  await expect(column(page, "جديدة")).toBeVisible();
  await expect(page.getByRole("link", { name: "الإعدادات" })).toHaveCount(0);
  await page.goto("/projects/1/settings");
  await expect(page.getByText("إعدادات المشروع لمدير القسم والمدير التنفيذي فقط.")).toBeVisible();
});

test("the monitoring officer creates a project and picks the department manager who runs it", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByLabel("اسم المشروع").fill("مراجعة جودة الخدمات");
  await dialog.getByLabel("مسؤول المشروع", { exact: true }).selectOption({ label: "أحمد كريم" });
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  // The deadline is optional: tick its box first (14 December 2026).
  await dialog.getByLabel("له موعد إنجاز").check();
  await dialog.getByLabel("الإنجاز المتوقع").fill(dayFromNow(30));
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /مراجعة جودة الخدمات/ })).toBeVisible();
});

// The client, 29 November 2026: she can pick a team leader too, and end a project whenever she wants.
test("the monitoring officer gives a project to a team leader, then ends it from its board", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByLabel("اسم المشروع").fill("تطوير بوابة الموظفين");
  await dialog.getByLabel("مسؤول المشروع", { exact: true }).selectOption({ label: "مصطفى جواد" });
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  // The deadline is optional: tick its box first (14 December 2026).
  await dialog.getByLabel("له موعد إنجاز").check();
  await dialog.getByLabel("الإنجاز المتوقع").fill(dayFromNow(30));
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /تطوير بوابة الموظفين/ })).toBeVisible();

  await moreTools(page);
  await page.getByRole("button", { name: "إنهاء المشروع" }).click();
  const ask = page.getByRole("dialog", { name: "إنهاء المشروع" });
  await ask.getByLabel("السبب (اختياري)").fill("أُلغي بطلب من الإدارة");
  await ask.getByRole("button", { name: "أنهِ المشروع" }).click();
  await expect(page.getByRole("heading", { level: 1 }).getByText("مكتمل")).toBeVisible();
  await expect(page.getByRole("button", { name: "إنهاء المشروع" })).toHaveCount(0);
});

// The client, 7 December 2026: she may also choose the CEO to lead a new project (only she sees the CEO in the list).
test("the monitoring officer gives a new project to the CEO", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByLabel("اسم المشروع").fill("خطة التوسع السنوية");
  const leader = dialog.getByLabel("مسؤول المشروع", { exact: true });
  await expect(leader.locator("optgroup[label='المدير التنفيذي']")).toHaveCount(1);
  await leader.selectOption({ label: "مريم العبيدي" });
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  // The deadline is optional: tick its box first (14 December 2026).
  await dialog.getByLabel("له موعد إنجاز").check();
  await dialog.getByLabel("الإنجاز المتوقع").fill(dayFromNow(30));
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /خطة التوسع السنوية/ })).toBeVisible();
});

test("the CEO doesn't see herself in the leader list of a new project", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const leader = page.getByRole("dialog", { name: "مشروع جديد" }).getByLabel("مسؤول المشروع", { exact: true });
  await expect(leader.locator("option", { hasText: "أحمد كريم" })).toHaveCount(1);
  await expect(leader.locator("option", { hasText: "مريم العبيدي" })).toHaveCount(0);
});

// The client, 7 December 2026: the monitor changes a project's name whenever she wants (only the name).
test("the monitoring officer renames a project from its board; its manager uses the settings instead", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/1");
  await moreTools(page);
  await page.getByRole("button", { name: "غيّر الاسم" }).click();
  const dialog = page.getByRole("dialog", { name: "اسم المشروع" });
  await dialog.getByLabel("الاسم", { exact: true }).fill("بوابة الحجز الموحدة");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: /بوابة الحجز الموحدة/ })).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await expect(page.getByRole("heading", { level: 1, name: /بوابة الحجز الموحدة/ })).toBeVisible();
  await moreTools(page);
  await expect(page.getByRole("link", { name: "الإعدادات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "غيّر الاسم" })).toHaveCount(0);
});

// Yasser, 31 December 2026: the monitor adds people to a project she doesn't run.
test("the monitoring officer adds someone to a project from its board; its manager uses the settings instead", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/2");
  await moreTools(page);
  await page.getByRole("button", { name: "أضف أشخاصاً" }).click();
  const dialog = page.getByRole("dialog", { name: "من يعمل في المشروع؟" });
  // Someone who isn't in it yet.
  const other = dialog.locator("li").filter({ has: page.locator("input:not(:checked)") }).first();
  const name = (await other.locator(".font-medium").innerText()).trim();
  await other.click();
  await dialog.getByRole("button", { name: "احفظ الأعضاء" }).click();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await moreTools(page);
  await page.getByRole("button", { name: "أضف أشخاصاً" }).click();
  await expect(dialog.locator("li").filter({ hasText: name }).getByRole("checkbox")).toBeChecked();

  await page.goto("/");
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await moreTools(page);
  await expect(page.getByRole("link", { name: "الإعدادات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "أضف أشخاصاً" })).toHaveCount(0);
});

// The client, 7 December 2026: the monitor opens a completed project again; it goes back to the projects at work.
test("the monitoring officer opens a completed project again; it is back among the projects at work", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/4");
  await expect(page.getByText("مشروع مكتمل")).toBeVisible();
  await page.getByRole("button", { name: "أعد فتح المشروع" }).click();
  const ask = page.getByRole("dialog", { name: "إعادة فتح المشروع" });
  await ask.getByLabel("السبب (اختياري)").fill("طلب العميل تعديلات إضافية");
  await ask.getByRole("button", { name: "أعد فتحه" }).click();
  await expect(page.getByRole("heading", { level: 1 }).getByText("نشط")).toBeVisible();
  await expect(page.getByText("مشروع مكتمل")).toHaveCount(0);
  await moreTools(page);
  await expect(page.getByRole("button", { name: "إنهاء المشروع" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: "بوابة الموظفين" })).toBeVisible();
});

// The client, 8 December 2026: the monitor changes the leader (المسؤول) of a project she created, whenever she wants.
test("the monitoring officer changes the leader of any project, and may make the CEO its manager (21 December)", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/3");
  await moreTools(page);
  await page.getByRole("button", { name: "غيّر المسؤول" }).click();
  const dialog = page.getByRole("dialog", { name: "مسؤول المشروع" });
  await dialog.getByLabel("المسؤول", { exact: true }).selectOption({ label: "مصطفى جواد" });
  await dialog.getByLabel("السبب (اختياري)").fill("قائد الفريق أقرب إلى العمل");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("تغيّر مسؤول المشروع.")).toBeVisible();

  // A project the CEO created: she may change it too, and give it to the CEO.
  await page.goto("/projects/1");
  await expect(page.getByRole("heading", { level: 1, name: /منصة الحجز الإلكتروني/ })).toBeVisible();
  await moreTools(page);
  await page.getByRole("button", { name: "غيّر المسؤول" }).click();
  const second = page.getByRole("dialog", { name: "مسؤول المشروع" });
  await second.getByLabel("المسؤول", { exact: true }).selectOption({ label: "مريم العبيدي" });
  await second.getByRole("button", { name: "احفظ" }).click();
  await expect(second).toHaveCount(0);
  await expect(page.getByText("تغيّر مسؤول المشروع.")).toBeVisible();
});

test("a stopped member still in the list is not sent: no more \"a member doesn't exist\" on every save (21 December)", async ({ page }) => {
  test.setTimeout(60_000); // two sign-ins
  await signInAs(page, /حسن رعد/);
  await page.goto("/admin");
  const users = page.getByRole("list", { name: "المستخدمون" });
  await users.getByRole("button", { name: /زينب فاضل/ }).click();
  await page.getByRole("dialog", { name: /تعديل زينب فاضل/ }).getByRole("button", { name: "أوقف الحساب" }).click();
  await expect(users.getByRole("button", { name: /زينب فاضل/ }).getByText("موقوف")).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/3/settings");
  await page.getByRole("tab", { name: "الأعضاء" }).click();
  await expect(page.getByText(/يخرج من المشروع عند الحفظ .*زينب فاضل/)).toBeVisible();
  await page.getByRole("checkbox", { name: /سارة علي/ }).check();
  await page.getByRole("button", { name: "احفظ الأعضاء" }).click();
  // Zainab leaves with the save; she still has a task here, so the server names her (the open-tasks rule), and
  // the old answer for every save is gone.
  await expect(page.getByRole("alert").filter({ hasText: /لدى زينب فاضل مهام مفتوحة/ })).toBeVisible();
  await expect(page.getByText(/أحد الأعضاء غير موجود/)).toHaveCount(0);
});
