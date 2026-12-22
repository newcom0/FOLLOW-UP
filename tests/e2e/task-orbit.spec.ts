import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// A project's orbit view (Yasser, 19 December 2026, the "Control AI Policy Platform" reference): the project as an
// orb, its task groups as cards, the chosen group's tasks on an arc, and a panel with the chosen task. A project opens
// on it until its person picks another view (the tests' storage starts as someone who last used the board).

const openOrbit = async (page: Page, who: RegExp, query = "") => {
  await signInAs(page, who);
  await page.goto(`/projects/1?view=orbit${query}`);
  await expect(page.getByRole("list", { name: "مجموعات المهام" })).toBeVisible();
};
const card = (page: Page, name: string) => page.getByRole("list", { name: "مجموعات المهام" }).getByRole("button", { name: new RegExp(name) });

test("someone who never picked a view opens a project on its orbit: the orb, the groups and the panel", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("p3.project-view"));
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await expect(page.getByRole("tab", { name: "المدار" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("img", { name: /إنجاز المشروع \d+%/ })).toBeVisible();
  // Work in hand is lit first, and its tasks are on the arc.
  await expect(card(page, "قيد التنفيذ")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("list", { name: "مهام قيد التنفيذ" }).getByRole("button")).not.toHaveCount(0);
});

test("the view a person picks is the one their projects open on next time", async ({ page }) => {
  await openOrbit(page, /أحمد كريم/);
  await page.getByRole("tab", { name: "قائمة", exact: true }).click();
  await page.goto("/projects/1");
  await expect(page.getByRole("tab", { name: "قائمة", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "المدار" }).click();
  await page.goto("/projects/1");
  await expect(page.getByRole("tab", { name: "المدار" })).toHaveAttribute("aria-selected", "true");
});

test("choosing a group shows its tasks; choosing a task shows it in the panel and opens it", async ({ page }) => {
  await openOrbit(page, /أحمد كريم/);
  await card(page, "قيد المراجعة").click();
  const tasks = page.getByRole("list", { name: "مهام قيد المراجعة" });
  await tasks.getByRole("button").first().click();
  const panel = page.locator(".ob-panel");
  await expect(panel.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(panel.getByText(/آخر تحريك/)).toBeVisible();
  await panel.getByRole("link", { name: "افتح المهمة" }).click();
  // The task page may still be compiling on a dev server the first time.
  await expect(page).toHaveURL(/\/tasks\/\d+$/, { timeout: 30_000 });
});

test("a task moves from the panel, and its new group counts it", async ({ page }) => {
  await openOrbit(page, /أحمد كريم/);
  await page.getByRole("list", { name: "مهام قيد التنفيذ" }).getByRole("button", { name: /TSK-109/ }).click();
  await page.locator(".ob-panel").getByLabel("انقل إلى").selectOption({ label: "قيد الاختبار" });
  await expect(card(page, "قيد الاختبار")).toContainText("2");
});

test("dragging a task onto a status card moves it", async ({ page }) => {
  // Still: the cards and tasks come in with a short slide, the drop must land on a card that has stopped.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOrbit(page, /أحمد كريم/);
  const task = page.getByRole("list", { name: "مهام قيد التنفيذ" }).getByRole("button", { name: /TSK-109/ });
  await task.dragTo(card(page, "قيد المراجعة"));
  await expect(card(page, "قيد المراجعة")).toContainText("2");
});

test("the input under the panel opens the new-task window with its title", async ({ page }) => {
  await openOrbit(page, /أحمد كريم/);
  await page.getByLabel("عنوان مهمة جديدة").fill("مهمة من المدار");
  await page.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(page.getByRole("dialog").getByLabel(/العنوان/).first()).toHaveValue("مهمة من المدار");
});

test("grouped by person, each card is someone with their tasks", async ({ page }) => {
  await openOrbit(page, /أحمد كريم/, "&group=person");
  await card(page, "سارة علي").click();
  await expect(page.getByRole("list", { name: "مهام سارة علي" }).getByRole("button")).not.toHaveCount(0);
});

test("pressing a project opens its orbit; Back and «All projects» return to the projects", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("link", { name: /تطبيق المبيعات/ }).first().click();
  await expect(page).toHaveURL(/\/\?project=2$/);
  await expect(page.getByRole("heading", { level: 1, name: "تطبيق المبيعات" })).toBeVisible();
  // In the projects' galaxy the tasks gather round the project by its tracks first (or by status).
  await expect(page.getByRole("list", { name: "محاور المشروع" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "تطبيق المبيعات" })).toHaveCount(0);
  await page.goForward();
  await page.getByRole("button", { name: "كل المشاريع" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(page.getByRole("button", { name: "مشروع جديد" })).toBeVisible();
});

// Yasser, 22 December 2026, on a task's card in a track: "here should be a place where I can change the state of a task".
test("a task's status changes from its card in the orbit; a stop asks why first", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/?project=1&track=1");
  await page.getByRole("button", { name: /TSK-118/ }).first().click();
  const status = page.getByLabel("حالة المهمة");
  await status.selectOption({ label: "قيد التنفيذ" });
  await expect(page.getByText("نُقلت TSK-118 إلى «قيد التنفيذ».")).toBeVisible();
  await expect(status).toHaveValue("in_progress");
  await status.selectOption({ label: "متوقفة" });
  await expect(page.getByRole("dialog")).toBeVisible();
});
