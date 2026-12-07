import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The CEO's quick management (reports/components/ceo-desk.tsx): folder cards he scrolls through, the card in front
// opens its page, and "Choose your pages" picks which cards show and their order (kept in this browser).

test("the CEO brings a card to the front, opens its page, and chooses his pages", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /مريم العبيدي/);
  // His top bar is administrative: the monitoring officer's own workspaces are not in it.
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByRole("link", { name: "إجراءات سريعة" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "المتابعة" })).toHaveCount(0);

  await page.goto("/dashboard");
  const desk = page.getByRole("region", { name: "الإدارة السريعة" });
  const cards = desk.getByRole("list", { name: "صفحاتك" });
  // The first card is in front.
  await expect(cards.getByRole("link", { name: "المشاريع: افتح الصفحة" })).toHaveAttribute("aria-current", "true");

  // A press on a side card brings it to the front; the panel under it follows.
  await cards.getByRole("link", { name: "الوارد: اعرضها في المقدمة" }).click();
  await expect(cards.getByRole("link", { name: "الوارد: افتح الصفحة" })).toHaveAttribute("aria-current", "true");
  // A press on the card in front opens its page.
  await cards.getByRole("link", { name: "الوارد: افتح الصفحة" }).click();
  await expect(page).toHaveURL(/\/inbox/);

  // He keeps only two cards, the bugs first.
  await page.goto("/dashboard");
  await desk.getByRole("button", { name: "اختر صفحاتك" }).click();
  const dialog = page.getByRole("dialog");
  for (const name of ["الوارد", "التقارير", "الفرق", "الأداء", "الإعلانات", "المشاريع المكتملة"]) {
    await dialog.getByRole("checkbox", { name: new RegExp(`^${name}`) }).uncheck();
  }
  await dialog.getByRole("button", { name: "قدّم «الأخطاء البرمجية»" }).click();
  await dialog.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(cards.getByRole("listitem")).toHaveCount(2);
  await expect(cards.getByRole("link").first()).toHaveAccessibleName(/^الأخطاء البرمجية/);

  // Kept after a reload.
  await page.reload();
  await expect(cards.getByRole("listitem")).toHaveCount(2);
});

test("other jobs don't have the folder cards", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "الإدارة السريعة" })).toHaveCount(0);
});
