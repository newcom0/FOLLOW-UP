import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

test("a task given to Sara reaches her bell; a click opens the task and it is read", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة نصوص صفحة الدخول");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "سارة علي" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  await signOut(page);

  await signInAs(page, /سارة علي/);
  const bell = page.getByRole("button", { name: /الإشعارات: \d+ غير مقروءة/ });
  await expect(bell).toBeVisible();
  const before = Number((await bell.getAttribute("aria-label"))!.match(/\d+/)![0]);
  await bell.click();
  await page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: /أسند إليك.*مراجعة نصوص صفحة الدخول/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "مراجعة نصوص صفحة الدخول" })).toBeVisible();
  await expect(page.getByRole("button", { name: before > 1 ? new RegExp(`الإشعارات: ${before - 1} غير مقروءة`) : "الإشعارات" })).toBeVisible();
});

test("My tasks lists Sara's tasks, the late ones first, and each row opens its task", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "مهامي" }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  const late = page.getByRole("region", { name: /متأخرة/ });
  await expect(late.getByRole("link", { name: /TSK-109/ })).toBeVisible();
  // The first task group on the page is the late one (the summary above it has its own headings).
  await expect(page.locator("h2[id^=group-]").first()).toHaveText(/متأخرة/);
  await late.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();
});

test("a required notification is locked; an optional one can be turned off", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  // The kinds sit in groups: open "Tasks" and "Comments".
  await page.getByRole("button", { name: /^المهام/ }).click();
  await page.getByRole("button", { name: /^التعليقات/ }).click();
  await expect(page.getByRole("checkbox", { name: /إسناد مهمة إليك/ })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: /إسناد مهمة إليك/ })).toBeChecked();
  await page.getByRole("checkbox", { name: /تعليق جديد/ }).uncheck();
  await page.getByRole("button", { name: "احفظ التفضيلات" }).click();
  await expect(page.getByText("حُفظت التفضيلات.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^التعليقات/ }).click();
  await expect(page.getByRole("checkbox", { name: /تعليق جديد/ })).not.toBeChecked();
  // Part of the group is off: its switch says "mixed".
  await expect(page.getByRole("switch", { name: "كل إشعارات التعليقات" })).toHaveAttribute("aria-checked", "mixed");
});

test("the notifications panel stays inside the screen (phone and computer)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  const box = (await page.getByRole("dialog", { name: "آخر الإشعارات" }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

// The client, 29 November 2026: "disable all chats and leave only announcements and comments".
test("notification groups: all chats off with one switch, announcements stay locked on, and quick choices", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  const chats = page.getByRole("switch", { name: "كل إشعارات المحادثات" });
  await chats.click();
  await expect(chats).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("switch", { name: "كل إشعارات الإعلانات" })).toBeDisabled();
  await expect(page.getByRole("switch", { name: "كل إشعارات التعليقات" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "احفظ التفضيلات" }).click();
  await expect(page.getByText("حُفظت التفضيلات.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("switch", { name: "كل إشعارات المحادثات" })).toHaveAttribute("aria-checked", "false");
  // "Everything" turns them all back on.
  await page.getByRole("button", { name: "كل شيء" }).click();
  await expect(page.getByRole("switch", { name: "كل إشعارات المحادثات" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("تغييرات لم تُحفظ بعد")).toBeVisible();
});
