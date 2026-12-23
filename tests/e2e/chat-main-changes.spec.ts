import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Pinned messages (TSK-1241) and deleted accounts (TSK-1240) in the Planets and Nodes designs. Planets has a chat page of
// its own, so a change made only in the other one would be missing there. The dashboard has chat-pins.spec.ts and
// deleted-members.spec.ts.
const messages = (page: Page) => page.getByRole("list", { name: "الرسائل", exact: true });
const pinsWindow = (page: Page) => page.getByRole("dialog", { name: "الرسائل المثبّتة" });

for (const design of ["planets", "nodes"] as const) {
  test.describe(`the ${design} design`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((d) => {
        for (let id = 1; id < 10; id++) localStorage.setItem(`p3.design.${id}`, d);
      }, design);
    });

    test("a message is pinned from its menu, which shows whole, and found again from the chat's header", async ({ page }) => {
      await signInAs(page, /مصطفى جواد/);
      await page.goto("/chat/g-1");
      await expect(page.locator("html")).toHaveAttribute("data-design", design);
      const row = messages(page).getByRole("listitem").filter({ hasText: "شكراً هدى. الدورة الحالية" });
      await row.hover();
      await row.getByRole("button", { name: "خيارات الرسالة" }).click();
      // The whole menu is inside the list of messages, also where the list is short (a phone in the planets design).
      const inside = () =>
        page.getByRole("menu", { name: "خيارات الرسالة" }).evaluate((menu) => {
          const list = menu.closest(".overflow-y-auto")!.getBoundingClientRect();
          const box = menu.getBoundingClientRect();
          return box.top >= list.top && box.bottom <= list.bottom && box.left >= list.left && box.right <= list.right;
        });
      await expect.poll(inside).toBe(true);
      await page.getByRole("menuitem", { name: /ثبّت الرسالة/ }).click();
      await page.getByRole("dialog", { name: "تثبيت الرسالة" }).getByRole("button", { name: "ثبّتها" }).click();
      await expect(row.getByText("مثبّتة")).toBeVisible();
      await expect(messages(page).getByText(/في هذه المحادثة\./)).toBeVisible();
      await page.getByRole("button", { name: "الرسائل المثبّتة: 1" }).click();
      await pinsWindow(page).getByRole("button", { name: /اعرض رسالة أحمد كريم في المحادثة/ }).click();
      await expect(pinsWindow(page)).toBeHidden();
      await expect(row).toBeInViewport();
    });

    test("a deleted employee is not counted or listed in a chat", async ({ page }) => {
      await signInAs(page, /أحمد كريم/);
      await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem("p3.mock.db")!);
        Object.assign(
          saved.db.users.find((u: { id: number }) => u.id === 7),
          { active: false, deleted_at: "2026-12-20T08:00:00Z" },
        );
        saved.db.groups[0].member_ids.push(7);
        localStorage.setItem("p3.mock.db", JSON.stringify(saved));
      });
      await page.goto("/chat/g-1");
      await expect(page.getByText(/مجموعة · 4 أعضاء/)).toBeVisible();
      await page.getByRole("button", { name: /معلومات المحادثة وأعضاؤها/ }).click();
      const info = page.getByRole("dialog", { name: "معلومات المحادثة" });
      await expect(info.getByText("مصطفى جواد")).toBeVisible();
      await expect(info.getByText("زينب فاضل")).toHaveCount(0);
    });
  });
}
