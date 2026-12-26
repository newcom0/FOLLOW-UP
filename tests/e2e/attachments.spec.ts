import { expect, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

const textFile = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from("ملاحظات تجريبية") });

test("a member attaches a file to a task, it is in the list and the history, and they can remove it", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();

  const files = page.getByRole("region", { name: "المرفقات" });
  // The hidden file picker behind "أرفق ملفاً" (choosing a file in the system window can't be automated).
  await files.locator('input[type="file"]').setInputFiles(textFile("ملاحظات-الإعلانات.txt"));
  await expect(page.getByText("أُرفق «ملاحظات-الإعلانات.txt».")).toBeVisible();
  await expect(files.getByRole("link", { name: /ملاحظات-الإعلانات\.txt/ })).toBeVisible();

  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText("أرفق الملف «ملاحظات-الإعلانات.txt»")).toBeVisible();

  await files.getByRole("button", { name: "احذف ملاحظات-الإعلانات.txt" }).click();
  await page.getByRole("dialog", { name: "حذف الملف" }).getByRole("button", { name: "احذف" }).click();
  await expect(files.getByRole("link", { name: /ملاحظات-الإعلانات\.txt/ })).toHaveCount(0);
});

test("a file type that isn't allowed is refused with the reason", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  const files = page.getByRole("region", { name: "المرفقات" });
  await files.locator('input[type="file"]').setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(files.getByRole("alert")).toHaveText(/«logo\.svg»: هذا النوع غير مسموح\./);
});

test("the project's files open from the board; a member can't remove the PM's file", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: "الملفات" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ملفات المشروع" })).toBeVisible();
  await expect(page.getByRole("link", { name: /خطة-المشروع\.txt/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /احذف خطة-المشروع/ })).toHaveCount(0);
});

test("files go with a new task (chosen, or dropped anywhere on the card) and with the edit card (TSK-1060)", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const form = page.getByRole("dialog", { name: "مهمة جديدة" });
  await form.getByLabel("العنوان").fill("مهمة بملفات");
  // One file with the button…
  await form.getByLabel("أرفق ملفاً").setInputFiles(textFile("المتطلبات.txt"));
  // …and one dropped on the title field, far from the picker: the whole card takes it.
  const drop = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["صورة"], "التصميم.png", { type: "image/png" }));
    return dt;
  });
  await form.getByLabel("العنوان").dispatchEvent("dragenter", { dataTransfer: drop });
  await form.getByLabel("العنوان").dispatchEvent("dragover", { dataTransfer: drop });
  await form.getByLabel("العنوان").dispatchEvent("drop", { dataTransfer: drop });
  const chosen = form.getByRole("list", { name: "الملفات المرفقة" });
  await expect(chosen.getByText("المتطلبات.txt")).toBeVisible();
  await expect(chosen.getByText("التصميم.png")).toBeVisible();
  await form.getByRole("button", { name: "أضف المهمة" }).click();

  await page.getByRole("link", { name: /مهمة بملفات/ }).click();
  const files = page.getByRole("region", { name: "المرفقات" });
  await expect(files.getByRole("link", { name: /المتطلبات\.txt/ })).toBeVisible();
  await expect(files.getByRole("link", { name: /التصميم\.png/ })).toBeVisible();

  // The edit card adds more.
  await page.getByRole("button", { name: "تعديل" }).click();
  const edit = page.getByRole("dialog", { name: /تعديل TSK-/ });
  await edit.getByLabel("أرفق ملفاً").setInputFiles(textFile("ملاحظات-إضافية.txt"));
  await edit.getByRole("button", { name: "احفظ" }).click();
  await expect(files.getByRole("link", { name: /ملاحظات-إضافية\.txt/ })).toBeVisible();
});

test("closing the file chooser without choosing keeps the card open, with what was written", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const form = page.getByRole("dialog", { name: "مهمة جديدة" });
  await form.getByLabel("العنوان").fill("مهمة بملفات");
  // What the browser says when the system's window is cancelled (that window itself can't be automated).
  await form.getByLabel("أرفق ملفاً").evaluate((input) => input.dispatchEvent(new Event("cancel", { bubbles: true })));
  await expect(form.getByLabel("العنوان")).toHaveValue("مهمة بملفات");
  await form.getByLabel("العنوان").press("Escape");
  await expect(form).toHaveCount(0);
});

// A 1×1 PNG, for the comment picture test.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test("a comment can carry a picture: posted with no text, shown under the comment, opened in the viewer (19 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();

  // Nothing written and nothing attached: it asks for one of the two.
  const form = page.locator("form").filter({ has: page.getByLabel("أضف تعليقاً") });
  await form.getByRole("button", { name: "أرسل التعليق" }).click();
  await expect(form.getByText("اكتب التعليق أو أرفق صورة أولاً.")).toBeVisible();

  await form.locator('input[type="file"]').setInputFiles({ name: "لقطة-الشاشة.png", mimeType: "image/png", buffer: PNG });
  await expect(form.getByText("لقطة-الشاشة.png")).toBeVisible();
  await form.getByRole("button", { name: "أرسل التعليق" }).click();
  await expect(page.getByText("أُضيف التعليق.")).toBeVisible();

  // Under the comment: the picture, not the "📎" sent as its text; it opens in the viewer and can be copied.
  const picture = page.getByRole("button", { name: "اعرض الصورة لقطة-الشاشة.png" });
  await expect(picture).toBeVisible();
  await expect(page.getByText("📎", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "انسخ لقطة-الشاشة.png" })).toBeAttached();
  await picture.click();
  await expect(page.getByRole("dialog").getByRole("img")).toBeVisible();
  await page.keyboard.press("Escape");

  // A colleague on the project sees it too.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /أحمد كريم/ }).click();
  await toThePage(page);
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeAttached(); // (the planets: hidden while a page is open)
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("button", { name: "اعرض الصورة لقطة-الشاشة.png" })).toBeVisible();
});

// TSK-1229 (21 December 2026, Yasser: "put a preview for message files"): a text file opens in a reading window instead
// of only downloading, wherever files are listed; the text can be copied and the file downloaded from the window.
test("a text file opens in a reading window with its text, copy and download, from the project's files and a task's", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1/files");
  const note = "ملاحظات الاجتماع\n1. مراجعة شاشة الحجز.\n2. Ali: fix the reminder (TSK-109).";
  await page.locator('input[type="file"]').first().setInputFiles({ name: "message (1).txt", mimeType: "text/plain", buffer: Buffer.from(note) });
  // The whole row opens it (click anywhere), and the address stays a download for Ctrl or the middle button.
  const row = page.getByRole("link", { name: /message \(1\)\.txt/ });
  await expect(row).toHaveAttribute("download", "message (1).txt");
  await row.click();
  const reader = page.getByRole("dialog", { name: /message \(1\)\.txt/ });
  await expect(reader.locator("pre")).toHaveText(note);
  await expect(reader.getByText(/3 سطر/)).toBeVisible();
  await expect(reader.getByRole("link", { name: "نزّل" })).toHaveAttribute("download", "message (1).txt");
  await reader.getByRole("button", { name: "انسخ النص" }).click();
  await expect(reader.getByText("نُسخ النص.")).toBeVisible();
  // (The Windows clipboard ends its lines with \r\n.)
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(note);
  await page.keyboard.press("Escape");
  await expect(reader).toBeHidden();

  // A task's file too.
  await page.goto("/tasks/5");
  await page.getByRole("region", { name: "المرفقات" }).locator('input[type="file"]').setInputFiles(textFile("المطلوب.txt"));
  await page.getByRole("region", { name: "المرفقات" }).getByRole("link", { name: /المطلوب\.txt/ }).click();
  await expect(page.getByRole("dialog", { name: /المطلوب\.txt/ }).locator("pre")).toHaveText("ملاحظات تجريبية");
});
