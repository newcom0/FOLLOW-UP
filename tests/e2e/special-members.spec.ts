import { expect, type Page, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Special membership (shared/lib/special.ts): Sara (rated 4.7 stars) is one; Zainab (no ratings yet) is not; every
// manager is one already.

/** Zainab has no one-tap button (the login page shows one account per job), so she signs in with the form. */
async function signInAsZainab(page: Page) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

test("the top bar button says whether you are one; Zainab learns what it is and how to earn it", async ({ page }) => {
  await signInAsZainab(page);
  await page.getByRole("button", { name: "العضوية المميّزة: لست عضواً مميّزاً بعد" }).click();
  const box = page.getByRole("dialog", { name: "العضوية المميّزة" });
  await expect(box.getByText("لست عضواً مميّزاً بعد")).toBeVisible();
  await expect(box.getByText("ترى من قرأ رسائلك ومن لم يقرأها بعد.")).toBeVisible();
  await expect(box.getByRole("heading", { name: "كيف تحصل عليها؟" })).toBeVisible();
  await expect(box.getByText("لا تقييمات بعد")).toBeVisible();
  await expect(box.getByText(/تحتاج متوسط 4\.6 نجمة/)).toBeVisible();
});

test("Sara is a member: no 'how to earn it' for her", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: "العضوية المميّزة: أنت عضو مميّز" }).click();
  const box = page.getByRole("dialog", { name: "العضوية المميّزة" });
  await expect(box.getByText("لأن زملاءك قيّموك بـ 4.6 نجمة أو أكثر. أحسنت!")).toBeVisible();
  await expect(box.getByRole("heading", { name: "كيف تحصل عليها؟" })).toHaveCount(0);
});

test("a team leader is one already, by his job", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.getByRole("button", { name: "العضوية المميّزة: أنت عضو مميّز" }).click();
  await expect(page.getByRole("dialog", { name: "العضوية المميّزة" }).getByText(/العضوية لك دائماً بصفتك/)).toBeVisible();
});

test("Sara gets her celebration when she comes in, once per visit", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.removeItem("p3.celebrations"));
  await signInAs(page, /سارة علي/);
  // Her birthday is today in the demo: its card comes first.
  const birthday = page.getByRole("dialog", { name: "عيد ميلاد سعيد يا سارة!" });
  await birthday.getByRole("button", { name: "شكراً!" }).click();
  const card = page.getByRole("dialog", { name: "أنت عضو مميّز يا سارة!" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "رائع، شكراً!" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog", { name: "أنت عضو مميّز يا سارة!" })).toHaveCount(0);
});

test("the two new themes are locked for Zainab", async ({ page }) => {
  await signInAsZainab(page);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  const themes = page.getByRole("dialog", { name: "المظهر" });
  const amethyst = themes.getByRole("radio", { name: /^جمشت وذهب/ });
  await expect(amethyst).toHaveAttribute("aria-disabled", "true");
  await amethyst.click({ force: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "amethyst");
});

test("Sara picks one of the two new themes", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^شفق قطبي/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "aurora");
});

test("in the chat, members have their badge next to their name", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(messages.getByRole("listitem").filter({ hasText: "رائع، شكراً أحمد." }).getByRole("img", { name: "عضو مميّز" })).toBeVisible();
  await expect(messages.getByRole("listitem").filter({ hasText: "مطور خوادم" }).getByRole("img", { name: "عضو مميّز" })).toHaveCount(0);
});
