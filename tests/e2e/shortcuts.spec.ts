import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The smart search and the keyboard's shortcuts (the CEO, 30 December 2026, TSK-1557).
const searchLine = (page: Page) => page.getByRole("combobox", { name: /ابحث عن صفحة/ });
const openSearch = async (page: Page) => {
  await page.getByRole("button", { name: /^بحث/ }).first().click();
  await expect(searchLine(page)).toBeFocused();
};
const keysWindow = (page: Page) => page.getByRole("dialog", { name: "اختصارات لوحة المفاتيح" });

test("the search: the first letters of a name, one kind by its short word or its button, and straight to a chat", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await openSearch(page);
  // Each word's first letter, in either language, whatever the page's.
  for (const typed of ["مج", "mj"]) {
    await searchLine(page).fill(typed);
    await expect(page.getByRole("option", { name: /^مصطفى جواد/ })).toBeVisible();
  }
  // "us:" is people only; a button writes the same.
  await searchLine(page).fill("us:م");
  await expect(page.getByRole("option", { name: /^مصطفى جواد/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /^المشاريع/ })).toHaveCount(0);
  const kinds = page.getByRole("group", { name: "نوع النتائج" });
  await expect(kinds.getByRole("button", { name: /^الأشخاص/ })).toHaveAttribute("aria-pressed", "true");
  await kinds.getByRole("button", { name: /^المشاريع/ }).click();
  await expect(searchLine(page)).toHaveValue("pro:م");
  await searchLine(page).fill("pro:");
  const first = page.getByRole("option").first();
  await expect(first).toContainText("PRJ-");
  // Its chat, without its page.
  await page.getByRole("button", { name: /^محادثة / }).first().click();
  await expect(page).toHaveURL(/\/chat\/p-\d+$/);
});

test.describe("with a keyboard", () => {
  test.skip(({ isMobile }) => isMobile, "a phone has no keys");

  test("G and a letter goes to a page; what may follow is shown; Escape takes it back", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.keyboard.press("g");
    const next = page.getByRole("status").filter({ hasText: "المحادثات" });
    await expect(next).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(next).toHaveCount(0);
    await page.keyboard.press("g");
    await page.keyboard.press("c");
    await expect(page).toHaveURL(/\/chat/);
  });

  test("Ctrl+C opens the chat of the project in front of one, and still copies selected words", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    const title = page.locator("h1").first();
    await expect(title).toBeVisible();
    await title.selectText();
    await page.keyboard.press("Control+C");
    await expect(page).toHaveURL(/\/projects\/1/);
    await page.evaluate(() => getSelection()!.removeAllRanges());
    await page.keyboard.press("Control+C");
    await expect(page).toHaveURL(/\/chat\/p-1$/);
  });

  test("Ctrl+C on a person's profile opens the chat with them; Ctrl+Enter does it from the search", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/people/5");
    await expect(page.getByRole("heading", { name: "سارة علي" }).first()).toBeVisible();
    await page.keyboard.press("Control+C");
    await expect(page).toHaveURL(/\/chat\/d-\d+/);
    await page.keyboard.press("Control+K");
    await searchLine(page).fill("us:مصطفى");
    await expect(page.getByRole("option", { name: /^مصطفى جواد/ })).toBeVisible();
    await searchLine(page).press("Control+Enter");
    await expect(page.getByRole("dialog", { name: "بحث سريع" })).toHaveCount(0);
    await expect(page.locator("main").getByText("مصطفى جواد").first()).toBeVisible();
  });

  test("J puts a letter on every button, and its letter presses it; also inside a window", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    const letters = page.locator(".key-letters");
    const wordOn = (name: RegExp) =>
      page.evaluate((source) => {
        const el = [...document.querySelectorAll<HTMLElement>("a[href], button")].filter((x) => x.offsetParent && new RegExp(source).test(x.getAttribute("aria-label") ?? x.textContent ?? "")).at(-1)!;
        const r = el.getBoundingClientRect();
        const all = [...document.querySelectorAll<HTMLElement>(".key-letters b")];
        return all.find((b) => { const x = parseFloat(b.style.left), y = parseFloat(b.style.top); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; })?.textContent ?? null;
      }, name.source);
    await page.keyboard.press("j");
    await expect(letters).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(letters).toHaveCount(0);
    await page.keyboard.press("j");
    await expect(letters).toBeVisible();
    const word = await wordOn(/^الإشعارات/);
    expect(word).toMatch(/^[A-Z]{1,2}$/);
    for (const letter of word!) await page.keyboard.press(letter.toLowerCase());
    await expect(page.getByRole("dialog", { name: /الإشعارات/ })).toBeVisible();
    await expect(letters).toHaveCount(0);
  });

  test("the window of the shortcuts: seen from the search, and a person's own keys, kept and put back", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.keyboard.press("Control+K");
    await page.getByRole("button", { name: "اختصارات لوحة المفاتيح" }).click();
    const row = keysWindow(page).getByRole("button", { name: "المحادثات: غيّر الاختصار" });
    await row.click();
    await page.keyboard.press("Control+Shift+Y");
    await expect(row).toContainText("Y");
    // Keys that belong to something else are taken only when it is said so.
    const search = keysWindow(page).getByRole("button", { name: "ابحث عن أي شيء: غيّر الاختصار" });
    await search.click();
    await page.keyboard.press("j");
    await expect(keysWindow(page).getByText(/وستبقى بلا مفتاح/)).toBeVisible();
    await keysWindow(page).getByRole("button", { name: "استعملها هنا" }).click();
    await expect(search).toContainText("J");
    await page.keyboard.press("Escape");
    await expect(keysWindow(page)).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
    await page.keyboard.press("j");
    await expect(searchLine(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+Shift+Y");
    await expect(page).toHaveURL(/\/chat/);

    await page.keyboard.press("?");
    await keysWindow(page).getByRole("button", { name: "أعد كل الاختصارات كما كانت" }).click();
    await expect(keysWindow(page).getByRole("button", { name: "المحادثات: غيّر الاختصار" })).toContainText("G");
  });
});
