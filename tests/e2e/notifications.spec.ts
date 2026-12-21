import { expect, test, type Page } from "@playwright/test";
import { signInAs, menuLink } from "./helpers";

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

test("a task given to Sara reaches her bell; a click opens the task and it is read", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة نصوص صفحة الدخول");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "سارة علي" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  await signOut(page);

  await signInAs(page, /سارة علي/);
  const bell = page.getByRole("button", { name: /الإشعارات: \d+ غير مقروءة/ });
  await expect(bell).toBeVisible();
  const before = Number((await bell.getAttribute("aria-label"))!.match(/\d+/)![0]);
  await bell.click();
  await page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: /أسند إليك.*مراجعة نصوص صفحة الدخول/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "مراجعة نصوص صفحة الدخول" })).toBeVisible();
  await expect(page.getByRole("button", { name: before > 1 ? new RegExp(`الإشعارات: ${before - 1} غير مقروءة`) : "الإشعارات" })).toBeVisible();
});

test("My tasks lists Sara's tasks, the late ones first, and each row opens its task", async ({ page, isMobile }) => {
  // On a computer they are the planets round My tasks (my-tasks.spec.ts).
  test.skip(!isMobile, "on a computer My tasks are planets (my-tasks.spec.ts)");
  await signInAs(page, /سارة علي/);
  await (await menuLink(page, "مهامي")).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  const late = page.getByRole("region", { name: /متأخرة/ });
  await expect(late.getByRole("link", { name: /TSK-109/ })).toBeVisible();
  // The first task group on the page is the late one (the summary above it has its own headings).
  await expect(page.locator("h2[id^=group-]").first()).toHaveText(/متأخرة/);
  await late.getByRole("link", { name: /TSK-109/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();
});

test("a required notification is locked; an optional one can be turned off", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  // The kinds sit in groups: open "Tasks" and "Comments".
  await page.getByRole("button", { name: /^المهام/ }).click();
  await page.getByRole("button", { name: /^التعليقات/ }).click();
  await expect(page.getByRole("checkbox", { name: /إسناد مهمة إليك/ })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: /إسناد مهمة إليك/ })).toBeChecked();
  await page.getByRole("checkbox", { name: /تعليق جديد/ }).uncheck();
  await page.getByRole("button", { name: "احفظ التفضيلات" }).click();
  await expect(page.getByText("حُفظت التفضيلات.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^التعليقات/ }).click();
  await expect(page.getByRole("checkbox", { name: /تعليق جديد/ })).not.toBeChecked();
  // Part of the group is off: its switch says "mixed".
  await expect(page.getByRole("switch", { name: "كل إشعارات التعليقات" })).toHaveAttribute("aria-checked", "mixed");
});

test("the notifications panel stays inside the screen (phone and computer)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  const box = (await page.getByRole("dialog", { name: "آخر الإشعارات" }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

// The client, 29 November 2026: "disable all chats and leave only announcements and comments".
test("notification groups: all chats off with one switch, announcements stay locked on, and quick choices", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  const chats = page.getByRole("switch", { name: "كل إشعارات المحادثات" });
  await chats.click();
  await expect(chats).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("switch", { name: "كل إشعارات الإعلانات" })).toBeDisabled();
  await expect(page.getByRole("switch", { name: "كل إشعارات التعليقات" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "احفظ التفضيلات" }).click();
  await expect(page.getByText("حُفظت التفضيلات.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("switch", { name: "كل إشعارات المحادثات" })).toHaveAttribute("aria-checked", "false");
  // "Everything" turns them all back on.
  await page.getByRole("button", { name: "كل شيء" }).click();
  await expect(page.getByRole("switch", { name: "كل إشعارات المحادثات" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("تغييرات لم تُحفظ بعد")).toBeVisible();
});

test("a long notifications list comes 10 a page, and the page is kept in the address (16 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  // 25 more notifications for Sara (copies of one she has), added to the demo data before the page loads.
  await page.addInitScript(() => {
    const raw = localStorage.getItem("p3.mock.db");
    if (!raw) return;
    const saved = JSON.parse(raw);
    const db = saved.db ?? saved;
    if (db.notifications.some((n: { id: number }) => n.id === 90001)) return;
    const mine = db.notifications.find((n: { user_id: number }) => n.user_id === 5);
    for (let i = 1; i <= 25; i++) {
      db.notifications.push({ ...mine, id: 90000 + i, at: new Date(Date.now() - i * 60_000).toISOString(), read: true });
    }
    localStorage.setItem("p3.mock.db", JSON.stringify(saved));
  });
  await page.goto("/notifications");
  const pager = page.getByRole("navigation", { name: "صفحات الإشعارات" });
  await expect(pager).toContainText(/1–10\s*من\s*\d+/);
  await expect(pager.getByRole("button", { name: "الصفحة 1" })).toHaveAttribute("aria-current", "page");
  await expect(pager.getByRole("button", { name: "السابق" })).toBeDisabled();

  await pager.getByRole("button", { name: "الصفحة 2" }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(pager).toContainText(/11–20\s*من/);
  await expect(pager.getByRole("button", { name: "الصفحة 2" })).toHaveAttribute("aria-current", "page");

  await pager.getByRole("button", { name: "التالي" }).click();
  await expect(page).toHaveURL(/[?&]page=3/);
  await expect(pager).toContainText(/21–/);

  // The back arrow returns to page 2.
  await page.goBack();
  await expect(pager).toContainText(/11–20\s*من/);

  // A page number that doesn't exist opens page 1; switching to "unread" starts again at page 1.
  await page.goto("/notifications?page=99");
  await expect(pager.getByRole("button", { name: "الصفحة 1" })).toHaveAttribute("aria-current", "page");
  await pager.getByRole("button", { name: "الصفحة 3" }).click();
  await expect(page).toHaveURL(/[?&]page=3/);
  await page.getByRole("button", { name: /^غير المقروءة/ }).click();
  await expect(page).not.toHaveURL(/page=/);
});

test("a notification swiped away (or hidden with its button) is read and leaves the list; it can be shown again (TSK-1148)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/notifications");
  const rows = page.getByRole("list", { name: "قائمة الإشعارات" }).getByRole("link");
  const first = rows.first();
  await expect(first).toBeVisible();
  // Its words without the "unread" note for screen readers (it is read once hidden).
  const words = async (row: typeof first) => (await row.textContent())!.replace("غير مقروء: ", "").trim().slice(0, 30);
  const name = await words(first);
  const before = await rows.count();

  // A finger swipes the first one toward the left side (a touch pointer, as a phone sends it).
  const box = (await first.boundingBox())!;
  const y = box.y + box.height / 2;
  const touch = { pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true };
  await first.dispatchEvent("pointerdown", { ...touch, clientX: box.x + box.width - 20, clientY: y });
  for (const x of [box.width - 60, box.width - 140, 40, 10]) await first.dispatchEvent("pointermove", { ...touch, clientX: box.x + x, clientY: y });
  await first.dispatchEvent("pointerup", { ...touch, clientX: box.x + 10, clientY: y });
  await expect(page).toHaveURL(/\/notifications/); // the swipe didn't open it
  await expect(rows.filter({ hasText: name })).toHaveCount(0);
  await expect(rows).toHaveCount(before - 1);

  // The button does the same with a mouse or the keyboard; it stays hidden after a reload.
  const second = rows.first();
  const secondName = await words(second);
  await page.getByRole("button", { name: "أخفِ هذا الإشعار" }).first().click();
  await expect(rows.filter({ hasText: secondName })).toHaveCount(0);
  await page.reload();
  await expect(rows.filter({ hasText: name })).toHaveCount(0);
  await page.getByRole("button", { name: "أظهر المخفية (2)" }).click();
  await expect(rows.filter({ hasText: name })).toHaveCount(1);
  await expect(rows).toHaveCount(before);
});
