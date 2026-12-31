// The right-click menu on a track and on a task (Yasser, 29 December 2026): a track's name and its lead, a task's track;
// and the colour of a track is only asked for where there are colours, in the themes.
import { expect, test, type Page } from "@playwright/test";
import { openMenu, signInAs } from "./helpers";

const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const task = (page: Page, code: string) => page.getByRole("tabpanel").getByRole("link", { name: new RegExp(code) });

/** This person's design, before the page is opened. */
async function wear(page: Page, design: "nodes" | "dashboard", look = "ink") {
  await page.evaluate(
    ([d, l]) => {
      const id = JSON.parse(sessionStorage.getItem("p3.session") ?? localStorage.getItem("p3.session")!).user.id;
      localStorage.setItem(`p3.design.${id}`, d);
      localStorage.setItem("p3.look", l);
    },
    [design, look],
  );
}

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "a finger has no right click");

  test("a task goes to another track from its card, and out of every track", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1?view=all");
    await openMenu(task(page, "TSK-104"), { x: 90, y: 14 });
    await item(page, "غيّر محور المهمة").click();
    const dialog = page.getByRole("dialog", { name: "محور المهمة" });
    await expect(dialog.getByRole("button", { pressed: true })).toHaveCount(1);
    await dialog.getByRole("button", { name: /التكامل مع الأدوات/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("نُقلت المهمة إلى محور «التكامل مع الأدوات».")).toBeVisible();
    await page.getByLabel("اعرض مهام محور").selectOption("4");
    await expect(task(page, "TSK-104")).toBeVisible();

    await openMenu(task(page, "TSK-104"), { x: 90, y: 14 });
    await item(page, "غيّر محور المهمة").click();
    await dialog.getByRole("button", { name: /بلا محور/ }).click();
    await expect(task(page, "TSK-104")).toHaveCount(0);
  });

  test("a track gets another name and another lead from its circle on the project's page", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1?view=tracks");
    const track = page.locator('.ep-planet[data-track="3"]');
    await openMenu(track);
    await item(page, "غيّر اسم المحور").click();
    const name = page.getByRole("dialog", { name: "اسم المحور" }).getByLabel("الاسم");
    await expect(name).toHaveValue("الأمان والجودة");
    await expect(name).toBeFocused();
    await name.fill("");
    await name.press("Enter");
    await expect(page.getByText("اكتب اسم المحور.")).toBeVisible();
    await name.fill("الأمان");
    await name.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(track.locator(".ep-name")).toHaveText("الأمان");

    await openMenu(track);
    await item(page, "غيّر مسؤول المحور").click();
    const who = page.getByRole("dialog", { name: "مسؤول المحور" });
    const save = who.getByRole("button", { name: "احفظ" });
    await expect(who.getByRole("button", { pressed: true })).toHaveText(/علي حسين/);
    // A second one beside the first; then the others wait until one of the two is taken out.
    await who.getByRole("button", { name: /سارة علي/ }).click();
    await expect(who.getByRole("button", { pressed: true })).toHaveCount(2);
    await expect(who.getByRole("button", { name: /مصطفى جواد/ })).toBeDisabled();
    await save.click();
    await expect(who).toHaveCount(0);
    await expect(track.locator(".ep-lead")).toHaveCount(2);

    await openMenu(track);
    await item(page, "غيّر مسؤول المحور").click();
    await who.getByRole("button", { name: "بلا مسؤول" }).click();
    await save.click();
    await expect(track.locator(".ep-lead")).toHaveCount(0);
  });

  test("the same on the map, where the circle shows who leads it", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await wear(page, "nodes");
    await page.goto("/projects/1");
    const circle = page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node="t3"]');
    await expect(circle.locator(".nd-lead")).toHaveCount(1, { timeout: 20_000 });
    // Two lead this one: both their pictures.
    await expect(page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node="t2"] .nd-lead')).toHaveCount(2);
    await openMenu(circle);
    await expect(item(page, "افتح المحور")).toBeVisible();
    await item(page, "غيّر اسم المحور").click();
    const name = page.getByRole("dialog", { name: "اسم المحور" }).getByLabel("الاسم");
    await name.fill("الحماية");
    await name.press("Enter");
    await expect(circle).toContainText("الحماية");
    // What is in no track has no name to change.
    await page.goto("/projects/1?track=3");
    const inside = page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node^="k"]').first();
    await expect(inside).toHaveCount(1, { timeout: 20_000 });
    await openMenu(inside);
    await expect(item(page, "غيّر محور المهمة")).toBeVisible();
    await expect(item(page, "غيّر اسم المحور")).toHaveCount(0);
  });

  test("an employee is not offered what they may not do", async ({ page }) => {
    await signInAs(page, /سارة علي/);
    await page.goto("/projects/1?view=tracks");
    await openMenu(page.locator('.ep-planet[data-track="3"]'));
    await expect(item(page, "رجوع")).toBeVisible();
    await expect(item(page, "غيّر اسم المحور")).toHaveCount(0);
  });
});

test("a new track is asked for a colour only in a theme", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  const form = page.getByRole("dialog", { name: "محور جديد" });
  for (const [look, count] of [["ink", 0], ["navy", 0], ["christmas", 6]] as const) {
    await wear(page, "dashboard", look);
    await page.goto("/projects/1?view=tracks");
    await page.getByRole("button", { name: "محور جديد" }).click();
    await expect(form.getByLabel("اسم المحور")).toBeVisible();
    await expect(form.getByRole("radio")).toHaveCount(count);
  }
});
