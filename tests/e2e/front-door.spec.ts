import { expect, test } from "@playwright/test";
import { toThePage } from "./helpers";

// 26 December 2026 ("make this for our login page and make it suite our site and node design"): big words, one bar to
// sign in with, and ink moving behind them.
test("the front door: one line to sign in with, and it works at once", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "تسجيل الدخول" })).toBeVisible();
  await page.getByLabel("البريد الإلكتروني").fill("pm@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
});

test("the ink is behind the page, never covers the form, and stands still with reduce motion", async ({ page }) => {
  await page.goto("/login");
  // Moving, or the still picture where the test's browser has no graphics card.
  await expect(page.locator(".door-ink")).toHaveAttribute("data-ink", /moving|still/);
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.getByLabel("البريد الإلكتروني")).toBeEditable();
  await page.getByLabel("البريد الإلكتروني").click();
  await expect(page.getByLabel("البريد الإلكتروني")).toBeFocused();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator(".door-ink")).toHaveAttribute("data-ink", "still");
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.getByLabel("البريد الإلكتروني")).toBeEditable();
  // Nothing moves, so there is nothing to stop.
  await expect(page.getByRole("button", { name: "أوقف حركة الحبر" })).toHaveCount(0);
});

test("what is missing or wrong is said under the bar, tied to its field", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await expect(page.getByLabel("البريد الإلكتروني")).toHaveAccessibleDescription("اكتب بريدك الإلكتروني.");
  await expect(page.getByLabel("كلمة المرور")).toHaveAccessibleDescription("اكتب كلمة المرور.");
  await page.getByLabel("البريد الإلكتروني").fill("pm@demo.test");
  await page.getByLabel("كلمة المرور").fill("not-it");
  await page.getByLabel("كلمة المرور").press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "غير صحيحة" })).toBeVisible();
});

test("the page wears the look chosen on this computer", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.look", "night"));
  await page.goto("/login");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-design", "nodes");
  await expect(html).toHaveAttribute("data-look", "night");
  await expect(html).toHaveClass(/dark/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#171415");
});

// 25 November 2026 (Lighthouse on phones: 53): the sign-in page is in the first HTML, so it shows before the scripts
// have loaded. The visits it would be wrong for are held back.
test("the sign-in page is in the first HTML", async ({ request }) => {
  const html = await (await request.get("/login")).text();
  // Each word is by itself in the title (they come up one by one).
  expect(html).toMatch(/<h1[^>]*>.*تسجيل.*الدخول.*<\/h1>/);
  expect(html).toContain('id="identifier"');
});

test("an English visitor gets the page in English, with no Arabic first and no warnings", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem("p3.locale", "en"));
  // Until the app has drawn it in English, the Arabic first HTML is held back (never shown).
  await page.goto("/login", { waitUntil: "commit" });
  await page.waitForSelector("h1", { state: "attached" });
  const shownInArabic = await page.evaluate(() => !document.documentElement.hasAttribute("data-hold") && /تسجيل الدخول/.test(document.querySelector("h1")?.textContent ?? ""));
  expect(shownInArabic).toBe(false);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-hold", /.*/);
  expect(problems).toEqual([]);
});

test("someone already signed in goes straight on from the sign-in page, to where it was asked", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /أحمد كريم/ }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  await page.goto("/login?next=%2Fmy-tasks");
  await expect(page).toHaveURL(/\/my-tasks$/);
  await expect(page.getByLabel("البريد الإلكتروني")).toHaveCount(0);
});
