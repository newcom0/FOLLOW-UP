import { expect, type Locator, type Page, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The colour of the glowing dashboard, chosen on a wheel (Yasser, 31 December 2026: "a colour circle, and it should have
// all colours, and I choose the colour of the dashboard theme").

const wheelOf = (page: Page) => page.getByRole("dialog", { name: "المظهر" }).getByRole("slider", { name: "لون اللوحة المتوهّجة" });
const openThemes = (page: Page) => page.getByRole("button", { name: /^المظهر: اختر ثيماً/ }).click();
/** Presses the wheel: `hue` in degrees from its top, `out` from its middle (0) to its edge (1). */
async function press(wheel: Locator, hue: number, out: number) {
  await wheel.scrollIntoViewIfNeeded();
  const box = (await wheel.boundingBox())!, r = box.width / 2, a = (hue * Math.PI) / 180;
  await wheel.click({ position: { x: r + Math.sin(a) * r * out, y: r - Math.cos(a) * r * out } });
}
/** The colour the page's buttons really have: its red, green and blue. */
const accent = (page: Page) =>
  page.evaluate(() => {
    const el = document.body.appendChild(document.createElement("i")), pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    el.style.background = "var(--accent)";
    pen.fillStyle = getComputedStyle(el).backgroundColor;
    el.remove();
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });

test("from another theme: a press on the wheel puts the dashboard on in that colour, and its window stays open", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("p3.design.")) localStorage.setItem(k, "nodes");
  });
  await page.goto("/");
  await openThemes(page);
  const wheel = wheelOf(page);
  await press(wheel, 240, 0.9);
  await expect(page.locator("html")).toHaveAttribute("data-look", "glow");
  await expect(page).toHaveURL(/\/dashboard$/);
  // The window is the new frame's own, and still at the wheel.
  await expect(wheel).toBeInViewport({ ratio: 0.5 });
  await expect(wheel).toHaveAttribute("aria-valuetext", /^أزرق، القوة 9\d٪$/);
  const [r, g, b] = await accent(page);
  expect(b).toBeGreaterThan(Math.max(r, g));
});

test("the colour is there again after a reload, and the green comes back with one press", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.evaluate(() => localStorage.setItem("p3.look", "glow"));
  await page.goto("/dashboard");
  const green = await accent(page);
  expect(green[1]).toBeGreaterThan(Math.max(green[0], green[2]));
  await openThemes(page);
  await expect(page.getByRole("button", { name: "الأخضر كما كان" })).toHaveCount(0);
  await press(wheelOf(page), 0, 0.95);
  await expect(wheelOf(page)).toHaveAttribute("aria-valuetext", /^أحمر/);
  await page.reload();
  const red = await accent(page);
  expect(red[0]).toBeGreaterThan(Math.max(red[1], red[2]));
  await openThemes(page);
  await page.getByRole("button", { name: "الأخضر كما كان" }).click();
  expect(await accent(page)).toEqual(green);
  await page.reload();
  expect(await accent(page)).toEqual(green);
});

test("from the keyboard: round, to the middle, and out again", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await openThemes(page);
  const wheel = wheelOf(page);
  await wheel.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("html")).toHaveAttribute("data-look", "glow");
  // The wheel of the new frame's window has the keyboard: the next arrow goes on.
  await expect(wheel).toBeFocused();
  await expect(wheel).toHaveAttribute("aria-valuenow", "155");
  await page.keyboard.press("ArrowRight");
  await expect(wheel).toHaveAttribute("aria-valuenow", "160");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  await expect(wheel).toHaveAttribute("aria-valuetext", "أبيض، القوة 0٪");
  await page.keyboard.press("ArrowUp");
  await expect(wheel).toHaveAttribute("aria-valuetext", /القوة 10٪$/);
});
