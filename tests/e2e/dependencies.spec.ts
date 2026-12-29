import { expect, test } from "@playwright/test";
import { openCard, signInAs } from "./helpers";

// Project 1: TSK-092 waits for TSK-109 (not done).

test("a waiting task shows what it waits for; the PM makes another task wait, and it is in the history", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await expect(page.getByRole("link", { name: /TSK-092/ }).getByText("تنتظر مهمة واحدة")).toBeVisible();

  await page.getByRole("link", { name: /TSK-092/ }).click();
  const deps = page.getByRole("region", { name: "التبعيات" });
  await expect(deps.getByRole("link", { name: /TSK-109/ })).toBeVisible();
  await expect(deps.getByText("لا يمكن إكمال هذه المهمة قبل إنجاز ما تنتظره.")).toBeVisible();

  // TSK-109 is waited for by TSK-092, so it can't be chosen to wait for it (that would be a loop).
  await deps.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible(); // TSK-109's page is open
  await page.getByRole("region", { name: "التبعيات" }).getByRole("button", { name: "عدّل ما تنتظره المهمة" }).click();
  const dialog = page.getByRole("dialog", { name: "ما تنتظره TSK-109" });
  await expect(dialog.getByText("TSK-092")).toHaveCount(0);
  await dialog.getByLabel("ابحث عن مهمة").fill("TSK-115");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("حُفظت التبعيات.")).toBeVisible();
  await expect(page.getByRole("region", { name: "التبعيات" }).getByRole("link", { name: /TSK-115/ })).toBeVisible();
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText("جعلها تنتظر TSK-115")).toBeVisible();
});

test("a task with no dependencies and no bugs shows no empty boxes, only the two buttons; adding one brings its box (TSK-1185)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-104/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "الوصف والمطلوب" })).toBeVisible();
  await expect(page.getByRole("region", { name: "التبعيات" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "الأخطاء البرمجية" })).toHaveCount(0);
  await expect(page.getByText("لا شيء.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "سجّل مشكلة" })).toBeVisible();

  await page.getByRole("button", { name: "أضف تبعية" }).click();
  const dialog = page.getByRole("dialog", { name: "ما تنتظره TSK-104" });
  await dialog.getByLabel("ابحث عن مهمة").fill("TSK-115");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByRole("region", { name: "التبعيات" }).getByRole("link", { name: /TSK-115/ })).toBeVisible();
  // Only the side that has tasks: nothing waits for TSK-104.
  await expect(page.getByRole("region", { name: "التبعيات" }).getByText("مهام تنتظرها")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "أضف تبعية" })).toHaveCount(0);
});

test("pressing a stop reason opens it whole, on the board card and on the task page, as its writer typed it (21 December 2026)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  // On the card: the window opens, the board stays (the card's link doesn't open the task).
  await page.getByRole("button", { name: "سبب التوقف، اقرأه كاملاً" }).first().click();
  const dialog = page.getByRole("dialog", { name: "سبب التوقف · TSK-097" });
  await expect(dialog.getByText("بانتظار صلاحية الوصول إلى المستودع")).toBeVisible();
  await expect(dialog.getByText("مصطفى جواد")).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/1/);
  await dialog.getByRole("button", { name: "أغلق" }).click();
  await expect(dialog).toHaveCount(0);

  // On the task page, the same.
  await openCard(page.getByRole("link", { name: /TSK-097/ }));
  await page.getByRole("button", { name: "سبب التوقف، اقرأه كاملاً" }).click();
  await expect(page.getByRole("dialog", { name: "سبب التوقف · TSK-097" }).getByText("بانتظار صلاحية الوصول إلى المستودع")).toBeVisible();
});
