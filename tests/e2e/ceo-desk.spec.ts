import { expect, test, type Locator } from "@playwright/test";
import { signInAs } from "./helpers";

// The CEO's quick management (reports/components/ceo-desk.tsx): folder cards he scrolls through, the card in front
// opens its page, and "Choose your pages" picks which cards show and their order (kept in this browser).

/** The strip glides to the card in front: wait until it stops, so a press lands on the card meant (a busy machine
 * glides slowly, and a press during the glide hits whatever card passes under the pointer). */
async function settled(strip: Locator) {
  let last = -1;
  await expect
    .poll(async () => {
      const now = await strip.evaluate((el) => el.scrollLeft);
      const still = now === last;
      last = now;
      return still;
    }, { intervals: [150] })
    .toBe(true);
}

test("the CEO brings a card to the front, opens its page, and chooses his pages", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /مريم العبيدي/);
  // His top bar is administrative: the monitoring officer's own workspaces are not in it.
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByRole("link", { name: "إجراءات سريعة", includeHidden: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "المتابعة", exact: true, includeHidden: true })).toHaveCount(0);

  await page.goto("/dashboard");
  const desk = page.getByRole("region", { name: "الإدارة السريعة" });
  const cards = desk.getByRole("list", { name: "صفحاتك" });
  // The first card is in front.
  await expect(cards.getByRole("link", { name: "المشاريع: افتح الصفحة" })).toHaveAttribute("aria-current", "true");

  // A press on a side card brings it to the front; the panel under it follows.
  // Pressed where it is: a normal click would first scroll it into view (on a phone it is half off the screen), which
  // already brings it to the front, and the press would then open it.
  await cards.getByRole("link", { name: "ملاحظات المتابعة: اعرضها في المقدمة" }).dispatchEvent("click");
  await expect(cards.getByRole("link", { name: "ملاحظات المتابعة: افتح الصفحة" })).toHaveAttribute("aria-current", "true");
  await settled(cards);
  // A press on the card in front opens its page (pressed in place too: the robot's own scrolling would move the strip
  // just before the press).
  await cards.getByRole("link", { name: "ملاحظات المتابعة: افتح الصفحة" }).dispatchEvent("click");
  await expect(page).toHaveURL(/\/inbox/);

  // He keeps only two cards, the bugs first.
  await page.goto("/dashboard");
  await desk.getByRole("button", { name: "اختر صفحاتك" }).click();
  const dialog = page.getByRole("dialog");
  for (const name of ["ملاحظات المتابعة", "التقارير", "الفرق", "الأداء", "الإعلانات", "المشاريع المكتملة"]) {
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
