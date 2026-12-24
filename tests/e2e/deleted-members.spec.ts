import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// A deleted employee is no longer shown as a member in the chat or in projects (TSK-1240); their data stays.
/**
 * Zainab's account was stopped and deleted; the server still lists her id, as it does today. Done from a page where the
 * site isn't running: a page still busy with signing in could save its own copy of the data over this one.
 */
async function deleteZainab(page: Page) {
  await page.goto("/offline.html");
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
    const zainab = saved.db.users.find((u: { id: number }) => u.id === 7);
    Object.assign(zainab, { active: false, deleted_at: "2026-12-20T08:00:00Z" });
    for (const p of saved.db.projects) if (!p.member_ids.includes(7)) p.member_ids.push(7);
    saved.db.groups[0].member_ids.push(7);
    localStorage.setItem("p3.mock.db", JSON.stringify(saved));
  });
}

test("a deleted employee leaves the chat's member lists and counts", async ({ page, isMobile }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/g-1");
  await expect(page.getByText(/مجموعة · 4 أعضاء/)).toBeVisible();
  await deleteZainab(page);
  await page.goto("/chat/g-1");
  // Still four: her id is in the group, her account is deleted.
  await expect(page.getByText(/مجموعة · 4 أعضاء/)).toBeVisible();
  await page.getByRole("button", { name: /معلومات المحادثة وأعضاؤها/ }).click();
  const info = page.getByRole("dialog", { name: "معلومات المحادثة" });
  await expect(info.getByText("مصطفى جواد")).toBeVisible();
  await expect(info.getByText("زينب فاضل")).toHaveCount(0);
  if (isMobile) return; // the server's member panel is on a computer only
  await page.goto("/chat/c-1");
  const panel = page.getByRole("complementary", { name: "أعضاء القناة" });
  await expect(panel.getByText("سارة علي")).toBeVisible();
  await expect(panel.getByText("زينب فاضل")).toHaveCount(0);
});

test("a deleted employee is not among a project's members", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await deleteZainab(page);
  await page.goto("/projects/1/settings");
  await page.getByRole("tab", { name: "الأعضاء" }).click();
  await expect(page.getByText(/^الأعضاء \(\d+\)$/)).toBeVisible();
  await expect(page.getByText("سارة علي").first()).toBeVisible();
  await expect(page.getByText("زينب فاضل")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "احفظ الأعضاء" })).toBeDisabled();
});
