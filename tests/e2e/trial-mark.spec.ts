import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the monitor makes a trial project: the sign shows on its board and on its card in the list", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await dialog.getByLabel("اسم المشروع").fill("بوابة الموردين");
  await dialog.getByLabel("مسؤول المشروع", { exact: true }).selectOption({ label: "أحمد كريم" });
  await dialog.getByLabel("تاريخ البدء").fill("2026-12-01");
  await dialog.getByRole("checkbox", { name: /مشروع تجريبي/ }).check();
  await dialog.getByRole("button", { name: "أنشئ المشروع" }).click();
  const title = page.getByRole("heading", { level: 1, name: /بوابة الموردين/ });
  await expect(title).toBeVisible();
  await expect(title.getByText("تجريبي")).toBeVisible();

  await page.goto("/");
  if (isMobile) {
    await expect(page.getByRole("heading", { level: 2, name: /بوابة الموردين/ }).getByText("تجريبي")).toBeVisible();
    // The other projects carry no sign.
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: "تجريبي" })).toHaveCount(1);
  } else {
    // On a computer the projects are planets: the trial one says so in its name and on its card.
    const moons = page.getByRole("navigation", { name: "المشاريع" }).getByRole("link");
    await expect(moons.filter({ hasText: "بوابة الموردين" })).toHaveAccessibleName(/^بوابة الموردين .*PRJ-\d+ · تجريبي/);
    await expect(moons.filter({ hasText: "تجريبي" })).toHaveCount(1);
  }
});

test("a department manager makes projects without the trial box", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مشروع جديد" });
  await expect(dialog.getByLabel("اسم المشروع")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: /مشروع تجريبي/ })).toHaveCount(0);
});
