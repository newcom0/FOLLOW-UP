// A person's own priority projects (Yasser, 29 December 2026): set on the card, on the map and from the right-click menu;
// first in the lists, and in a row of their own on the dashboard.
import { expect, test, type Page } from "@playwright/test";
import { menuLink, openMenu, signInAs } from "./helpers";

const cards = (page: Page) => page.getByRole("main").getByRole("link", { name: /PRJ-/ });
const star = (page: Page, name: string) => page.getByRole("button", { name: `أولوية: ${name}`, exact: true });
const strip = (page: Page) => page.getByRole("region", { name: "أولوياتك" });

test("the star on a card puts the project first, and in the dashboard's own row", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(cards(page).first()).toContainText("PRJ-1");
  await star(page, "حملة التسويق الشتوية").click();
  await expect(star(page, "حملة التسويق الشتوية")).toHaveAttribute("aria-pressed", "true");
  await expect(cards(page).first()).toContainText("PRJ-3");
  // It is kept.
  await page.reload();
  await expect(cards(page).first()).toContainText("PRJ-3");

  await (await menuLink(page, "لوحة التحكم")).click();
  await strip(page).getByRole("link", { name: /حملة التسويق الشتوية/ }).click();
  await expect(page).toHaveURL(/\/projects\/3$/);
  await star(page, "حملة التسويق الشتوية").click();
  await page.goto("/dashboard");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test("the right-click menu of a project makes it a priority and takes it off, on its card and on its page", async ({ page, isMobile }) => {
  test.skip(isMobile, "a finger has no right click");
  await signInAs(page, /أحمد كريم/);
  await openMenu(cards(page).filter({ hasText: "PRJ-2" }));
  await page.getByRole("menuitem", { name: "اجعل المشروع أولوية" }).click();
  await expect(cards(page).first()).toContainText("PRJ-2");
  await page.goto("/projects/2");
  await openMenu(page.getByRole("heading", { level: 1 }));
  await page.getByRole("menuitem", { name: "أزل أولوية المشروع" }).click();
  await expect(star(page, "تطبيق المبيعات")).toHaveAttribute("aria-pressed", "false");
});

test("on the map too: the menu of a project's circle, then its star", async ({ page, isMobile }) => {
  test.skip(isMobile, "a finger has no right click");
  await signInAs(page, /أحمد كريم/);
  await page.evaluate(() => {
    const id = JSON.parse(sessionStorage.getItem("p3.session") ?? localStorage.getItem("p3.session")!).user.id;
    localStorage.setItem(`p3.design.${id}`, "nodes");
  });
  await page.goto("/");
  const circle = page.locator('li[data-project="3"]');
  await expect(circle).toHaveAttribute("data-out", /.*/, { timeout: 20_000 });
  await expect(circle).not.toHaveAttribute("data-marked", /.*/);
  await circle.locator("a").first().dispatchEvent("contextmenu", { button: 2, clientX: 300, clientY: 300 });
  await page.getByRole("menuitem", { name: "اجعل المشروع أولوية" }).click();
  await expect(circle).toHaveAttribute("data-marked", /.*/);
  await circle.getByRole("button", { name: /^أولوية: / }).dispatchEvent("click");
  await expect(circle).not.toHaveAttribute("data-marked", /.*/);
});
