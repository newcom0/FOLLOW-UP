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
