// The map: the details of a circle under the mouse, one dragged onto "Completed", and the sound of a press. The dashboard:
// the menu's mark on its way to another page. (Yasser, 27 December 2026.)
import { expect, test, type Page } from "@playwright/test";
import { menuLink, toThePage } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

async function enter(page: Page, name: RegExp, design: "nodes" | "dashboard") {
  await page.addInitScript((d) => {
    localStorage.setItem("p3.celebrations", "off");
    localStorage.setItem("p3.theme-reminder", "off");
    for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, d);
  }, design);
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.locator(design === "nodes" ? ".nd-map" : ".nb-panel").first()).toBeVisible({ timeout: 30_000 });
}
const leaf = (page: Page, key: string | RegExp) =>
  typeof key === "string" ? page.locator(`.nd-node[data-role="leaf"] > [data-node="${key}"]`) : page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node^="k"]').filter({ hasText: key });
/** Where a circle is once nothing moves any more. */
async function placeOf(page: Page, key: string | RegExp) {
  const circle = leaf(page, key).first();
  await expect(circle).toBeVisible();
  let was = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await circle.boundingBox()), same = now === was;
      was = now;
      return same;
    }, { intervals: [250] })
    .toBe(true);
  const b = (await circle.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function drag(page: Page, key: string | RegExp) {
  const from = await placeOf(page, key), to = await placeOf(page, "done");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

test("a project dragged onto the completed ones is ended only after the question", async ({ page, isMobile }) => {
  test.skip(isMobile, "a mouse drags here");
  await enter(page, /مريم العبيدي/, "nodes");
  await toThePage(page);
  const done = leaf(page, "done").locator(".nd-face"), before = Number(await done.textContent());

  await drag(page, "p1");
  const ask = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "أنهِ المشروع" }) });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(leaf(page, "p1")).toBeVisible();
  await expect(done).toHaveText(String(before));

  await drag(page, "p1");
  await ask.getByRole("button", { name: "أنهِ المشروع" }).click();
  await expect(leaf(page, "p1")).toHaveCount(0);
  await expect(done).toHaveText(String(before + 1));
});

test("a circle says what it is with the mouse on it, and to a keyboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "there is no mouse on a phone");
  await enter(page, /مريم العبيدي/, "nodes");
  await toThePage(page);
  const at = await placeOf(page, "p1");
  await page.mouse.move(at.x, at.y);
  const card = page.getByRole("tooltip");
  await expect(card).toContainText("المدير");
  await page.mouse.move(6, 500);
  await expect(card).toHaveCount(0);
  await leaf(page, "done").focus();
  await page.keyboard.press("ArrowUp");
  await expect(card).toBeVisible();
});

test("the sound of a press is on, and its switch keeps what was chosen", async ({ page }) => {
  await enter(page, /مريم العبيدي/, "nodes");
  // In the themes' window, with the music: the top row has no button of its own for them.
  const themes = page.getByRole("button", { name: "المظهر: اختر ثيماً" });
  const box = page.getByRole("switch", { name: "صوت الضغط على الدوائر" });
  await themes.click();
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.reload();
  await themes.click();
  await expect(box).not.toBeChecked();
});

for (const design of ["nodes", "dashboard"] as const)
  test(`the music is in the themes' window, not in the top row (${design})`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("p3.look", "babylon"));
    await enter(page, /مريم العبيدي/, design);
    const themes = page.getByRole("button", { name: "المظهر: اختر ثيماً" });
    await expect(themes).toBeVisible();
    await expect(page.locator("header .music-open")).toHaveCount(0);
    await themes.click();
    const music = page.getByRole("switch", { name: "موسيقى الثيم" });
    const first = page.waitForResponse((r) => r.url().endsWith("/music/babylon.m4a") && r.ok());
    await music.setChecked(false);
    await music.setChecked(true);
    await first;
    await expect(page.getByRole("slider", { name: "مستوى الصوت" })).toBeVisible();
  });

test("the menu's mark goes to the page that was pressed, there and back", async ({ page, isMobile }) => {
  test.skip(isMobile, "the side menu is on a computer");
  await enter(page, /مريم العبيدي/, "dashboard");
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  const lit = nav.locator("[data-lit]");
  await (await menuLink(page, "الفرق")).click();
  await expect(lit).toHaveText(/الفرق/);
  await expect(page).toHaveURL(/\/teams$/);
  await expect(nav.locator('[aria-current="page"]')).toHaveText(/الفرق/);
  // The travelling copy is gone once it has arrived.
  await expect(page.locator("[data-running]")).toHaveCount(0);
  await page.goBack();
  await expect(lit).toHaveCount(1);
  await expect(lit).not.toHaveText(/الفرق/);
});
