import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The CEO's circle at home says how many requests have no answer yet (Yasser, 31 December 2026: "here the CEO should see a
// number of requests that he didn't answer").
const asSomeoneElse = async (page: Page, who: RegExp) => {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: who }).click();
  await expect(page).not.toHaveURL(/\/login/);
};

test("a request that reached the CEO is counted on the circle until it is answered, also after it was read", async ({ page }) => {
  test.setTimeout(150_000);
  await signInAs(page, /سارة علي/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إداري");
  await page.getByLabel("العنوان").fill("كرسي جديد");
  await page.getByLabel("الطلب").fill("تفاصيل الطلب.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText("كرسي جديد")).toBeVisible();

  await page.evaluate(() => localStorage.setItem("p3.design.1", "nodes"));
  const circle = page.locator('.nd-circle[data-node="inbox"]'), number = page.locator('.nd-node:has(> .nd-circle[data-node="inbox"]) .nd-badge');
  const home = async () => {
    await page.goto("/?at=home");
    await expect(circle).toHaveCount(1, { timeout: 20_000 });
  };

  // Still with the monitoring officer: not the CEO's to answer. What monitoring wrote itself is no request either.
  await asSomeoneElse(page, /مريم العبيدي/);
  await home();
  await page.waitForTimeout(1500);
  await expect(number).toHaveCount(0);

  await asSomeoneElse(page, /هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  await page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "كرسي جديد" }).getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await asSomeoneElse(page, /مريم العبيدي/);
  await home();
  await expect(number).toHaveText("1");
  await expect(circle).toHaveAccessibleName(/طلب واحد بلا جواب منك/);

  // Read, and closed again: it still waits.
  await circle.dispatchEvent("click");
  await page.locator('.nd-node[data-role="leaf"] > .nd-circle').filter({ hasText: "كرسي جديد" }).dispatchEvent("click");
  const reply = page.getByLabel("ردك");
  await expect(reply).toBeVisible();
  const note = page.url();
  await home();
  await expect(number).toHaveText("1");

  await page.goto(note);
  await reply.fill("موافقة.");
  await page.getByRole("button", { name: "أرسل الرد", exact: true }).click();
  await expect(page.getByText("أُرسل الرد.")).toBeVisible();
  await home();
  await page.waitForTimeout(1500);
  await expect(number).toHaveCount(0);
});
