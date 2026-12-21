import { expect, test, type Locator } from "@playwright/test";
import { signInAs } from "./helpers";

// 17 December 2026, Yasser: "every where that has a place for uploading a file or pic, make it that we can paste them,
// not just choose from our pc". A paste is sent the way the browser sends Ctrl+V: a "paste" event carrying the copied
// files (and any text) on the place that has the cursor.

type Copied = { files?: { name: string; type: string; text?: string }[]; picture?: boolean; text?: string };

/** Pastes what was "copied" on `where`. `picture`: a real small PNG named "image.png", like a screenshot. */
async function paste(where: Locator, copied: Copied) {
  await where.evaluate(async (el, c: Copied) => {
    const dt = new DataTransfer();
    for (const f of c.files ?? []) dt.items.add(new File([f.text ?? "x"], f.name, { type: f.type }));
    if (c.picture) {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      const g = canvas.getContext("2d")!;
      g.fillStyle = "#7c0e44";
      g.fillRect(0, 0, 64, 48);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
      dt.items.add(new File([blob], "image.png", { type: "image/png" }));
    }
    if (c.text) dt.setData("text/plain", c.text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, copied);
}

test("a screenshot pasted while writing a comment goes with the comment; pasted on the task, it joins the task's files; copied text stays text", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  const files = page.getByRole("region", { name: "المرفقات" });
  await expect(files.getByRole("button", { name: "أرفق ملفاً" })).toBeVisible();
  await expect(files.getByText(/أو اسحب الملفات إلى هنا أو الصقها \(Ctrl\+V\)/)).toBeVisible();

  const comment = page.getByRole("textbox", { name: /تعليق/ }).first();
  const form = page.locator("form").filter({ has: page.getByLabel("أضف تعليقاً") });
  await comment.click();
  // A paragraph copied from Word brings a picture of itself too: it is text, nothing is attached.
  await paste(comment, { text: "ملخص اجتماع اليوم", picture: true });
  await page.waitForTimeout(300);
  await expect(page.getByText(/pasted-/)).toHaveCount(0);

  // A screenshot while writing a comment (19 December 2026): it goes with the comment, named with the time.
  await paste(comment, { picture: true });
  await expect(form.getByText(/pasted-\d{8}-\d{6}\.png/)).toBeVisible();
  await expect(files.getByRole("link", { name: /pasted-/ })).toHaveCount(0);
  await form.getByRole("button", { name: "أرسل التعليق" }).click();
  await expect(page.getByRole("button", { name: /اعرض الصورة pasted-\d{8}-\d{6}\.png/ })).toBeVisible();

  // Pasted on the task's files: it joins them, named with the time.
  const dropArea = files.getByText(/أو اسحب الملفات إلى هنا/);
  await paste(dropArea, { picture: true });
  await expect(page.getByText(/أُرفق «pasted-\d{8}-\d{6}\.png»\./)).toBeVisible();
  await expect(files.getByRole("link", { name: /pasted-\d{8}-\d{6}\.png/ })).toBeVisible();

  // A file copied in the file explorer keeps its own name (its path comes as text next to it).
  await paste(dropArea, { files: [{ name: "العقد.pdf", type: "application/pdf" }], text: "C:\\Users\\me\\Desktop\\العقد.pdf" });
  await expect(files.getByRole("link", { name: /العقد\.pdf/ })).toBeVisible();
});

test("a file pasted in the new task card joins the card, not the page behind it", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const form = page.getByRole("dialog", { name: "مهمة جديدة" });
  await form.getByLabel("العنوان").fill("مهمة بصورة ملصقة");
  await paste(form.getByLabel("العنوان"), { picture: true });
  await paste(form.getByLabel("العنوان"), { files: [{ name: "المتطلبات.txt", type: "text/plain" }] });
  const chosen = form.getByRole("list", { name: "الملفات المرفقة" });
  await expect(chosen.getByText(/pasted-\d{8}-\d{6}\.png/)).toBeVisible();
  await expect(chosen.getByText("المتطلبات.txt")).toBeVisible();
  await form.getByRole("button", { name: "أضف المهمة" }).click();

  await page.getByRole("link", { name: /مهمة بصورة ملصقة/ }).click();
  const files = page.getByRole("region", { name: "المرفقات" });
  await expect(files.getByRole("link", { name: /pasted-\d{8}-\d{6}\.png/ })).toBeVisible();
  await expect(files.getByRole("link", { name: /المتطلبات\.txt/ })).toBeVisible();
});

test("a picture pasted in my profile opens the cropper, like a chosen one", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "ملفي الشخصي" }).click();
  const profile = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await expect(profile).toBeVisible();
  await paste(profile, { picture: true });
  const cropper = page.getByRole("dialog", { name: "صورتي الشخصية" });
  await expect(cropper.getByRole("application")).toBeVisible();
  await cropper.getByRole("button", { name: "احفظ الصورة" }).click();
  await expect(page.getByText("حُفظت صورتك.")).toBeVisible();
});
