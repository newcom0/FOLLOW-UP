// Pictures and videos in an announcement (TSK-1659): added in the form, and shown to everyone.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGOQz4/BihgGUgIA0Hor4RcUkwsAAAAASUVORK5CYII=", "base64");
const picture = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
// Made for this test: a second of a moving dot.
const video = { name: "المكان.webm", mimeType: "video/webm", buffer: readFileSync("tests/e2e/media/clip.webm") };

/** The CEO has the form of a new announcement open, with a title. */
async function newForm(page: Page) {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/announcements");
  await page.getByRole("button", { name: "إعلان جديد" }).click();
  const form = page.getByRole("dialog", { name: "إعلان جديد" });
  await form.getByLabel("العنوان").fill("رحلة الشركة");
  return { form, chooser: form.locator('input[type="file"]'), files: form.getByRole("region", { name: "الصور والفيديو" }) };
}
const shown = (page: Page) => page.getByRole("list", { name: "الصور والفيديو" }).getByRole("listitem");

test("the CEO posts pictures and a video; they open, are on the card, and can be changed", async ({ page }) => {
  test.setTimeout(60_000);
  const { form, chooser, files } = await newForm(page);
  // The button opens the file chooser, and what can't be shown is refused by name.
  const asked = page.waitForEvent("filechooser");
  await form.getByRole("button", { name: /أضف صوراً أو فيديو/ }).click();
  await (await asked).setFiles([picture("الأولى.png"), { name: "العقد.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1") }]);
  await expect(form.getByRole("alert")).toContainText("«العقد.pdf»: أضف صوراً");
  await chooser.setInputFiles([picture("الثانية.png"), video]);
  await expect(files.getByText("3/10")).toBeVisible();
  await expect(form.getByRole("alert")).toHaveCount(0);
  await form.getByRole("button", { name: "انشر لكل الشركة" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "رحلة الشركة" })).toBeVisible();
  await expect(shown(page)).toHaveCount(3);
  // The video is there, ready to play.
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  // A press on a picture shows it large, with the other one after it.
  await page.getByRole("button", { name: "اعرض الصورة الأولى.png" }).click();
  await expect(page.getByRole("dialog").getByText("الأولى.png")).toBeVisible();
  await page.keyboard.press("Escape");

  // Changed: the first goes, and nothing else.
  await page.getByRole("button", { name: "تعديل", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "تعديل الإعلان" });
  await expect(edit.getByRole("button", { name: "احفظ التعديل" })).toBeDisabled();
  await edit.getByRole("button", { name: "أزل الأولى.png" }).click();
  await edit.getByRole("button", { name: "احفظ التعديل" }).click();
  await expect(shown(page)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "اعرض الصورة الأولى.png" })).toHaveCount(0);

  await page.goto("/announcements");
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "رحلة الشركة" }).locator("img")).toBeVisible();
});

test("a picture is pasted, one that did not go up is sent again, and closing with files in the form asks first", async ({ page }) => {
  const { form, chooser, files } = await newForm(page);
  await page.evaluate(() => localStorage.setItem("p3.mock.no-files", "0"));
  await form.getByLabel("النص").evaluate((el, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], "image.png", { type: "image/png" }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, [...PNG]);
  const again = files.getByRole("button", { name: "لم يُرفع. حاول مجدداً" });
  await expect(again).toBeVisible();
  // It can't be posted without it by mistake.
  await form.getByRole("button", { name: "انشر لكل الشركة" }).click();
  await expect(form.getByRole("alert")).toContainText("لم تُرفع بعض الملفات");
  await page.evaluate(() => localStorage.removeItem("p3.mock.no-files"));
  await again.click();
  await expect(again).toHaveCount(0);
  await expect(files.getByRole("progressbar")).toHaveCount(0);
  await expect(form.getByRole("alert")).toHaveCount(0);

  await chooser.setInputFiles(picture("الثانية.png"));
  await expect(files.getByText("2/10")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form.getByText("لم يُحفظ ما كتبته. تتركه؟")).toBeVisible();
});
