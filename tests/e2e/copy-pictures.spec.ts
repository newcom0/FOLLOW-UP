// Pictures can be copied everywhere (a standing rule since 19 December 2026): the copy button puts the picture itself
// on the clipboard, ready to paste with Ctrl+V.
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// A 1×1 red PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test("a picture attached to a task is copied from its row, as a picture", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "reading the clipboard in a test needs Chrome");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-109/ }).click();
  const files = page.getByRole("region", { name: "المرفقات" });
  await files.locator('input[type="file"]').setInputFiles({ name: "لقطة.png", mimeType: "image/png", buffer: PNG });
  await expect(files.getByRole("link", { name: /لقطة\.png/ })).toBeVisible();

  await files.getByRole("button", { name: "انسخ لقطة.png" }).click();
  await expect(files.getByRole("button", { name: "نُسخت الصورة" })).toBeVisible();
  const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => item.types));
  expect(types).toContain("image/png");
});
