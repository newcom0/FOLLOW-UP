import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The mafia theme (Yasser, 30 December 2026: "one as a mafia theme, and also put two music").

const PARTS = ["lamp", "street", "rest", "air"];

test("chosen from the list, it brings the pictures of its room, and its two pieces of music", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /المظهر/ }).first().click();
  const pictures = PARTS.map((part) => page.waitForResponse((r) => new RegExp(`/scenes/mafia-(wide|tall)-${part}\\.webp$`).test(r.url()) && r.ok()));
  const first = page.waitForResponse((r) => r.url().endsWith("/music/mafia.m4a") && r.ok());
  await page.getByRole("radio", { name: "المافيا" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "mafia");
  await Promise.all(pictures);
  await page.keyboard.press("Escape");

  // It plays from the choice on.
  await page.getByRole("button", { name: /موسيقى الثيم/ }).click();
  await first;
  const pieces = page.getByRole("radiogroup", { name: "المقطوعة" });
  await expect(pieces.getByRole("radio")).toHaveCount(2);
  const second = page.waitForResponse((r) => r.url().endsWith("/music/mafia-siciliana.m4a") && r.ok());
  await pieces.locator("label").nth(1).click();
  await second;
});

test("the site opens and works in it, also when the pictures of the room can't be had", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.look", "mafia"));
  await page.route("**/scenes/**", (route) => route.abort());
  const wrong: string[] = [];
  page.on("pageerror", (e) => wrong.push(String(e)));
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  await expect(page.getByRole("heading", { name: "مهامي" }).first()).toBeVisible();
  await page.mouse.click(5, 400);
  expect(wrong).toEqual([]);
});
