import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("every menu item is a working link (pages not built yet would be greyed out, never broken)", async ({ page }) => {
  await signInAs(page, /حسن رعد/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await nav.getByRole("link", { name: "إدارة النظام" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "إدارة النظام" })).toBeVisible();
  await nav.getByRole("link", { name: "سجل العمليات" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "سجل العمليات" })).toBeVisible();
});

test("Appearance: night mode and a theme are chosen in its window and stay after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  // The menu shows the theme in use; the button opens the themes.
  await page.getByRole("menuitem", { name: /^المظهر.*عنّابي/ }).click();
  const themes = page.getByRole("dialog", { name: "المظهر" });
  await expect(themes.getByRole("radio", { name: /^عنّابي/ })).toHaveAttribute("aria-checked", "true");
  await themes.getByRole("radio", { name: "ليلي", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await themes.getByRole("radio", { name: /^زيتوني ورملي/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "olive");
  await expect(themes.getByRole("radio", { name: /^زيتوني ورملي/ })).toHaveAttribute("aria-checked", "true");
  // There is no third "fully dark" mode any more.
  await expect(themes.getByRole("radio", { name: "داكن", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(themes).toBeHidden();

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "olive");
  // Back to the first theme: no data-theme at all.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر.*زيتوني/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^عنّابي/ }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});

test("someone who had chosen the old fully dark mode gets night mode", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.theme", "black"));
  await signInAs(page, /أحمد كريم/);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).not.toHaveClass(/black/);
});

test("English turns the page left-to-right, and back", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();

  // The menu stays open after a switch, so the person can switch back at once.
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("the page never scrolls sideways (phone and computer)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await expect(page.getByRole("region", { name: "عمود جديدة" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a fresh page load prints no warnings or errors in the console", async ({ page }) => {
  // With Next.js this also catches hydration warnings: the server's HTML and the browser's first drawing must agree.
  const problems: string[] = [];
  page.on("console", (m) => {
    // The browser asks for /favicon.ico by itself; the site has no icon yet (the logo is not decided).
    if (m.location().url.endsWith("/favicon.ico")) return;
    if (m.type() === "warning" || m.type() === "error") problems.push(`${m.text()} (${m.location().url})`);
  });
  await signInAs(page, /أحمد كريم/); // a first load of /login
  await page.goto("/projects/1"); // a first load of a signed-in page
  await expect(page.getByRole("region", { name: "عمود جديدة" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("each page keeps its own tab title after a full load", async ({ page }) => {
  // Next.js used to write its default title a moment after the page set its own (see src/app/layout.tsx).
  await signInAs(page, /أحمد كريم/);
  await page.goto("/bugs");
  await expect(page.getByRole("heading", { level: 1, name: "الأخطاء البرمجية في المشاريع" })).toBeVisible();
  await page.waitForTimeout(1000); // the late default title came after the page had drawn
  await expect(page).toHaveTitle("الأخطاء البرمجية · منصة المشاريع");
});

test("the pages rail: on the left on a computer (at the bottom on a phone), the page you are on marked, its name in the top bar", async ({ page, isMobile }) => {
  await signInAs(page, /أحمد كريم/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  // The whole rail (the logo and the two buttons around the menu).
  const box = await page.locator(".rail").boundingBox();
  const view = page.viewportSize()!;
  if (isMobile) {
    expect(box!.y + box!.height).toBeGreaterThan(view.height - 100);
  } else {
    // On the left in Arabic too (Yasser's choice), the full height of the window.
    expect(box!.x).toBeLessThan(20);
    expect(box!.height).toBeGreaterThan(view.height - 40);
  }
  await expect(nav.getByRole("link", { name: "المشاريع" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "المحادثات" }).click();
  await expect(nav.getByRole("link", { name: "المحادثات" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "المشاريع" })).not.toHaveAttribute("aria-current", "page");
  if (!isMobile) {
    await expect(page.locator("header").getByText("المحادثات", { exact: true })).toBeVisible();
    // Pointing at an icon shows its name beside the rail.
    await nav.getByRole("link", { name: "الإعلانات" }).hover();
    await expect(page.locator(".rail-tip")).toHaveText("الإعلانات");
  }
});

test("Appearance has an emoji style: flat by default, 3D when picked, kept after a reload (15 December 2026)", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat");
  await page.getByRole("button", { name: /حسابي|مصطفى جواد/ }).first().click();
  const menu = page.getByRole("menu");
  const style = menu.getByRole("group", { name: "الرموز التعبيرية" });
  await expect(style.getByRole("menuitemradio", { name: /مسطّحة/ })).toHaveAttribute("aria-checked", "true");
  await style.getByRole("menuitemradio", { name: /مجسّمة/ }).click();
  await expect(style.getByRole("menuitemradio", { name: /مجسّمة/ })).toHaveAttribute("aria-checked", "true");
  expect(await page.evaluate(() => localStorage.getItem("p3.emoji"))).toBe("3d");
  await page.reload();
  await page.getByRole("button", { name: /حسابي|مصطفى جواد/ }).first().click();
  await expect(page.getByRole("menu").getByRole("group", { name: "الرموز التعبيرية" }).getByRole("menuitemradio", { name: /مجسّمة/ })).toHaveAttribute("aria-checked", "true");
});
