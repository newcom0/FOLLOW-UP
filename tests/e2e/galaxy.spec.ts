import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The galaxy (Yasser, 27 December 2026: "a new theme and a new category of themes… even the nodes show it like travelling
// between planets… make it so advanced, real and realistic").

// A journey between planets takes its seconds, and one graphics card can't draw six galaxies at once: these tests go one
// after another in one browser, which then makes the planets' programs once and not for each test again.
test.describe.configure({ mode: "default", timeout: 90_000 });

const galaxy = (page: Page, design: "nodes" | "dashboard") =>
  page.addInitScript((d) => {
    if (!localStorage.getItem("p3.look")) localStorage.setItem("p3.look", "galaxy");
    localStorage.setItem("p3.theme-reminder", "off");
    localStorage.setItem("p3.celebrations", "off");
    for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, d);
  }, design);
/** The one planet we stand before, and the row of names at the foot. */
const near = (page: Page) => page.locator(".nd-node[data-near]:not([data-kid]) > .nd-circle");
const row = (page: Page) => page.locator(".nd-way-row > button");
const now = (page: Page) => page.locator(".nd-way-now b");
const hub = (page: Page) => page.locator('.nd-node[data-role="hub"] > .nd-circle');
const open = async (page: Page, there = true) => {
  await galaxy(page, "nodes");
  await signInAs(page, /مريم العبيدي/);
  // That opens the projects; the way begins at one's own planet.
  await page.goto("/?at=home");
  if (!there) return;
  await expect(now(page)).toHaveText("1");
  await expect(near(page)).toHaveAttribute("data-node", "me");
};

// "Put the galaxy themes as premium members only" (Yasser, 27 December 2026).
test("it is the special members' theme, says that it is for showcasing, and stays after a reload", async ({ page }) => {
  await page.goto("/login");
  const list = page.getByRole("button", { name: /المظهر|الثيم/ }).first(), theme = page.getByRole("radiogroup", { name: "للأعضاء المميّزين" }).getByRole("radio", { name: "المجرّة" });
  await list.click();
  await expect(theme).toHaveAttribute("aria-disabled", "true");
  await expect(theme).toHaveAccessibleDescription(/للعرض فقط/);
  await theme.click({ force: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-look", /.+/);
  // In a browser that a member used last it opens.
  await page.evaluate(() => localStorage.setItem("p3.member-here", "1"));
  await page.reload();
  await list.click();
  // The note is in one box with its theme, and pressing the note chooses it too.
  await theme.getByText(/للعرض فقط/).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "galaxy");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-look", "galaxy");
  await expect(page.locator(".look-scene canvas").first()).toBeAttached();
});

test("on the map one travels from planet to planet, and sees one at a time", async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  if (isMobile) await row(page).nth(1).click();
  else {
    // One notch of the wheel is one planet, and the arrows go on too.
    await page.mouse.move(600, 380);
    await page.mouse.wheel(0, 100);
  }
  await expect(now(page)).toHaveText("2");
  await expect(near(page)).toHaveCount(1);
  await expect(near(page)).toHaveAttribute("data-node", "dashboard");
  await page.keyboard.press("ArrowDown");
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  await expect(near(page).locator(".nd-tale-name")).toHaveText("المشاريع");
  await expect(near(page).locator(".nd-tale-name")).toBeVisible();
  // Into it, and back out to where we were.
  await near(page).locator(".nd-disc").click();
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  await expect(now(page)).toHaveText("1");
  await page.goBack();
  await expect(hub(page)).toHaveAttribute("data-node", "me");
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  await expect(now(page)).toHaveText("3");
  expect(errors).toEqual([]);
});

// "When I press on a planet, take me inside it" (Yasser, 27 December 2026).
test("a pressed planet is gone into: one stands on its ground, what it holds is in its sky, and back up is space", async ({ page }) => {
  // Three journeys down and up again, each of several seconds.
  test.slow();
  await open(page);
  const ground = page.locator('.nd-node[data-role="hub"][data-below]');
  await row(page).nth(2).click();
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  await expect(ground).toHaveCount(0);
  await near(page).locator(".nd-disc").click();
  await expect(ground.locator("> .nd-circle")).toHaveAttribute("data-node", "projects");
  // Its name is read over the ground, and what stands in the sky is reached as in space.
  await expect(near(page).locator(".nd-tale-name")).toBeVisible();
  // The projects have come: until then the second name is the shared tools, which stand after them a moment later.
  await expect(row(page).nth(1)).toHaveText("منصة الحجز الإلكتروني");
  await row(page).nth(1).click();
  await expect(now(page)).toHaveText("2");
  await expect(near(page).locator(".nd-tale-name")).toBeVisible();
  const first = await near(page).getAttribute("data-node");
  // One of those is a planet too, with a ground of its own.
  await near(page).locator(".nd-disc").click();
  await expect(ground.locator("> .nd-circle")).toHaveAttribute("data-node", first!);
  // The one we go up from is again the one we stand before, in the sky of the same ground.
  await page.goBack();
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await expect(near(page)).toHaveAttribute("data-node", first!);
  await row(page).nth(0).click();
  await expect(ground.locator("> .nd-circle")).toHaveAttribute("data-node", "projects");
  await page.goBack();
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  // At home there is no ground, only space.
  await row(page).nth(0).click();
  await expect(near(page)).toHaveAttribute("data-node", "me");
  await expect(ground).toHaveCount(0);
});

test("on a small screen many words never go over the row of names", async ({ page }) => {
  await open(page);
  await page.goto("/projects/1");
  await expect(hub(page)).toHaveAttribute("data-node", "p1");
  await row(page).nth(1).click();
  await expect(now(page)).toHaveText("2");
  await near(page).locator(".nd-disc").click();
  await expect(hub(page)).toHaveAttribute("data-node", "t1");
  await row(page).nth(1).click();
  await expect(now(page)).toHaveText("2");
  await expect(near(page).locator(".nd-tale-name")).toBeVisible();
  const words = (await near(page).locator(".nd-tale").boundingBox())!, names = (await page.locator(".nd-way-row").boundingBox())!;
  expect(words.y + words.height).toBeLessThanOrEqual(names.y + 1);
});

// "In some places the writing is not right placed" (Yasser, 27 December 2026): where Babylon had put the circles.
test("chosen on an open map, nothing keeps the place it had in the theme before", async ({ page }) => {
  await page.addInitScript(() => localStorage.getItem("p3.look") ?? localStorage.setItem("p3.look", "babylon"));
  await open(page, false);
  await expect(page.locator('.nd-node[data-role="leaf"][data-out]').first()).toBeAttached();
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: "المجرّة" }).click();
  await page.keyboard.press("Escape");
  await expect(now(page)).toHaveText("1");
  await row(page).nth(1).click();
  await expect(near(page)).toHaveAttribute("data-node", "dashboard");
  await near(page).press("Enter");
  await expect(hub(page)).toHaveAttribute("data-node", "dashboard");
  await row(page).nth(1).click();
  await expect(now(page)).toHaveText("2");
  await expect(near(page)).toHaveCount(1);
  const [circle, middle] = await Promise.all([near(page), page.locator(".nd-world")].map((l) => l.evaluate((e) => [e.getBoundingClientRect().x, e.getBoundingClientRect().y].map(Math.round))));
  expect(circle).toEqual(middle);
});

test("the words stand beside the planet, on the screen, at every stop", async ({ page }) => {
  await open(page);
  const { width, height } = page.viewportSize()!;
  for (let i = 1; i < (await row(page).count()); i += 2) {
    await row(page).nth(i).click();
    await expect(now(page)).toHaveText(String(i + 1));
    const name = near(page).locator(".nd-tale-name");
    await expect(name).toBeVisible();
    const box = (await name.boundingBox())!;
    expect(box.x).toBeGreaterThan(-20);
    expect(box.x + box.width).toBeLessThan(width + 20);
    expect(box.y + box.height).toBeLessThan(height);
  }
});

test("a planet is taken in the hand and let go on the finished ones: it asks first", async ({ page, isMobile }) => {
  test.skip(isMobile, "with a mouse");
  await open(page);
  await page.goto("/projects/1");
  await expect(hub(page)).toHaveAttribute("data-node", "p1");
  await expect(near(page)).toHaveAttribute("data-node", "p1");
  await row(page).nth(1).click();
  await expect(now(page)).toHaveText("2");
  await expect(near(page)).toHaveCount(1);
  const from = (await near(page).locator(".nd-disc").boundingBox())!, [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 10, { steps: 5 });
  await expect(page.locator(".nd-map[data-carry]")).toBeAttached();
  await page.waitForTimeout(500);
  const to = (await page.locator('.nd-node[data-takes][data-role="leaf"] > .nd-circle > .nd-disc').boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await expect(page.locator(".nd-node[data-over]")).toBeAttached();
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toContainText("إكمال المحور");
  await expect(page.locator(".nd-map[data-carry]")).toHaveCount(0);
});

test("without a graphics card there are still planets, and everything opens", async ({ page }) => {
  await page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (own as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof own;
  });
  await open(page);
  await expect(page.locator(".nd-globes")).toHaveCount(0);
  await row(page).nth(2).click();
  await expect(near(page)).toHaveAttribute("data-node", "projects");
  await near(page).locator(".nd-disc").click();
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await expect(near(page)).toHaveAttribute("data-node", "projects");
});

test("with less motion nothing flies: the next planet is simply there", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  if (isMobile) await row(page).nth(1).click();
  else {
    await page.mouse.move(600, 380);
    await page.mouse.wheel(0, 100);
  }
  await expect(near(page)).toHaveAttribute("data-node", "dashboard", { timeout: 1500 });
  await near(page).locator(".nd-disc").click();
  await expect(hub(page)).toHaveAttribute("data-node", "dashboard");
  await expect(near(page)).toHaveAttribute("data-node", "dashboard");
});

test("the dashboard is there in it too, on a sheet that can be read", async ({ page }) => {
  await galaxy(page, "dashboard");
  await signInAs(page, /مريم العبيدي/);
  await expect(page.locator(".nb-sheet")).toBeVisible();
  // Not glass: the clouds never show through the words.
  await expect(page.locator(".nb-sheet")).toHaveCSS("background-color", "rgb(17, 20, 48)");
});
