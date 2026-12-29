import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Overwatch on a project's page (projects/components/overwatch-button.tsx, docs/backend.md 7.1).
test("Overwatch: switch it on, and a new task in the project reaches you", async ({ page, context }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  // Behind "More": what is not used every day (29 December 2026).
  await page.getByRole("button", { name: "المزيد", exact: true }).click();
  const button = page.getByRole("button", { name: "Overwatch" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: "المزيد", exact: true }).click();
  await expect(page.getByRole("button", { name: "Overwatch" })).toHaveAttribute("aria-pressed", "true");

  // The department manager adds a task in another tab.
  const pm = await context.newPage();
  await pm.goto("/login");
  await pm.evaluate(() => {
    localStorage.removeItem("p3.session");
    sessionStorage.clear();
  });
  await signInAs(pm, /أحمد/);
  await pm.goto("/projects/1");
  await pm.getByRole("button", { name: "مهمة جديدة" }).first().click();
  await pm.locator("#task-title").fill("مهمة لتجربة المراقبة");
  await pm.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(pm.getByText("مهمة لتجربة المراقبة").first()).toBeVisible();
  await pm.close();

  // Sara again: the bell has it.
  await page.evaluate(() => {
    localStorage.removeItem("p3.session");
    sessionStorage.clear();
  });
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  await expect(page.getByText(/أضاف .* في /).first()).toBeVisible();
});
