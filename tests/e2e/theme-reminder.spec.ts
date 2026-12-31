import { expect, test, type Page } from "@playwright/test";

// The reminder that the site has themes (Yasser, 27 December 2026): it pops up when somebody opens the site, counts its
// seconds and leaves by itself; its button opens the themes. The other tests start with it off (playwright.config.ts).

const tip = (page: Page) => page.getByRole("complementary", { name: "غيّر شكل الموقع" });
const seconds = async (page: Page) => Number(await page.locator(".theme-tip-time").innerText());

test.beforeEach(async ({ page }) => {
  // Once: what the test itself saves afterwards stays.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("test-asked")) return;
    sessionStorage.setItem("test-asked", "1");
    localStorage.removeItem("p3.theme-reminder");
  });
});

test("on the sign-in page: it counts, waits under the mouse, and its button opens the themes", async ({ page, isMobile }) => {
  await page.goto("/login");
  await expect(tip(page)).toBeVisible();
  const first = await seconds(page);
  await expect.poll(() => seconds(page)).toBeLessThan(first);
  if (!isMobile) {
    // The whole window is its button.
    await tip(page).getByRole("button", { name: "غيّر الثيم" }).hover();
    const held = await seconds(page);
    await page.waitForTimeout(2300);
    expect(await seconds(page)).toBe(held);
  }
  await tip(page).getByRole("button", { name: "غيّر الثيم" }).click();
  await expect(page.getByRole("dialog", { name: "المظهر" })).toBeVisible();
  await expect(tip(page)).toBeHidden();
  await page.getByRole("radio", { name: "بابل" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "babylon");
});

// Yasser, 27 December 2026: "I opened the site but the pop up for changing the theme didn't show". Signed out, the site's
// address sends to the sign-in page by itself; that is still somebody opening the site.
test("it comes for somebody who opens the site's own address, signed out, and again inside after signing in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\/?\?next=/);
  await expect(tip(page)).toBeVisible();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(tip(page)).toBeVisible({ timeout: 20_000 });
  await tip(page).getByRole("button", { name: "إغلاق" }).click();
  await expect(tip(page)).toBeHidden();
  await page.reload();
  await expect(tip(page)).toBeVisible({ timeout: 20_000 });
});

test("a page opened in a new tab from inside the site is quiet, also when it leads to the sign-in page", async ({ page, context }) => {
  await page.goto("/login");
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    page.evaluate(() => {
      const a = Object.assign(document.createElement("a"), { href: "/projects", target: "_blank", rel: "opener" });
      document.body.append(a);
      a.click();
    }),
  ]);
  await expect(tab).toHaveURL(/\/login\/?\?next=/);
  await tab.bringToFront();
  await tab.waitForTimeout(4500);
  await expect(tip(tab)).toBeHidden();
});

test("it leaves by itself when its seconds are over, and comes again the next time the site is opened", async ({ page }) => {
  // Eighteen seconds in one go: every picture of the moving scene in them would be drawn too, so it stands still here.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  // On a busy computer the page is ready later than its address: a second at a time, until it has come.
  const comes = () =>
    expect(async () => {
      await page.clock.runFor(1000);
      await expect(tip(page)).toBeVisible({ timeout: 250 });
    }).toPass({ timeout: 20_000 });
  await page.goto("/login");
  await comes();
  await page.clock.runFor(14_000);
  await expect(tip(page)).toBeHidden();
  await page.reload();
  await comes();
});

test("inside the site it hangs from the themes' button, once, and opens Appearance", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(tip(page)).toBeVisible({ timeout: 20_000 });
  await tip(page).getByRole("button", { name: "غيّر الثيم" }).click();
  const themes = page.getByRole("dialog", { name: "المظهر" });
  await expect(themes.getByRole("radio", { name: "هالووين" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(themes).toBeHidden();
  await page.waitForTimeout(4000);
  await expect(tip(page)).toBeHidden();
});

test("a birthday waits until the themes are closed", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("p3.celebrations"));
  await page.goto("/login");
  // Sara's birthday is today in the demo.
  await page.getByRole("button", { name: /سارة علي/ }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /المظهر/ }).click();
  const themes = page.getByRole("dialog", { name: "المظهر" });
  await expect(themes).toBeVisible();
  await page.waitForTimeout(4000);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await themes.getByRole("button", { name: "إغلاق" }).click();
  await expect(page.getByRole("dialog", { name: /عيد ميلاد سعيد/ })).toBeVisible();
});

test("closed, or asked not to come again: a new visit is quiet", async ({ page }) => {
  await page.goto("/login");
  await tip(page).getByRole("button", { name: "إغلاق" }).click();
  await expect(tip(page)).toBeHidden();
  await page.reload();
  await tip(page).getByRole("button", { name: "لا تذكّرني مرة أخرى" }).click();
  await expect(tip(page)).toBeHidden();
  await page.reload();
  await page.waitForTimeout(4500);
  await expect(tip(page)).toBeHidden();
});
