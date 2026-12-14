import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Replies under a comment, folded until opened; the writer edits and deletes their own (tasks/components/comments.tsx).
test("reply to a comment, show and hide the replies, edit and delete your own", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/tasks/9");
  await page.locator("#comment-body").fill("هل نبدأ بالشاشة الأولى؟");
  await page.getByRole("button", { name: "أرسل التعليق" }).click();
  const mine = page.getByRole("listitem").filter({ hasText: "هل نبدأ بالشاشة الأولى؟" }).first();
  await expect(mine).toBeVisible();

  // Edit within the hour: it says "edited".
  await mine.getByRole("button", { name: "عدّل" }).first().click();
  await page.getByLabel("عدّل التعليق").fill("هل نبدأ بشاشة الدفع؟");
  await page.getByRole("button", { name: "احفظ" }).click();
  const thread = page.getByRole("listitem").filter({ hasText: "هل نبدأ بشاشة الدفع؟" }).first();
  await expect(thread.getByText("(عُدّل)")).toBeVisible();

  // A reply: folded under the comment after sending? No: it opens, then it can be hidden and shown again.
  await thread.getByRole("button", { name: "ردّ" }).click();
  await page.getByLabel("ردّك").fill("نعم، أبدأ بها اليوم");
  await page.getByRole("button", { name: "أرسل الرد" }).click();
  await expect(thread.getByRole("list", { name: "الردود" }).getByText("نعم، أبدأ بها اليوم")).toBeVisible();
  await thread.getByRole("button", { name: "إخفاء الردود" }).click();
  await expect(thread.getByText("نعم، أبدأ بها اليوم")).toBeHidden();
  await thread.getByRole("button", { name: "عرض الرد" }).click();
  await expect(thread.getByText("نعم، أبدأ بها اليوم")).toBeVisible();

  // Delete the comment that has a reply: it stays as "deleted", the reply stays.
  await thread.getByRole("button", { name: "احذف" }).first().click();
  await thread.getByRole("button", { name: "نعم، احذف" }).click();
  await expect(page.getByText("حذف كاتبه هذا التعليق.")).toBeVisible();
});
