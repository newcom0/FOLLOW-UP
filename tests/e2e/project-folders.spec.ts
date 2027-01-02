// A person's own folders of projects (Yasser, 29 December 2026): on the projects page and on the map, from the right-click
// menu, by pulling a project onto one, and in the new project's form.
import { expect, test, type Page } from "@playwright/test";
import { openMenu, signInAs, toThePage } from "./helpers";

const cards = (page: Page) => page.getByRole("main").locator(".pj-card");
const folder = (page: Page, name: string) => page.getByRole("list", { name: "المجلدات" }).getByRole("link", { name });

async function make(page: Page, name: string, projects: string[]) {
  await page.getByRole("button", { name: "مجلد جديد" }).click();
  const win = page.getByRole("dialog", { name: "مجلد جديد" });
  await win.getByLabel("اسم المجلد").fill(name);
  for (const p of projects) await win.getByRole("checkbox", { name: p }).check();
  await win.getByRole("button", { name: "أنشئ المجلد" }).click();
  await expect(win).toBeHidden();
}

test("a folder holds the projects put in it, and they leave the list", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(cards(page).first()).toBeVisible();
  const before = await cards(page).count();
  await make(page, "الشركة", ["منصة الحجز الإلكتروني"]);
  await expect(cards(page)).toHaveCount(before - 1);
  await expect(folder(page, "الشركة")).toContainText("مشروع واحد");

  await folder(page, "الشركة").click();
  await expect(page).toHaveURL(/folder=1/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("الشركة");
  await expect(cards(page)).toHaveCount(1);
  // Kept, and under its own address.
  await page.reload();
  await expect(cards(page)).toHaveCount(1);

  // Deleting it needs a second press; its project comes back to the list.
  await page.getByRole("button", { name: "عدّل المجلد" }).click();
  const win = page.getByRole("dialog", { name: "عدّل المجلد" });
  await win.getByRole("button", { name: "احذف المجلد", exact: true }).click();
  await win.getByRole("button", { name: "نعم، احذف المجلد فقط" }).click();
  await expect(cards(page)).toHaveCount(before);
  await expect(page).not.toHaveURL(/folder=/);
});

test("folders and priorities belong to the account: they are there in a browser that has never seen them", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(cards(page).first()).toBeVisible();
  await make(page, "الشركة", ["منصة الحجز الإلكتروني"]);
  await expect(folder(page, "الشركة")).toContainText("مشروع واحد");
  const star = cards(page).filter({ hasText: "PRJ-2" }).getByRole("button", { name: /أولوية/ });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("p3.mock.db")!).db.priority_projects)).toEqual({ 1: [2] });
  // The browser's own copies are gone; what the (demo) server keeps is not.
  await page.evaluate(() => Object.keys(localStorage).filter((k) => /folders|priorities|marked/.test(k)).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await expect(folder(page, "الشركة")).toContainText("مشروع واحد");
  await expect(star).toHaveAttribute("aria-pressed", "true");
});

test("a project may be in several folders, and a priority stays on top of them", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await expect(cards(page).first()).toBeVisible();
  const all = ["منصة الحجز الإلكتروني", "تطبيق المبيعات", "حملة التسويق الشتوية"];
  await make(page, "الشركة", all.slice(0, 2));
  await make(page, "الجميع", all);
  await expect(folder(page, "الشركة")).toContainText("مشروعان");
  await expect(folder(page, "الجميع")).toContainText("3 مشاريع");
  await expect(cards(page)).toHaveCount(0);

  await folder(page, "الجميع").click();
  await expect(cards(page)).toHaveCount(3);
  await cards(page).filter({ hasText: "PRJ-2" }).getByRole("button", { name: /أولوية/ }).click();
  await page.goto("/");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("PRJ-2");
  await expect(folder(page, "الشركة")).toContainText("مشروعان");
});

test("the right-click menu puts a project in a new folder, and pulling a card puts another beside it", async ({ page, isMobile }) => {
  test.skip(isMobile, "a finger has no right click");
  await signInAs(page, /مريم العبيدي/);
  const card = (code: string) => cards(page).filter({ hasText: code });
  await openMenu(card("PRJ-2"));
  await page.getByRole("menuitem", { name: "ضع المشروع في مجلد" }).click();
  const win = page.getByRole("dialog", { name: "مجلدات المشروع" });
  await win.getByLabel("اسم المجلد الجديد").fill("العملاء");
  await win.getByRole("button", { name: "احفظ" }).click();
  await expect(folder(page, "العملاء")).toContainText("مشروع واحد");
  await expect(card("PRJ-2")).toHaveCount(0);

  await card("PRJ-3").dragTo(folder(page, "العملاء"));
  await expect(folder(page, "العملاء")).toContainText("مشروعان");
  await expect(card("PRJ-3")).toHaveCount(0);

  // The same window takes it out again, and says which folders it is in.
  await folder(page, "العملاء").click();
  await openMenu(card("PRJ-3"));
  await page.getByRole("menuitem", { name: "مجلدات المشروع" }).click();
  await expect(win.getByRole("checkbox", { name: "العملاء" })).toBeChecked();
  await win.getByRole("checkbox", { name: "العملاء" }).uncheck();
  await win.getByRole("button", { name: "احفظ" }).click();
  await expect(card("PRJ-3")).toHaveCount(0);
  await expect(card("PRJ-2")).toHaveCount(1);
});

test("a new project goes into the folder chosen in its form, an old one or a new one", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await make(page, "الشركة", []);
  await page.getByRole("button", { name: "مشروع جديد" }).click();
  const form = page.getByRole("dialog", { name: "مشروع جديد" });
  await form.getByLabel("اسم المشروع", { exact: true }).fill("مشروع في مجلد");
  await form.getByLabel("تاريخ البدء").fill("2027-01-04");
  await form.locator("#project-folder").selectOption("new");
  await form.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(form.getByText("اكتب اسم المجلد.")).toBeVisible();
  await form.getByLabel("اسم المجلد الجديد").fill("الشركة");
  await form.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(form.getByText("لديك مجلد بهذا الاسم.")).toBeVisible();
  await form.getByLabel("اسم المجلد الجديد").fill("جديد");
  await form.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await page.goto("/?folder=2");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("مشروع في مجلد");
});

test.describe("on the map", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  const leaf = (page: Page, key: string) => page.locator(`.nd-node[data-role="leaf"] > [data-node="${key}"]`);
  async function middle(page: Page, key: string) {
    let was = "";
    await expect
      .poll(async () => {
        const now = JSON.stringify(await leaf(page, key).boundingBox()), same = now === was;
        was = now;
        return same;
      }, { intervals: [250] })
      .toBe(true);
    const b = (await leaf(page, key).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  }

  test("a project pulled onto a folder goes in, and stands under it from then on", async ({ page, isMobile }) => {
    await page.addInitScript(() => {
      localStorage.setItem("p3.celebrations", "off");
      localStorage.setItem("p3.theme-reminder", "off");
      for (let id = 1; id < 12; id++) localStorage.setItem(`p3.design.${id}`, "nodes");
    });
    await page.goto("/login");
    await page.getByRole("button", { name: /مريم العبيدي/ }).click();
    await expect(page.locator(".nd-map")).toBeVisible({ timeout: 30_000 });
    await toThePage(page);
    await leaf(page, "new-folder").click();
    const win = page.getByRole("dialog", { name: "مجلد جديد" });
    await win.getByLabel("اسم المجلد").fill("الشركة");
    if (isMobile) await win.getByRole("checkbox", { name: "منصة الحجز الإلكتروني" }).check();
    await win.getByRole("button", { name: "أنشئ المجلد" }).click();
    await expect(leaf(page, "f1")).toBeVisible();
    if (!isMobile) {
      const from = await middle(page, "p1"), to = await middle(page, "f1");
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 8 });
      await page.mouse.move(...to, { steps: 8 });
      await page.mouse.up();
    }
    await expect(leaf(page, "p1")).toHaveCount(0);
    await leaf(page, "f1").click();
    await expect(page).toHaveURL(/folder=1/);
    await leaf(page, "p1").click();
    await expect(page).toHaveURL(/\/projects\/1$/);
    // The way back goes through the folder.
    await expect(page.locator('.nd-node[data-role="past"] > [data-node="f1"]')).toBeAttached();
    // As a priority it stands on top too, and hangs there when it is opened from there. (Made one on another device.)
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
      saved.db.priority_projects = { 1: [1] };
      localStorage.setItem("p3.mock.db", JSON.stringify(saved));
    });
    await page.goto("/");
    await expect(leaf(page, "f1")).toBeVisible();
    await leaf(page, "p1").click();
    await expect(page).toHaveURL(/\/projects\/1$/);
    await expect(page.locator('.nd-node[data-role="past"] > [data-node="f1"]')).toHaveCount(0);
  });
});
