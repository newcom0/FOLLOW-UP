import { expect, test } from "@playwright/test";
import { signInAs, menuLink } from "./helpers";

// The CEO rule: the CEO may see and do everything any other job can (shared/lib/access.ts).
test("the CEO's menu has every page, the system admin's included, and its pages open", async ({ page, isMobile }) => {
  await signInAs(page, /مريم العبيدي/);
  // The side menu lists them all; on a phone the window of the bar's last button does (the bar has the first four).
  if (isMobile) await page.getByRole("button", { name: "كل الصفحات" }).click();
  const nav = page.getByRole("navigation", { name: isMobile ? "كل الصفحات" : "القائمة الرئيسية" });
  for (const item of ["لوحة التحكم", "المشاريع", "المحادثات", "إدارة النظام", "سجل العمليات"]) {
    await expect(nav.getByRole("link", { name: item, exact: true })).toHaveCount(1);
  }
  // Nobody gives the CEO tasks: no "My tasks", and an old link goes to the dashboard.
  await expect(nav.getByRole("link", { name: "مهامي" })).toHaveCount(0);
  await page.goto("/my-tasks");
  await expect(page).toHaveURL(/\/dashboard$/);
  await (await menuLink(page, "إدارة النظام")).click();
  await expect(page.getByRole("heading", { level: 1, name: "إدارة النظام" })).toBeVisible();
  await expect(page.getByText("هذه الصفحة لمسؤول النظام")).toHaveCount(0);
});

test("the CEO is in every project chat and team chat", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/chat");
  // Both chats are in her list though she is in neither the project nor the team.
  await expect(page.getByRole("link", { name: /فريق التطوير/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /منصة الحجز الإلكتروني/ }).first()).toBeVisible();
});
