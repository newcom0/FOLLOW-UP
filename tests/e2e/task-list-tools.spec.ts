import { expect, test, type Page } from "@playwright/test";
import { dayFromNow, signInAs } from "./helpers";

// The project's task list and its quick tools (Yasser, 19 December 2026: "Yes, add them"): priority, due day and
// person changed in the row, ticking many tasks for one change, and dragging a row onto another group. Each follows
// the task's own rules: the edit card's (canEditTask) for the fields, the move's (planMove) for the status.

const openList = async (page: Page, who: RegExp, query = "") => {
  await signInAs(page, who);
  await page.goto(`/projects/1?view=list${query}`);
  await expect(page.locator(".tl-row").first()).toBeVisible();
};
const row = (page: Page, code: string) => page.locator(".tl-row", { hasText: code });

test("a manager changes a task's priority from its dot in the list", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  await page.getByLabel("أولوية TSK-115").selectOption("high");
  await expect(page.getByText("TSK-115: الأولوية الآن عالية")).toBeVisible();
  await expect(page.getByLabel("أولوية TSK-115")).toHaveValue("high");
});

test("a manager changes a task's due day from its date in the list", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  const due = dayFromNow(20);
  await row(page, "TSK-115").locator(".tl-date input").fill(due);
  await expect(page.getByText(/TSK-115: التسليم الآن/)).toBeVisible();
  await expect(row(page, "TSK-115").locator(".tl-date input")).toHaveValue(due);
});

test("a manager gives a task to someone else from its face in the list", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  await page.getByLabel("المسؤول عن TSK-121").selectOption({ label: "سارة علي" });
  await expect(page.getByText("TSK-121: أُسندت إلى سارة علي")).toBeVisible();
});

test("someone who may not edit the tasks sees their fields read-only, and moves only their own", async ({ page }) => {
  await openList(page, /سارة علي/);
  await expect(page.locator(".tl-prio.is-pick")).toHaveCount(0);
  await expect(page.locator(".tl-who select")).toHaveCount(0);
  await expect(page.locator(".tl-date input")).toHaveCount(0);
  // Her own tasks keep their status menu (a move), the others show only the status's name.
  const menus = await page.locator(".tl-status select").count();
  expect(menus).toBeGreaterThan(0);
  expect(menus).toBeLessThan(await page.locator(".tl-row").count());
});

test("ticking a run of rows with Shift and moving them all at once", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  await page.getByLabel("حدّد TSK-118").click();
  await page.getByLabel("حدّد TSK-104").click({ modifiers: ["Shift"] });
  const bar = page.getByRole("region", { name: "إجراءات على المهام المحددة" });
  await expect(bar.getByRole("status")).toHaveText(/4 محددة/);
  await bar.locator(".tl-bulk-pick", { hasText: "انقل إلى" }).locator("select").selectOption({ label: "قيد المراجعة" });
  await expect(page.getByText(/تم لـ/)).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^قيد المراجعة/ }).locator(".tl-row", { hasText: "TSK-118" })).toBeVisible();
});

test("a change to many tasks leaves out the ones this person may not change, and says why", async ({ page }) => {
  await openList(page, /سارة علي/);
  const ticks = page.locator(".tl-tick input");
  await ticks.nth(0).click();
  await ticks.nth(1).click();
  const bar = page.getByRole("region", { name: "إجراءات على المهام المحددة" });
  await bar.locator(".tl-bulk-pick", { hasText: "الأولوية" }).locator("select").selectOption({ label: "عالية" });
  await expect(page.getByText(/تُركت .*لا يحق لك تغييرها/)).toBeVisible();
});

test("Escape clears the ticked tasks", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  await page.getByLabel("حدّد TSK-118").click();
  await expect(page.getByRole("region", { name: "إجراءات على المهام المحددة" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "إجراءات على المهام المحددة" })).toHaveCount(0);
});

test("dragging a row onto another status group moves the task", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openList(page, /أحمد كريم/);
  const target = page.getByRole("region", { name: /^قيد الانتظار/ });
  // Both on the screen first: a drag that has to scroll the page loses its drop.
  await target.evaluate((e) => e.scrollIntoView({ block: "end" }));
  await row(page, "TSK-121").dragTo(target);
  await expect(target.locator(".tl-row", { hasText: "TSK-121" })).toBeVisible();
});

test("dragging a row onto a person's group gives the task to that person", async ({ page }) => {
  // Still, like the drag above: the drop must land on a group that has stopped moving.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openList(page, /أحمد كريم/, "&group=person");
  const sara = page.getByRole("region", { name: /^سارة علي/ });
  const other = page.locator(".tl-group").filter({ hasNot: page.getByRole("heading", { name: /^سارة علي/ }) }).locator(".tl-row").first();
  const code = (await other.locator(".tl-code").textContent())!.trim();
  // Both on the screen before the drag (on a phone the circles above push the list down, and a drag that has to
  // scroll the page loses its drop).
  await sara.evaluate((e) => e.scrollIntoView({ block: "end" }));
  await other.dragTo(sara);
  await expect(page.getByText(`${code}: أُسندت إلى سارة علي`)).toBeVisible();
  await expect(sara.locator(".tl-row", { hasText: code })).toBeVisible();
});

// Ali, 29 December 2026: the same choice of a state, and the order by a date, on a project's tasks.
test("a project's list shows one state, sorted by the date the tasks were completed", async ({ page }) => {
  await openList(page, /أحمد كريم/);
  const codes = () => page.locator(".tl-row .tl-code").allTextContents();
  await page.getByLabel("اعرض حالة").selectOption({ label: "المكتملة (2)" });
  await expect(page).toHaveURL(/show=done/);
  await expect(page.locator(".tl-group")).toHaveCount(1);
  await page.getByLabel("رتّب المهام").selectOption({ label: "حسب تاريخ الإكمال" });
  await expect.poll(codes).toEqual(["TSK-085", "TSK-088"]);
  await expect(row(page, "TSK-085").getByText(/اكتملت/)).toBeVisible();
  await page.getByRole("button", { name: "الأحدث أولاً" }).click();
  await expect.poll(codes).toEqual(["TSK-088", "TSK-085"]);

  // The board keeps the same choice and the same order.
  await page.getByRole("tab", { name: /لوحة المهام/ }).click();
  await expect(page).toHaveURL(/sort=done-asc/);
  await expect(page.getByLabel("اعرض حالة")).toHaveValue("done");
  await expect.poll(() => page.locator(".gx-lanes").innerText().then((text) => text.match(/TSK-\d+/g))).toEqual(["TSK-088", "TSK-085"]);
  await page.getByRole("button", { name: "اعرض كل المهام" }).click();
  await expect(page).not.toHaveURL(/show=/);
});
