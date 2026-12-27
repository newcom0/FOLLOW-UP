import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the CEO sees every project; an employee only their own", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(page.getByRole("link", { name: /PRJ-/ })).toHaveCount(3);
  // Planned projects have no filter button of their own (8 December 2026); they are in "All" (PRJ-3 is planned).
  const choices = page.getByRole("group", { name: "عرض المشاريع" });
  await expect(choices.getByRole("button", { name: /^نشط/ })).toBeVisible();
  await expect(choices.getByRole("button", { name: /مخطط له/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /حملة التسويق الشتوية/ })).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();

  await signInAs(page, /سارة علي/);
  await expect(page.getByRole("link", { name: /PRJ-/ })).toHaveCount(1);
});

test("a project's board: every status is a column, blocked tasks show why, late tasks are flagged", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("link", { name: /منصة الحجز الإلكتروني/ }).first().click();
  await expect(page).toHaveURL(/\/projects\/1$/);

  for (const name of ["جديدة", "قيد الانتظار", "قيد التنفيذ", "قيد المراجعة", "قيد الاختبار", "مكتملة", "متوقفة"]) {
    await expect(page.getByRole("region", { name: `عمود ${name}` })).toBeVisible();
  }
  await expect(page.getByText("بانتظار صلاحية الوصول إلى المستودع")).toBeVisible();
  // What needs you here: the four cards over the board (open, late, blocked, in review).
  const needs = page.getByRole("list", { name: "ما يحتاجك في هذا المشروع" });
  for (const card of ["مهام مفتوحة", "متأخرة", "متوقفة", "قيد المراجعة"]) await expect(needs.getByRole("button", { name: new RegExp(card) })).toBeVisible();
  await expect(page.getByText(/متأخرة يومين/)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "إنجاز منصة الحجز الإلكتروني" })).toBeVisible();
});

test("an address with a view that is not there opens the task board", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/2?view=kanban");
  await expect(page.getByRole("tab", { name: "لوحة المهام" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "عمود جديدة" })).toBeVisible();
});

test("the old address /templates opens the projects", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/templates");
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("a project with its own status shows it as a column", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/3");
  await expect(page.getByRole("region", { name: "عمود بانتظار موافقة الإدارة" })).toBeVisible();
  await expect(page.getByRole("region", { name: "عمود قيد الاختبار" })).toHaveCount(0);
});

test("a project you are not in answers 'not found' with a way back", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/2");
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("لم يُعثر على المشروع.");
  await expect(page.getByRole("link", { name: "رجوع" })).toBeVisible();
});
