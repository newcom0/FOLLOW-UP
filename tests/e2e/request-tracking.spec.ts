import { expect, test, type Page } from "@playwright/test";
import { menuLink, signInAs } from "./helpers";

// The monitoring officer follows every request: who sent it and where it is now (Yasser, 21 December 2026).
const switchTo = async (page: Page, who: RegExp) => {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: who }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
};
const ask = async (page: Page, title: string) => {
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إداري");
  await page.getByLabel("العنوان").fill(title);
  await page.getByLabel("الطلب").fill("تفاصيل الطلب.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText(title)).toBeVisible();
};

test("the monitoring officer sees who sent each request and where it is now", async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await signInAs(page, /أحمد كريم/);
  await ask(page, "شراء شاشة إضافية");
  await switchTo(page, /سارة علي/);
  await ask(page, "تغيير وقت الدوام");

  await switchTo(page, /هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const card = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "شراء شاشة إضافية" });
  await card.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(card.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  // «طلباتي» holds only her own requests; everyone's are one click away, there and in the side menu.
  const menu = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await (await menuLink(page, "طلباتي")).click();
  await page.getByRole("main").getByRole("link", { name: "طلبات الموظفين" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
  await page.goto("/dashboard");
  await (await menuLink(page, "طلبات الموظفين")).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
  // (A phone's bar has no room for these two: they are on the map.)
  if (!isMobile) {
    await expect(menu.getByRole("link", { name: "طلبات الموظفين" })).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "المتابعة", exact: true })).not.toHaveAttribute("aria-current", "page");
  }
  const list = page.getByRole("list", { name: "الطلبات" });
  const ahmed = list.getByRole("button", { name: /شراء شاشة إضافية/ });
  const sara = list.getByRole("button", { name: /تغيير وقت الدوام/ });
  await expect(ahmed.getByText("أحمد كريم")).toBeVisible();
  // Sent to the CEO and not answered: it stays here, and says so.
  await expect(ahmed.getByText("عند المدير التنفيذي، لم يردّ بعد")).toBeVisible();
  await expect(ahmed.getByText(/^وصله /)).toBeVisible();
  await expect(sara.getByText("سارة علي")).toBeVisible();
  await expect(sara.getByText("تنتظرك")).toBeVisible();

  // By stage, and by name.
  await page.getByRole("group", { name: "مراحل الطلبات" }).getByRole("button", { name: /تنتظرك/ }).click();
  await expect(sara).toBeVisible();
  await expect(ahmed).toHaveCount(0);
  await page.getByRole("group", { name: "مراحل الطلبات" }).getByRole("button", { name: /الكل/ }).click();
  await page.getByLabel("ابحث في الطلبات").fill("أحمد");
  await expect(ahmed).toBeVisible();
  await expect(sara).toHaveCount(0);

  // The whole row opens it: the steps with their times, and the request.
  await ahmed.click();
  const dialog = page.getByRole("dialog", { name: "شراء شاشة إضافية" });
  const steps = dialog.getByRole("list", { name: "مراحل الطلب" });
  await expect(steps.getByText("أُرسل إلى المدير التنفيذي")).toBeVisible();
  await expect(steps.getByText("الخطوة التالية")).toBeVisible();
  await expect(dialog.getByText("تفاصيل الطلب.")).toBeVisible();
});

test("the CEO-only inbox sends the monitoring officer to her request tracking", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/inbox");
  await page.getByRole("main").getByRole("link", { name: "طلبات الموظفين" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
});
