import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The panel of a person's own shortcuts (the CEO, 30 December 2026, TSK-1558).
const panel = (page: Page) => page.getByRole("navigation", { name: "اختصاراتي" });
const chooser = (page: Page) => page.getByRole("dialog", { name: "اختصاراتي" });
const openFromMenu = async (page: Page) => {
  await page.getByRole("button", { name: /^حسابي/ }).click();
  await page.getByRole("menuitem", { name: "لوحة اختصاراتي" }).click();
  await expect(chooser(page)).toBeVisible();
};

test("a chat with a team and a page on the panel: one press from anywhere, also after coming back; renamed, moved, removed", async ({ page, isMobile }) => {
  await signInAs(page, /أحمد كريم/);
  await expect(panel(page)).toHaveCount(0);
  await openFromMenu(page);
  const find = chooser(page).getByRole("textbox", { name: "ابحث عمّا تضيفه" });
  await find.fill("us:مصطفى");
  await chooser(page).getByRole("button", { name: "أضف محادثة مصطفى جواد" }).click();
  // The server gives the chat a moment later, and it takes its place on the panel then.
  await expect(chooser(page).getByRole("button", { name: "أزل «مصطفى جواد»" })).toBeVisible();
  await find.fill("الإعلانات");
  await chooser(page).getByRole("button", { name: "أضف الإعلانات" }).click();
  await expect(chooser(page).getByRole("button", { name: "أضف الإعلانات" })).toBeDisabled();

  // Its own name, and its place.
  await chooser(page).getByRole("button", { name: "سمِّ «مصطفى جواد» باسم آخر" }).click();
  await chooser(page).getByRole("textbox", { name: "اسم الاختصار" }).fill("قائد التطوير");
  await chooser(page).getByRole("textbox", { name: "اسم الاختصار" }).press("Enter");
  await chooser(page).getByRole("button", { name: "قدّم «الإعلانات»" }).click();
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("link")).toHaveText([/الإعلانات/, /قائد التطوير/]);

  await page.reload();
  await panel(page).getByRole("link", { name: /قائد التطوير/ }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  if (isMobile) await page.goto("/announcements"); // an open chat has the phone's whole screen
  else await page.keyboard.press("Escape");

  if (!isMobile) {
    // The first nine have a key of their own.
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("1");
    await expect(page).toHaveURL(/\/announcements/);
  }
  await panel(page).getByRole("button", { name: "عدّل اختصاراتي" }).click();
  await chooser(page).getByRole("button", { name: "أزل «الإعلانات»" }).click();
  await chooser(page).getByRole("button", { name: "أزل «قائد التطوير»" }).click();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

test("the page one is on goes on the panel, as it is", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await openFromMenu(page);
  await chooser(page).getByRole("button", { name: "أضف الصفحة التي خلف هذه النافذة" }).click();
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("link")).toHaveCount(1);
  await page.goto("/announcements");
  await panel(page).getByRole("link").click();
  await expect(page).toHaveURL(/\/projects\/1/);
  // Nobody else has it.
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("p3.tiles."))).then((keys) => expect(keys).toHaveLength(1));
});

/** The panel as this person left it: the overview, the chats and a project. */
async function withPanel(page: Page, more = 0) {
  await page.addInitScript((more) => {
    const own = [["/overview", "page", "نظرة عامة"], ["/chat", "page", "المحادثات"], ["/projects/1", "project", "مشروعي"], ...Array.from({ length: more }, (_, i) => [`/projects/${i + 2}`, "project", `مشروع ${i + 2}`])];
    localStorage.setItem("p3.tiles.1", JSON.stringify(own.map(([href, kind, title]) => ({ href, kind, title }))));
  }, more);
  await signInAs(page, /مريم العبيدي/);
}

// Yasser, 30 December 2026: "when I'm in one of these and I press it again I should go back to the main page".
for (const design of ["nodes", "dashboard"] as const) {
  test(`pressed again where it leads, a shortcut goes back to the main page (${design})`, async ({ page, isMobile }) => {
    await page.addInitScript((d) => localStorage.setItem("p3.design.1", d), design);
    await withPanel(page);
    const main = design === "nodes" ? /\/\?at=home$/ : /\/dashboard$/;
    await page.goto("/announcements");
    const overview = panel(page).getByRole("link", { name: /نظرة عامة/ });
    await overview.click();
    await expect(page).toHaveURL(/\/overview$/);
    await expect(overview).toHaveAttribute("aria-current", "page");
    await overview.click();
    await expect(page).toHaveURL(main);
    if (isMobile) return;
    // The same with its key; and from one chat the chats come first.
    await page.goto("/chat/t-1");
    await expect(panel(page).getByRole("link", { name: /المحادثات/ })).toHaveAttribute("aria-current", "page");
    await page.locator("body").press("2");
    await expect(page).toHaveURL(/\/chat$/);
    await page.locator("body").press("2");
    await expect(page).toHaveURL(main);
  });
}

// "when activating it, it should create a new main node, and what I put there it shows".
test("on the map they are a main circle of their own", async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem("p3.design.1", "nodes"));
  await withPanel(page, 6);
  await page.goto("/?at=home");
  const own = page.locator('.nd-node[data-path="me/shortcuts"]');
  if (isMobile) {
    // No room beside the ring: one circle like the others, with all of them inside.
    await own.locator("> .nd-circle").click();
    await expect(page).toHaveURL(/at=shortcuts/);
    await expect(own.getByRole("link", { name: /مشروعي/ })).toBeVisible();
    return;
  }
  await expect(own).toHaveAttribute("data-role", "second");
  await expect(panel(page)).toBeHidden();
  // At the left of the person, and the overview at the right.
  const x = async (path: string) => (await page.locator(`.nd-node[data-path="${path}"] > .nd-circle`).boundingBox())!.x;
  await expect(async () => expect(await x("me/shortcuts")).toBeLessThan((await x("me")) - 150)).toPass();
  expect(await x("me/overview")).toBeGreaterThan((await x("me")) + 150);
  await own.getByRole("link", { name: /البقية/ }).click();
  await expect(page).toHaveURL(/at=shortcuts/);
  await own.getByRole("link", { name: /مشروع 7/ }).click();
  await expect(page).toHaveURL(/\/projects\/7/);
});

test("the main circle comes with the first shortcut that is chosen", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has them in the strip and in one circle");
  await page.addInitScript(() => localStorage.setItem("p3.design.1", "nodes"));
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/?at=home");
  const own = page.locator('.nd-node[data-path="me/shortcuts"]');
  await expect(page.locator('.nd-node[data-path="me/overview"]')).toHaveCount(1);
  await expect(own).toHaveCount(0);
  await page.getByRole("button", { name: "اصنع لوحة اختصاراتك" }).click();
  await chooser(page).getByRole("button", { name: "أضف الإعلانات" }).click();
  await page.keyboard.press("Escape");
  await expect(own.getByRole("link", { name: /الإعلانات/ })).toBeVisible();
  await own.getByRole("button", { name: /أضف أو عدّل/ }).click();
  await chooser(page).getByRole("button", { name: "أزل «الإعلانات»" }).click();
  await page.keyboard.press("Escape");
  await expect(own).toHaveCount(0);
});

test("all the kinds of the search are in sight with a mouse, and a finger reaches them", async ({ page, isMobile }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/announcements");
  await page.getByRole("button", { name: /بحث/ }).first().click();
  const kinds = page.getByRole("group", { name: "نوع النتائج" });
  const last = kinds.getByRole("button", { name: /الإعلانات/ });
  if (!isMobile) expect(await kinds.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
});
