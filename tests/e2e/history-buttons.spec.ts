import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// Back and forward on the top bar, like Chrome's (shared/shell/history-buttons.tsx). Not on a phone: it has its own.
test("back and forward on the top bar move through the pages you opened", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone has its own back");
  await signInAs(page, /سارة علي/);
  await page.goto("/my-tasks");
  await page.goto("/chat");
  const bar = page.getByRole("group", { name: "التنقّل بين الصفحات" });
  await bar.getByRole("button", { name: "رجوع" }).click();
  await expect(page).toHaveURL(/\/my-tasks/);
  await bar.getByRole("button", { name: "تقدّم" }).click();
  await expect(page).toHaveURL(/\/chat/);
  // Nothing ahead now: forward is greyed out (where the browser can tell).
  await expect(bar.getByRole("button", { name: "تقدّم" })).toBeDisabled();
});
