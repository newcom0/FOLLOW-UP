import { expect, test, type Page } from "@playwright/test";
import { menuLink, messageMenu, reactTo, signInAs, toThePage } from "./helpers";

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

const chatList = (page: Page) => page.getByRole("navigation", { name: "قائمة المحادثات" });

test("Ahmed answers a message and mentions Sara; Sara is notified and the link opens the chat", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await (await menuLink(page, "المحادثات")).click();
  await chatList(page).getByRole("link", { name: /منصة الحجز الإلكتروني/ }).click();
  await expect(page).toHaveURL(/\/chat\/p-1$/);

  const messages = page.getByRole("list", { name: "الرسائل" });
  await (await messageMenu(messages.getByRole("listitem").filter({ hasText: "نقطة الاتصال جاهزة على بيئة التجربة" }))).getByRole("menuitem", { name: "ردّ", exact: true }).click();
  await expect(page.getByText(/ردّ على علي حسين/)).toBeVisible();

  const box = page.getByLabel("اكتب رسالة");
  await box.fill("شكراً. ");
  await box.pressSequentially("@سا");
  await page.getByRole("listbox", { name: "اختر من تذكره" }).getByRole("button", { name: /سارة علي/ }).click();
  await box.pressSequentially("جرّبيها اليوم من فضلك");
  await box.press("Enter");

  const sent = messages.getByRole("listitem").filter({ hasText: "جرّبيها اليوم من فضلك" });
  await expect(sent).toBeVisible();
  await expect(sent.getByRole("button", { name: /علي حسين: نقطة الاتصال جاهزة/ })).toBeVisible();
  await expect(box).toHaveValue("");
  await signOut(page);

  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  // The newest mention (Sara's demo data has an older one from Ahmed too).
  await page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: /أحمد كريم ذكرك في محادثة.*جرّبيها اليوم/ }).click();
  await expect(page).toHaveURL(/\/chat\/p-1$/);
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("جرّبيها اليوم من فضلك")).toBeVisible();
});

test("new messages are counted until the chat is opened", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  const row = chatList(page).getByRole("link", { name: /أحمد كريم/ });
  await expect(row.getByText("رسائل جديدة")).toBeAttached();
  await row.click();
  await expect(row.getByText("رسائل جديدة")).toHaveCount(0);
});

test("Sara starts a private chat with Zainab and sends a file", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  await page.getByRole("button", { name: "محادثة خاصة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "محادثة خاصة جديدة" });
  await dialog.getByLabel("ابحث عن زميل").fill("زينب");
  await dialog.getByRole("button", { name: /زينب فاضل/ }).click();
  await expect(page).toHaveURL(/\/chat\/d-\d+$/);

  // The hidden file picker behind the paperclip (choosing a file in the system window can't be automated).
  await page.locator('input[type="file"]').first().setInputFiles({ name: "خطة-الاختبار.txt", mimeType: "text/plain", buffer: Buffer.from("خطة") });
  await page.getByLabel("اكتب رسالة").fill("هذه خطة الاختبار");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "هذه خطة الاختبار" });
  await expect(sent.getByRole("link", { name: /خطة-الاختبار\.txt/ })).toBeVisible();
  // The new chat is in the list (on a phone the list shows when no chat is open).
  await page.goto("/chat");
  await expect(chatList(page).getByRole("link", { name: /زينب فاضل/ })).toBeVisible();
});

test("Huda (monitoring) makes a group with two people, writes in it, and it shows in the list", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/chat");
  // She follows every project chat too.
  await expect(chatList(page).getByRole("link", { name: /حملة التسويق الشتوية/ })).toBeVisible();
  await page.getByRole("button", { name: "مجموعة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مجموعة جديدة" });
  // Too few people: the form says so and nothing is made.
  await dialog.getByLabel("اسم المجموعة").fill("مراجعة الجودة");
  await dialog.getByRole("button", { name: "أنشئ المجموعة" }).click();
  await expect(dialog.getByText("اختر شخصين آخرين على الأقل.")).toBeVisible();
  await dialog.getByLabel("ابحث عن زميل").fill("زينب");
  await dialog.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  await dialog.getByLabel("ابحث عن زميل").fill("سارة");
  await dialog.getByRole("checkbox", { name: /سارة علي/ }).check();
  await dialog.getByRole("button", { name: "أنشئ المجموعة" }).click();
  await expect(page).toHaveURL(/\/chat\/g-\d+$/);
  await expect(page.getByText(/مجموعة · (٣|3) أعضاء/)).toBeVisible();

  await page.getByLabel("اكتب رسالة").fill("أهلاً بكما، هنا نتابع ملاحظات الجودة.");
  await page.getByRole("button", { name: "أرسل" }).click();
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("أهلاً بكما، هنا نتابع ملاحظات الجودة.")).toBeVisible();
  // She made it, so she may manage it; and she may leave it.
  await expect(page.getByRole("button", { name: "إدارة المجموعة" })).toBeVisible();
  await expect(page.getByRole("button", { name: "مغادرة المجموعة" })).toBeVisible();
  // The group is in the list with its last message (on a phone the list shows when no chat is open).
  await page.goto("/chat");
  const row = chatList(page).getByRole("link", { name: /مراجعة الجودة/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("أهلاً بكما");
});

test("an employee doesn't see the New group button", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  await expect(page.getByRole("button", { name: "محادثة خاصة جديدة" })).toBeVisible();
  await expect(page.getByRole("button", { name: "مجموعة جديدة" })).toHaveCount(0);
});

test("a chat you aren't in isn't shown", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-3");
  await expect(page.getByText("لم يُعثر على المحادثة")).toBeVisible();
  await expect(chatList(page).getByRole("link", { name: /حملة التسويق الشتوية/ })).toHaveCount(0);
});

test("on a phone: the list, then the chat with a way back", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  await chatList(page).getByRole("link", { name: /فريق التطوير/ }).click();
  await expect(chatList(page)).toBeHidden();
  await expect(page.getByLabel("اكتب رسالة")).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(375);
  await page.getByRole("link", { name: "رجوع إلى المحادثات" }).click();
  await expect(chatList(page)).toBeVisible();
});

test("a picture sent in a chat shows as a preview and opens in the viewer, with a download button", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  // A real 1×1 PNG (the server checks the file's first bytes).
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "لقطة-الشاشة.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("اكتب رسالة").fill("هذه لقطة الشاشة");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "هذه لقطة الشاشة" });

  // The picture itself is in the message, and pressing it opens the viewer instead of downloading.
  await sent.getByRole("button", { name: "اعرض الصورة لقطة-الشاشة.png" }).click();
  const viewer = page.getByRole("dialog", { name: "صورة: لقطة-الشاشة.png" });
  await expect(viewer.getByRole("img", { name: "لقطة-الشاشة.png" })).toBeVisible();
  await expect(viewer.getByRole("link", { name: "نزّل الصورة" })).toHaveAttribute("download", "لقطة-الشاشة.png");
  await viewer.getByRole("button", { name: "كبّر" }).click();
  await expect(viewer.getByRole("button", { name: "بحجم الشاشة" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
});

test("two tabs, two people: Ahmed's message appears in Sara's open chat without a refresh", async ({ context }) => {
  test.setTimeout(60_000);
  const ahmed = await context.newPage();
  await signInAs(ahmed, /أحمد كريم/);
  // The demo keeps a session per tab. A new tab opens as Ahmed (the last to sign in); signing out there and in as Sara
  // leaves the first tab as Ahmed.
  const sara = await context.newPage();
  await sara.goto("/chat");
  await sara.getByRole("button", { name: /حسابي: أحمد كريم/ }).click();
  await sara.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await sara.getByRole("button", { name: /سارة علي/ }).click();
  await toThePage(sara);
  await expect(sara.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeAttached();
  await ahmed.goto("/chat/p-1");
  await expect(ahmed.getByRole("button", { name: /حسابي: أحمد كريم/ })).toBeVisible();
  await sara.goto("/chat/p-1");
  await expect(sara.getByRole("button", { name: /حسابي: سارة علي/ })).toBeVisible();
  const saraMessages = sara.getByRole("list", { name: "الرسائل" });
  await expect(saraMessages).toBeVisible();

  await ahmed.getByLabel("اكتب رسالة").fill("سارة، الاجتماع بعد ربع ساعة");
  await ahmed.getByRole("button", { name: "أرسل" }).click();
  // No reload in Sara's tab.
  await expect(saraMessages.getByText("سارة، الاجتماع بعد ربع ساعة")).toBeVisible();
  // And her reply reaches Ahmed the same way.
  await sara.getByLabel("اكتب رسالة").fill("تمام، أنا جاهزة");
  await sara.getByRole("button", { name: "أرسل" }).click();
  await expect(ahmed.getByRole("list", { name: "الرسائل" }).getByText("تمام، أنا جاهزة")).toBeVisible();
});

/**
 * Adds `n` messages from Ahmed to a chat, straight into this browser's demo data, then reloads. A page that is still
 * loading may save its own copy over them (it marks the chat as read), so they are looked for afterwards, and added again.
 */
async function addMessages(page: import("@playwright/test").Page, chat: string, n: number) {
  await expect(async () => {
    const there = await page.evaluate(
      ([chat, n]) => {
        const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
        const db = saved.db;
        if (db.messages.some((m: { chat: string; body: string }) => m.chat === chat && m.body === `رسالة قديمة ${n}`)) return true;
        for (let i = 1; i <= n; i++) db.messages.push({ id: ++db.seq.message, chat, author_id: 2, body: `رسالة قديمة ${i}`, mentions: [], created_at: new Date(Date.now() - (n - i) * 60000).toISOString() });
        localStorage.setItem("p3.mock.db", JSON.stringify(saved));
        return false;
      },
      [chat, n] as const,
    );
    if (there) return;
    await page.reload();
    await expect(page.getByRole("list", { name: "الرسائل" }).getByText(`رسالة قديمة ${n}`, { exact: true })).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30_000 });
}

test("a long chat opens with the newest messages; scrolling up loads the older ones; sending never moves the page", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await addMessages(page, "p-1", 45);
  const list = page.getByRole("list", { name: "الرسائل" });
  await expect(list.getByText("رسالة قديمة 45", { exact: true })).toBeVisible();
  // Only the newest 30 at first (the messages' own rows: the days between them have rows too).
  const messageRows = list.locator(':scope > li[id^="msg-"]');
  await expect(messageRows).toHaveCount(30);
  await expect(list.getByText("رسالة قديمة 10", { exact: true })).toHaveCount(0);

  // To the top of the list: the older ones come in.
  await list.evaluate((ol) => (ol.parentElement!.scrollTop = 0));
  await expect(list.getByText("رسالة قديمة 10", { exact: true })).toBeAttached();
  await expect.poll(() => messageRows.count()).toBeGreaterThan(30);

  // Sending: the list goes to the new message, the page itself stays where it is. (Typing first: the test tool scrolls
  // a box into view before it types in it, so the page is measured just before pressing send.)
  await page.getByLabel("اكتب رسالة").fill("رسالة جديدة في الأسفل");
  const pageTop = await page.evaluate(() => window.scrollY);
  await page.getByLabel("اكتب رسالة").press("Enter");
  await expect(list.getByText("رسالة جديدة في الأسفل")).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
});

test("the chat's name and faces open its details: the way to the project and every member", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.getByRole("button", { name: /معلومات المحادثة وأعضاؤها/ }).click();
  const info = page.getByRole("dialog", { name: "معلومات المحادثة" });
  await expect(info.getByRole("link", { name: /افتح المشروع/ })).toHaveAttribute("href", /\/projects\/1$/);
  await expect(info.getByText("سارة علي")).toBeVisible();
  await expect(info.getByText("(أنت)")).toBeVisible();
  await expect(info.getByText("أحمد كريم")).toBeVisible();
});

// 25 November 2026 (the client: "when I send, show it already sent, without waiting"). The demo server is made slow
// (3 s) so the test can see the page before the answer comes: the message is in the chat and the box is empty at once.
test("a sent message shows at once, before the server answers, and stays when the answer comes", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  const box = page.getByLabel("اكتب رسالة");
  await expect(page.getByRole("list", { name: "الرسائل" })).toBeVisible({ timeout: 15_000 });
  // Slow from here on (the demo reads the delay on every call), so opening the chat itself isn't slowed many times over.
  await page.evaluate(() => localStorage.setItem("p3.mock.latency", "3000"));
  await expect(box).toBeEnabled();
  await box.fill("وصلت فوراً");
  await box.press("Enter");

  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "وصلت فوراً" });
  // Well before the server's 3 s: shown, box empty and ready for the next one.
  await expect(sent).toBeVisible({ timeout: 1000 });
  await expect(box).toHaveValue("");
  await expect(box).toBeEnabled();
  // After the answer and the next refresh: still there, once.
  await page.waitForTimeout(4500);
  await expect(sent).toHaveCount(1);
  await expect((await messageMenu(sent)).getByRole("menuitem", { name: "ردّ", exact: true })).toBeVisible();
});

test("a message that couldn't be sent goes away, and its text comes back in the box with the reason", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  const box = page.getByLabel("اكتب رسالة");
  await expect(box).toBeEnabled();
  await page.evaluate(() => localStorage.setItem("p3.mock.offline", "1"));
  await box.fill("لن تصل");
  await box.press("Enter");

  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(page.getByText("لا يوجد اتصال بالخادم. تحقّق من اتصالك بالإنترنت.")).toBeVisible();
  await expect(messages.getByText("لن تصل")).toHaveCount(0);
  await expect(box).toHaveValue("لن تصل");

  // Back online: the same text goes, once.
  await page.evaluate(() => localStorage.removeItem("p3.mock.offline"));
  await box.press("Enter");
  await expect(messages.getByRole("listitem").filter({ hasText: "لن تصل" })).toHaveCount(1);
  await expect(box).toHaveValue("");
});

// A real 1×1 PNG and a real 1×1 GIF (the server checks the file's first bytes).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const GIF = Buffer.from("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");

test("a file that didn't get through stays in the box: sending again puts it on the same message (TSK-1623)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  const box = page.getByLabel("اكتب رسالة");
  const files = page.locator('input[type="file"]').first();
  const messages = page.getByRole("list", { name: "الرسائل" });
  const send = page.getByRole("button", { name: "أرسل", exact: true });
  await expect(box).toBeEnabled();
  const all = messages.locator('li[id^="msg-"]');
  await expect(all.first()).toBeVisible();
  const before = await all.count();

  // Two files: the first one arrives, the second one doesn't.
  await page.evaluate(() => localStorage.setItem("p3.mock.no-files", "1"));
  await files.setInputFiles([
    { name: "الأول.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1") },
    { name: "الثاني.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-2") },
  ]);
  await send.click();
  await expect(page.getByText(/ما لم يصل باقٍ هنا/)).toBeVisible();
  await expect(page.getByRole("button", { name: "أزل الثاني.pdf" })).toBeVisible();
  await expect(page.getByRole("button", { name: "أزل الأول.pdf" })).toHaveCount(0);

  // The line is back: the rest goes to the same message, and nobody ever sees a second one.
  await page.evaluate(() => localStorage.removeItem("p3.mock.no-files"));
  await send.click();
  await expect(messages.getByText("الثاني.pdf")).toBeVisible();
  await expect(messages.getByText("الأول.pdf")).toBeVisible();
  await expect(page.getByText(/ما لم يصل باقٍ هنا/)).toHaveCount(0);
  await expect(all).toHaveCount(before + 1);
});

test("a message whose file never came says so, and goes when its file is taken out of the box (TSK-1624)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(page.getByLabel("اكتب رسالة")).toBeEnabled();
  await page.evaluate(() => localStorage.setItem("p3.mock.no-files", "0"));
  await page.locator('input[type="file"]').first().setInputFiles({ name: "التقرير.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1") });
  await page.getByRole("button", { name: "أرسل", exact: true }).click();
  await expect(messages.getByText("لم يصل الملف")).toBeVisible();

  await page.getByRole("button", { name: "أزل التقرير.pdf" }).click();
  await expect(messages.getByText("لم يصل الملف")).toHaveCount(0);
  await expect(page.getByText(/ما لم يصل باقٍ هنا/)).toHaveCount(0);
});

test("a web address in a message is a link that opens in a new tab", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.getByLabel("اكتب رسالة").fill("التصميم هنا https://example.com/design?v=2. وانظر www.example.org أيضاً");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "التصميم هنا" });
  const link = sent.getByRole("link", { name: "https://example.com/design?v=2" });
  await expect(link).toHaveAttribute("href", "https://example.com/design?v=2");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(sent.getByRole("link", { name: "www.example.org" })).toHaveAttribute("href", "https://www.example.org");
  // Pressing it opens the page in a new tab (the request is stopped: the test stays offline).
  await page.context().route("https://example.com/**", (r) => r.fulfill({ body: "<title>design</title>", contentType: "text/html" }));
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await expect(tab).toHaveURL("https://example.com/design?v=2");
  await expect(page).toHaveURL(/\/chat\/p-1$/);
});

test("emoji: the picker puts them where the cursor is, remembers the last ones, and an emoji-only message is large", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  const box = page.getByLabel("اكتب رسالة");
  await box.fill("تم");
  await page.getByRole("button", { name: "أضف رمزاً تعبيرياً" }).click();
  const picker = page.getByRole("dialog", { name: "الرموز التعبيرية" });
  await picker.getByRole("tab", { name: "أيادٍ وأشخاص" }).click();
  await picker.getByRole("button", { name: "👍", exact: true }).click();
  await expect(box).toHaveValue("تم👍");
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await box.press("Enter");
  // The emoji is drawn as a flat picture (the same on every device), its text kept as the picture's name.
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "تم" }).last();
  await expect(sent.getByRole("img", { name: "👍" })).toHaveAttribute("src", /^\/emoji-apple\/1f44d\.webp\?v=\d+$/);
  await expect(sent.getByRole("img", { name: "👍" })).toHaveJSProperty("complete", true);

  // Next time the emoji used last come first; a message of emoji only is shown large.
  await page.getByRole("button", { name: "أضف رمزاً تعبيرياً" }).click();
  await expect(picker.getByRole("tab", { name: "المستخدمة مؤخراً" })).toHaveAttribute("aria-selected", "true");
  await picker.getByRole("button", { name: "👍", exact: true }).click();
  await page.getByRole("button", { name: "أرسل" }).click();
  const big = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").last().getByRole("img", { name: "👍" });
  await expect(big.locator("xpath=..")).toHaveClass(/text-4xl/);
});

test("Ctrl+C on a picture in the chat, then Ctrl+V: it is attached to the next message, even with the cursor outside the box", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "الأصل.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("اكتب رسالة").fill("الصورة الأصلية");
  await page.getByRole("button", { name: "أرسل" }).click();
  const messages = page.getByRole("list", { name: "الرسائل" });
  await messages.getByRole("listitem").filter({ hasText: "الصورة الأصلية" }).getByRole("button", { name: "اعرض الصورة الأصل.png" }).click();

  // The viewer's copy button (Ctrl+C there does the same).
  const viewer = page.getByRole("dialog", { name: "صورة: الأصل.png" });
  await viewer.getByRole("button", { name: "انسخ الصورة" }).click();
  await expect(viewer.getByRole("button", { name: "نُسخت الصورة" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Ctrl+V with nothing focused: the picture waits in the box, with a preview, named by the time.
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("ControlOrMeta+V");
  const chip = page.getByRole("button", { name: /^أزل pasted-\d{8}-\d{6}\.png$/ });
  await expect(chip).toBeVisible();
  await page.getByLabel("اكتب رسالة").fill("ملصقة");
  await page.getByRole("button", { name: "أرسل" }).click();
  await expect(messages.getByRole("listitem").filter({ hasText: "ملصقة" }).getByRole("button", { name: /اعرض الصورة pasted-/ })).toBeVisible();

  // Text copied and pasted stays text (nothing is attached).
  await page.evaluate(() => navigator.clipboard.writeText("نص منسوخ"));
  await page.getByLabel("اكتب رسالة").focus();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(page.getByLabel("اكتب رسالة")).toHaveValue("نص منسوخ");
  await expect(page.getByRole("button", { name: /^أزل / })).toHaveCount(0);
});

test("a GIF picked with the GIF button is sent and shows in the chat as a picture", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.locator('input[type="file"][accept=".gif,image/gif"]').setInputFiles({ name: "تصفيق.gif", mimeType: "image/gif", buffer: GIF });
  await expect(page.getByRole("button", { name: "أزل تصفيق.gif" })).toBeVisible();
  await page.getByRole("button", { name: "أرسل" }).click();
  const shown = page.getByRole("list", { name: "الرسائل" }).getByRole("button", { name: "اعرض الصورة تصفيق.gif" });
  await expect(shown).toBeVisible();
});

test("with many chats, the list is searched by name or member and filtered by kind", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/chat");
  const list = chatList(page);
  const search = list.getByLabel("ابحث في المحادثات");
  await search.fill("التسويق");
  await expect(list.getByRole("link", { name: /حملة التسويق الشتوية/ })).toBeVisible();
  await expect(list.getByRole("link")).toHaveCount(1);
  // Arabic letter forms count as the same, and nothing found says so, with a way back.
  await search.fill("لا يوجد شيء بهذا الاسم");
  await expect(list.getByText("لا محادثة تطابق البحث.")).toBeVisible();
  await list.getByRole("button", { name: "اعرض كل المحادثات" }).click();
  await expect(search).toHaveValue("");
  // Only the team chats.
  await list.getByRole("button", { name: "الفرق" }).click();
  const rows = list.getByRole("link");
  await expect(rows.first()).toBeVisible();
  for (const href of await rows.evaluateAll((a) => a.map((x) => x.getAttribute("href")))) expect(href).toMatch(/\/chat\/t-\d+$/);
});

test("a GIF dropped anywhere on the chat (as Windows' Win + . panel does) is attached, and the browser doesn't open it", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  const pages = page.context().pages().length;
  // Dropped on the messages, not on the box: where the mouse happens to be.
  await page.getByRole("list", { name: "الرسائل" }).evaluate((list, b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "DespicableMeMinionsGIF.gif", { type: "image/gif" }));
    for (const type of ["dragenter", "dragover", "drop"]) list.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, GIF.toString("base64"));
  await expect(page.getByRole("button", { name: "أزل DespicableMeMinionsGIF.gif" })).toBeVisible();
  expect(page.context().pages().length).toBe(pages);
  await expect(page).toHaveURL(/\/chat\/p-1$/);

  // A paste that brings the file with its own path as text is a file too.
  await page.getByLabel("اكتب رسالة").evaluate((box, b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "MonkeyMetalGIF.gif", { type: "image/gif" }));
    dt.setData("text/plain", String.raw`C:\Users\me\Downloads\InputApp\MonkeyMetalGIF.gif`);
    box.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
  }, GIF.toString("base64"));
  await expect(page.getByRole("button", { name: "أزل MonkeyMetalGIF.gif" })).toBeVisible();
  await expect(page.getByLabel("اكتب رسالة")).toHaveValue("");
  await page.getByRole("button", { name: "أرسل" }).click();
  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(messages.getByRole("button", { name: "اعرض الصورة DespicableMeMinionsGIF.gif" })).toBeVisible();
  await expect(messages.getByRole("button", { name: "اعرض الصورة MonkeyMetalGIF.gif" })).toBeVisible();
});

test("reactions: six quick emoji or any other, one per person, pressing yours takes it away", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  const msg = messages.getByRole("listitem").filter({ hasText: "صباح الخير. الأولوية هذا الأسبوع" });
  await reactTo(msg, "👍");
  const mine = msg.getByRole("list", { name: "التفاعلات" }).getByRole("button", { name: /^👍 (1|١): أنت$/ });
  await expect(mine).toHaveAttribute("aria-pressed", "true");

  // Another emoji replaces it (one per person), from the full list.
  await messageMenu(msg);
  await page.getByRole("button", { name: "رمز آخر" }).click();
  const all = page.getByRole("dialog", { name: "تفاعل برمز" });
  await all.getByRole("tab", { name: "قلوب ورموز" }).click();
  await all.getByRole("button", { name: "🔥", exact: true }).click();
  await expect(all).toBeHidden();
  await expect(msg.getByRole("button", { name: /^🔥 (1|١): أنت$/ })).toBeVisible();
  await expect(msg.getByRole("button", { name: /^👍/ })).toHaveCount(0);

  // It stays after a reload (the server has it), and pressing it takes it away.
  await page.reload();
  await msg.getByRole("button", { name: /^🔥/ }).click();
  await expect(msg.getByRole("list", { name: "التفاعلات" })).toHaveCount(0);
});

test("delete: anyone for themself only; the group's manager (and the CEO) also for everyone, which leaves it as deleted", async ({ page }) => {
  // Sara deletes Ahmed's message in the project chat: gone for her only (no "for everyone" outside a group she manages).
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  const text = "تمام. سأراجع نقاط الاتصال مع علي قبل الظهر.";
  // The first one: the reply under it quotes the same text.
  await messageMenu(messages.getByRole("listitem").filter({ hasText: text }).first());
  await page.getByRole("menuitem", { name: "احذف الرسالة…" }).click();
  const ask = page.getByRole("dialog", { name: "حذف الرسالة" });
  await expect(ask.getByRole("button", { name: "احذف للجميع" })).toHaveCount(0);
  await ask.getByRole("button", { name: "احذف عندي" }).click();
  await expect(messages.getByText(text)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("صباح الخير")).toBeVisible();
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText(text)).toHaveCount(0);
  await signOut(page);

  // Huda made the group: she deletes Mustafa's message for everyone.
  await signInAs(page, /هدى ناصر/);
  await page.goto("/chat/g-1");
  const groupText = "أنهى الفريق نقاط الاتصال، وبقيت التجربة على الهاتف.";
  await messageMenu(page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: groupText }));
  await page.getByRole("menuitem", { name: "احذف الرسالة…" }).click();
  await page.getByRole("dialog", { name: "حذف الرسالة" }).getByRole("button", { name: "احذف للجميع" }).click();
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText(groupText)).toHaveCount(0);
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("حُذفت هذه الرسالة")).toBeVisible();
  await signOut(page);

  // Ahmed is in the group but doesn't manage it: deleted for him too, and he can only delete for himself.
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/g-1");
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("حُذفت هذه الرسالة")).toBeVisible();
  await messageMenu(page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "جيد. أريد ملخصاً" }));
  await page.getByRole("menuitem", { name: "احذف الرسالة…" }).click();
  await expect(page.getByRole("dialog", { name: "حذف الرسالة" }).getByRole("button", { name: "احذف للجميع" })).toHaveCount(0);
});

test("a person's card in a message leads to what they shared: pictures, files and links, like WhatsApp", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.locator('input[type="file"]').first().setInputFiles([
    { name: "واجهة.png", mimeType: "image/png", buffer: PNG },
    { name: "الخطة.txt", mimeType: "text/plain", buffer: Buffer.from("خطة") },
  ]);
  await page.getByLabel("اكتب رسالة").fill("التصميم هنا https://example.com/design");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "التصميم هنا" });
  await expect(sent.getByRole("button", { name: "اعرض الصورة واجهة.png" })).toBeVisible();

  // A picture opens that person's card (like Discord); the card leads to what they shared. Her own messages carry no
  // picture (mine on the right, like Instagram), so Ahmed's card, then "from" Sara.
  await page.getByRole("list", { name: "الرسائل" }).getByRole("button", { name: "بطاقة أحمد كريم" }).last().click();
  await page.getByRole("dialog", { name: /أحمد كريم/ }).getByRole("button", { name: "ما شاركه في هذه المحادثة" }).click();
  const info = page.getByRole("dialog", { name: "معلومات المحادثة" });
  await expect(info.getByRole("tab", { name: "الصور" })).toHaveAttribute("aria-selected", "true");
  await expect(info.getByLabel("من:")).toHaveValue(/\d+/);
  await info.getByLabel("من:").selectOption({ label: "أنا" }); // Sara herself
  await expect(info.getByRole("button", { name: /اعرض الصورة واجهة\.png، من سارة علي/ })).toBeVisible();
  await info.getByRole("tab", { name: "الملفات" }).click();
  await expect(info.getByRole("link", { name: /الخطة\.txt/ })).toHaveAttribute("download", "الخطة.txt");
  await info.getByRole("tab", { name: "الروابط" }).click();
  await expect(info.getByRole("link", { name: /https:\/\/example\.com\/design/ })).toHaveAttribute("target", "_blank");
  // From Ahmed: he sent no links in this chat.
  await info.getByLabel("من:").selectOption({ label: "أحمد كريم" });
  await expect(info.getByText("لا روابط من أحمد كريم في هذه المحادثة.")).toBeVisible();
});

test("GIF search: the popular ones, a search, and a press sends it at once", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.getByRole("button", { name: "أضف صورة GIF متحركة" }).click();
  const panel = page.getByRole("dialog", { name: "صور GIF" });
  await expect(panel.getByText("الأكثر استخداماً")).toBeVisible();
  await expect(panel.getByRole("list", { name: "صور GIF" }).getByRole("button")).toHaveCount(8);
  await panel.getByRole("button", { name: "المزيد" }).click();
  await expect(panel.getByRole("list", { name: "صور GIF" }).getByRole("button")).toHaveCount(12);
  await panel.getByLabel("ابحث عن صورة GIF").fill("شكرا");
  await expect(panel.getByText("نتائج «شكرا»")).toBeVisible();
  await panel.getByRole("button", { name: "أرسل «شكراً»" }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole("list", { name: "الرسائل" }).getByRole("button", { name: "اعرض الصورة شكراً.gif" })).toBeVisible();
  // "From your device" is still there for a GIF file.
  await page.getByRole("button", { name: "أضف صورة GIF متحركة" }).click();
  await expect(panel.getByRole("button", { name: "من جهازك" })).toBeVisible();
});

// The client, 29 November 2026: "someone can mute any chat or any group".
test("mute a chat for a while or always: the bell in its header says so, the list shows it, and it can be unmuted", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await page.getByRole("button", { name: "اكتم المحادثة" }).click();
  await page.getByRole("menu", { name: "كتم المحادثة" }).getByRole("menuitem", { name: "أسبوع" }).click();
  const muted = page.getByRole("button", { name: "المحادثة مكتومة: غيّر أو ألغِ الكتم" });
  await expect(muted).toBeVisible();
  await muted.click();
  await expect(page.getByRole("menu", { name: "كتم المحادثة" }).getByText(/مكتومة حتى/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/chat");
  await expect(chatList(page).getByRole("link", { name: /منصة الحجز الإلكتروني/ }).getByText("مكتومة", { exact: true })).toBeAttached();
  await chatList(page).getByRole("link", { name: /منصة الحجز الإلكتروني/ }).click();
  await page.getByRole("button", { name: "المحادثة مكتومة: غيّر أو ألغِ الكتم" }).click();
  await page.getByRole("menuitem", { name: "ألغِ الكتم" }).click();
  await expect(page.getByRole("button", { name: "اكتم المحادثة" })).toBeVisible();
});

test("who reacted: the mouse resting on an emoji, or a long press on a phone, shows each person's picture and name", async ({ page, isMobile }) => {
  const msgOf = () => page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "صباح الخير. الأولوية هذا الأسبوع" });
  const reactWith = () => reactTo(msgOf(), "👍");
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/p-1");
  await reactWith();
  await expect(msgOf().getByRole("button", { name: /^👍 1: أنت$/ })).toBeVisible();
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();

  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/p-1");
  await reactWith();
  const chip = msgOf().getByRole("button", { name: /^👍 2: / });
  await expect(chip).toBeVisible();

  if (isMobile) {
    // Press and hold: the card opens, and letting go doesn't take the reaction away.
    await chip.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true });
    await page.waitForTimeout(650);
    await chip.dispatchEvent("pointerup", { pointerType: "touch", isPrimary: true });
    await chip.dispatchEvent("click");
  } else {
    await chip.hover();
  }
  const who = msgOf().getByRole("group", { name: "من تفاعل بـ 👍" });
  await expect(who).toBeVisible();
  await expect(who.getByRole("img", { name: "سارة علي" })).toBeVisible();
  await expect(who.getByText("سارة علي")).toBeVisible();
  await expect(who.getByText("أنت", { exact: true })).toBeVisible();
  await expect(chip).toHaveAttribute("aria-pressed", "true"); // still mine

  // Away: it closes.
  if (isMobile) await page.getByLabel("اكتب رسالة").click();
  else await page.mouse.move(5, 5);
  await expect(who).toBeHidden();
});

test("a Markdown file (.md) can be sent in a chat and downloaded", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  await expect(page.locator('input[type="file"]').first()).toHaveAttribute("accept", /\.md/);
  await page.locator('input[type="file"]').first().setInputFiles({ name: "ملاحظات-الاجتماع.md", mimeType: "text/markdown", buffer: Buffer.from("# الاجتماع\n\n- النقطة الأولى\n") });
  await page.getByLabel("اكتب رسالة").fill("ملخص الاجتماع");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "ملخص الاجتماع" });
  await expect(sent.getByRole("link", { name: /ملاحظات-الاجتماع\.md/ })).toHaveAttribute("download", "ملاحظات-الاجتماع.md");
  // Its text shows in the message, like Discord (Ali, 7 December 2026).
  await expect(sent.getByText("- النقطة الأولى")).toBeVisible();
});

// Ali, 7 December 2026: a text over 1000 characters goes as a file, message.txt, like Discord; its first lines show.
// Yasser, 8 December 2026: pressing the file opens the whole text in a window, like Discord.
test("a long text goes as message.txt; the chat shows its first lines and pressing it opens the whole text in a window", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  const lines = Array.from({ length: 40 }, (_, i) => `السطر رقم ${i + 1} من تقرير طويل عن سير العمل في المشروع`);
  const box = page.getByLabel("اكتب رسالة");
  await box.fill(lines.join("\n"));
  await expect(page.getByText("سيُرسل كملف message.txt")).toBeVisible();
  await page.getByRole("button", { name: "أرسل" }).click();
  await expect(box).toHaveValue("");
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "message.txt" });
  await expect(sent.getByRole("link", { name: /message\.txt/ })).toHaveAttribute("download", "message.txt");
  await expect(sent.getByText(/السطر رقم 1 من/)).toBeVisible();
  await expect(sent.getByText(/السطر رقم 40 من/)).toHaveCount(0);
  // The whole card is one button that opens it (click anywhere), not only a small link.
  await sent.getByRole("button", { name: "اعرض message.txt كاملاً" }).click();
  const popup = page.getByRole("dialog", { name: "message.txt" });
  await expect(popup.getByText(/السطر رقم 40 من/)).toBeVisible();
  await expect(popup.getByText("40 سطر", { exact: false })).toBeVisible();
  await expect(popup.getByRole("link", { name: "نزّل" })).toHaveAttribute("download", "message.txt");
  await expect(popup.getByRole("button", { name: "انسخ النص" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  // The download button on the card still downloads, without opening the window.
  await expect(sent.getByRole("link", { name: /نزّل message\.txt/ })).toBeVisible();
});
