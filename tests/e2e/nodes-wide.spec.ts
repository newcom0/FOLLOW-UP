import { expect, test, type Page } from "@playwright/test";

// The site's full pages on the Nodes map (features/nodes-map/whole.tsx): a circle of the part it belongs to opens the
// board, the tables or the chat in a wide window (Yasser, 26 December 2026: "make sure all the features in those designs
// are in the node").
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("p3.celebrations", "off");
    localStorage.setItem("p3.theme-reminder", "off");
    for (let id = 1; id < 12; id++) if (!localStorage.getItem(`p3.design.${id}`)) localStorage.setItem(`p3.design.${id}`, "nodes");
  });
});

const wide = (page: Page) => page.locator('[data-map-window="page"]');
const hub = (page: Page) => page.locator('.nd-node[data-role="hub"] > .nd-circle');

async function signIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.locator(".nd-map")).toBeVisible({ timeout: 30_000 });
}

test("a project's task board opens in the wide window; a task opened from it closes back to the board", async ({ page }) => {
  await signIn(page, /أحمد كريم/);
  await page.goto("/projects/1?open=about");
  // It never stands quite still, so no click() that waits for that.
  await page.locator('.nd-circle[data-node="whole-board"]').dispatchEvent("click");
  await expect(page).toHaveURL(/\/projects\/1\?view=all&full=1$/);
  await expect(wide(page).getByRole("tablist", { name: "طريقة العرض" })).toBeVisible({ timeout: 20_000 });
  await expect(hub(page)).toHaveAttribute("data-node", "whole-board");

  // What the page keeps in the address stays with it, and moves nothing on the map.
  await wide(page).getByRole("tab", { name: "قائمة", exact: true }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page).toHaveURL(/full=1/);
  await expect(hub(page)).toHaveAttribute("data-node", "whole-board");

  await wide(page).getByRole("link", { name: /TSK-104|ربط لوحة كانبان بالخادم/ }).first().click();
  const task = page.getByRole("dialog", { name: "ربط لوحة كانبان بالخادم" });
  await expect(task).toBeVisible();
  await expect(page).toHaveURL(/\/tasks\/4/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/projects\/1\?.*view=list/);
  await expect(wide(page).getByRole("tablist", { name: "طريقة العرض" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/projects\/1\?open=about$/);
  await expect(wide(page)).toHaveCount(0);
  await expect(hub(page)).toHaveAttribute("data-node", "about");
});

test("the whole chat window: another chat opens in the same window, and the message box is in sight", async ({ page }) => {
  await signIn(page, /أحمد كريم/);
  await page.goto("/chat/p-1?full=1");
  const box = wide(page).getByLabel("اكتب رسالة");
  await expect(box).toBeInViewport({ ratio: 1, timeout: 20_000 });
  await box.fill("من النافذة الكبيرة");
  await wide(page).getByRole("button", { name: "أرسل" }).click();
  await expect(wide(page).getByRole("list", { name: "الرسائل", exact: true }).getByText("من النافذة الكبيرة")).toBeVisible();
  await expect(page).toHaveURL(/full=1/);
});

for (const [who, name, paths] of [
  ["the CEO", /مريم العبيدي/, ["/?full=1", "/dashboard?full=1", "/bugs?full=1", "/performance/5?full=1", "/teams?full=1", "/teams/1?full=1", "/ratings?full=1", "/reports?full=1", "/chat?full=1"]],
  ["the monitoring officer", /هدى ناصر/, ["/monitoring?full=1", "/monitoring/requests?full=1", "/quick-actions?full=1", "/performance?full=1", "/admin?full=1"]],
  ["an employee", /سارة علي/, ["/my-tasks?full=1", "/performance?full=1"]],
] as const) {
  test(`every wide page opens for ${who}, and nothing goes past the sides`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await signIn(page, name);
    for (const path of paths) {
      await page.goto(path);
      await expect(wide(page), path).toBeVisible({ timeout: 20_000 });
      await expect(wide(page).locator("h1, [role=tablist], table, .chat-page").first(), path).toBeAttached();
      await expect(wide(page).getByRole("alert"), path).toHaveCount(0);
      expect(await wide(page).evaluate((w) => Math.max(w.scrollWidth - w.clientWidth, document.documentElement.scrollWidth - window.innerWidth)), path).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
}

test("a page that is not for this person has no circle and does not open", async ({ page }) => {
  await signIn(page, /سارة علي/);
  await page.goto("/admin?full=1");
  await expect(page.locator(".nd-map")).toBeVisible();
  await expect(wide(page).getByRole("heading", { name: "نظرة عامة" })).toHaveCount(0);
  await page.goto("/performance");
  await expect(page.locator('.nd-circle[data-node="whole-people"]')).toHaveCount(0);
});
