import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Who is online (Yasser, 27 December 2026: "an online offline system like the one in Discord… if the site is closed the
// member won't appear online"), and the projects each one works on today. Two people here are two tabs of one browser.

test.skip(({ isMobile }) => !!isMobile, "two people side by side: a computer");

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
/** Sara's row in Ahmed's new-message list: every colleague with their status. */
const sara = (page: Page) => page.getByRole("dialog").getByRole("button", { name: /سارة علي/ }).getByRole("img", { name: /^(متصل|غير متصل|بعيد عن الجهاز|عدم الإزعاج)$/ });
async function watchSara(page: Page) {
  await page.goto("/chat");
  await page.getByRole("button", { name: "محادثة خاصة جديدة" }).click();
  await expect(sara(page)).toBeVisible();
}
async function choose(page: Page, status: string) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /حالتي/ }).click();
  await page.getByRole("menuitemradio", { name: status }).first().click();
  await expect(page.getByRole("menuitem", { name: /حالتي/ })).toContainText(status);
  await page.keyboard.press("Escape");
}

test("the others see each status at once, and offline when the site is closed or left", async ({ page, context }) => {
  test.slow();
  await signInAs(page, /أحمد/);
  let hers = await second(context, /سارة/);
  await watchSara(page);
  await expect(sara(page)).toHaveAccessibleName("متصل");
  await choose(hers, "عدم الإزعاج");
  await expect(sara(page)).toHaveAccessibleName("عدم الإزعاج");
  await choose(hers, "غير ظاهر");
  await expect(sara(page)).toHaveAccessibleName("غير متصل");
  await choose(hers, "متصل");
  await expect(sara(page)).toHaveAccessibleName("متصل");
  // The site closed.
  await hers.close();
  await expect(sara(page)).toHaveAccessibleName("غير متصل");
  // Open again, then signed out with the page still there.
  hers = await second(context, /سارة/);
  await expect(sara(page)).toHaveAccessibleName("متصل");
  await hers.getByRole("button", { name: /حسابي/ }).click();
  await hers.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await expect(sara(page)).toHaveAccessibleName("غير متصل");
});

test("idle by itself after five minutes with nothing done, and online at the next move", async ({ page }) => {
  await page.clock.install();
  await signInAs(page, /سارة/);
  const mine = page.getByRole("button", { name: /حسابي/ }).locator("[data-status]");
  await expect(mine).toHaveAttribute("data-status", "online");
  await page.clock.runFor(4 * 60_000);
  await expect(mine).toHaveAttribute("data-status", "online");
  await page.clock.runFor(90_000);
  await expect(mine).toHaveAttribute("data-status", "idle");
  await page.mouse.move(300, 300);
  await expect(mine).toHaveAttribute("data-status", "online");
});

test("do not disturb: a new message counts, and nothing rings or pops up", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.addInitScript(() => {
    const w = window as unknown as { rang: number };
    w.rang = 0;
    ServiceWorkerRegistration.prototype.showNotification = async () => void w.rang++;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      createOscillator() {
        w.rang++;
        return super.createOscillator();
      }
    };
  });
  await signInAs(page, /سارة/);
  const rang = () => page.evaluate(() => (window as unknown as { rang: number }).rang);
  const other = await context.newPage();
  await other.goto("/offline.html");
  const write = (body: string) =>
    other.evaluate((body) => {
      const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
      saved.db.messages.push({ id: ++saved.db.seq.message, chat: "p-1", author_id: 2, body, mentions: [], created_at: new Date().toISOString() });
      localStorage.setItem("p3.mock.db", JSON.stringify(saved));
      new BroadcastChannel("p3-live").postMessage("changed");
    }, body);
  await page.bringToFront();
  await choose(page, "عدم الإزعاج");
  // Its first look only learns what is there.
  await page.waitForTimeout(1500);
  await write("هادئة");
  await page.waitForTimeout(2500);
  expect(await rang()).toBe(0);
  // Online again, the next one rings: the silence was the status.
  await choose(page, "متصل");
  await write("مسموعة");
  await expect.poll(rang).toBeGreaterThan(0);
});

test("my projects today: chosen from the top bar, and seen by the project's people", async ({ page, context }) => {
  test.slow();
  await signInAs(page, /سارة/);
  await page.getByRole("button", { name: /^مشاريعي اليوم/ }).click();
  const box = page.getByRole("dialog", { name: "على ماذا تعمل اليوم؟" });
  const booking = box.getByRole("checkbox", { name: /منصة الحجز/ });
  await booking.setChecked(false);
  await box.getByRole("button", { name: "حفظ" }).click();
  await expect(box).toBeHidden();
  await expect(page.getByRole("button", { name: /^مشاريعي اليوم: 0/ })).toBeVisible();

  const boss = await second(context, /مريم/);
  await boss.goto("/overview?project=1");
  const day = boss.getByRole("dialog", { name: "منصة الحجز الإلكتروني" });
  const on = day.getByRole("listitem").filter({ hasText: "سارة علي" }).filter({ has: boss.getByRole("img") });
  await expect(day.getByText("يعمل عليه اليوم")).toBeVisible();
  await expect(on).toHaveCount(0);
  await page.getByRole("button", { name: /^مشاريعي اليوم/ }).click();
  await booking.setChecked(true);
  await box.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("button", { name: /^مشاريعي اليوم: 1/ })).toBeVisible();
  await expect(on.first()).toBeVisible();
});
