import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The client, 29 November 2026: "I want to press anything I see and it takes me where it needs."
// Project 1 has 10 tasks: 2 late (TSK-097, TSK-109), 1 blocked (TSK-097); Sara has TSK-118 and TSK-109.

test("a project card's '2 late' opens that project's late tasks, and the filter can be dropped", async ({ page, isMobile }) => {
  // The project cards are the phone's: on a computer the projects are planets (task-orbit.spec.ts).
  test.skip(!isMobile, "on a computer the projects are planets");
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("link", { name: "2 متأخرة", exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects\/1\?show=late$/);
  await expect(page.getByRole("button", { name: /^متأخرة/, pressed: true })).toBeVisible();
  await expect(page.getByText("تعرض 2 من 10 مهمة:")).toBeVisible();
  const board = page.getByRole("tabpanel");
  await expect(board.getByRole("link", { name: /TSK-109/ })).toBeVisible();
  await expect(board.getByRole("link", { name: /TSK-118/ })).toHaveCount(0);

  await page.getByRole("button", { name: "أزل «المتأخرة» من العرض" }).click();
  await expect(page).toHaveURL(/\/projects\/1$/);
  await expect(board.getByRole("link", { name: /TSK-118/ })).toBeVisible();
});

test("on the board, the counts, the late tile and the team's faces each show their tasks", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=all");
  const board = page.getByRole("tabpanel");

  await page.getByRole("button", { name: /^متوقفة/ }).click();
  await expect(page).toHaveURL(/show=blocked/);
  await expect(board.getByRole("link", { name: /TSK-097/ })).toBeVisible();
  await expect(board.getByRole("link", { name: /TSK-109/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^متوقفة/ }).click(); // again: everything
  await expect(board.getByRole("link", { name: /TSK-109/ })).toBeVisible();

  // The red banner became the "late" tile in the galaxy design (its line under the title says to start there).
  await expect(page.getByText("ابدأ بالمتأخرة: 2 مهام فاتها موعدها.")).toBeVisible();
  await page.getByRole("button", { name: /^متأخرة 2/ }).click();
  await expect(page).toHaveURL(/show=late/);
  await expect(board.getByRole("link", { name: /TSK-104/ })).toHaveCount(0);

  // Late and Sara's: only TSK-109.
  await page.getByRole("button", { name: "مهام سارة علي" }).click();
  await expect(page).toHaveURL(/assignee=5/);
  await expect(page.getByText("تعرض 1 من 10 مهمة:")).toBeVisible();
  await page.getByRole("button", { name: "اعرض كل المهام" }).click();
  await expect(page.getByRole("button", { name: "مهام سارة علي" })).toHaveAttribute("aria-pressed", "false");
});

test("a task's phase, sprint and history open the board right there", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=all");
  await page.getByRole("tabpanel").getByRole("link", { name: /TSK-097/ }).click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
  const task = page.url();

  // The history: "moved it to the sprint «الدورة 4»" opens that sprint.
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await page.getByRole("link", { name: "«الدورة 4»" }).click();
  await expect(page).toHaveURL(/\/projects\/1\?view=sprint&sprint=1$/);
  await expect(page.getByLabel("اختر الدورة")).toHaveValue("1");

  await page.goto(task);
  await page.getByRole("link", { name: "التطوير", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/1\?view=all&phase=2$/);
  await expect(page.getByLabel("عرض مرحلة")).toHaveValue("2");
  await expect(page.getByRole("tabpanel").getByRole("link", { name: /TSK-118/ })).toHaveCount(0); // phase 1
});

test("the reports' late count opens that project's late tasks; a team name opens the team", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/reports");
  await page.getByRole("link", { name: "المتأخرة في منصة الحجز الإلكتروني: 2" }).click();
  await expect(page).toHaveURL(/\/projects\/1\?show=late$/);

  await page.goto("/reports?tab=people");
  await page.getByRole("link", { name: "فريق التطوير" }).first().click();
  await expect(page).toHaveURL(/\/teams\/\d+$/);
});

test("the projects list keeps its choice in the address: the dashboard's 'Late tasks' opens the projects that need a decision", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /تحتاج إلى قرار/ }).click();
  await expect(page).toHaveURL(/\/\?show=attention$/);
  await expect(page.getByRole("link", { name: /PRJ-/ })).toHaveCount(1);
  await page.getByRole("button", { name: /^الكل/ }).click();
  await expect(page.getByRole("link", { name: /PRJ-/ })).toHaveCount(3);
});

test("quick search finds a team, and opens it", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.keyboard.press("Control+K");
  await page.getByRole("combobox", { name: /ابحث عن صفحة/ }).fill("فريق التطوير");
  await page.getByRole("option", { name: /^فريق التطوير/ }).click();
  await expect(page).toHaveURL(/\/teams\/1$/);
});

test("a task code written in the chat opens the task; a member can be messaged from the group's info", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/p-1");
  await page.getByLabel("اكتب رسالة").fill("راجعوا TSK-104 قبل الغد");
  await page.getByRole("button", { name: "أرسل" }).click();
  const sent = page.getByRole("list", { name: "الرسائل" }).getByRole("listitem").filter({ hasText: "قبل الغد" });
  await sent.getByRole("button", { name: "TSK-104" }).click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "ربط لوحة كانبان بالخادم" })).toBeVisible();

  await page.goto("/chat/p-1");
  await page.getByRole("button", { name: /^معلومات المحادثة وأعضاؤها/ }).click();
  await page.getByRole("dialog", { name: "معلومات المحادثة" }).getByRole("button", { name: "راسل زينب فاضل" }).click();
  await expect(page).toHaveURL(/\/chat\/d-/);
  await expect(page.getByRole("dialog", { name: "معلومات المحادثة" })).toHaveCount(0);
});
