import { expect, test, type Page } from "@playwright/test";

// The three designs of the signed-in site (shared/lib/design.tsx): the question at the first sign-in, the button that
// changes it, and that the choice stays with the person. The other tests start as people who already chose.
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.celebrations", "off"));
});

const html = (page: Page) => page.locator("html");
const question = (page: Page) => page.getByRole("dialog", { name: "كيف تحب أن ترى المنصة؟" });

async function firstSignIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(question(page)).toBeVisible({ timeout: 30_000 });
}

async function openAccount(page: Page) {
  await page.getByRole("button", { name: /^حسابي/ }).click();
}
/** The same window again, from the account menu (every screen), and a design in it. */
async function changeTo(page: Page, design: RegExp) {
  await openAccount(page);
  await page.getByRole("menuitem", { name: /^التصميم/ }).click();
  await question(page).getByRole("button", { name: design }).click();
  await expect(question(page)).toBeHidden();
}

test("the first sign-in asks for the design, says where to change it, and is not asked again", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await expect(question(page)).toContainText("يمكنك تغييره في أي وقت");
  // Nodes is first and marked as the one we suggest; each says what it is.
  const cards = question(page).locator(".design-card");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("Nodes");
  await expect(cards.first()).toContainText("نوصي به");
  // Planets and the dashboard are one design, the galaxy, in its two looks.
  const galaxy = question(page).getByRole("region", { name: "المجرة" });
  await expect(galaxy.locator(".design-card")).toHaveCount(2);
  await expect(galaxy.locator(".design-card").first()).toContainText("كل صفحة كوكب");
  await expect(galaxy.locator(".design-card").nth(1)).toContainText("قائمة ثابتة على الجانب");
  await question(page).getByRole("button", { name: /الكواكب/ }).click();
  await expect(question(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-design", "planets");

  // Before the first paint too, after a reload; and nobody is asked twice.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-design", "planets");
  await expect(page.locator(".galaxy-panel[data-stage]")).toBeAttached();
  await expect(question(page)).toBeHidden();
});

test("closing the question keeps the dashboard", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeHidden();
  await expect(html(page)).not.toHaveAttribute("data-design", "planets");
  await page.reload();
  await expect(page.locator(".galaxy-panel[data-menu]")).toBeAttached();
  await expect(question(page)).toBeHidden();
});

test("the account menu changes the design on every screen, and the page stays open", async ({ page }) => {
  await firstSignIn(page, /أحمد كريم/);
  await question(page).getByRole("button", { name: /لوحة التحكم/ }).click();
  await page.goto("/teams");
  await expect(page.getByRole("heading", { level: 1, name: "الفرق" })).toBeVisible();
  await changeTo(page, /الكواكب/);
  await expect(html(page)).toHaveAttribute("data-design", "planets");
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.locator(".galaxy-panel[data-stage]")).toBeAttached();
  await expect(page.locator(".galaxy-panel[data-menu]")).toHaveCount(0);
});

test("the button in the top bar shows the three designs again, and changes to one", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone the switch is in the account menu.");
  await firstSignIn(page, /أحمد كريم/);
  await question(page).getByRole("button", { name: /لوحة التحكم/ }).click();
  await page.goto("/my-tasks");
  const button = page.getByRole("button", { name: /^التصميم:/ });
  // Closing it changes nothing, and the focus is on the button again.
  await button.click();
  await expect(question(page).locator('.design-card[aria-pressed="true"]')).toContainText("لوحة التحكم");
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeHidden();
  await expect(button).toBeFocused();
  await expect(html(page)).not.toHaveAttribute("data-design", "planets");
  await button.click();
  await question(page).getByRole("button", { name: /الكواكب/ }).click();
  await expect(html(page)).toHaveAttribute("data-design", "planets");
  await expect(question(page)).toBeHidden();
  await button.click();
  await question(page).getByRole("button", { name: /لوحة التحكم/ }).click();
  await expect(html(page)).not.toHaveAttribute("data-design", "planets");
  await expect(page.locator(".galaxy-panel[data-menu]")).toBeAttached();
  // The button is called "Dashboard": it opens that page too.
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const [who, name, url, title] of [
  ["the dashboard page opens at once", /هدى ناصر/, /\/dashboard$/, "لوحة التحكم"],
  ["an employee, who has no dashboard page, stays on theirs", /سارة علي/, /^https?:\/\/[^/]+\/$/, "المشاريع"],
] as const) {
  test(`pressing "Dashboard" on the planets map closes the map: ${who}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "On a phone the switch is in the account menu.");
    await firstSignIn(page, name);
    await question(page).getByRole("button", { name: /الكواكب/ }).click();
    // Right after signing in the whole map is open.
    const back = page.getByRole("button", { name: "العودة إلى الصفحة" });
    await expect(back).toBeVisible();
    await page.getByRole("button", { name: /^التصميم:/ }).click();
    await question(page).getByRole("button", { name: /لوحة التحكم/ }).click();
    await expect(back).toBeHidden({ timeout: 2000 });
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator(".galaxy-panel[data-menu]")).toHaveAttribute("data-menu", /wide|small/);
  });
}

test("the account menu's switch closes the map too, on a phone as well", async ({ page }) => {
  await firstSignIn(page, /هدى ناصر/);
  await question(page).getByRole("button", { name: /الكواكب/ }).click();
  const back = page.getByRole("button", { name: "العودة إلى الصفحة" });
  await expect(back).toBeVisible();
  await changeTo(page, /لوحة التحكم/);
  await expect(back).toBeHidden();
  await expect(page.locator("main h1").first()).toBeVisible();
});

test("two people on one browser each keep their own design", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await question(page).getByRole("button", { name: /الكواكب/ }).click();
  await openAccount(page);
  await page.getByRole("menuitem", { name: /تسجيل الخروج/ }).click();
  await expect(page).toHaveURL(/\/login/);
  await firstSignIn(page, /أحمد كريم/);
  await expect(html(page)).not.toHaveAttribute("data-design", "planets");
});

// Every page of the planets design, for the person who has the most of them: it opens, nothing goes past the sides, and
// nothing breaks.
test("every page opens in the planets design", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await firstSignIn(page, /هدى ناصر/);
  await question(page).getByRole("button", { name: /الكواكب/ }).click();
  for (const path of ["/", "/teams", "/ratings", "/monitoring", "/requests", "/dashboard", "/performance", "/quick-actions", "/announcements", "/chat", "/projects/1"]) {
    await page.goto(path);
    await expect(page.locator(".galaxy-panel[data-stage] h1").first(), path).toBeAttached({ timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

// Nodes is one map with no pages: tests/e2e/nodes-map.spec.ts walks it. Here only the change to it and back.
test("the Nodes design is light, opens on its home, and the night comes back with another design", async ({ page }) => {
  await firstSignIn(page, /هدى ناصر/);
  await question(page).getByRole("button", { name: /Nodes/ }).click();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(html(page)).not.toHaveClass(/dark/);
  await expect(html(page)).toHaveAttribute("data-galaxy-map", "open");
  await expect(page.locator(".nd-map")).toBeVisible();
  // Light before the first paint after a reload.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(html(page)).not.toHaveClass(/dark/);
  await expect(page.locator(".nd-map")).toBeVisible();
  await changeTo(page, /الكواكب/);
  await expect(html(page)).toHaveAttribute("data-design", "planets");
  await expect(html(page)).toHaveClass(/dark/);
});
