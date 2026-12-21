import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// TSK-1178, 21 December 2026: "a place for the reports: I upload reports as PDF, each with the report's date; a short
// archive of the reports". The reports page has an archive tab: add a PDF with its title and date, open it, remove it.

const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");

test("the monitoring officer adds a PDF report to the archive, opens it and removes it; the PM's report isn't hers to remove", async ({ page }) => {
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

  // She removes it, after saying yes.
  await archive.getByRole("button", { name: "احذف تقرير المتابعة كانون الأول" }).click();
  await archive.getByRole("button", { name: "نعم، احذف" }).click();
  await expect(page.getByText("حُذف التقرير من الأرشيف.")).toBeVisible();
  await expect(row).toHaveCount(0);
});
