import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Old requests can be put out of sight on «طلباتي» (Yasser, 31 December 2026: "here I should be able to hide old requests").
const asSomeoneElse = async (page: Page, who: RegExp) => {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: who }).click();
  await expect(page).not.toHaveURL(/\/login/);
};
const ask = async (page: Page, title: string) => {
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إداري");
  await page.getByLabel("العنوان").fill(title);
  await page.getByLabel("الطلب").fill("تفاصيل الطلب.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText(title)).toBeVisible();
};
const answer = async (page: Page, title: string) => {
  await page.goto("/monitoring?show=requests");
  const waiting = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: title });
  await waiting.getByRole("button", { name: "أجب بنفسك" }).click();
  await page.getByLabel("ردك").fill("تمّ.");
  await page.getByRole("dialog").getByRole("button", { name: "أرسل الرد" }).click();
  await expect(waiting.getByText("أجاب عنه مسؤول المتابعة")).toBeVisible();
};

test("old requests are hidden together or one by one, wait in a place of their own, and one that is answered comes back", async ({ page }) => {
  test.setTimeout(150_000);
  await signInAs(page, /سارة علي/);
  await ask(page, "شاشة إضافية");
  await ask(page, "تغيير وقت الدوام");
  // Nothing is finished yet, so there is nothing to hide together.
  const finished = page.getByRole("button", { name: /أخفِ المنتهية/ });
  await expect(finished).toHaveCount(0);

  await asSomeoneElse(page, /هدى ناصر/);
  await answer(page, "شاشة إضافية");
  await asSomeoneElse(page, /سارة علي/);
  await page.goto("/requests");
  const mine = page.getByRole("list", { name: "طلباتي" }).getByRole("article");
  await expect(mine).toHaveCount(2);
  await finished.click();
  await expect(mine).toHaveCount(1);
  await expect(mine).toContainText("تغيير وقت الدوام");
  await expect(finished).toHaveCount(0);

  // One by one: also one that still waits. Then the list says where they all went.
  await mine.getByRole("button", { name: "أخفِه" }).click();
  await expect(page.getByText("كل طلباتك مخفية")).toBeVisible();
  await page.reload();
  await expect(page.getByText("كل طلباتك مخفية")).toBeVisible();
  // On another device too: this browser forgets its own copy, and her account still has it.
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("p3.mock.db")!).db.hidden_requests?.[5] ?? {}).length)).toBe(2);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("p3.hidden-requests")) localStorage.removeItem(k);
  });
  await page.reload();
  await expect(page.getByText("كل طلباتك مخفية")).toBeVisible();
  await page.getByRole("tab", { name: /المخفية/ }).click();
  const away = page.getByRole("list", { name: "المخفية" }).getByRole("article");
  await expect(away).toHaveCount(2);
  await away.filter({ hasText: "شاشة إضافية" }).getByRole("button", { name: "أظهره" }).click();
  await expect(away).toHaveCount(1);

  // Hidden is only for her: the officer still has it, and her answer brings it back.
  await asSomeoneElse(page, /هدى ناصر/);
  await answer(page, "تغيير وقت الدوام");
  await asSomeoneElse(page, /سارة علي/);
  await page.goto("/requests");
  await expect(mine).toHaveCount(2);
  await expect(page.getByRole("tab", { name: /المخفية/ })).toHaveCount(0);
});

test("the same on the map: a circle hides the finished ones, another holds them", async ({ page }) => {
  test.setTimeout(150_000);
  await signInAs(page, /سارة علي/);
  await ask(page, "شاشة إضافية");
  await asSomeoneElse(page, /هدى ناصر/);
  await answer(page, "شاشة إضافية");
  await asSomeoneElse(page, /سارة علي/);
  await page.evaluate(() => localStorage.setItem("p3.design.5", "nodes"));
  await page.goto("/requests");
  const circle = (key: string | RegExp) => page.locator(typeof key === "string" ? `.nd-node[data-role="leaf"] > .nd-circle[data-node="${key}"]` : '.nd-node[data-role="leaf"] > .nd-circle[data-node^="n"]').first();
  const request = page.locator('.nd-node[data-role="leaf"] > .nd-circle').filter({ hasText: "شاشة إضافية" });
  await expect(request).toHaveCount(1, { timeout: 20_000 });
  await expect(circle("hidden")).toHaveCount(0);
  await circle("hide-finished").dispatchEvent("click");
  await expect(request).toHaveCount(0);
  await circle("hidden").dispatchEvent("click");
  await expect(page).toHaveURL(/tab=hidden/);
  await expect(request).toHaveCount(1);

  // Its window has the way back too.
  await request.dispatchEvent("click");
  await page.locator(".nd-win").getByRole("button", { name: "أظهره" }).click();
  await page.goto("/requests");
  await expect(request).toHaveCount(1, { timeout: 20_000 });
  await expect(circle("hidden")).toHaveCount(0);
});
