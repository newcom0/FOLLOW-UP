import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { signInAs, menuLink, withoutCard } from "./helpers";

// Every test starts with celebrations off (playwright.config.ts); these turn them on where they need them.
const turnOn = (page: Page) => page.evaluate(() => localStorage.removeItem("p3.celebrations"));

/**
 * Another person in a new tab of the same browser (the same demo data), with celebrations on. The demo keeps a session
 * per tab; a new tab would open as the last person signed in, so this one forgets it and signs in as `name`.
 */
async function freshTab(context: BrowserContext, name: RegExp) {
  const tab = await context.newPage();
  await tab.goto("/login");
  await tab.evaluate(() => {
    localStorage.removeItem("p3.session");
    localStorage.removeItem("p3.celebrations");
    sessionStorage.clear();
  });
  await signInAs(tab, name);
  return tab;
}

test("the monitor celebrates the development team; a member sees it once, with her words", async ({ page, context }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await (await menuLink(page, "الفرق")).click();
  await page.getByRole("button", { name: "احتفل بفريق" }).click();
  const dialog = page.getByRole("dialog", { name: "احتفل بفريق" });
  await dialog.getByRole("button", { name: "احتفل" }).click();
  await expect(dialog.getByText("اختر فريقاً.")).toBeVisible();
  await dialog.getByLabel("الفريق").selectOption({ label: "فريق التطوير" });
  await dialog.getByText("إنجاز كبير", { exact: true }).click();
  await dialog.getByLabel(/كلمة للفريق/).fill("أطلقتم النسخة الأولى قبل موعدها!");

  // The preview shows what the team will see, then back to the window.
  await dialog.getByRole("button", { name: "معاينة" }).click();
  const preview = page.getByRole("dialog", { name: "إنجاز كبير!" });
  await expect(preview.getByText("«أطلقتم النسخة الأولى قبل موعدها!»")).toBeVisible();
  await preview.getByRole("button", { name: "أغلق المعاينة" }).click();
  await dialog.getByRole("button", { name: "احتفل" }).click();
  await expect(page.getByText(/أُرسل الاحتفال إلى «فريق التطوير»/)).toBeVisible();

  // Mustafa (the team's leader) opens the platform in another tab: the celebration comes by itself.
  const lead = await freshTab(context, /مصطفى جواد/);
  const card = lead.getByRole("dialog", { name: "إنجاز كبير!" });
  await expect(card).toBeVisible();
  await expect(card.getByText("احتفال مع فريق التطوير")).toBeVisible();
  await expect(card.getByText("هدى ناصر")).toBeVisible();
  await card.getByRole("button", { name: "شكراً!" }).click();
  await expect(card).toBeHidden();

  // Seen: it doesn't come back.
  await lead.reload();
  await expect(lead.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  await lead.waitForTimeout(3500);
  await expect(lead.getByRole("dialog", { name: "إنجاز كبير!" })).toBeHidden();
});

test("on her birthday Sara gets a cake; the monitor is reminded today and a week before", async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.goto("/login");
  await turnOn(page);
  await signInAs(page, /سارة علي/);
  const mine = page.getByRole("dialog", { name: "عيد ميلاد سعيد يا سارة!" });
  await expect(mine).toBeVisible();
  await mine.getByRole("button", { name: "شكراً!" }).click();
  await expect(mine).toBeHidden();

  const huda = await freshTab(context, /هدى ناصر/);
  // The two reminders, in whatever order they come. Huda's own 29 February and Zainab's 3 January are fixed days, so
  // near them another reminder may show too: it is closed and the test goes on.
  const wanted = ["اليوم عيد ميلاد سارة علي", "بعد أسبوع: عيد ميلاد مصطفى جواد"];
  const seen: string[] = [];
  const card = huda.getByRole("dialog");
  for (let i = 0; i < 4 && seen.length < wanted.length; i++) {
    await expect(card).toBeVisible();
    const name = (await card.getAttribute("aria-labelledby").then((id) => huda.locator(`[id="${id}"]`).textContent()))?.trim() ?? "";
    if (wanted.includes(name)) seen.push(name);
    await card.getByRole("button", { name: /^(حسناً|شكراً!)$/ }).click();
    await expect(huda.getByRole("dialog", { name })).toBeHidden();
  }
  expect(seen.sort()).toEqual([...wanted].sort());
});

test("celebrations can be turned off in the account menu", async ({ page }) => {
  await page.goto("/login");
  await turnOn(page);
  await signInAs(page, /مصطفى جواد/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  const celebrations = page.getByRole("menuitemcheckbox", { name: "الاحتفالات" });
  await expect(celebrations).toBeChecked();
  await celebrations.click();
  await expect(celebrations).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("p3.celebrations"))).toBe("off");
});

test("a new account made by the monitor gets a welcome card, once a day, in its first week", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/users");
  await page.getByRole("button", { name: "مستخدم جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مستخدم جديد" });
  await dialog.getByLabel("الاسم", { exact: true }).fill("نادية سالم");
  await dialog.getByLabel("البريد الإلكتروني").fill("nadia@demo.test");
  await dialog.getByLabel("الدور").selectOption({ label: "مطوّر" });
  await dialog.getByLabel("كلمة المرور", { exact: true }).fill("Welcome-2026!");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("أُضيف المستخدم.")).toBeVisible();
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();

  // Nadia signs in for the first time, with celebrations on: day 1 of 7.
  await page.goto("/login");
  await turnOn(page);
  await page.getByLabel("البريد الإلكتروني").fill("nadia@demo.test");
  await page.getByLabel("كلمة المرور").fill("Welcome-2026!");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  // First which design she wants (asked once, at a person's first sign-in); the welcome card waits for her answer.
  const card = page.getByRole("dialog", { name: "أهلاً بك في الفريق يا نادية!" });
  const question = page.getByRole("dialog", { name: "كيف تحب أن ترى المنصة؟" });
  await expect(question).toBeVisible({ timeout: 20_000 });
  await expect(card).toHaveCount(0);
  await question.getByRole("button", { name: /لوحة تحكم/ }).click();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card.getByText("أسبوعك الأول · اليوم 1 من 7")).toBeVisible();
  await expect(card.getByRole("link", { name: "ابدأ من مهامي" })).toHaveAttribute("href", "/my-tasks");
  await card.getByRole("button", { name: "شكراً، لنبدأ!" }).click();
  await expect(card).toHaveCount(0);

  // Once a day: opening the site again the same day doesn't show it again.
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog", { name: /أهلاً بك في الفريق/ })).toHaveCount(0);
});

test("people who were already here get no welcome card", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await turnOn(page);
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog", { name: /أهلاً بك في الفريق/ })).toHaveCount(0);
});

// Yasser, 27 December 2026: "when those celebrations show up the background and the theme are gone, it's only white or black".
for (const look of ["christmas", "cyberpunk", "noir", "iraq", "galaxy"]) {
  test(`the ${look} theme stays in sight behind a celebration, and its card is a window of the theme`, async ({ page }) => {
    await page.addInitScript((l) => {
      localStorage.removeItem("p3.celebrations");
      localStorage.setItem("p3.look", l);
      localStorage.setItem("p3.member-here", "1");
    }, look);
    if (look === "galaxy") await withoutCard(page);
    await signInAs(page, /مريم العبيدي/);
    const cover = page.locator(".cel-dialog[open]");
    await expect(cover).toBeVisible();
    await expect(page.locator(".look-scene canvas").first()).toBeVisible();
    // The celebration covers the whole screen: nothing of it may be painted but its card.
    await expect(cover).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(cover).toHaveCSS("background-image", "none");
    await expect(cover).toHaveCSS("border-top-width", "0px");
    const paint = await cover.locator(".cel-card").evaluate((card) => {
      const { backgroundColor, backgroundImage } = getComputedStyle(card);
      return backgroundColor + backgroundImage;
    });
    expect(paint).not.toBe("rgba(0, 0, 0, 0)none");
  });
}
