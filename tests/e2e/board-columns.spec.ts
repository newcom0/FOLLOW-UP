// The board's columns fold to a narrow strip, and adding a task is at the top of the first one (Yasser, 29 December 2026:
// the board was messy).
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("a column folds to a strip and stays so; pressing it opens it again", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=all");
  const column = page.getByRole("region", { name: "عمود مكتملة" });
  await expect(column.getByRole("link").first()).toBeVisible();
  await page.getByRole("button", { name: "اطوِ عمود مكتملة" }).click();
  await expect(column.getByRole("link")).toHaveCount(0);
  await page.reload();
  await expect(column).toBeVisible();
  await expect(column.getByRole("link")).toHaveCount(0);
  await page.getByRole("button", { name: "افتح عمود مكتملة" }).click();
  await expect(column.getByRole("link").first()).toBeVisible();
});

test("a task is added from the top of the first column", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=all");
  await page.locator("#bc-add-title").fill("مهمة سريعة من اللوحة");
  await page.locator("#bc-add-title").press("Enter");
  // The task window opens with the title written.
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await expect(dialog.getByLabel("العنوان")).toHaveValue("مهمة سريعة من اللوحة");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(page.getByRole("region", { name: "عمود جديدة" }).getByRole("link", { name: /مهمة سريعة من اللوحة/ })).toBeVisible();
});
