import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// TSK-1178, 21 December 2026: "a place for the reports: I upload reports as PDF, each with the report's date; a short
// archive of the reports". The reports page has an archive tab: add a PDF with its title and date, open it, delete it.
// Deleted reports wait 30 days in "deleted reports", where they can be restored (21 December 2026). Excel and Word files
// too, and the list is exported as Excel, Word or PDF (23 December 2026).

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

  // PDF, Excel and Word; nothing else.
  const form = page.getByRole("form", { name: "أضف تقريراً إلى الأرشيف" });
  await form.locator('input[type="file"]').setInputFiles({ name: "ملاحظات.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(form.getByText("التقارير بصيغة PDF أو Excel أو Word فقط")).toBeVisible();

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

test("an Excel and a Word report are kept and downloaded as they were added", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  const form = page.getByRole("form", { name: "أضف تقريراً إلى الأرشيف" });
  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  for (const [file, kind] of [["أرقام_الشهر.xlsx", "Excel"], ["نص_الشهر.docx", "Word"]]) {
    const title = file.replace(/\..*/, "").replace("_", " ");
    await form.locator('input[type="file"]').setInputFiles({ name: file, mimeType: "", buffer: Buffer.from(`the ${kind} file`) });
    await expect(form.getByLabel("عنوان التقرير")).toHaveValue(title);
    await form.getByRole("button", { name: "أضف إلى الأرشيف" }).click();
    const row = archive.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await expect(row.getByText(new RegExp(`^${kind} · `))).toBeVisible();
    // A browser can't show it, so pressing the row downloads it, like its button: the same file, with its name.
    for (const link of [row.getByRole("link", { name: title, exact: true }), row.getByRole("link", { name: `نزّل ${title}` })]) {
      const wait = page.waitForEvent("download");
      await link.click();
      const got = await wait;
      expect(got.suggestedFilename()).toBe(file);
      expect(readFileSync(await got.path(), "utf8")).toBe(`the ${kind} file`);
    }
  }
});

test("the archive's list is exported as Excel, Word and PDF, with what the search shows", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  const open = archive.getByRole("button", { name: "تصدير" });
  const menu = archive.getByRole("menu", { name: "تصدير القائمة" });

  for (const [kind, ending] of [["Excel", "xlsx"], ["Word", "docx"]]) {
    await open.click();
    // All of the menu is on the screen, on a phone too.
    await expect(menu).toBeInViewport({ ratio: 1 });
    const wait = page.waitForEvent("download");
    await menu.getByRole("menuitem", { name: kind }).click();
    const got = await wait;
    expect(got.suggestedFilename()).toMatch(new RegExp(`^أرشيف-التقارير-\\d{4}-\\d{2}-\\d{2}\\.${ending}$`));
    const bytes = readFileSync(await got.path());
    expect(bytes.subarray(0, 2).toString()).toBe("PK"); // a zip, as Office files are
    expect(bytes.toString("utf8")).toContain("ملخص الأسبوع"); // stored as it is, so its words can be read here
    await expect(menu).toBeHidden();
  }

  // PDF: the print window gets the whole list on a sheet of its own, and only what the search shows.
  await archive.getByRole("searchbox", { name: "ابحث في الأرشيف" }).fill("ملخص");
  await page.evaluate(() => {
    window.print = () => {
      const sheet = document.querySelector(".print-sheet");
      (window as unknown as { printed: unknown }).printed = { title: document.title, rows: sheet?.querySelectorAll("tbody tr").length, text: sheet?.textContent, dir: sheet?.getAttribute("dir") };
    };
  });
  await open.click();
  await menu.getByRole("menuitem", { name: "PDF" }).click();
  const printed = await page.evaluate(() => (window as unknown as { printed: { title: string; rows: number; text: string; dir: string } }).printed);
  expect(printed).toMatchObject({ rows: 1, dir: "rtl" });
  expect(printed.title).toMatch(/^أرشيف-التقارير-/);
  expect(printed.text).toContain("تقرير واحد");
  // The page is as it was afterwards.
  await expect(page.locator(".print-sheet")).toHaveCount(0);
  await expect(page).not.toHaveTitle(/^أرشيف-التقارير-/);

  // Escape closes the menu; nothing found: nothing to export.
  await open.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();
  await archive.getByRole("searchbox", { name: "ابحث في الأرشيف" }).fill("لا يوجد");
  await expect(open).toBeDisabled();
});

// 23 December 2026: with the button low on the screen, half of the menu was under the screen's edge.
test("the export menu is whole on the screen wherever the button is", async ({ page, isMobile }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  const archive = page.getByRole("region", { name: /أرشيف التقارير/ });
  const open = archive.getByRole("button", { name: "تصدير" });
  const menu = archive.getByRole("menu", { name: "تصدير القائمة" });
  await expect(open).toBeEnabled();
  const { width } = page.viewportSize()!;
  const bar = isMobile ? 72 : 0; // the phone's bottom menu
  for (const under of [20, 120, 400]) {
    // A screen that ends this far under the button.
    const bottom = await open.evaluate((el) => (window.scrollTo(0, 0), el.getBoundingClientRect().bottom));
    await page.setViewportSize({ width, height: Math.round(bottom + bar + under) });
    await open.click();
    await expect(menu).toBeInViewport({ ratio: 1 });
    const box = (await menu.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height - bar);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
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
