import { expect, test, type Page } from "@playwright/test";

// The two designs of the signed-in site (shared/lib/design.tsx): the question at the first sign-in, the button that
// changes it, and that the choice stays with the person. The other tests start as people who already chose.
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("p3.celebrations", "off");
    localStorage.setItem("p3.theme-reminder", "off");
  });
});

const html = (page: Page) => page.locator("html");
const question = (page: Page) => page.getByRole("dialog", { name: "كيف تحب أن ترى المنصة؟" });
const map = (page: Page) => page.locator(".nd-map");
const menu = (page: Page) => page.getByRole("navigation", { name: "القائمة الرئيسية" });
const MAP = /خريطة Nodes/, DASHBOARD = /لوحة تحكم Nodes/;

async function firstSignIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(question(page)).toBeVisible({ timeout: 30_000 });
}
const choose = (page: Page, design: RegExp) => question(page).getByRole("button", { name: design }).click();

async function openAccount(page: Page) {
  await page.getByRole("button", { name: /^حسابي/ }).click();
}
/** The same window again, from the account menu (every screen), and a design in it. */
async function changeTo(page: Page, design: RegExp) {
  await openAccount(page);
  await page.getByRole("menuitem", { name: /^التصميم/ }).click();
  await choose(page, design);
  await expect(question(page)).toBeHidden();
}

test("the first sign-in asks for the design, says where to change it, and is not asked again", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await expect(question(page)).toContainText("يمكنك تغييره في أي وقت");
  // The map is first and marked as the one we suggest; each says what it is. There are no others.
  const cards = question(page).locator(".design-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("خريطة Nodes");
  await expect(cards.first()).toContainText("نوصي به");
  await expect(cards.nth(1)).toContainText("قائمة ثابتة على الجانب");
  await choose(page, DASHBOARD);
  await expect(question(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-design", "dashboard");

  // Before the first paint too, after a reload; and nobody is asked twice.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-design", "dashboard");
  await expect(menu(page)).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test("closing the question keeps the map, the one we suggest", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeHidden();
  await expect(map(page)).toBeVisible();
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(map(page)).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test("someone who had one of the deleted designs is asked again, on the map", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("p3.design.5")) localStorage.setItem("p3.design.5", "planets");
    localStorage.setItem("p3.palette", "neon");
  });
  await firstSignIn(page, /سارة علي/);
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(html(page)).not.toHaveClass(/dark/);
  await choose(page, MAP);
  await expect(map(page)).toBeVisible();
});

test("the account menu changes the design on every screen: the map opens on its home", async ({ page }) => {
  await firstSignIn(page, /أحمد كريم/);
  await choose(page, DASHBOARD);
  await page.goto("/teams");
  await expect(page.getByRole("heading", { level: 1, name: "الفرق" })).toBeVisible();
  await changeTo(page, MAP);
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(map(page)).toBeVisible();
  await expect(page.locator(".nb-menu, .nb-bar")).toHaveCount(0);
  await expect(page.locator('.nd-node[data-role="hub"] > .nd-circle')).toBeVisible();
});

test("the button in the top bar shows both designs again, and changes to one", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone the switch is in the account menu.");
  await firstSignIn(page, /أحمد كريم/);
  await choose(page, DASHBOARD);
  await page.goto("/my-tasks");
  const button = page.getByRole("button", { name: /^التصميم:/ });
  // Closing it changes nothing, and the focus is on the button again.
  await button.click();
  await expect(question(page).locator('.design-card[aria-pressed="true"]')).toContainText("لوحة تحكم Nodes");
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeHidden();
  await expect(button).toBeFocused();
  await expect(html(page)).toHaveAttribute("data-design", "dashboard");
  await button.click();
  await choose(page, MAP);
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(question(page)).toBeHidden();
  // From the map's home the dashboard opens its first page.
  await button.click();
  await choose(page, DASHBOARD);
  await expect(html(page)).toHaveAttribute("data-design", "dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("a place open on the map stays open in the dashboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone the switch is in the account menu.");
  await firstSignIn(page, /أحمد كريم/);
  await choose(page, MAP);
  await page.goto("/teams");
  await expect(map(page)).toBeVisible();
  await page.getByRole("button", { name: /^التصميم:/ }).click();
  await choose(page, DASHBOARD);
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByRole("heading", { level: 1, name: "الفرق" })).toBeVisible();
});

for (const [who, name, url, title] of [
  ["the dashboard page opens at once", /هدى ناصر/, /\/dashboard$/, /./],
  ["an employee, who has no dashboard page, gets the projects", /سارة علي/, /^https?:\/\/[^/]+\/$/, "المشاريع"],
] as const) {
  test(`choosing the dashboard at the first sign-in: ${who}`, async ({ page }) => {
    await firstSignIn(page, name);
    await choose(page, DASHBOARD);
    await expect(map(page)).toHaveCount(0, { timeout: 5000 });
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1, name: title }).first()).toBeVisible();
    await expect(menu(page)).toBeVisible();
  });
}

test("two people on one browser each keep their own design", async ({ page }) => {
  await firstSignIn(page, /سارة علي/);
  await choose(page, DASHBOARD);
  await openAccount(page);
  await page.getByRole("menuitem", { name: /تسجيل الخروج/ }).click();
  await expect(page).toHaveURL(/\/login/);
  await firstSignIn(page, /أحمد كريم/);
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
});

// Every page of the dashboard, for the person who has the most of them: it opens, nothing goes past the sides, and
// nothing breaks. (The map: tests/e2e/nodes-map.spec.ts and nodes-wide.spec.ts.)
test("every page opens in the dashboard", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await firstSignIn(page, /هدى ناصر/);
  await choose(page, DASHBOARD);
  await expect(menu(page)).toBeVisible();
  for (const path of ["/", "/teams", "/ratings", "/monitoring", "/requests", "/dashboard", "/performance", "/quick-actions", "/announcements", "/chat", "/projects/1"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first(), path).toBeAttached({ timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
