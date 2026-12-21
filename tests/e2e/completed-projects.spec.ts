import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Completed projects (the client, 30 November 2026): green, out of the lists, on their own page, with a closing file
// (PDFs and notes) that the monitoring officer fills. PRJ-4 «بوابة الموظفين» is the demo's completed project.

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("a completed project isn't in the list; it has its own green page", async ({ page, isMobile }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(page.getByRole("link", { name: /PRJ-/ })).toHaveCount(3);
  await expect(page.getByRole("link", { name: /بوابة الموظفين/ })).toHaveCount(0);

  await page.getByRole("button", { name: /^المشاريع المكتملة/ }).click();
  await expect(page).toHaveURL(/\/\?show=done$/);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع المكتملة" })).toBeVisible();
  // A card on a phone; on a computer a small planet whose name says it is done.
  const done = page.getByRole("link", { name: isMobile ? /PRJ-4 بوابة الموظفين/ : /^بوابة الموظفين مكتمل .*PRJ-4/ });
  await expect(done).toBeVisible();
  if (isMobile) await expect(page.getByText("مكتمل", { exact: true })).toBeVisible();

  await done.click();
  // It opens round its planet in the projects' galaxy, marked done; its full page has the closing file.
  const orbit = page.getByRole("region", { name: "بوابة الموظفين" });
  await expect(orbit.getByText("مكتمل", { exact: true })).toBeVisible();
  await orbit.getByRole("link", { name: "نظام المهام الكامل" }).click();
  await expect(page.getByRole("status").getByText("مشروع مكتمل")).toBeVisible();
  await expect(page.getByRole("heading", { name: "ملاحظات الإغلاق" })).toBeVisible();
  await expect(page.getByText("سُلّم المشروع قبل موعده بأسبوع", { exact: false })).toBeVisible();
});

test("the monitoring officer adds a PDF and a note to a completed project", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/4");
  const files = page.getByRole("region", { name: "ملفات الإغلاق" });
  await files.locator('input[type="file"]').setInputFiles({ name: "تقرير-الإغلاق.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(files.getByRole("link", { name: /تقرير-الإغلاق\.pdf/ }).first()).toBeVisible();

  await page.getByLabel("ملاحظة جديدة").fill("تمت مراجعة تقرير الإغلاق، ولا ملاحظات معلّقة.");
  await page.getByRole("button", { name: "أضف الملاحظة" }).click();
  await expect(page.getByText("أُضيفت الملاحظة.")).toBeVisible();
  await expect(page.getByText("تمت مراجعة تقرير الإغلاق، ولا ملاحظات معلّقة.")).toBeVisible();
});

test("the department manager reads the closing file but can't add to it", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/4");
  await expect(page.getByText("سُلّم المشروع قبل موعده بأسبوع", { exact: false })).toBeVisible();
  await expect(page.getByLabel("ملاحظة جديدة")).toHaveCount(0);
});
