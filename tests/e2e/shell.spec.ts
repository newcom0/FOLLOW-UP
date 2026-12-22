import { expect, test } from "@playwright/test";
import { signInAs, menuLink } from "./helpers";

test("every menu item is a working link (pages not built yet would be greyed out, never broken)", async ({ page }) => {
  await signInAs(page, /حسن رعد/);
  await (await menuLink(page, "إدارة النظام")).click();
  await expect(page.getByRole("heading", { level: 1, name: "إدارة النظام" })).toBeVisible();
  await (await menuLink(page, "سجل العمليات")).click();
  await expect(page.getByRole("heading", { level: 1, name: "سجل العمليات" })).toBeVisible();
});

test("Appearance: the site is always night; a theme is chosen in its window and stays after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  // The menu shows the theme in use; the button opens the themes.
  await page.getByRole("menuitem", { name: /^المظهر.*المجرّة/ }).click();
  const themes = page.getByRole("dialog", { name: "المظهر" });
  await expect(themes.getByRole("radio", { name: /^المجرّة/ })).toHaveAttribute("aria-checked", "true");
  // No day mode any more (19 December 2026): the galaxy is a night sky. Crimson is one of the two new themes.
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(themes.getByRole("radio", { name: "نهاري", exact: true })).toHaveCount(0);
  // (Among the primary themes: "قرمزي" is also one of the full looks' colours below.)
  await themes.getByRole("radiogroup", { name: "الأساسية" }).getByRole("radio", { name: /^قرمزي/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "crimson");
  await themes.getByRole("radio", { name: /^كثبان/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dune");
  await expect(themes.getByRole("radio", { name: /^كثبان/ })).toHaveAttribute("aria-checked", "true");
  // A full look wears any of our colours (21 December 2026): first the look, then its colour.
  const colours = themes.getByRole("radiogroup", { name: "لون المظهر" });
  await colours.getByRole("radio", { name: "سماوي" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tint", "sky");
  await expect(colours.getByRole("radio", { name: "سماوي" })).toHaveAttribute("aria-checked", "true");
  // There is no third "fully dark" mode any more.
  await expect(themes.getByRole("radio", { name: "داكن", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(themes).toBeHidden();

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dune");
  await expect(page.locator("html")).toHaveAttribute("data-tint", "sky");
  // Back to the first theme: no data-theme at all.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر.*كثبان/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^المجرّة/ }).click();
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

// 22 December 2026 (Yasser: the pages were confusing): the menu stays beside every page, the page you are on marked in it.
test("the menu beside the page marks the page you are on, and its sun opens the galaxy map", async ({ page, isMobile }) => {
  await signInAs(page, /أحمد كريم/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByRole("link", { name: "المشاريع", exact: true })).toHaveAttribute("aria-current", "page");
  await (await menuLink(page, "المحادثات")).click();
  await expect(nav.getByRole("link", { name: "المحادثات", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "المشاريع", exact: true })).not.toHaveAttribute("aria-current", "page");
  if (isMobile) await page.getByRole("button", { name: "كل الصفحات" }).click();
  else await page.locator(".side-map").click();
  await expect(page.locator("html")).toHaveAttribute("data-galaxy-map", "open");
});

test("the side menu narrows to its planets and stays so after a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone has the bar along the bottom");
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: "صغّر القائمة" }).click();
  await expect(page.getByRole("button", { name: "وسّع القائمة" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "وسّع القائمة" })).toBeVisible();
  // Each planet still says its page.
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "المحادثات", exact: true }).click();
  await expect(page).toHaveURL(/\/chat/);
});

test("emoji are Apple's for everyone: no style to pick, and an old 3D choice is ignored (21 December)", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.evaluate(() => localStorage.setItem("p3.emoji", "3d"));
  await page.goto("/chat");
  await page.getByRole("button", { name: /حسابي|مصطفى جواد/ }).first().click();
  await expect(page.getByRole("menu").getByRole("group", { name: "الرموز التعبيرية" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const pictures = page.locator('img[src*="/emoji"]');
  await expect(pictures.first()).toBeVisible();
  for (const src of await pictures.evaluateAll((all) => all.map((i) => i.getAttribute("src")))) expect(src).toMatch(/^\/emoji-apple\//);
});
