import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Pinned messages in the chat, like Discord (TSK-1241).
const messages = (page: Page) => page.getByRole("list", { name: "الرسائل", exact: true });
const pinsWindow = (page: Page) => page.getByRole("dialog", { name: "الرسائل المثبّتة" });

test("a member pins a message: a line says so, the pin button lists it, and pressing it shows it in the chat", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat/g-1");
  const row = messages(page).getByRole("listitem").filter({ hasText: "شكراً هدى. العمل يسير كما خططنا" });
  await row.hover();
  await row.getByRole("button", { name: "خيارات الرسالة" }).click();
  // Near the top of the chat the menu opens below the message, so no row of it is hidden under the header.
  for (const item of await page.getByRole("menuitem").all()) await item.click({ trial: true });
  await page.getByRole("menuitem", { name: /ثبّت الرسالة/ }).click();
  const ask = page.getByRole("dialog", { name: "تثبيت الرسالة" });
  await expect(ask.getByText("شكراً هدى. العمل يسير كما خططنا")).toBeVisible();
  await ask.getByRole("button", { name: "ثبّتها" }).click();
  await expect(row.getByText("مثبّتة")).toBeVisible();
  await expect(messages(page).getByText(/في هذه المحادثة\./)).toBeVisible();

  // The list, from the line in the chat and from the header.
  await messages(page).getByRole("button", { name: "اعرض كل الرسائل المثبّتة" }).click();
  await expect(pinsWindow(page).getByText("شكراً هدى. العمل يسير كما خططنا")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pinsWindow(page)).toBeHidden();
  await page.getByRole("button", { name: "الرسائل المثبّتة: 1" }).click();
  await pinsWindow(page).getByRole("button", { name: /اعرض رسالة أحمد كريم في المحادثة/ }).click();
  await expect(pinsWindow(page)).toBeHidden();
  await expect(row).toBeInViewport();

  // Unpin from the list: its mark goes from the chat too.
  await page.getByRole("button", { name: "الرسائل المثبّتة: 1" }).click();
  await pinsWindow(page).getByRole("button", { name: /ألغِ تثبيت رسالة أحمد كريم/ }).click();
  await expect(pinsWindow(page).getByText("لا رسائل مثبّتة")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row.getByText("مثبّتة")).toHaveCount(0);
});

test("a plain member of a server reads its pinned messages but can't pin or unpin", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "الرسائل المثبّتة: 1" }).click();
  await expect(pinsWindow(page).getByText(/وكل ما يخص موعد الإطلاق/)).toBeVisible();
  await expect(pinsWindow(page).getByRole("button", { name: /ألغِ تثبيت/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const row = messages(page).getByRole("listitem").filter({ hasText: "أهلاً بالجميع في خادم المنصة" });
  await row.hover();
  await row.getByRole("button", { name: "خيارات الرسالة" }).click();
  await expect(page.getByRole("menuitem", { name: /احذف الرسالة/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /ثبّت/ })).toHaveCount(0);
});
