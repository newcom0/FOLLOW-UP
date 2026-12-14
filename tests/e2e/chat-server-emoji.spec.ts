import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// A server's own emoji, like Discord's (docs/backend.md section 11d).
test.skip(({ isMobile }) => isMobile, "checked on a computer; the phone shares the same parts");

// A real 1×1 picture, so the browser can shrink it before the upload.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("the moderator uploads an emoji, renames it, and writes it with ':' in #general", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "الرموز التعبيرية", exact: true }).click();
  await expect(page.getByText("الخانات المتاحة: 47 من 50")).toBeVisible();

  // Named from its file: "party-time.png" → party_time.
  await page.getByLabel("اختر صور الرموز").setInputFiles({ name: "party-time.png", mimeType: "image/png", buffer: PNG });
  const name = page.getByRole("textbox", { name: "اسم الرمز :party_time:" });
  await expect(name).toHaveValue("party_time");
  await expect(page.getByText("الخانات المتاحة: 46 من 50")).toBeVisible();

  // A name already taken is refused in place; a free one is kept.
  await name.fill("lgtm");
  await name.press("Enter");
  await expect(page.getByText("في الخادم رمز بهذا الاسم.")).toBeVisible();
  await name.fill("حفلة");
  await name.press("Enter");
  await expect(page.getByRole("textbox", { name: "اسم الرمز :حفلة:" })).toBeVisible();
  await page.getByRole("button", { name: "أغلق الإعدادات" }).click();

  // ":حف" suggests it; Enter puts ":حفلة: " in the box; sent, it shows as a picture.
  const box = page.getByLabel("اكتب رسالة");
  await box.click();
  await box.pressSequentially("مبروك :حف");
  await expect(page.getByRole("listbox", { name: "رموز الخادم المطابقة لـ :حف" }).getByRole("option")).toHaveCount(1);
  await box.press("Enter");
  await expect(box).toHaveValue("مبروك :حفلة: ");
  await box.press("Enter");
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "مبروك" }).last();
  await expect(sent.getByRole("img", { name: ":حفلة:" })).toBeVisible();
});

test("Sara reacts with the server's coffee emoji from the emoji panel", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const msg = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "أهلاً بالجميع في خادم المنصة" });
  await msg.getByRole("button", { name: "تفاعل مع رسالة أحمد كريم" }).click();
  await msg.getByRole("button", { name: "رمز آخر" }).click();
  const all = page.getByRole("dialog", { name: "تفاعل برمز" });
  await all.getByRole("tab", { name: "استوديو منصة الحجز" }).click();
  await all.getByRole("button", { name: ":قهوة:" }).click();
  await expect(msg.getByRole("button", { name: /^:قهوة: (1|١): أنت$/ })).toHaveAttribute("aria-pressed", "true");
});

test("outside a server the emoji panel has no server tab", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/g-1");
  await page.getByRole("button", { name: "أضف رمزاً تعبيرياً" }).click();
  await expect(page.getByRole("dialog", { name: "الرموز التعبيرية" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "استوديو منصة الحجز" })).toHaveCount(0);
});
