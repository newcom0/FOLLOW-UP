import { expect, type Page, test } from "@playwright/test";
import { signInAs } from "./helpers";

// The themes change by themselves (Yasser, 30 December 2026: "make an option for automatic changing themes, with the
// ability to set a timer for change and choosing what to change to, or fully auto; the galaxy theme should not be in the
// auto selection"). The rules themselves: tests/unit/auto-look.test.ts.

const html = (page: Page) => page.locator("html");
const looks = (page: Page) => page.getByRole("dialog", { name: "المظهر" });
async function openLooks(page: Page) {
  await page.getByRole("button", { name: "المظهر: اختر ثيماً" }).click();
  await expect(looks(page)).toBeVisible();
}
/** What this browser has chosen: these take turns every hour, and the next one comes in `secs`. */
const plan = (page: Page, next: string, secs: number, worn = "ink") =>
  page.evaluate(
    ([next, secs, worn]) => {
      localStorage.setItem("p3.look", worn as string);
      localStorage.setItem("p3.look-auto", JSON.stringify({ mode: "mine", every: 1, unit: "hour", looks: [worn, next], next, at: Date.now() + (secs as number) * 1000, until: 0, recent: [] }));
      // As another tab would tell it.
      window.dispatchEvent(new StorageEvent("storage", { key: "p3.look-auto" }));
    },
    [next, secs, worn] as const,
  );

test("my choice: she sets how often and which ones, sees what comes, and changes it now", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await openLooks(page);
  const panel = looks(page).getByRole("region", { name: "تغيير الثيم تلقائياً" });
  await expect(panel.getByRole("radio", { name: "بيدي" })).toBeChecked();
  await panel.getByText("من اختياري", { exact: true }).click();
  // One alone changes nothing.
  await expect(panel.getByText("اختر ثيمين أو أكثر لتتبادل.")).toBeVisible();
  const turns = panel.getByRole("group", { name: "الثيمات التي تتبادل" });
  await expect(turns.getByRole("checkbox", { name: "أسود على أبيض" })).toBeChecked();
  await expect(turns.getByRole("checkbox", { name: /المجرّة/ })).toHaveCount(0);
  await turns.getByText("بابل", { exact: true }).click();
  await turns.getByText("نبيذي", { exact: true }).click();
  await panel.getByLabel("يتغيّر كل").fill("45");
  await panel.getByRole("combobox").selectOption("minute");
  await expect(panel.getByText("بعد 45 دقيقة")).toBeVisible();
  await expect(panel.locator(".auto-next b")).toHaveText("نبيذي");
  await panel.getByRole("button", { name: "غيّره الآن" }).click();
  await expect(html(page)).toHaveAttribute("data-look", "wine");
  await expect(looks(page)).toBeVisible();
  // It is kept.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-look", "wine");
  await openLooks(page);
  await expect(panel.getByRole("radio", { name: "من اختياري" })).toBeChecked();
  await expect(panel.getByLabel("يتغيّر كل")).toHaveValue("45");
  await panel.getByText("بيدي", { exact: true }).click();
  await expect(panel.getByRole("button", { name: "غيّره الآن" })).toHaveCount(0);
  await expect(html(page)).toHaveAttribute("data-look", "wine");
});

test("fully automatic: one press, and the site chooses, never the galaxy", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await openLooks(page);
  const panel = looks(page).getByRole("region", { name: "تغيير الثيم تلقائياً" });
  await panel.getByText("تلقائي بالكامل", { exact: true }).click();
  await expect(panel.getByRole("button", { name: "غيّره الآن" })).toBeVisible();
  const auto = await page.evaluate(() => JSON.parse(localStorage.getItem("p3.look-auto")!));
  expect(auto.mode).toBe("all");
  expect(auto.at).toBeGreaterThan(Date.now());
  // At once one for this hour: a light one by day, a dark one or a world in the evening.
  const [look, hour] = await page.evaluate(() => [localStorage.getItem("p3.look")!, new Date().getHours()] as const);
  const dark = ["night", "onyx", "aurora", "cyberpunk", "noir", "glow"];
  if (hour >= 6 && hour < 18) expect(dark).not.toContain(look);
  else expect(["navy", "wine", "forest", "ink"]).not.toContain(look);
  expect([auto.next, await page.evaluate(() => localStorage.getItem("p3.look"))]).not.toContain("galaxy");
});

test("when its time comes it changes under her eyes, and she stays on her page", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/tasks/104");
  const path = new URL(page.url()).pathname;
  await plan(page, "glow", 1);
  await expect(html(page)).toHaveAttribute("data-look", "glow", { timeout: 15_000 });
  await expect(page.locator(".bd-panel")).toBeVisible();
  // Nobody came in: no welcome over the page.
  await expect(page.locator(".welcome")).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe(path);
  // And back again to the frame she had.
  await plan(page, "babylon", 1, "glow");
  await expect(html(page)).toHaveAttribute("data-look", "babylon", { timeout: 15_000 });
  await expect(page.locator(".bd-panel")).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe(path);
  // A design she chooses herself opens on its main page, as always.
  await page.getByRole("button", { name: /^حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^التصميم/ }).click();
  await page.locator("dialog[open]").getByRole("button", { name: /خريطة Nodes/ }).click();
  await expect(html(page)).toHaveAttribute("data-design", "nodes");
  await expect(page.locator('.nd-circle[data-node="projects"]')).toBeVisible();
  await expect(page.locator('.nd-circle[data-node="tasks"], .nd-circle[data-node="my-tasks"]').first()).toBeVisible();
});

test("it waits while something is written, and comes when it is sent", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await expect(page.locator("main h1").first()).toBeVisible();
  // A line anywhere on the page: a comment, a message, a new task.
  await page.evaluate(() => document.querySelector("main")!.insertAdjacentHTML("beforeend", '<textarea aria-label="سطر"></textarea>'));
  const line = page.getByRole("textbox", { name: "سطر" });
  await line.fill("نصف جملة");
  await plan(page, "wine", 0);
  await page.waitForTimeout(5_000);
  await expect(html(page)).not.toHaveAttribute("data-look", /./);
  await line.fill("");
  await page.locator("main h1").first().click();
  await expect(html(page)).toHaveAttribute("data-look", "wine", { timeout: 15_000 });
});

test("it waits behind an open window, but not behind the themes' own", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await plan(page, "navy", 0);
  await page.waitForTimeout(5_000);
  await expect(html(page)).not.toHaveAttribute("data-look", /./);
  await page.keyboard.press("Escape");
  await expect(html(page)).toHaveAttribute("data-look", "navy", { timeout: 15_000 });
  await openLooks(page);
  await plan(page, "forest", 0, "navy");
  await expect(html(page)).toHaveAttribute("data-look", "forest", { timeout: 15_000 });
  await expect(looks(page)).toBeVisible();
});

test("a site that opens after the time opens in the next one; the other tab puts it on too", async ({ page, context }) => {
  await signInAs(page, /سارة علي/);
  await page.evaluate(() => {
    localStorage.setItem("p3.look-auto", JSON.stringify({ mode: "mine", every: 1, unit: "hour", looks: ["ink", "wine"], next: "wine", at: Date.now() - 60_000, until: 0, recent: [] }));
  });
  const other = await context.newPage();
  await other.goto("/projects/1");
  await expect(html(other)).toHaveAttribute("data-look", "wine");
  await expect(html(page)).toHaveAttribute("data-look", "wine", { timeout: 15_000 });
});
