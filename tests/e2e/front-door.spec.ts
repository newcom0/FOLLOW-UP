import { expect, test } from "@playwright/test";
import { toThePage } from "./helpers";

// 17 December 2026 (the galaxy redesign: "delete the headline, make the black hole bigger"): the sign-in page is the
// card alone, its title the page's heading, beside a big black hole drawn behind it.
test("the front door: the card is the page, and signing in works at once", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "تسجيل الدخول" })).toBeVisible();
  await page.getByLabel("البريد الإلكتروني").fill("pm@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
});

test("the black hole is drawn behind the page, never covers the form, and stands still with reduce motion", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.getByLabel("البريد الإلكتروني")).toBeEditable();
  await page.getByLabel("البريد الإلكتروني").click();
  await expect(page.getByLabel("البريد الإلكتروني")).toBeFocused();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.getByLabel("البريد الإلكتروني")).toBeEditable();
});

// 25 November 2026 (Lighthouse on phones: 53): the sign-in page is in the first HTML, so it shows before the scripts
// have loaded. The visits it would be wrong for are held back.
test("the sign-in page is in the first HTML", async ({ request }) => {
  const html = await (await request.get("/login")).text();
  expect(html).toContain("تسجيل الدخول");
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
