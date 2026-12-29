// Someone with the system admin's rights makes a project active that the server still keeps as "planned" (Yasser, 29 December
// 2026: "give me a permission to do it"): from the window of today's projects and from the right-click menu.
import { expect, test, type Page } from "@playwright/test";
import { openMenu, signInAs } from "./helpers";

test.skip(({ isMobile }) => isMobile, "the button of the top bar and the right click: a computer");

/** The demo's first project as an old server keeps it, and Sara with or without the admin's rights. */
async function planned(page: Page, rights: boolean) {
  await signInAs(page, /سارة علي/);
  // A page that is still loading may save its own copy over this: looked for afterwards, and written again.
  await expect(async () => {
    const there = await page.evaluate((rights) => {
      const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
      const project = saved.db.projects.find((p: { id: number }) => p.id === 1), sara = saved.db.users.find((u: { name: string }) => u.name === "سارة علي");
      const there = !!project.still_planned && !!sara.admin_rights === rights;
      project.still_planned = true;
      sara.admin_rights = rights;
      localStorage.setItem("p3.mock.db", JSON.stringify(saved));
      for (const store of [sessionStorage, localStorage]) {
        const session = JSON.parse(store.getItem("p3.session") ?? "null");
        if (session) store.setItem("p3.session", JSON.stringify({ ...session, user: { ...session.user, admin_rights: rights } }));
      }
      return there;
    }, rights);
    if (there) return;
    await page.reload();
    await expect(page.getByRole("button", { name: /^مشاريعي اليوم/ })).toBeVisible({ timeout: 8000 });
    throw new Error("look again");
  }).toPass({ timeout: 30_000 });
  await page.getByRole("button", { name: /^مشاريعي اليوم/ }).click();
  const box = page.getByRole("dialog", { name: "على ماذا تعمل اليوم؟" });
  await box.getByRole("checkbox", { name: /منصة الحجز/ }).setChecked(true);
  await box.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(box.getByRole("alert")).toContainText("غير نشط عنده بعد");
  return box;
}

test("from the window of today's projects: made active, and saved with the rest", async ({ page }) => {
  const box = await planned(page, true);
  await box.getByRole("button", { name: "فعّله واحفظه لليوم" }).click();
  await expect(box).toBeHidden();
  await expect(page.getByText("حُفظت مشاريعك لهذا اليوم")).toBeVisible();
});

test("without the rights the window says who can, and has no button", async ({ page }) => {
  const box = await planned(page, false);
  await expect(box.getByRole("alert")).toContainText("على مسؤول المشروع");
  await expect(box.getByRole("button", { name: /فعّل/ })).toHaveCount(0);
});

test("from the right-click menu of a project, and then it is no longer offered", async ({ page }) => {
  await planned(page, true);
  await page.goto("/");
  const card = page.getByRole("main").locator(".pj-card").filter({ hasText: "PRJ-1" });
  await openMenu(card);
  await page.getByRole("menuitem", { name: "اجعله نشطاً" }).click();
  await expect(page.getByText("صار مشروع «منصة الحجز الإلكتروني» نشطاً.")).toBeVisible();
  await openMenu(card);
  await expect(page.getByRole("menuitem", { name: "ضع المشروع في مجلد" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "اجعله نشطاً" })).toHaveCount(0);
});
