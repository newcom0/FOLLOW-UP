// The deadline has a tick box next to it, on tasks and projects; the task board's tab shows how many are open (the client,
// 14 December 2026).
import { expect, test, type Page } from "@playwright/test";
import { dayFromNow, moreTools, signInAs } from "./helpers";

const column = (page: Page, name: string) => page.getByRole("region", { name: `عمود ${name}` });

test("a task's due day is off until ticked, and unticking takes it away", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  // Off at first: no date box, only "no due date".
  await expect(dialog.getByRole("checkbox", { name: "لها موعد تسليم" })).not.toBeChecked();
  await expect(dialog.locator("#task-due")).toHaveCount(0);
  // Pressing the quiet box ticks it and opens the day.
  await dialog.getByRole("button", { name: "بلا موعد تسليم" }).click();
  await expect(dialog.getByRole("checkbox", { name: "لها موعد تسليم" })).toBeChecked();
  await dialog.getByLabel("العنوان").fill("تقرير الحضور الشهري");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog.getByText("اختر موعد التسليم، أو أزل العلامة.")).toBeVisible();
  await dialog.getByLabel("موعد التسليم").fill(dayFromNow(18));
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();

  await column(page, "جديدة").getByRole("link", { name: /تقرير الحضور الشهري/ }).click();
  await page.getByRole("button", { name: "تعديل" }).click();
  const edit = page.getByRole("dialog", { name: /تعديل/ });
  // It has a due day, so it opens ticked; unticking takes the day away.
  await expect(edit.getByRole("checkbox", { name: "لها موعد تسليم" })).toBeChecked();
  await edit.getByRole("checkbox", { name: "لها موعد تسليم" }).uncheck();
  await edit.getByRole("button", { name: "احفظ" }).click();
  await expect(edit).toBeHidden();
  await page.getByRole("tab", { name: /السجل/ }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText(/غيّر موعد التسليم من .* إلى -/)).toBeVisible();
});

test("a project can be made without a deadline, and given one later", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByLabel("اسم المشروع").fill("أرشفة الملفات");
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  await expect(dialog.getByRole("checkbox", { name: "له موعد إنجاز" })).not.toBeChecked();
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /أرشفة الملفات/ })).toBeVisible();
  await expect(page.getByText("بلا موعد نهائي")).toBeVisible();

  await moreTools(page);
  await page.getByRole("link", { name: "الإعدادات" }).click();
  await page.getByRole("checkbox", { name: "له موعد إنجاز" }).check();
  await page.getByLabel("الإنجاز المتوقع").fill(dayFromNow(30));
  await page.getByRole("button", { name: "احفظ البيانات" }).click();
  await expect(page.getByText("حُفظت بيانات المشروع.")).toBeVisible();
});

test("the task board's tab shows how many tasks are open, and follows a new task", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  // 10 tasks, 2 of them done.
  await expect(page.getByRole("tab", { name: "لوحة المهام، 8 مفتوحة" })).toBeVisible();
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مهمة أخرى");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("tab", { name: "لوحة المهام، 9 مفتوحة" })).toBeVisible();
});
