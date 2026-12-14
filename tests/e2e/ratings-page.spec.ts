import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The ratings page (ratings/pages/ratings-page.tsx): the leaderboard, rate from the list with a compliment and a quick
// period, and the rating shows in the log.
test("the monitor rates a person from the ratings page and sees it in the log", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/ratings");
  await expect(page.getByRole("heading", { name: "التقييمات", level: 1 })).toBeVisible();
  await page.getByRole("radio", { name: "كل الوقت" }).click();
  await expect(page.getByRole("list", { name: "المراكز الأولى" }).getByText("سارة علي")).toBeVisible();

  await page.getByRole("button", { name: /علي حسين/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("المبادرة", { exact: true }).click();
  await dialog.getByRole("radio", { name: "ممتاز، 5 من 5" }).click();
  await dialog.getByRole("button", { name: /فكرة مبدعة/ }).click();
  await dialog.getByRole("radio", { name: "هذا الشهر" }).click();
  await dialog.locator("#rating-reason").fill("اقترح طريقة أسرع لنشر التحديثات.");
  await dialog.getByRole("button", { name: "احفظ التقييم" }).click();
  await expect(dialog).toBeHidden();

  const entry = page.getByRole("list", { name: "سجل التقييمات" }).getByRole("listitem").first();
  await expect(entry).toContainText("علي حسين");
  await expect(entry).toContainText("فكرة مبدعة");
  await expect(entry).toContainText("اقترح طريقة أسرع لنشر التحديثات.");

  // The teams section.
  await page.getByRole("tab", { name: "الفرق" }).click();
  await expect(page.getByRole("heading", { name: "الفرق المتصدّرة" })).toBeVisible();
});

test("the ratings page is only for the CEO and the monitor", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/ratings");
  await expect(page.getByText("صفحة التقييمات للمدير التنفيذي ومسؤول المتابعة")).toBeVisible();
});
