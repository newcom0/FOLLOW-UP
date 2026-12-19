// The writing direction of text boxes (styles.css and shared/ui/field.tsx).
import { expect, test, type Locator } from "@playwright/test";
import { signInAs } from "./helpers";

const look = (box: Locator) => box.evaluate((el) => ({ bidi: getComputedStyle(el).unicodeBidi, dir: getComputedStyle(el).direction }));

test("an empty box starts on the page's side; typed lines follow their own language (TSK-1147, 19 December 2026)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const box = page.getByRole("dialog", { name: "مهمة جديدة" }).getByLabel("الوصف والمطلوب");
  // Empty: the page's direction (right to left on the Arabic site), so the cursor starts on the right.
  expect(await look(box)).toEqual({ bidi: expect.not.stringContaining("plaintext"), dir: "rtl" });
  await box.fill("Fix the login page");
  expect((await look(box)).bidi).toContain("plaintext");
  await box.fill("");
  expect(await look(box)).toEqual({ bidi: expect.not.stringContaining("plaintext"), dir: "rtl" });
});
