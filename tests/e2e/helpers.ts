import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";

/** A day so many days from today, as a date field takes it: a fixed one in a test is in the past one day, and then refused. */
export function dayFromNow(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

/**
 * A browser without a graphics card: a scene draws something simpler. For a test that wears the galaxy theme but is not
 * about its sky. Its programs take the card seconds to make, and a page closed in the middle of that leaves the whole
 * browser waiting: the next test stood still on its sign-in page for 27 seconds (2 January 2027).
 */
export const withoutCard = (page: Page) =>
  page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string, how?: unknown) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, how?: unknown) {
      return kind.startsWith("webgl") ? null : own.call(this, kind, how);
    } as never;
  });

/** Signs in with a demo account's one-tap button (the demo build only) and opens the projects page. */
export async function signInAs(page: Page, name: string | RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

/**
 * Every sign-in opens on the person's first page (Yasser, 21 December 2026: "always when sign in make it show the main
 * page"): the numbers for whoever has them, the map's home in the Nodes map. From there this opens the projects, as a
 * person would.
 */
export async function toThePage(page: Page) {
  const html = page.locator("html");
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  // The sign-in page is in the Nodes look too, so the design is the person's only once their own page is drawn.
  await expect(page.locator(".nodes-panel, .nb-panel").first()).toBeAttached({ timeout: 20_000 });
  if ((await html.getAttribute("data-design")) === "nodes") {
    // It never stands quite still, so no click() that waits for that.
    await page.locator('.nd-circle[data-node="projects"]').dispatchEvent("click");
    return expect(page).toHaveURL(/localhost:\d+\/$/);
  }
  // Whoever has no numbers is on the projects already (the admin has no menu item for them).
  const title = page.locator("main h1").first();
  await expect(title).toBeVisible({ timeout: 20_000 });
  if (/^(المشاريع|Projects)$/.test((await title.textContent())!.trim())) return;
  await (await menuLink(page, (await html.getAttribute("lang")) === "en" ? "Projects" : "المشاريع")).click();
}

/**
 * A page's link in the main menu: the side menu on a computer, the bar along the bottom on a phone. A page the phone's
 * bar has no room for is in the window that its last button ("all pages") opens.
 */
export async function menuLink(page: Page, name: string) {
  const menu = page.getByRole("navigation", { name: /^(القائمة الرئيسية|Main menu)$/ });
  await expect(menu).toBeVisible({ timeout: 20_000 });
  const link = menu.getByRole("link", { name, exact: true });
  if (await link.isVisible()) return link;
  await menu.getByRole("button", { name: /^(كل الصفحات|All pages)$/ }).click();
  return page.getByRole("dialog", { name: /^(كل الصفحات|All pages)$/ }).getByRole("link", { name, exact: true });
}

/**
 * Opens a message's menu as a person does: the right button on a computer, a tap on a phone. `row` is its list item.
 */
export async function messageMenu(row: Locator) {
  const page = row.page();
  const bubble = row.locator(".cm-bubble").first();
  await bubble.scrollIntoViewIfNeeded();
  // Its lower edge: over a message's text there can be a quote, a link or a picture, which a press opens.
  const { width, height } = (await bubble.boundingBox())!;
  const position = { x: width * 0.6, y: height - 3 };
  if (await page.evaluate(() => matchMedia("(hover: none)").matches)) await bubble.tap({ position });
  else await bubble.click({ button: "right", position });
  return page.getByRole("menu", { name: /^(خيارات الرسالة|Message options)$/ });
}

/** Reacts to a message with one of the quick emoji. */
export async function reactTo(row: Locator, emoji: string) {
  await messageMenu(row);
  await row.page().getByRole("group", { name: "اختر تفاعلاً" }).getByRole("button", { name: emoji, exact: true }).click();
}

/** Waits until the page has landed: its parts come in when it opens, so measure after that. */
export async function settled(page: Page) {
  await page.waitForFunction(() =>
    // One that follows a scroll bar (the fade at the foot of the board's columns) never ends, and moves nothing by itself.
    document.getAnimations().every((a) => a.playState !== "running" || a.timeline !== document.timeline || a.effect?.getTiming().iterations === Infinity),
  );
}

/** Opens "More" on a project's page: its settings, its name, its leader, ending it. */
export const moreTools = (page: Page) => page.getByRole("button", { name: "المزيد", exact: true }).click();

/** Opens a task from its card on the board. Not in its middle: the reason a task stopped may be there, which opens itself. */
export const openCard = (card: Locator) => card.click({ position: { x: 90, y: 14 } });

/** The window that shows a PDF, called `title`, once the file is in it (a browser with no PDF viewer says so instead). */
export async function pdfWindow(page: Page, title: string): Promise<Locator> {
  const box = page.getByRole("dialog", { name: title, exact: true });
  await expect(box.locator('iframe[src^="blob:"]').or(box.getByText("هذا المتصفح لا يعرض ملفات PDF"))).toBeVisible();
  return box;
}

/** Presses the window's Download button: the file's name and bytes. The site stays where it is. */
export async function downloadFrom(page: Page, box: Locator) {
  const address = page.url();
  const wait = page.waitForEvent("download");
  await box.getByRole("button", { name: "نزّل", exact: true }).click();
  const got = await wait;
  expect(page.url()).toBe(address);
  return { name: got.suggestedFilename(), bytes: readFileSync(await got.path()) };
}

/** Opens the site's right-click menu on this: it is there a moment after the page itself. */
export async function openMenu(target: Locator, position?: { x: number; y: number }) {
  await expect(async () => {
    // What stands still nowhere (the map) gets the press itself.
    if (position) await target.click({ button: "right", position });
    else await target.dispatchEvent("contextmenu", { button: 2, clientX: 300, clientY: 300 });
    await expect(target.page().getByRole("menu")).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 15_000 });
}

/** Zainab has no one-tap button (the login page shows one account per job), so she signs in with the form. */
export async function signInAsZainab(page: Page) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}
