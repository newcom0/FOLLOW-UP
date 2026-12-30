import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The CEO, 29 December 2026: "from the chat, or when I open any person, the option to chat with them shows; and an option
// like a vibration, that tells them I am talking to them, with emoji" (TSK-1506, TSK-1507), and the chat of a project
// beside it (TSK-1501). Two people here are two tabs of one browser.

async function second(context: BrowserContext, name: RegExp) {
  const page = await context.newPage();
  await page.goto("/offline.html");
  await page.evaluate(() => {
    localStorage.removeItem("p3.session");
    sessionStorage.clear();
  });
  await signInAs(page, name);
  return page;
}
const pop = (page: Page) => page.locator(".nudge-pop");
const box = (page: Page) => page.getByRole("textbox", { name: /اكتب رسالة/ }).last();

test("from someone's profile: their screen shakes, says who and what, and opens the chat", async ({ page, context, isMobile }) => {
  test.skip(!!isMobile, "two people side by side: a computer");
  test.slow();
  await signInAs(page, /أحمد كريم/);
  const hers = await second(context, /سارة علي/);
  await hers.keyboard.press("Control+K");
  await expect(hers.getByRole("dialog", { name: "بحث سريع" })).toBeVisible();
  await page.goto("/people/5");
  await page.getByRole("button", { name: "تنبيه", exact: true }).click();
  await page.getByRole("button", { name: "انتباه" }).click();
  await expect(page.getByText(/أُرسل التنبيه إلى سارة علي/)).toBeVisible();
  // One at a time.
  await expect(page.getByRole("button", { name: "أُرسل التنبيه", exact: true })).toBeDisabled();

  await expect(pop(hers)).toBeVisible();
  await expect(pop(hers)).toContainText("انتباه");
  await expect(pop(hers)).toContainText("أحمد كريم");
  await expect(pop(page)).toHaveCount(0);
  // The search she had open doesn't stay over the chat.
  await pop(hers).getByRole("button", { name: "افتح المحادثة" }).click();
  await expect(hers).toHaveURL(/\/chat\/d-/);
  await expect(hers.getByRole("dialog", { name: "بحث سريع" })).toHaveCount(0);
  await expect(pop(hers)).toHaveCount(0);
  await expect(hers.locator(".cm-nudge")).toHaveText(/تنبيه لك: انتباه/);

  // She answers with one from the chat, and he stands in that chat: it only shows for a moment.
  await page.getByRole("button", { name: "محادثة", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  await expect(page.locator(".cm-nudge")).toHaveCount(1);
  await hers.getByRole("button", { name: "نبّه أحمد كريم" }).click();
  await hers.getByRole("button", { name: "أهلاً" }).click();
  await expect(hers.locator(".cm-nudge")).toHaveCount(2);
  await expect(page.locator(".cm-nudge")).toHaveCount(2);
  await expect(pop(page)).toHaveAttribute("data-here", "true");
  await expect(pop(page)).toHaveCount(0);
});

test("over a window: the chat does not open behind it", async ({ page, context, isMobile }) => {
  test.skip(!!isMobile, "two people side by side: a computer");
  test.slow();
  await signInAs(page, /سارة علي/);
  const his = await second(context, /أحمد كريم/);
  await his.goto("/chat");
  await his.getByRole("button", { name: "محادثة خاصة جديدة" }).click();
  const window = his.locator("dialog:modal");
  await expect(window).toBeVisible();
  await page.goto("/people/2");
  await page.getByRole("button", { name: "تنبيه", exact: true }).click();
  await page.getByRole("button", { name: "سؤال" }).click();
  await expect(pop(his)).toContainText("سارة علي");
  await pop(his).getByRole("button", { name: "افتح المحادثة" }).click();
  await expect(his).toHaveURL(/\/chat\/d-/);
  await expect(window).toHaveCount(0);
  await expect(pop(his)).toHaveCount(0);
  await expect(his.locator(".cm-nudge")).toHaveText(/سؤال/);
});

test("a person who asked not to be disturbed gets it as a message only", async ({ page, context, isMobile }) => {
  test.skip(!!isMobile, "two people side by side: a computer");
  test.slow();
  await signInAs(page, /أحمد كريم/);
  const hers = await second(context, /سارة علي/);
  await hers.getByRole("button", { name: /حسابي/ }).click();
  await hers.getByRole("menuitem", { name: /حالتي/ }).click();
  await hers.getByRole("menuitemradio", { name: "عدم الإزعاج" }).first().click();
  await expect(hers.getByRole("menuitem", { name: /حالتي/ })).toContainText("عدم الإزعاج");
  await hers.keyboard.press("Escape");
  await page.goto("/people/5");
  await page.getByRole("button", { name: "تنبيه", exact: true }).click();
  await expect(page.getByText(/سارة علي: عدم الإزعاج/)).toBeVisible();
  await page.getByRole("button", { name: "سؤال" }).click();
  await expect(page.getByText(/أُرسل التنبيه إلى سارة علي/)).toBeVisible();
  await hers.goto("/chat");
  await expect(hers.getByText(/^تنبيه/).first()).toBeVisible();
  await expect(pop(hers)).toHaveCount(0);
});

for (const design of ["dashboard", "nodes"])
  test(`from a person's day in the overview too (${design}), with every emoji in reach`, async ({ page }) => {
    await page.addInitScript((d) => {
      for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, d);
    }, design);
    await signInAs(page, /مريم العبيدي/);
    await page.goto("/overview?see=online&person=2");
    await page.getByRole("button", { name: "تنبيه", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "نبّه أحمد كريم" });
    await panel.getByRole("button", { name: "كل الرموز" }).click();
    // Inside the window that holds it, whose edge would cut it.
    const inside = () =>
      panel.evaluate((el) => {
        const window = el.parentElement!.closest("dialog, [data-map-window]")!.getBoundingClientRect();
        return el.getBoundingClientRect().bottom <= window.bottom + 1;
      });
    await expect.poll(inside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await page.getByRole("button", { name: "محادثة", exact: true }).click();
    await expect(page).toHaveURL(/\/chat\/d-/);
  });

test("in a private chat only, and only while nothing is written", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/people/5");
  await page.getByRole("button", { name: "محادثة", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  const nudge = page.getByRole("button", { name: "نبّه سارة علي" });
  await expect(nudge).toBeVisible();
  await nudge.click();
  const panel = page.getByRole("dialog", { name: "نبّه سارة علي" });
  await expect(panel.getByRole("button", { name: "عاجل" })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await box(page).fill("مرحباً");
  await expect(nudge).toHaveCount(0);
  await page.goto("/chat/p-1");
  await expect(box(page)).toBeVisible();
  await expect(page.getByRole("button", { name: /^نبّه/ })).toHaveCount(0);
});

test("a chat search finds people without a chat yet, and opens one", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat");
  await page.getByRole("navigation", { name: "قائمة المحادثات" }).getByRole("searchbox").fill("زينب");
  const people = page.getByRole("region", { name: "ابدأ محادثة" });
  await people.getByRole("button", { name: /زينب فاضل/ }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
});

test("on the map: a project's chat beside it, and each online person's projects beside them", async ({ page }) => {
  await page.addInitScript(() => {
    for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, "nodes");
  });
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/projects/1");
  await page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node="chat"]').dispatchEvent("click");
  await expect(page).toHaveURL(/\/chat\/p-1$/);
  await page.goto("/overview?see=online");
  const sara = page.locator('.nd-node[data-path$="/online/u5"]');
  await expect(sara).toBeAttached({ timeout: 20_000 });
  const project = page.locator('.nd-node[data-path$="/online/u7/p3"] > .nd-circle');
  await expect(project).toHaveAttribute("href", "/projects/3");
  await project.dispatchEvent("click");
  await expect(page).toHaveURL(/\/projects\/3$/);
});

test("the CEO's profile: the chat we already have opens; nobody starts one with the CEO", async ({ page, context }) => {
  test.slow();
  await signInAs(page, /سارة علي/);
  await page.goto("/people/1");
  await expect(page.getByRole("heading", { name: /مريم العبيدي/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "محادثة", exact: true })).toHaveCount(0);

  // The CEO writes to Sara first.
  const ceo = await second(context, /مريم العبيدي/);
  await ceo.goto("/people/5");
  await ceo.getByRole("button", { name: "محادثة", exact: true }).click();
  await expect(ceo).toHaveURL(/\/chat\/d-/);
  await box(ceo).fill("أهلاً سارة");
  await box(ceo).press("Enter");
  await expect(ceo.getByText("أهلاً سارة").first()).toBeVisible();
  await ceo.close();

  // Now that chat is one press away, and Sara may answer in it.
  await page.reload();
  await page.getByRole("button", { name: "محادثة", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  await expect(page.getByText("أهلاً سارة").locator("visible=true").last()).toBeVisible();
  await box(page).fill("أهلاً دكتورة");
  await expect(box(page)).toHaveValue("أهلاً دكتورة");
});
