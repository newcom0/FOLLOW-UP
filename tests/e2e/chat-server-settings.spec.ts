import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// A server's settings, like Discord's (section 11c): roles, members, access, requests, bans, audit log, Explore.
test.skip(({ isMobile }) => isMobile, "the settings are checked on a computer; the phone layout of the chat is in chat-servers.spec.ts");

async function openSettings(page: Page, part?: string | RegExp) {
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  if (part) await page.getByRole("dialog").getByRole("button", typeof part === "string" ? { name: part, exact: true } : { name: part }).click();
}

test("the owner makes a label role and gives it to Zainab: her name takes its colour in the member list", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await openSettings(page, "الأدوار");
  await page.getByRole("button", { name: "أنشئ دوراً" }).click();
  await page.getByLabel("اسم الدور").fill("الجودة");
  await page.getByRole("radio", { name: "برتقالي" }).click();
  await expect(page.getByRole("switch", { name: /مشرف/ })).not.toBeChecked();
  await page.getByRole("button", { name: "أنشئ الدور" }).click();
  await expect(page.getByRole("button", { name: /^الجودة/ })).toBeVisible();

  await page.getByRole("dialog").getByRole("button", { name: "الأعضاء", exact: true }).click();
  await page.getByRole("button", { name: "أدوار زينب فاضل" }).click();
  await page.getByRole("group", { name: "أدوار زينب فاضل" }).getByRole("checkbox", { name: /الجودة/ }).click();
  await expect(page.getByRole("row", { name: /زينب فاضل/ }).getByText("الجودة")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const list = page.getByRole("complementary", { name: "أعضاء القناة" });
  await expect(list.getByRole("heading", { name: /الجودة — 1/ })).toBeVisible();
  await expect(list.getByText("زينب فاضل")).toHaveCSS("color", "rgb(230, 126, 34)");
});

// 14 December 2026 (Yasser): only admins run a server, and only the owner and the CEO make admins.
test("the owner makes Zainab an admin: the server's settings open for her; Mustafa, an admin too, can't change admins", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await openSettings(page, "الأدوار");
  await page.getByRole("button", { name: "أنشئ دوراً" }).click();
  await page.getByLabel("اسم الدور").fill("الخلفية");
  await page.getByRole("switch", { name: /مشرف/ }).check({ force: true });
  await page.getByRole("button", { name: "أنشئ الدور" }).click();
  await expect(page.getByRole("button", { name: /^الخلفية/ })).toContainText("مشرف");
  await page.getByRole("dialog").getByRole("button", { name: "الأعضاء", exact: true }).click();
  await page.getByRole("button", { name: "أدوار زينب فاضل" }).click();
  await page.getByRole("group", { name: "أدوار زينب فاضل" }).getByRole("checkbox", { name: /الخلفية/ }).click();
  await expect(page.getByRole("row", { name: /زينب فاضل/ }).getByText("الخلفية")).toBeVisible();

  // Escape closes the list of roles first, then the settings.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "أدوار زينب فاضل" })).toBeHidden();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  // Mustafa runs the server too, but the admins are not his to change: no kick for Zainab, the admin roles locked.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/c-1");
  await openSettings(page, "الأعضاء");
  await expect(page.getByRole("button", { name: "اطرد علي حسين" })).toBeVisible();
  await expect(page.getByRole("button", { name: "اطرد زينب فاضل" })).toHaveCount(0);
  await page.getByRole("button", { name: "أدوار علي حسين" }).click();
  await expect(page.getByRole("group", { name: "أدوار علي حسين" }).getByRole("checkbox", { name: /الخلفية/ })).toBeDisabled();
  await page.getByRole("button", { name: "أدوار علي حسين" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "الأدوار", exact: true }).click();
  await expect(page.getByText("صاحب الخادم والمدير التنفيذي فقط يعيّنان المشرفين.")).toBeVisible();
  await page.getByRole("button", { name: /^الخلفية/ }).click();
  await expect(page.getByRole("switch", { name: /مشرف/ })).toBeDisabled();
  await expect(page.getByLabel("اسم الدور")).toBeDisabled();
});

test("Huda asks to join from Explore after reading the rules", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/chat");
  // Her earlier request is waiting: she takes it back and asks again.
  await page.getByRole("button", { name: "استكشف الخوادم" }).click();
  const explore = page.getByRole("dialog", { name: "استكشف الخوادم" });
  await explore.getByRole("button", { name: "اسحب الطلب" }).click();
  await explore.getByRole("button", { name: "اطلب الانضمام" }).click();
  const apply = page.getByRole("dialog", { name: /طلب الانضمام إلى/ });
  await expect(apply.getByText("لا تشارك بيانات العملاء الحقيقية هنا.")).toBeVisible();
  await expect(apply.getByRole("button", { name: "أرسل الطلب" })).toBeDisabled();
  await apply.getByLabel("قرأت القواعد وأوافق عليها").check();
  await apply.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("dialog", { name: "استكشف الخوادم" }).getByText("طلبك ينتظر")).toBeVisible();
});

test("Mustafa (an admin) accepts Huda's waiting request: she is a member", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/s-1");
  await openSettings(page, /^طلبات الانضمام/);
  await page.getByRole("button", { name: "اقبل هدى ناصر" }).click();
  await expect(page.getByText("لا طلبات تنتظر.")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "الأعضاء", exact: true }).click();
  await expect(page.getByRole("row", { name: /هدى ناصر/ })).toBeVisible();
});

test("an open server: Sara joins it from Explore and lands on its page", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat");
  await page.getByRole("button", { name: "استكشف الخوادم" }).click();
  await page.getByRole("button", { name: "ادخل مراجعة الشيفرة" }).click();
  await expect(page).toHaveURL(/\/chat\/s-2$/);
  await expect(page.getByRole("heading", { name: "أهلاً بك في مراجعة الشيفرة" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "الخوادم" }).getByRole("link", { name: "مراجعة الشيفرة" })).toBeVisible();
});

test("the owner bans Zainab with a reason; the ban list shows it and the audit log records it", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await openSettings(page, "الأعضاء");
  await page.getByRole("button", { name: "احظر زينب فاضل" }).click();
  const ban = page.getByRole("dialog", { name: "حظر زينب فاضل" });
  await ban.getByLabel(/السبب/).fill("رسائل خارج الموضوع");
  await ban.getByRole("button", { name: "احظر", exact: true }).click();
  await expect(page.getByRole("row", { name: /زينب فاضل/ })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "المحظورون", exact: true }).click();
  await expect(page.getByText("رسائل خارج الموضوع")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "سجل التدقيق", exact: true }).click();
  await expect(page.getByText("أحمد كريم حظر زينب فاضل: رسائل خارج الموضوع")).toBeVisible();
  // The filters: kicks and bans only, then words; a line opens to its details.
  await page.getByRole("group", { name: "نوع التغيير" }).getByRole("button", { name: /الطرد والحظر/ }).click();
  const lines = page.getByRole("dialog").locator("ol > li");
  await expect(lines).toHaveCount(1);
  await lines.first().getByRole("button", { expanded: false }).click();
  await expect(lines.first().getByText("رسائل خارج الموضوع").last()).toBeVisible();
  await page.getByRole("button", { name: "امسح المرشحات" }).click();
  await page.getByLabel("ابحث في السجل").fill("مشرف");
  await expect(lines.filter({ hasText: "حظر" })).toHaveCount(0);
  await expect(lines.filter({ hasText: "مشرف" }).first()).toBeVisible();
});

test("with a label role only, Sara has no server settings; she still reads and writes", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await expect(page.getByRole("menuitem", { name: /إعدادات الخادم/ })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "ادعُ زملاءك" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByLabel("اكتب رسالة").fill("صباح الخير");
  await page.getByLabel("اكتب رسالة").press("Enter");
  await expect(page.getByText("صباح الخير")).toBeVisible();
});
