// A new task starts the day it is made; every task shows when it was made and when it last moved; its log says who
// did what, and when (the client, 14 December 2026).
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const column = (page: Page, name: string) => page.getByRole("region", { name: `عمود ${name}` });
/** Today as the browser sees it (YYYY-MM-DD, local time), the same day the form fills in. */
const todayInBrowser = (page: Page) =>
  page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });

test("a new task starts today, shows when it was made and moved, and its log says who did what and when", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  // The start day is filled in with today; it can still be changed.
  await expect(dialog.getByLabel("تاريخ البدء")).toHaveValue(await todayInBrowser(page));
  await dialog.getByLabel("العنوان").fill("صفحة سجل الدخول");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();

  // The card says when it was made; it hasn't moved yet, so no "moved" time.
  const card = column(page, "جديدة").getByRole("link", { name: /صفحة سجل الدخول/ });
  // The days are on the cards once "Dates" is on; the choice stays.
  await expect(card.getByText("أُنشئت")).toBeHidden();
  await page.getByRole("button", { name: "التواريخ" }).click();
  await expect(card.getByText("أُنشئت")).toBeVisible();
  await expect(card.getByText("نُقلت")).toHaveCount(0);
  await card.click();

  const details = page.getByRole("complementary", { name: "تفاصيل المهمة" });
  await expect(details.getByText("لم تُنقل بعد")).toBeVisible();
  await expect(details.locator("time").first()).toHaveAttribute("datetime", /^\d{4}-\d\d-\d\dT/);

  await page.getByLabel("الحالة").selectOption({ label: "قيد التنفيذ" });
  await expect(details.getByText("لم تُنقل بعد")).toHaveCount(0);
  // "Last moved" opens the log.
  await details.getByRole("button", { name: /\d\d:\d\d/ }).click();
  await expect(page.getByRole("tab", { name: /السجل/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  const log = page.getByRole("tabpanel");
  await expect(log.getByText("نقلها من «جديدة» إلى «قيد التنفيذ»")).toBeVisible();
  await expect(log.getByText(/أنشأ المهمة، وتبدأ في/)).toBeVisible();
  // Every line has its date and time, then how long ago.
  await expect(log.locator("li")).toHaveCount(2);
  await expect(log.locator("li").first()).toContainText(/\d\d:\d\d/);
  await expect(log.locator("li").first()).toContainText("الآن");

  // Back on the board, the card now says when it moved too.
  await page.goto("/projects/1");
  await expect(column(page, "قيد التنفيذ").getByRole("link", { name: /صفحة سجل الدخول/ }).getByText("نُقلت")).toBeVisible();
});

test("changing the start day goes into the log; it can't be emptied", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await column(page, "جديدة").getByRole("link", { name: /TSK-118/ }).click();
  await page.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog", { name: /تعديل TSK-118/ });
  await dialog.getByLabel("تاريخ البدء").fill("");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog.getByText("اختر تاريخ البدء.")).toBeVisible();
  const start = await todayInBrowser(page);
  await dialog.getByLabel("تاريخ البدء").fill(start);
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("tab", { name: /السجل/ }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText(/غيّر تاريخ البدء من/)).toBeVisible();
});

test("the times and the log speak English", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.goto("/projects/1");
  // TSK-104 moved from "To do" to "In progress" after it was made.
  const card = page.getByRole("link", { name: /TSK-104/ });
  await page.getByRole("button", { name: "Dates" }).click();
  await expect(card.getByText("Created")).toBeVisible();
  await expect(card.getByText("Moved")).toBeVisible();
  await card.click();
  const details = page.getByRole("complementary", { name: "Task details" });
  await expect(details.getByText("Last moved")).toBeVisible();
  await page.getByRole("tab", { name: /Log/ }).click();
  await page.getByRole("button", { name: "Show all details" }).click();
  await expect(page.getByRole("tabpanel").getByText(/moved it from/)).toBeVisible();
  await expect(page.getByRole("tabpanel").getByText(/created the task, starting/)).toBeVisible();
});
