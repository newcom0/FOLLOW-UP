import { type BrowserContext, expect, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

// Broadcast channels (docs/backend.md section 11f), like Telegram's: the owner (and the admins they pick) post; anyone
// who joins reads and reacts only.

/** Zainab in a new tab of the same browser (the same demo data). She has no one-tap button: the email form. */
async function zainabTab(context: BrowserContext) {
  const tab = await context.newPage();
  await tab.goto("/login");
  await tab.evaluate(() => {
    localStorage.removeItem("p3.session");
    sessionStorage.clear();
  });
  await tab.goto("/login");
  await tab.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await tab.getByLabel("كلمة المرور").fill("123456");
  await tab.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(tab);
  await expect(tab.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  return tab;
}

test("Mustafa makes a broadcast channel and posts; Zainab joins, can only react, and he sees her reaction", async ({ page, context, isMobile }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat");
  // "New broadcast channel" sits beside "Add a Server" in the servers column; "Broadcast channels" has it too.
  if (isMobile) {
    await page.getByRole("button", { name: "قنوات البث" }).click();
    await page.getByRole("dialog", { name: "قنوات البث" }).getByRole("button", { name: "قناة بث جديدة" }).click();
  } else await page.getByRole("navigation", { name: "الخوادم" }).getByRole("button", { name: "قناة بث جديدة" }).click();
  const make = page.getByRole("dialog", { name: "قناة بث جديدة" });
  await make.getByLabel(/اسم القناة/).fill("نشرة الفريق");
  await make.getByLabel(/الوصف/).fill("أخبار فريق التطوير أولاً بأول.");
  await make.getByRole("button", { name: "أنشئ القناة" }).click();
  await expect(page).toHaveURL(/\/chat\/b-\d+$/);
  const key = page.url().split("/").pop()!;
  const box = page.getByLabel("اكتب رسالة");
  await expect(box).toHaveAttribute("placeholder", "انشر في نشرة الفريق");
  await box.fill("مراجعة الشيفرة يوم الخميس الساعة الثانية.");
  await box.press("Enter");
  const post = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "مراجعة الشيفرة يوم الخميس" });
  await expect(post).toBeVisible();
  // Like a Telegram channel (15 December 2026): the post is a card with the writer and the time at its foot, under a
  // pill with the day; the header counts subscribers.
  await expect(post.locator(".post-card")).toContainText("مصطفى جواد");
  await expect(post.locator(".post-card time").last()).toHaveText(/\d{1,2}:\d{2}/);
  const first = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").first();
  await expect(first).not.toContainText("مراجعة الشيفرة"); // the day's pill comes first
  await expect(first).toHaveText(/\S/);
  await expect(page.getByText(/قناة بث · مشترك واحد/)).toBeVisible();

  // Zainab finds it in "Broadcast channels" and joins.
  const zainab = await zainabTab(context);
  await zainab.goto("/chat");
  await zainab.getByRole("button", { name: "قنوات البث" }).click();
  await zainab.getByRole("dialog", { name: "قنوات البث" }).getByRole("button", { name: "انضم إلى نشرة الفريق" }).click();
  await expect(zainab).toHaveURL(new RegExp(`/chat/${key}$`));
  const seen = zainab.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "مراجعة الشيفرة يوم الخميس" });
  await expect(seen).toBeVisible();
  // No box to write in: like Telegram, one wide Mute button (leaving is in the header). It mutes and unmutes.
  const bar = zainab.getByRole("note", { name: "قناة للقراءة" });
  await expect(bar).toContainText("ينشر في هذه القناة صاحبها ومشرفوها فقط");
  await bar.getByRole("button", { name: "كتم" }).click();
  await expect(bar.getByRole("button", { name: "إلغاء الكتم" })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "إلغاء الكتم" }).click();
  await expect(bar.getByRole("button", { name: "كتم" })).toHaveAttribute("aria-pressed", "false");
  await expect(zainab.getByRole("button", { name: "مغادرة القناة" })).toBeVisible();
  await expect(zainab.getByLabel("اكتب رسالة")).toHaveCount(0);
  await expect(seen.getByRole("button", { name: "ردّ على رسالة مصطفى جواد" })).toHaveCount(0); // no replies either
  // The channel shows in her chats (beside the open chat on a computer; a phone shows one or the other).
  if (!isMobile) await expect(zainab.getByRole("navigation", { name: "قائمة المحادثات" }).getByRole("link", { name: /نشرة الفريق/ })).toBeVisible();

  // She reacts.
  await seen.getByRole("button", { name: "تفاعل مع رسالة مصطفى جواد" }).click();
  await seen.getByRole("group", { name: "اختر تفاعلاً" }).getByRole("button", { name: "👍", exact: true }).click();
  await expect(seen.getByRole("list", { name: "التفاعلات" }).getByRole("button", { name: /^👍 (1|١): أنت$/ })).toBeVisible();

  // Mustafa sees it (the open chat refreshes every few seconds).
  await page.bringToFront();
  await expect(post.getByRole("list", { name: "التفاعلات" }).getByRole("button", { name: /^👍 (1|١)/ })).toBeVisible();
});

test("the owner adds Zainab to his channel from its settings; it shows in her chats at once (15 December 2026)", async ({ page, context, isMobile }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat");
  if (isMobile) {
    await page.getByRole("button", { name: "قنوات البث" }).click();
    await page.getByRole("dialog", { name: "قنوات البث" }).getByRole("button", { name: "قناة بث جديدة" }).click();
  } else await page.getByRole("navigation", { name: "الخوادم" }).getByRole("button", { name: "قناة بث جديدة" }).click();
  const make = page.getByRole("dialog", { name: "قناة بث جديدة" });
  await make.getByLabel(/اسم القناة/).fill("مواعيد الفريق");
  await make.getByRole("button", { name: "أنشئ القناة" }).click();
  await expect(page).toHaveURL(/\/chat\/b-\d+$/);
  const key = page.url().split("/").pop()!;

  await page.getByRole("button", { name: "إعدادات القناة" }).click();
  const settings = page.getByRole("dialog", { name: "إعدادات القناة" });
  const members = settings.getByRole("group", { name: /الأعضاء: يقرؤون القناة/ });
  await members.getByRole("searchbox").fill("زينب");
  await members.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  await settings.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(page.getByText("حُفظت القناة.")).toBeVisible();

  const zainab = await zainabTab(context);
  await zainab.goto(`/chat/${key}`);
  await expect(zainab.getByLabel("اكتب رسالة")).toHaveCount(0); // a member reads and reacts, doesn't post
  await expect(zainab.getByRole("note", { name: "قناة للقراءة" })).toBeVisible();
});
