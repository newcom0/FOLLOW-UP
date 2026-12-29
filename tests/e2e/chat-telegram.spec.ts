import { expect, test, type Page } from "@playwright/test";
import { messageMenu, signInAs } from "./helpers";

// The chat after Telegram's habits (27 December 2026, TSK-1463): a message's menu, changing it in the writing box,
// choosing several and passing them on, searching in one chat, drafts and chats on top.
const messages = (page: Page) => page.getByRole("list", { name: "الرسائل", exact: true });
const row = (page: Page, text: string) => messages(page).getByRole("listitem").filter({ hasText: text }).last();
const box = (page: Page) => page.getByLabel("اكتب رسالة");
const chats = (page: Page) => page.getByRole("navigation", { name: "قائمة المحادثات" });
const say = async (page: Page, text: string) => {
  await box(page).fill(text);
  await box(page).press("Enter");
  await expect(row(page, text)).toBeVisible();
};

test("a sent message is changed in the writing box: from its menu, or with the Up arrow", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/t-1");
  await say(page, "الاجتماع الساعة الثانية");
  await box(page).fill("كنت أكتب هذا");
  await (await messageMenu(row(page, "الاجتماع الساعة الثانية"))).getByRole("menuitem", { name: "عدّل الرسالة…" }).click();
  await expect(page.getByRole("note", { name: "تعديل الرسالة" })).toBeVisible();
  await expect(box(page)).toHaveValue("الاجتماع الساعة الثانية");
  await expect(box(page)).toBeFocused();
  await box(page).fill("الاجتماع الساعة الثالثة");
  await page.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(row(page, "الاجتماع الساعة الثالثة").getByText("عُدّلت")).toBeVisible();
  // What was being written is back in the box.
  await expect(box(page)).toHaveValue("كنت أكتب هذا");

  // Up in an empty box: the last one; Escape leaves it as it was.
  await box(page).fill("");
  await box(page).press("ArrowUp");
  await expect(box(page)).toHaveValue("الاجتماع الساعة الثالثة");
  await box(page).fill("لا شيء");
  await box(page).press("Escape");
  await expect(box(page)).toHaveValue("");
  await expect(row(page, "الاجتماع الساعة الثالثة")).toBeVisible();
});

test("several messages are chosen and passed on to another chat, which says who wrote them first", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await (await messageMenu(row(page, "نقطة الاتصال جاهزة على بيئة التجربة."))).getByRole("menuitem", { name: "حدّد" }).click();
  const bar = page.getByRole("toolbar", { name: /الرسائل المحدّدة/ });
  await expect(bar).toContainText("المحدّدة: 1");
  await row(page, "ممتاز.").getByRole("checkbox").click();
  await expect(bar).toContainText("المحدّدة: 2");
  await bar.getByRole("button", { name: "حوّل" }).click();
  const to = page.getByRole("dialog", { name: /تحويل رسالتين إلى/ });
  await to.getByPlaceholder("ابحث عن شخص أو محادثة").fill("أحمد");
  await to.getByRole("checkbox", { name: "أحمد كريم" }).click();
  await to.getByRole("button", { name: "حوّل", exact: true }).click();
  await expect(page.getByText("حُوّلت الرسائل إلى «أحمد كريم»")).toBeVisible();
  await expect(bar).toHaveCount(0);

  await page.goto("/chat/d-1");
  const copy = row(page, "نقطة الاتصال جاهزة على بيئة التجربة.");
  await expect(copy).toHaveAttribute("data-side", "mine");
  await expect(copy).toContainText(/محوّلة من.*علي حسين/);
});

test("searching in one chat goes from one message to the next, and Ctrl+F opens it from the box", async ({ page, isMobile }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/t-1");
  for (const text of ["زر الدفع جاهز", "أكتب التقرير", "جرّبت زر الدفع على الهاتف"]) await say(page, text);
  if (isMobile) await page.getByRole("button", { name: "ابحث في المحادثة" }).click();
  else await box(page).press("Control+f");
  const bar = page.getByRole("search").filter({ has: page.getByRole("searchbox", { name: "ابحث في هذه المحادثة" }) });
  await bar.getByRole("searchbox").fill("الدفع");
  await expect(bar.getByRole("status")).toHaveText("1 من 2");
  await expect(row(page, "جرّبت زر الدفع على الهاتف")).toHaveAttribute("data-flash");
  await bar.getByRole("searchbox").press("Enter");
  await expect(bar.getByRole("status")).toHaveText("2 من 2");
  await expect(row(page, "زر الدفع جاهز")).toHaveAttribute("data-flash");
  await bar.getByRole("searchbox").fill("لا يوجد شيء كهذا");
  await expect(bar.getByRole("status")).toHaveText("لا نتائج");
  await bar.getByRole("searchbox").press("Escape");
  await expect(bar).toHaveCount(0);
});

test("what isn't sent waits as a draft, and a chat can be put on top of the list", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/t-1");
  await box(page).fill("سأكمل هذا لاحقاً");
  await page.goto("/chat");
  const team = chats(page).getByRole("link", { name: /فريق التطوير/ });
  await expect(team).toContainText("مسودّة:");
  await expect(team).toContainText("سأكمل هذا لاحقاً");

  await expect(chats(page).getByRole("link").first()).not.toContainText("فريق التطوير");
  await team.dispatchEvent("contextmenu", { clientX: 200, clientY: 300 });
  await page.getByRole("menuitem", { name: "ثبّتها في الأعلى" }).click();
  await expect(chats(page).getByRole("link").first()).toContainText("فريق التطوير");
  await page.reload();
  await expect(chats(page).getByRole("link").first()).toContainText("فريق التطوير");

  // The draft is in the box again; sent, it is no longer one.
  await chats(page).getByRole("link", { name: /فريق التطوير/ }).click();
  await expect(box(page)).toHaveValue("سأكمل هذا لاحقاً");
  await box(page).press("Enter");
  await page.goto("/chat");
  await expect(chats(page).getByRole("link", { name: /فريق التطوير/ })).not.toContainText("مسودّة:");
});

test("a chat with new messages opens at the first of them, under a line that says so", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  await expect(page.getByRole("group", { name: "نوع المحادثة" }).getByRole("button", { name: "غير المقروءة" })).toBeVisible();
  await page.getByRole("group", { name: "نوع المحادثة" }).getByRole("button", { name: "غير المقروءة" }).click();
  await expect(chats(page).getByRole("link", { name: /فريق التطوير/ })).toHaveCount(0);
  await chats(page).getByRole("link", { name: /منصة الحجز الإلكتروني/ }).click();
  await expect(messages(page).getByText("رسائل غير مقروءة")).toBeVisible();
  await say(page, "وصلتني كلها، شكراً");
  await expect(messages(page).getByText("رسائل غير مقروءة")).toHaveCount(0);
});
