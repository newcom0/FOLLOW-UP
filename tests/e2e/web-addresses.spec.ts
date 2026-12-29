import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { messageMenu, signInAs } from "./helpers";

// A web address people write opens in a new tab, everywhere on the site (Yasser, 28 December 2026: "I want them all to be
// clickable"). Requests are tested in monitoring.spec.ts, chat messages in chat.spec.ts.

/** Nothing is really fetched from outside: the addresses answer from here. */
const answerHere = (context: BrowserContext) => context.route("https://example.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>outside</title>" }));

/** A real press on the address: it opens in a new tab, and the page stays where it was. */
async function opens(page: Page, inside: Locator, address: string) {
  const before = page.url();
  const link = inside.getByRole("link", { name: address, exact: true });
  await expect(link).toHaveAttribute("rel", /noopener/);
  const opened = page.context().waitForEvent("page");
  await link.click();
  const tab = await opened;
  await expect(tab).toHaveURL(address);
  await tab.close();
  expect(page.url()).toBe(before);
}

test("on a task: the description, a comment, and why it is blocked (the box, its window and the board card)", async ({ page, context }) => {
  test.setTimeout(90_000);
  await answerHere(context);
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-118/ }).first().click();
  await page.getByRole("button", { name: "تعديل", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("الوصف والمطلوب").fill("التصميم هنا:\nhttps://example.com/design?screen=2.\nابدأ به.");
  await form.getByRole("button", { name: "احفظ" }).click();
  await expect(form).toHaveCount(0);
  await opens(page, page.getByRole("region", { name: "الوصف والمطلوب" }), "https://example.com/design?screen=2");

  // A code inside an address belongs to the address; a code beside it still opens the task.
  await page.getByLabel("أضف تعليقاً").fill("راجع https://example.com/plan/TSK-104 مع TSK-097");
  await page.getByRole("button", { name: "أرسل التعليق" }).click();
  const comment = page.getByRole("tabpanel").getByRole("listitem").filter({ hasText: "راجع" });
  await opens(page, comment, "https://example.com/plan/TSK-104");
  await expect(comment.getByRole("button", { name: /TSK-097/ })).toBeVisible();
  await expect(comment.getByRole("button", { name: /TSK-104/ })).toHaveCount(0);

  await page.getByLabel("الحالة").selectOption({ label: "متوقفة" });
  const why = page.getByRole("dialog", { name: /إيقاف TSK-118/ });
  await why.getByLabel("لماذا توقفت المهمة؟").fill("بانتظار الرد على https://example.com/ticket/7");
  await why.getByRole("button", { name: "أوقف المهمة" }).click();
  await expect(why).toHaveCount(0);
  // In the box on the page: the address opens, and does not open the reason's window under it.
  const box = page.getByText("سبب التوقف:").locator("..");
  await opens(page, box, "https://example.com/ticket/7");
  const whole = page.getByRole("dialog", { name: "سبب التوقف · TSK-118" });
  await expect(whole).toHaveCount(0);
  await page.getByRole("button", { name: "سبب التوقف، اقرأه كاملاً" }).click();
  await opens(page, whole, "https://example.com/ticket/7");
  // On a board card the box is inside the card's own link, so it opens the window, and the address there.
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /TSK-118/ }).first().getByRole("button", { name: "سبب التوقف، اقرأه كاملاً" }).click();
  await opens(page, whole, "https://example.com/ticket/7");
});

test("in a bug, and in a completed project's notes", async ({ page, context }) => {
  test.setTimeout(60_000);
  await answerHere(context);
  // The CEO: she may report a bug and write a completed project's notes.
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/projects/1/bugs");
  await page.getByRole("button", { name: "سجّل مشكلة" }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل مشكلة برمجية" });
  await dialog.getByLabel("العنوان").fill("الصفحة لا تفتح");
  await dialog.getByLabel("ماذا حدث، وكيف نكرره؟").fill("تسجيل للمشكلة: https://example.com/video/12 ثم اضغط «احفظ».");
  await dialog.getByRole("button", { name: "سجّل المشكلة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "الصفحة لا تفتح" })).toBeVisible();
  await opens(page, page.getByRole("region", { name: "ماذا حدث" }), "https://example.com/video/12");

  await page.goto("/projects/4");
  await page.getByLabel("ملاحظة جديدة").fill("الملف النهائي: https://example.com/final");
  await page.getByRole("button", { name: "أضف الملاحظة" }).click();
  await opens(page, page.getByRole("listitem").filter({ hasText: "الملف النهائي" }), "https://example.com/final");
});

test("in the announcements list the address opens, and the rest of the card opens the announcement; the CEO's banner too", async ({ page, context }) => {
  test.setTimeout(60_000);
  await answerHere(context);
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/announcements");
  await page.getByRole("button", { name: "إعلان جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "إعلان جديد" });
  await dialog.getByLabel("العنوان").fill("دليل الموظف");
  await dialog.getByLabel("النص").fill("اقرأه: https://example.com/guide");
  await dialog.getByRole("button", { name: "انشر لكل الشركة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "دليل الموظف" })).toBeVisible();
  await page.goto("/announcements");
  const card = page.getByRole("listitem").filter({ hasText: "دليل الموظف" });
  await opens(page, card, "https://example.com/guide");
  // Near its bottom edge, away from the title: still the card.
  const size = (await card.boundingBox())!;
  await card.click({ position: { x: size.width / 2, y: size.height - 6 } });
  await expect(page.getByRole("heading", { level: 1, name: "دليل الموظف" })).toBeVisible();

  await page.goto("/advanced?s=announce");
  await page.getByRole("switch", { name: "الإعلان" }).click();
  await page.getByLabel("نص الإعلان", { exact: true }).fill("سجّلوا هنا: https://example.com/form");
  // The live preview is the banner itself.
  await opens(page, page.getByRole("main"), "https://example.com/form");
});

test("in the pinned messages the address opens, and the rest of the card shows the message in the chat", async ({ page, context }) => {
  test.setTimeout(60_000);
  await answerHere(context);
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/g-1");
  const messages = page.getByRole("list", { name: "الرسائل", exact: true });
  await page.getByRole("textbox", { name: /اكتب رسالة/ }).fill("خطة الأسبوع: https://example.com/week 👍");
  await page.getByRole("button", { name: "أرسل" }).click();
  const row = messages.getByRole("listitem").filter({ hasText: "خطة الأسبوع" });
  await messageMenu(row);
  await page.getByRole("menuitem", { name: /ثبّت الرسالة/ }).click();
  const ask = page.getByRole("dialog", { name: "تثبيت الرسالة" });
  await opens(page, ask, "https://example.com/week");
  await ask.getByRole("button", { name: "ثبّتها" }).click();
  await page.getByRole("button", { name: "كل الرسائل المثبّتة", exact: true }).click();
  const pins = page.getByRole("dialog", { name: "الرسائل المثبّتة" });
  await opens(page, pins, "https://example.com/week");
  await expect(pins).toBeVisible();
  // Its bottom edge, away from the address in its middle, from its round corner and from the unpin button.
  const pinned = pins.getByRole("button", { name: /اعرض رسالة مصطفى جواد في المحادثة/ });
  const at = (await pinned.boundingBox())!;
  await pinned.click({ position: { x: at.width / 2, y: at.height - 5 } });
  await expect(pins).toBeHidden();
});
