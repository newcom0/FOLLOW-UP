import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// TSK-1178, 21 December 2026: "a place for the reports: I upload reports as PDF, each with the report's date; a short
// archive of the reports". The reports page has an archive tab: add a PDF with its title and date, open it, delete it.
// Deleted reports wait 30 days in "deleted reports", where they can be restored (21 December 2026).

const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

test("the monitoring officer adds a PDF report to the archive, opens it and deletes it; the PM's report isn't hers to delete", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports");
  await page.getByRole("tab", { name: "أرشيف التقارير" }).click();
  await expect(page).toHaveURL(/tab=archive/);
  // No table here, so no CSV button.
  await expect(page.getByRole("button", { name: /نزّل الجدول/ })).toBeHidden();

  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  await expect(archive.getByRole("link", { name: "ملخص الأسبوع", exact: true })).toBeVisible();
  // The PM added this one: no remove button for her.
  await expect(archive.getByRole("button", { name: "احذف تقرير سير مشروع البوابة" })).toHaveCount(0);

  // Only PDF.
  const form = page.getByRole("form", { name: "أضف تقريراً إلى الأرشيف" });
  await form.locator('input[type="file"]').setInputFiles({ name: "ملاحظات.docx", mimeType: "application/msword", buffer: Buffer.from("x") });
  await expect(form.getByText("التقارير بصيغة PDF فقط")).toBeVisible();

  // A PDF: the title starts as the file's name; the date is today unless changed.
  await form.locator('input[type="file"]').setInputFiles({ name: "تقرير_المتابعة_كانون_الأول.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(form.getByLabel("عنوان التقرير")).toHaveValue("تقرير المتابعة كانون الأول");
  await form.getByLabel("تاريخ التقرير").fill("2026-12-01");
  await form.getByRole("button", { name: "أضف إلى الأرشيف" }).click();
  await expect(page.getByText("أُضيف التقرير إلى الأرشيف.")).toBeVisible();
  const row = archive.getByRole("link", { name: "تقرير المتابعة كانون الأول", exact: true });
  await expect(row).toBeVisible();
  await expect(archive.getByText("1 كانون الأول").first()).toBeVisible();

  // The search finds it; another year finds nothing.
  await archive.getByRole("searchbox", { name: "ابحث في الأرشيف" }).fill("كانون");
  await expect(archive.getByRole("link", { name: /^نزّل / })).toHaveCount(1);
  await archive.getByRole("searchbox", { name: "ابحث في الأرشيف" }).fill("");

  // Pressing the row opens the PDF in a new tab.
  const popup = page.waitForEvent("popup");
  await row.click();
  await expect.poll(async () => (await popup).url()).toMatch(/^blob:/);
  await (await popup).close();

  // She deletes it, after saying yes: it moves to the deleted reports.
  await archive.getByRole("button", { name: "احذف تقرير المتابعة كانون الأول" }).click();
  await expect(archive.getByText("تنقله إلى المحذوفات؟")).toBeVisible();
  await archive.getByRole("button", { name: "نعم، احذف" }).click();
  await expect(page.getByText("نُقل التقرير إلى المحذوفات، ويبقى فيها 30 يوماً.")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("a report the monitoring officer adds is in the CEO's archive too", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  const form = page.getByRole("form", { name: "أضف تقريراً إلى الأرشيف" });
  await form.locator('input[type="file"]').setInputFiles({ name: "تقرير_للمدير.pdf", mimeType: "application/pdf", buffer: PDF });
  await form.getByRole("button", { name: "أضف إلى الأرشيف" }).click();
  await expect(page.getByText("أُضيف التقرير إلى الأرشيف.")).toBeVisible();
  await signOut(page);

  await signInAs(page, /مريم العبيدي/);
  await page.goto("/reports?tab=archive");
  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  await expect(archive.getByRole("link", { name: "تقرير للمدير", exact: true })).toBeVisible();
  await expect(archive.getByText("رفعه هدى ناصر").first()).toBeVisible();
});

test("a deleted report waits in the deleted reports with the days left, and she restores it", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  await archive.getByRole("button", { name: "احذف ملخص الأسبوع" }).click();
  await archive.getByRole("button", { name: "نعم، احذف" }).click();
  await expect(archive.getByRole("link", { name: "ملخص الأسبوع", exact: true })).toHaveCount(0);

  await archive.getByRole("button", { name: /التقارير المحذوفة/ }).click();
  await expect(page).toHaveURL(/archive-view=deleted/);
  const bin = page.getByRole("region", { name: /التقارير المحذوفة/ });
  // The one just deleted has 30 days; the one she deleted 26 days ago has a few left; the one past 30 days is gone.
  const fresh = bin.getByRole("listitem").filter({ hasText: "ملخص الأسبوع" });
  await expect(fresh.getByText("يُحذف نهائياً بعد 30 يوماً")).toBeVisible();
  await expect(fresh.getByText(/حذفه هدى ناصر في/)).toBeVisible();
  await expect(bin.getByRole("listitem").filter({ hasText: "مسودة تقرير تشرين الثاني" }).getByText(/يُحذف نهائياً بعد (4|5) أيام/)).toBeVisible();
  await expect(bin.getByText("تقرير مكرر")).toHaveCount(0);

  // The whole row still opens the PDF.
  const popup = page.waitForEvent("popup");
  await bin.getByRole("link", { name: "ملخص الأسبوع", exact: true }).click();
  await expect.poll(async () => (await popup).url()).toMatch(/^blob:/);
  await (await popup).close();

  // Restore: back in the archive.
  await fresh.getByRole("button", { name: "أعد ملخص الأسبوع إلى الأرشيف" }).click();
  await expect(page.getByText("أُعيد التقرير إلى الأرشيف.")).toBeVisible();
  await expect(fresh).toHaveCount(0);
  await bin.getByRole("button", { name: "الأرشيف", exact: true }).click();
  await expect(page.getByRole("region", { name: /أرشيف التقارير/ }).getByRole("link", { name: "ملخص الأسبوع", exact: true })).toBeVisible();
});
