import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Sara (the demo employee) has two tasks, both in "منصة الحجز الإلكتروني": TSK-118 (new, due in 4 days) and TSK-109
// (in progress, two days late). The summary at the top of "My tasks" counts them; the list under it stays as it was.

const tiles = (page: Page, name = "ملخص مهامي") => page.getByRole("region", { name }).getByRole("listitem");
/** How far the page sticks out sideways (0 = it fits the screen). */
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
test("My tasks opens with the summary: the numbers, the projects, the statuses and how much is done", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");

  // The five tiles. A second line shows only when there is something real to say (nothing is in review).
  await expect(tiles(page)).toHaveCount(5);
  await expect(tiles(page).filter({ hasText: "مهام مفتوحة" })).toHaveText(/^مهام مفتوحة\s*2\s*من أصل 2$/);
  await expect(tiles(page).filter({ hasText: "موعدها اليوم" })).toHaveText(/^موعدها اليوم\s*0\s*خلال 7 أيام: 1$/);
  await expect(tiles(page).filter({ hasText: "متأخرة" })).toHaveText(/^متأخرة\s*1\s*أقدمها متأخرة يومين$/);
  await expect(tiles(page).filter({ hasText: "قيد المراجعة" })).toHaveText(/^قيد المراجعة\s*0$/);
  await expect(tiles(page).filter({ hasText: "مكتملة" })).toHaveText(/^مكتملة\s*0\s*0% من مهامي$/);

  // One pill per project with open tasks, with the count.
  const projects = page.getByRole("region", { name: "مهامي حسب المشروع" });
  await expect(projects.getByRole("link")).toHaveCount(1);
  await expect(projects.getByRole("link", { name: /منصة الحجز الإلكتروني.*مهام مفتوحة:\s*2/ })).toBeVisible();

  // The ring says its numbers in words, and the legend lists them.
  const statuses = page.getByRole("region", { name: "حسب الحالة" });
  await expect(statuses.getByRole("img", { name: "مهامي حسب الحالة: جديدة 1، قيد التنفيذ 1" })).toBeVisible();
  await expect(statuses.getByRole("listitem")).toHaveText([/^جديدة\s*1$/, /^قيد التنفيذ\s*1$/]);

  // The gauge too, with the four small numbers under it.
  const done = page.getByRole("region", { name: "المنجز" });
  await expect(done.getByRole("img", { name: "المنجز: 0 من 2 (0%)" })).toBeVisible();
  await expect(done.locator("dl")).toHaveText(/مكتملة\s*0\/2[\s\S]*مفتوحة\s*2\/2[\s\S]*متأخرة\s*1\/2[\s\S]*مراجعة\s*0\/2/);

  // The list is still under the summary, and the page fits the screen.
  await expect(page.getByText("مهام مفتوحة: 2")).toBeVisible();
  await expect(page.getByRole("region", { name: /متأخرة/ }).getByRole("link", { name: /TSK-109/ })).toBeVisible();
  expect(await sideways(page)).toBe(0);
});

test("a project's pill in the summary opens the project's board", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  await page.getByRole("region", { name: "مهامي حسب المشروع" }).getByRole("link", { name: /منصة الحجز الإلكتروني/ }).click();
  await expect(page).toHaveURL(/\/projects\/1$/);
  await expect(page.getByRole("heading", { level: 1, name: /منصة الحجز الإلكتروني/ })).toBeVisible();
});

test("Sara marks her own task done: it is done at once, no approval, and her summary counts it (15 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  await expect(page.getByText("مهام مفتوحة: 2")).toBeVisible();

  // TSK-109 is given to Sara: she moves it as she wants, done included.
  await page.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();
  await page.getByLabel("الحالة").selectOption({ label: "مكتملة" });
  await expect(page.getByLabel("الحالة")).toHaveValue("completed");
  await expect(page.getByText("أُرسل طلب اعتماد الإكمال إلى مدير القسم.")).toHaveCount(0);

  await page.goto("/my-tasks");
  await expect(page.getByText("مهام مفتوحة: 1")).toBeVisible();
  // The summary counts it too.
  await expect(page.getByRole("img", { name: "المنجز: 1 من 2 (50%)" })).toBeVisible();
});

test("the summary speaks English, left to right, and fits the screen", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.goto("/my-tasks");

  await expect(tiles(page, "My summary")).toHaveCount(5);
  await expect(tiles(page, "My summary").filter({ hasText: "Open tasks" })).toHaveText(/^Open tasks\s*2\s*of 2 tasks$/);
  await expect(tiles(page, "My summary").filter({ hasText: "Due today" })).toHaveText(/^Due today\s*0\s*1 in the next 7 days$/);
  await expect(tiles(page, "My summary").filter({ hasText: "Oldest" })).toHaveText(/^Late\s*1\s*Oldest: 2 days late$/);
  await expect(page.getByRole("region", { name: "My tasks by project" }).getByRole("link", { name: /Online booking platform.*open tasks:\s*2/ })).toBeVisible();
  await expect(page.getByRole("img", { name: "My tasks by status: New 1, In progress 1" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Done: 0 of 2 tasks (0%)" })).toBeVisible();
  expect(await sideways(page)).toBe(0);
});

// Ali, 29 December 2026: "filter the tasks: open, new, late, in progress… and sort them up or down by a date".
test("My tasks shows one state at a time, sorted by a date both ways, and Back returns to the choice before", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  const states = page.getByRole("group", { name: "اعرض المهام حسب حالتها" });
  const codes = () => page.locator("section[aria-labelledby^=group-] a").evaluateAll((rows) => rows.map((r) => /TSK-\d+/.exec(r.textContent!)![0]));

  // Open at first; each choice says how many it holds.
  await expect(states.getByRole("button", { name: /المفتوحة\s*2/ })).toHaveAttribute("aria-pressed", "true");
  await states.getByRole("button", { name: /الجديدة\s*1/ }).click();
  await expect(page).toHaveURL(/state=new/);
  await expect.poll(codes).toEqual(["TSK-118"]);
  await states.getByRole("button", { name: /قيد التنفيذ\s*1/ }).click();
  await expect.poll(codes).toEqual(["TSK-109"]);
  await states.getByRole("button", { name: /المكتملة\s*0/ }).click();
  await expect(page.getByText("لا مهام لك في هذه الحالة الآن.")).toBeVisible();
  await states.getByRole("button", { name: /الكل\s*2/ }).click();

  // By the due day: the nearest first, then turned round.
  await page.getByLabel("رتّب المهام").selectOption({ label: "حسب موعد التسليم" });
  await expect.poll(codes).toEqual(["TSK-109", "TSK-118"]);
  await page.getByRole("button", { name: "الأقرب أولاً" }).click();
  await expect(page).toHaveURL(/sort=due-desc/);
  await expect.poll(codes).toEqual(["TSK-118", "TSK-109"]);
  await page.goBack();
  await expect.poll(codes).toEqual(["TSK-109", "TSK-118"]);

  // A number in the summary shows its tasks; the date they were completed shows the completed ones.
  await tiles(page).filter({ hasText: "متأخرة" }).getByRole("button").click();
  await expect(states.getByRole("button", { name: /المتأخرة/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(codes).toEqual(["TSK-109"]);
  await page.getByLabel("رتّب المهام").selectOption({ label: "حسب تاريخ الإكمال" });
  await expect(states.getByRole("button", { name: /المكتملة/ })).toHaveAttribute("aria-pressed", "true");
  expect(await sideways(page)).toBe(0);
});
