import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The AI link (TSK-1546, 31 December 2026): a person makes a key for their AI assistant, sees it once, and revokes it.
const window_ = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });

test("a member makes a key, sees it only once, and revokes it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInAs(page, /سارة علي/);
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { level: 1, name: "ربط الذكاء الاصطناعي" })).toBeVisible();
  // Her own keys only, and no switch: she manages nothing here.
  await expect(page.getByRole("button", { name: /Cursor/ })).toBeVisible();
  await expect(page.getByRole("group", { name: "أقسام الربط" })).toHaveCount(0);

  await page.getByRole("button", { name: "مفتاح جديد" }).click();
  const form = window_(page, "مفتاح جديد");
  await form.getByRole("button", { name: "أنشئ المفتاح" }).click();
  await expect(form.getByText("اكتب اسماً للمفتاح.")).toBeVisible();
  await form.getByRole("button", { name: "Claude Code", exact: true }).click();
  await form.getByRole("checkbox", { name: /إنشاء المهام وتعديلها/ }).check();
  await form.getByRole("button", { name: "30 يوماً" }).click();
  await form.getByRole("button", { name: "أنشئ المفتاح" }).click();

  const made = window_(page, "مفتاحك جاهز");
  const secret = (await made.locator("pre").first().textContent())!.trim();
  expect(secret).toMatch(/^fup_[0-9a-f]{40}$/);
  // Closing it before it is copied asks first.
  await made.getByRole("button", { name: "تم" }).click();
  await expect(made.getByText("لم تنسخ المفتاح بعد")).toBeVisible();
  await made.getByRole("button", { name: "Claude Code", exact: true }).click();
  await made.getByRole("button", { name: "انسخ أمر يُكتب في الطرفية" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`Bearer ${secret}`);
  await made.getByRole("button", { name: "تم" }).click();
  await expect(made).toHaveCount(0);

  // It is in the list at once, without its secret, also after a reload.
  const row = page.getByRole("button", { name: /Claude Code/ });
  await expect(row).toBeVisible();
  await page.reload();
  await expect(row).toContainText(`fup_…${secret.slice(-4)}`);
  expect(await page.content()).not.toContain(secret);
  await row.click();
  const key = window_(page, "Claude Code");
  await expect(key.locator("pre").last()).toContainText("fup_…");
  await key.getByRole("button", { name: "ألغِ المفتاح" }).click();
  await key.getByRole("button", { name: "نعم، ألغِه" }).click();
  await expect(row).toHaveCount(0);
});

test("the CEO sees everyone's keys and turns the link off; then nobody makes one", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/integrations?tab=all");
  await page.getByRole("button", { name: /Cursor.*سارة علي/ }).click();
  await expect(window_(page, "Cursor")).toContainText("أنشأه سارة علي");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "التشغيل" }).click();
  const link = page.getByRole("switch", { name: "ربط المساعدين بالمنصة" });
  await expect(link).toHaveAttribute("aria-checked", "true");
  await link.click();
  await expect(link).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "مفاتيحي" }).click();
  await expect(page.getByText("الإدارة أوقفت الربط")).toBeVisible();
  await expect(page.getByRole("button", { name: "مفتاح جديد" })).toHaveCount(0);
});

test("what an assistant did says so in the task's history", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/tasks/4");
  await page.getByRole("tab", { name: /السجل/ }).click();
  await expect(page.getByText("عبر الذكاء الاصطناعي").first()).toBeVisible();
});
