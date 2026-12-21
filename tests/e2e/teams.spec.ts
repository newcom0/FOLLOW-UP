import { expect, type Page, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

/**
 * A team on the Teams page: a row of the list on a phone, and on a computer for whoever has no Teams planet on their
 * map (an admin, a leader, an employee); otherwise a small planet round the Teams planet (galaxy design), whose name
 * also carries the count and the average. Whichever shows.
 */
const teamLink = (page: Page, _isMobile: boolean, team: string) =>
  page
    .getByRole("list", { name: "قائمة الفرق" })
    .getByRole("link", { name: team, exact: true })
    .or(page.getByRole("navigation", { name: "قائمة الفرق" }).getByRole("link", { name: new RegExp(`^${team} `) }))
    .filter({ visible: true });

/** Opens the change window of a team: from its row when the list shows, else from the team's own page. */
async function editTeam(page: Page, isMobile: boolean, team: string) {
  await expect(teamLink(page, isMobile, team)).toBeVisible();
  const fromRow = page.getByRole("button", { name: `عدّل ${team}` });
  if (await fromRow.isVisible()) {
    await fromRow.click();
    return;
  }
  await teamLink(page, isMobile, team).click();
  await expect(page.getByRole("heading", { level: 1, name: team })).toBeVisible();
  await page.getByRole("button", { name: "عدّل الفريق" }).click();
}

/** Signs out and signs in again as someone else (the login page's one-tap button). */
async function switchTo(page: Page, name: RegExp) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name }).click();
  await toThePage(page);
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeAttached(); // (the planets: hidden while a page is open)
}

test("the monitor makes a team with people from another team; the window says who moves first", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/teams");
  await page.getByRole("button", { name: "فريق جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "فريق جديد" });
  await dialog.getByLabel("اسم الفريق").fill("فريق التصميم");
  await dialog.getByLabel("الاسم بالإنجليزية (اختياري)").fill("Design team");
  await dialog.getByRole("checkbox", { name: /فريق تجريبي/ }).check();
  await dialog.getByRole("checkbox", { name: /علي حسين/ }).check();
  await dialog.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  const changes = dialog.getByRole("list", { name: "ما سيتغيّر" });
  await expect(changes.getByText("علي حسين ينتقل من فريق التطوير (للشخص فريق واحد).")).toBeVisible();
  // A leader who leads another team leaves it with no leader: the window says so; she changes her mind.
  await dialog.getByRole("combobox", { name: "قائد الفريق" }).selectOption({ label: "مصطفى جواد (يقود فريق التطوير)" });
  await expect(changes.getByText("فريق التطوير يبقى بلا قائد.")).toBeVisible();
  await dialog.getByRole("combobox", { name: "قائد الفريق" }).selectOption({ label: "بلا قائد" });
  await expect(changes.getByText("فريق التطوير يبقى بلا قائد.")).toHaveCount(0);
  await dialog.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByText("أُنشئ فريق التصميم.")).toBeVisible();

  // The whole row still opens the team's page, where the two are now.
  if (isMobile) {
    const list = page.getByRole("list", { name: "قائمة الفرق" });
    // The trial sign shows next to the new team's name only.
    await expect(list.getByRole("listitem").filter({ hasText: "فريق التصميم" }).getByText("تجريبي")).toBeVisible();
    await expect(list.getByRole("listitem").filter({ hasText: "فريق التطوير" }).getByText("تجريبي")).toHaveCount(0);
  }
  await teamLink(page, isMobile, "فريق التصميم").click();
  await expect(page.getByRole("heading", { level: 1, name: "فريق التصميم" })).toBeVisible();
  await expect(page.getByRole("main").getByText("تجريبي", { exact: true })).toBeVisible();
  const people = page.locator("section[aria-labelledby=members-title]");
  await expect(people.getByText("علي حسين")).toBeVisible();
  await expect(people.getByText("زينب فاضل")).toBeVisible();
});

test("the CEO changes a team from its row and from its page: a new name, one person out", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/teams");
  await editTeam(page, isMobile, "فريق التطوير");
  const dialog = page.getByRole("dialog", { name: "تعديل الفريق" });
  await expect(dialog.getByLabel("اسم الفريق")).toHaveValue("فريق التطوير");
  await dialog.getByLabel("اسم الفريق").fill("فريق المنصة");
  await dialog.getByRole("checkbox", { name: /زينب فاضل/ }).uncheck();
  await expect(dialog.getByText("زينب فاضل يخرج من الفريق ويبقى بلا فريق.")).toBeVisible();
  // The leader stays one of the people: unticking him changes nothing.
  await dialog.getByRole("checkbox", { name: /مصطفى جواد/ }).click();
  await expect(dialog.getByRole("checkbox", { name: /مصطفى جواد/ })).toBeChecked();
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("حُفظ الفريق.")).toBeVisible();
  if (page.url().includes("/teams/")) await page.goto("/teams");
  await expect(teamLink(page, isMobile, "فريق المنصة")).toBeVisible();

  await teamLink(page, isMobile, "فريق المنصة").click();
  await expect(page.getByRole("heading", { level: 1, name: "فريق المنصة" })).toBeVisible();
  await expect(page.locator("section[aria-labelledby=members-title]").getByText("زينب فاضل")).toHaveCount(0);
  await page.getByRole("button", { name: "عدّل الفريق" }).click();
  await expect(page.getByRole("dialog", { name: "تعديل الفريق" }).getByLabel("اسم الفريق")).toHaveValue("فريق المنصة");
});

test("a PM, a team leader and an employee see no team buttons", async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  await signInAs(page, /أحمد كريم/);
  for (const who of [null, /مصطفى جواد/, /سارة علي/]) {
    if (who) await switchTo(page, who);
    await page.goto("/teams");
    await expect(teamLink(page, isMobile, "فريق التطوير")).toBeVisible();
    await expect(page.getByRole("button", { name: "فريق جديد" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "عدّل فريق التطوير" })).toHaveCount(0);
    await page.goto("/teams/1");
    await expect(page.getByRole("heading", { level: 1, name: "فريق التطوير" })).toBeVisible();
    await expect(page.getByRole("button", { name: "عدّل الفريق" })).toHaveCount(0);
  }
});

test("the admin changes teams but has no trial box; the trial teams page is gone", async ({ page, isMobile }) => {
  await signInAs(page, /حسن رعد/);
  await page.goto("/teams");
  await editTeam(page, isMobile, "فريق التطوير");
  const dialog = page.getByRole("dialog", { name: "تعديل الفريق" });
  await expect(dialog.getByLabel("اسم الفريق")).toHaveValue("فريق التطوير");
  await expect(dialog.getByRole("checkbox", { name: /فريق تجريبي/ })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الفرق التجريبية", includeHidden: true })).toHaveCount(0);
});

test("the monitor opens a team and changes a member's job (never to CEO); others see the job only (21 December 2026)", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/teams/1");
  const job = page.getByRole("button", { name: /غيّر وظيفة سارة علي \(الآن: موظف\)/ });
  await job.click();
  const menu = page.getByRole("menu", { name: "وظيفة سارة علي" });
  await expect(menu.getByRole("menuitemradio", { name: "موظف" })).toBeDisabled();
  await expect(menu.getByRole("menuitemradio", { name: "المدير التنفيذي" })).toHaveCount(0);
  await expect(menu.getByRole("menuitemradio", { name: "مسؤول النظام" })).toHaveCount(0);
  await menu.getByRole("menuitemradio", { name: "قائد الفريق" }).click();
  await expect(menu.getByText("تجعل سارة علي قائد الفريق؟")).toBeVisible();
  await menu.getByRole("button", { name: "نعم، غيّرها" }).click();
  await expect(page.getByText("صار سارة علي قائد الفريق.")).toBeVisible();
  await expect(page.getByRole("button", { name: /غيّر وظيفة سارة علي \(الآن: قائد الفريق\)/ })).toBeVisible();
  // A department manager (not the CEO or the monitor) sees the jobs, with no menus.
  await switchTo(page, /أحمد كريم/);
  await page.goto("/teams/1");
  await expect(page.getByRole("heading", { name: "الأعضاء" })).toBeVisible();
  await expect(page.getByRole("button", { name: /غيّر وظيفة/ })).toHaveCount(0);
});
