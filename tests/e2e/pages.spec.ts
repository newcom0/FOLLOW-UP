// Lists in pages (shared/ui/use-paged.tsx), a standing rule since 19 December 2026: "everywhere we must have
// pagination". The audit log is the demo's list longer than a page (25 lines a page).
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("a long list comes in pages: the page is in the address, Back returns, and a new search starts at page 1", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/audit");
  const log = page.getByRole("list", { name: "العمليات" });
  const pages = page.getByRole("navigation", { name: "صفحات سجل العمليات" });
  await expect(log.getByRole("listitem")).toHaveCount(25);
  await expect(pages).toContainText(/1–25/);
  const firstOnPage1 = await log.getByRole("listitem").first().textContent();

  await pages.getByRole("button", { name: "الصفحة 2" }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(pages.getByRole("button", { name: "الصفحة 2" })).toHaveAttribute("aria-current", "page");
  await expect(log.getByRole("listitem").first()).not.toHaveText(firstOnPage1!);
  const onPage2 = await log.getByRole("listitem").count();
  expect(onPage2).toBeGreaterThan(0);
  expect(onPage2).toBeLessThanOrEqual(25);

  // Back returns to page 1; a shared address opens page 2 straight away.
  await page.goBack();
  await expect(page).not.toHaveURL(/page=2/);
  await expect(log.getByRole("listitem")).toHaveCount(25);
  await page.goto("/audit?page=2");
  await expect(pages.getByRole("button", { name: "الصفحة 2" })).toHaveAttribute("aria-current", "page");

  // A new search starts again at page 1.
  await page.getByLabel("ابحث: الشخص، العنصر، ما تغيّر").fill("مريم");
  await expect(page).not.toHaveURL(/page=2/);
});
