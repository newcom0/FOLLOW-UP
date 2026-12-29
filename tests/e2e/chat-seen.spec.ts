import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

// Who has seen a special member's messages (docs/backend.md section 11e). In #عام, Ahmed, Mustafa and Ali have read
// Sara's messages; Zainab hasn't opened it yet.

/** Sara in a new tab of the same browser (the same demo data): the demo keeps a session per tab. */
async function saraTab(context: BrowserContext) {
  const tab = await context.newPage();
  await tab.goto("/login");
  await tab.evaluate(() => {
    localStorage.removeItem("p3.session");
    sessionStorage.clear();
  });
  await signInAs(tab, /سارة علي/);
  return tab;
}

async function signInAsZainab(page: Page) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

test("Sara sees who has seen her message and who hasn't yet", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const mine = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "رائع، شكراً أحمد." });
  await mine.getByRole("button", { name: "رآها 3 من 4: من رأى الرسالة" }).click();
  const who = page.getByRole("dialog", { name: "من رأى الرسالة" });
  const seen = who.getByRole("region", { name: "رآها" });
  const waiting = who.getByRole("region", { name: "لم يرَها بعد" });
  await expect(seen.getByText("أحمد كريم")).toBeVisible();
  await expect(seen.getByText("مصطفى جواد")).toBeVisible();
  await expect(seen.getByText("علي حسين")).toBeVisible();
  await expect(waiting.getByText("زينب فاضل")).toBeVisible();
  // Others' messages have no mark: only your own.
  const ahmed = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "أهلاً بالجميع" });
  await expect(ahmed.getByRole("button", { name: /من رأى الرسالة/ })).toHaveCount(0);
});

test("Zainab (not a member) sees no marks on her messages; once she has read the channel, Sara's say everyone", async ({ page, context }) => {
  await signInAsZainab(page);
  await page.goto("/chat/c-1");
  await page.getByLabel("اكتب رسالة").fill("قرأت كل شيء، شكراً.");
  await page.getByRole("button", { name: "أرسل" }).click();
  const hers = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "قرأت كل شيء، شكراً." });
  await expect(hers).toBeVisible();
  await expect(page.getByRole("button", { name: /من رأى الرسالة/ })).toHaveCount(0);

  const sara = await saraTab(context);
  await sara.goto("/chat/c-1");
  const mine = sara.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "رائع، شكراً أحمد." });
  await expect(mine.getByRole("button", { name: "رآها الجميع: من رأى الرسالة" })).toBeVisible();
});
