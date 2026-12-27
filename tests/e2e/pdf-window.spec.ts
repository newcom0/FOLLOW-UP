import { expect, test, type Page } from "@playwright/test";
import { downloadFrom, pdfWindow, signInAs } from "./helpers";

// "Make me a preview for pdf and I can click a button for download" (24 December 2026): a PDF opens in a window of the
// site, with a button that downloads it, wherever files are listed. The reports archive has its own tests, with the
// exported PDF (report-archive.spec.ts).

const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: PDF });

async function openTask(page: Page) {
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();
}

test("a PDF in the chat opens in the window, from the message and from the chat's files, and downloads with its name", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.locator('input[type="file"]').first().setInputFiles(pdf("عقد-المشروع.pdf"));
  await page.getByLabel("اكتب رسالة").fill("هذا العقد");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "هذا العقد" });
  await sent.getByRole("link", { name: "عقد-المشروع.pdf" }).click();
  const shown = await pdfWindow(page, "عقد-المشروع.pdf");
  const file = await downloadFrom(page, shown);
  expect(file.name).toBe("عقد-المشروع.pdf");
  expect(file.bytes.equals(PDF)).toBe(true);
  await shown.getByRole("button", { name: "إغلاق" }).click();
  await expect(shown).toHaveCount(0);

  // The chat's files are in a window themselves: Escape closes the PDF only, not both.
  await page.getByRole("button", { name: /^معلومات المحادثة وأعضاؤها/ }).click();
  const info = page.getByRole("dialog", { name: "معلومات المحادثة" });
  await info.getByRole("tab", { name: "الملفات" }).click();
  const row = info.getByRole("list", { name: "الملفات" }).getByRole("link", { name: /عقد-المشروع\.pdf/ });
  await row.click();
  const again = await pdfWindow(page, "عقد-المشروع.pdf");
  // (Chrome's viewer takes the keyboard for a moment when it is ready, and gives it back.)
  await expect(async () => {
    await again.getByRole("button", { name: "نزّل", exact: true }).focus({ timeout: 1000 });
    await page.keyboard.press("Escape");
    await expect(again).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(info).toBeVisible();
  await expect(row).toBeFocused();
});

test("a task's PDF and a comment's open in the window; other files download at once", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await openTask(page);
  const files = page.getByRole("region", { name: "المرفقات" });
  await files.locator('input[type="file"]').setInputFiles(pdf("المتطلبات.pdf"));
  await files.getByRole("link", { name: /المتطلبات\.pdf/ }).click();
  const shown = await pdfWindow(page, "المتطلبات.pdf");
  expect((await downloadFrom(page, shown)).name).toBe("المتطلبات.pdf");
  await shown.getByRole("button", { name: "إغلاق" }).click();

  const form = page.locator("form").filter({ has: page.getByLabel("أضف تعليقاً") });
  await form.locator('input[type="file"]').setInputFiles(pdf("ملاحظات-المراجعة.pdf"));
  await expect(form.getByText("ملاحظات-المراجعة.pdf")).toBeVisible();
  await form.getByRole("button", { name: "أرسل التعليق" }).click();
  await page.getByRole("link", { name: /ملاحظات-المراجعة\.pdf/ }).click();
  await (await pdfWindow(page, "ملاحظات-المراجعة.pdf")).getByRole("button", { name: "إغلاق" }).click();

  await files.locator('input[type="file"]').setInputFiles({ name: "صور.zip", mimeType: "application/zip", buffer: Buffer.from("PK") });
  const wait = page.waitForEvent("download");
  await files.getByRole("link", { name: /صور\.zip/ }).click();
  expect((await wait).suggestedFilename()).toBe("صور.zip");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a file that only calls itself a PDF is never shown, only downloaded; after a lost connection, try again opens it", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await openTask(page);
  const files = page.getByRole("region", { name: "المرفقات" });
  await files.locator('input[type="file"]').setInputFiles([{ ...pdf("مزيف.pdf"), buffer: Buffer.from("<script>document.title='run'</script>") }, pdf("سليم.pdf")]);
  await files.getByRole("link", { name: /مزيف\.pdf/ }).click();
  const fake = page.getByRole("dialog", { name: "مزيف.pdf" });
  await expect(fake.getByRole("alert")).toContainText("ليس ملف PDF سليماً");
  await expect(fake.locator("iframe")).toHaveCount(0);
  await expect(fake.getByRole("link", { name: "نزّل" })).toHaveAttribute("download", "مزيف.pdf");
  await fake.getByRole("button", { name: "إغلاق" }).click();

  // The first read fails, as with no connection or a link that ran out.
  await page.evaluate(() => {
    const real = window.fetch;
    let lost = false;
    window.fetch = (...a) => {
      if (lost || !String(a[0]).startsWith("data:application/pdf")) return real(...a);
      lost = true;
      return Promise.reject(new TypeError("offline"));
    };
  });
  await files.getByRole("link", { name: /سليم\.pdf/ }).click();
  const box = page.getByRole("dialog", { name: "سليم.pdf" });
  await expect(box.getByRole("alert")).toContainText("تعذّر فتح الملف");
  await expect(box.getByRole("button", { name: "نزّل", exact: true })).toBeDisabled();
  await box.getByRole("button", { name: "أعد المحاولة" }).click();
  await pdfWindow(page, "سليم.pdf");
  await expect(box.getByRole("button", { name: "نزّل", exact: true })).toBeEnabled();
});
