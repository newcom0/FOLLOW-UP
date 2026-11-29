import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The project timeline (the client, 29 November 2026: "just like Jira, a timeline to see what and when and who").

test("the PM opens the timeline: tasks by phase, today, and a bar opens its task", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("tab", { name: "الجدول الزمني" }).click();
  await expect(page).toHaveURL(/view=timeline/);
  const timeline = page.getByRole("region", { name: "الجدول الزمني للمهام" });
  await expect(timeline.getByRole("button", { name: /التحليل والتصميم/ })).toHaveAttribute("aria-expanded", "true");
  await expect(timeline.getByText("اليوم", { exact: true })).toBeVisible();
  // The bar says what, when and who.
  await expect(timeline.getByRole("link", { name: /^TSK-104، ربط لوحة كانبان بالخادم، .+، مصطفى جواد$/ })).toBeVisible();

  // A phase closes and opens.
  await timeline.getByRole("button", { name: /الإطلاق/ }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-092،/ })).toHaveCount(0);
  await timeline.getByRole("button", { name: /الإطلاق/ }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-092،/ })).toBeVisible();

  // The address keeps the view: a reload stays on the timeline.
  await page.reload();
  await expect(page.getByRole("tab", { name: "الجدول الزمني" })).toHaveAttribute("aria-selected", "true");

  await timeline.getByRole("link", { name: /^TSK-118،/ }).click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
  await expect(page.getByRole("heading", { name: "تصميم شاشة تسجيل الدخول" })).toBeVisible();
});

test("who: rows by person, and only the chosen people's tasks", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=timeline");
  const timeline = page.getByRole("region", { name: "الجدول الزمني للمهام" });
  await page.getByLabel("التجميع حسب").selectOption({ label: "الشخص" });
  await expect(timeline.getByRole("button", { name: /مصطفى جواد/ })).toBeVisible();

  await page.getByRole("button", { name: "مهام سارة علي" }).click();
  await expect(page.getByRole("button", { name: "مهام سارة علي" })).toHaveAttribute("aria-pressed", "true");
  await expect(timeline.getByRole("link", { name: /^TSK-118،/ })).toBeVisible(); // Sara's
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toHaveCount(0); // Mustafa's
  await page.getByRole("button", { name: "اعرض كل المهام" }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toBeVisible();
});

test("the PM drags a bar to move a task two days later", async ({ page, isMobile }) => {
  test.skip(isMobile, "dragging bars is for the mouse; on a phone a bar only opens its task");
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/2?view=timeline");
  await page.getByRole("radio", { name: "أسابيع" }).click();
  const bar = page.getByRole("region", { name: "الجدول الزمني للمهام" }).getByRole("link", { name: /^TSK-201،/ });
  await bar.scrollIntoViewIfNeeded();
  const box = (await bar.boundingBox())!;
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Arabic runs from right to left: later is to the left. A day is 34 px at this scale.
  await page.mouse.move(x - 30, y, { steps: 4 });
  await page.mouse.move(x - 68, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText(/^مواعيد TSK-201 الآن: /)).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/2/); // the drop didn't open the task
});

test("an employee sees the timeline but can't drag the bars", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1?view=timeline");
  await expect(page.getByRole("region", { name: "الجدول الزمني للمهام" }).getByRole("link", { name: /^TSK-118،/ })).toBeVisible();
  await expect(page.getByText("اسحب الشريط لنقل المهمة", { exact: false })).toHaveCount(0);
});
