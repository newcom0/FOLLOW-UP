import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Plain text is not selectable and keeps the arrow cursor; fields and written text are; codes are copy buttons
// (app/styles.css, shared/ui/copy-text.tsx).
test("plain text isn't selectable, written text and fields are, and a task's code copies with one press", async ({ page, context, browserName }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/tasks/9");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toBeVisible();
  expect(await title.evaluate((e) => getComputedStyle(e).userSelect)).toBe("none");
  expect(await title.evaluate((e) => getComputedStyle(e).cursor)).toBe("default");
  const box = page.locator("textarea").first();
  expect(await box.evaluate((e) => getComputedStyle(e).userSelect)).toBe("text");
  expect(await box.evaluate((e) => getComputedStyle(e).cursor)).toBe("text");

  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const code = page.getByRole("button", { name: /^انسخ TSK-/ });
  await code.click();
  await expect(page.getByText("نُسخ.")).toBeVisible();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^TSK-\d+$/);
});
