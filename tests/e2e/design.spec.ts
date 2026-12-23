import { expect, test, type Locator, type Page } from "@playwright/test";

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

// Nodes (23 December 2026): black circles that shoot out of a big one, on a light page.
const space = (page: Page) => page.getByRole("navigation", { name: "القائمة الرئيسية" }).filter({ visible: true });
/** The nodes have shot out and their names are there (they keep swaying a little after that). */
const nodesOut = async (page: Page) => {
  await expect(page.locator(".nd-node").first()).toBeAttached();
  await expect(page.locator(".nd-node:not([data-out])")).toHaveCount(0);
  await page.waitForTimeout(900);
};

/** The middle of a node now. */
const middleOf = async (node: Locator) => {
  const b = (await node.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Presses a node where it is, like a person: it never stands quite still, and Playwright's click() waits for that. */
const pressNode = async (page: Page, node: Locator) => {
  const at = await middleOf(node);
  await page.mouse.click(at.x, at.y);
};

test("the Nodes design: every page is a node, a press opens it, and the site is light", async ({ page }) => {
  await firstSignIn(page, /هدى ناصر/);
  await question(page).getByRole("button", { name: /Nodes/ }).click();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(html(page)).not.toHaveClass(/dark/);
  await expect(html(page)).toHaveAttribute("data-galaxy-map", "open");
  await nodesOut(page);
  // None touches another or the big circle, and none is cut by the side of the screen.
  const discs = await page.locator(".nd-hub, .nd-disc").evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 })));
  const width = page.viewportSize()!.width;
  expect(discs.length).toBeGreaterThan(8);
  discs.forEach((a, i) => {
    expect(a.x - a.r).toBeGreaterThanOrEqual(0);
    expect(a.x + a.r).toBeLessThanOrEqual(width);
    discs.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r));
  });
  await pressNode(page, space(page).getByRole("link", { name: "الفرق", exact: true }));
  await expect(page).toHaveURL(/\/teams$/);
  await expect(html(page)).toHaveAttribute("data-galaxy-map", "closed");
  await expect(page.getByRole("heading", { level: 1, name: "الفرق" })).toBeAttached();
  // The teams are nodes too, and a press opens one.
  await nodesOut(page);
  await pressNode(page, page.locator(".nd-space.is-page a").first());
  await expect(page).toHaveURL(/\/teams\/\d+$/);

  // Light before the first paint after a reload, and night again with another design.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(html(page)).not.toHaveClass(/dark/);
  await changeTo(page, /الكواكب/);
  await expect(html(page)).toHaveAttribute("data-design", "planets");
  await expect(html(page)).toHaveClass(/dark/);
});

test("a node can be pulled away and springs back, and that opens nothing", async ({ page, isMobile }) => {
  test.skip(isMobile, "With the mouse.");
  await firstSignIn(page, /أحمد كريم/);
  await question(page).getByRole("button", { name: /Nodes/ }).click();
  await nodesOut(page);
  const link = space(page).getByRole("link", { name: "الفرق", exact: true });
  const from = await middleOf(link);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(180, 220, { steps: 12 });
  const awayFrom = async (x: number, y: number) => {
    const at = await middleOf(link);
    return Math.hypot(at.x - x, at.y - y);
  };
  await expect.poll(() => awayFrom(180, 220)).toBeLessThan(30);
  await page.mouse.up();
  await page.mouse.move(20, 400);
  await expect.poll(() => awayFrom(from.x, from.y)).toBeLessThan(20);
  await expect(html(page)).toHaveAttribute("data-galaxy-map", "open");
});

test("every page opens in the Nodes design", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await firstSignIn(page, /هدى ناصر/);
  await question(page).getByRole("button", { name: /Nodes/ }).click();
  for (const path of ["/", "/teams", "/ratings", "/monitoring", "/requests", "/dashboard", "/performance", "/quick-actions", "/announcements", "/chat", "/projects/1", "/reports", "/bugs"]) {
    await page.goto(path);
    await expect(page.locator(".nodes-panel h1").first(), path).toBeAttached({ timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
