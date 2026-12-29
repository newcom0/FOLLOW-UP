import { expect, test } from "@playwright/test";
import { signInAs, menuLink } from "./helpers";

test("every menu item is a working link (pages not built yet would be greyed out, never broken)", async ({ page }) => {
  await signInAs(page, /حسن رعد/);
  await (await menuLink(page, "إدارة النظام")).click();
  await expect(page.getByRole("heading", { level: 1, name: "إدارة النظام" })).toBeVisible();
  await (await menuLink(page, "سجل العمليات")).click();
  await expect(page.getByRole("heading", { level: 1, name: "سجل العمليات" })).toBeVisible();
});

test("Appearance: black on white at first; a look is chosen in its window and stays after a reload", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  // The menu shows the look in use; the button opens them all.
  await page.getByRole("menuitem", { name: /^المظهر.*أسود على أبيض/ }).click();
  const looks = page.getByRole("dialog", { name: "المظهر" });
  await expect(looks.getByRole("radio", { name: "أسود على أبيض" })).toHaveAttribute("aria-checked", "true");
  await looks.getByRole("radio", { name: "نبيذي" }).click();
  await expect(html).toHaveAttribute("data-look", "wine");
  await expect(html).not.toHaveClass(/dark/);
  await looks.getByRole("radio", { name: "أبيض على أسود" }).click();
  await expect(html).toHaveAttribute("data-look", "night");
  await expect(html).toHaveClass(/dark/);
  await expect(looks.getByRole("radio", { name: "أبيض على أسود" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(looks).toBeHidden();

  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await expect(html).toHaveAttribute("data-look", "night");
  // Back to the first one: no data-look at all.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر.*أبيض على أسود/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: "أسود على أبيض" }).click();
  await expect(html).not.toHaveAttribute("data-look", /.+/);
  await expect(html).not.toHaveClass(/dark/);
});

test("someone who had chosen a theme of the deleted designs gets black on white", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("p3.theme", "black");
    localStorage.setItem("p3.palette", "neon");
  });
  await signInAs(page, /أحمد كريم/);
  await expect(page.locator("html")).not.toHaveClass(/dark|black/);
  await expect(page.locator("html")).not.toHaveAttribute("data-look", /.+/);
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
test("the menu beside the page marks the page you are on, and its mark opens the first page", async ({ page, isMobile }) => {
  await signInAs(page, /أحمد كريم/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByRole("link", { name: "المشاريع", exact: true })).toHaveAttribute("aria-current", "page");
  await (await menuLink(page, "المحادثات")).click();
  await expect(nav.getByRole("link", { name: "المحادثات", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "المشاريع", exact: true })).not.toHaveAttribute("aria-current", "page");
  if (isMobile) {
    // The bar has room for four: the others are in the window of its last button, which a press on one closes.
    await nav.getByRole("button", { name: "كل الصفحات" }).click();
    const all = page.getByRole("dialog", { name: "كل الصفحات" });
    await all.getByRole("link", { name: "الفرق", exact: true }).click();
    await expect(all).toBeHidden();
    return expect(page).toHaveURL(/\/teams$/);
  }
  await page.locator(".nb-brand").click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("the side menu narrows to its nodes and stays so after a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone has the bar along the bottom");
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: "صغّر القائمة" }).click();
  await expect(page.getByRole("button", { name: "وسّع القائمة" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "وسّع القائمة" })).toBeVisible();
  // Each node still says its page.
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
