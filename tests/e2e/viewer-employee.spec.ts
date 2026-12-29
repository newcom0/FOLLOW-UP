import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The view-only «موظف» (21 December 2026): sees, chats, changes nothing; the old employee is now «مطوّر».
test("the view-only employee sees the projects and the teams, changes nothing, and chats", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await signInAs(page, /نور جاسم/);
  // No bar on top of every page about it (22 December 2026).
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  await expect(page.getByText("حسابك للاطلاع.")).toHaveCount(0);

  // His menu: what a department manager sees; nothing only for the CEO or the system admin, nothing to do.
  // A phone's bar has room for four pages; all of them are in the window of its last button.
  if (isMobile) await page.getByRole("button", { name: "كل الصفحات" }).click();
  const nav = page.getByRole("navigation", { name: isMobile ? "كل الصفحات" : "القائمة الرئيسية" });
  for (const name of ["لوحة التحكم", "المشاريع", "المحادثات", "الفرق", "التقارير"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible({ timeout: 20_000 });
  for (const name of ["مهامي", "طلباتي", "سجل العمليات", "ملاحظات المتابعة"]) await expect(nav.getByRole("link", { name })).toHaveCount(0);
  if (isMobile) await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /حسابي/ }).click();
  for (const name of ["إدارة النظام", "الإعدادات المتقدمة", "المستخدمون"]) await expect(page.getByRole("menuitem", { name })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Every project opens, read-only: no new task, no new project.
  await expect(page.getByRole("button", { name: /مشروع جديد/ })).toHaveCount(0);
  await page.goto("/projects/1");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /مهمة جديدة/ })).toHaveCount(0);

  // He chats.
  await page.goto("/chat");
  // Channels to find and join, but no button to make one (the server refuses it), in the column or in the window.
  await page.getByRole("button", { name: "قنوات البث" }).click();
  const channels = page.getByRole("dialog", { name: "قنوات البث" });
  await expect(channels).toBeVisible();
  await expect(page.getByRole("button", { name: "قناة بث جديدة" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(channels).toHaveCount(0);
  await expect(page.getByRole("button", { name: "قناة بث جديدة" })).toHaveCount(0);
  await page.getByRole("button", { name: "محادثة خاصة جديدة" }).click();
  await page.getByRole("dialog", { name: "محادثة خاصة جديدة" }).getByRole("button", { name: /سارة علي/ }).click();
  const box = page.getByLabel("اكتب رسالة");
  await box.fill("مرحباً سارة، اطلعت على المشروع.");
  await box.press("Enter");
  await expect(page.getByRole("list", { name: "الرسائل" }).getByText("مرحباً سارة، اطلعت على المشروع.")).toBeVisible();
});

test("the old employee shows as «مطوّر»", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await expect(page.getByRole("menu").getByText("مطوّر")).toBeVisible();
});
