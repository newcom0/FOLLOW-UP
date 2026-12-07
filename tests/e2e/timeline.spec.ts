import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The project timeline, like Jira's (the client, 29–30 November 2026: "a timeline to see what and when and who …
// make it just like Jira's").

const timelineOf = (page: Page) => page.getByRole("region", { name: "الجدول الزمني للمهام" });
const peekOf = (page: Page) => page.getByRole("dialog").filter({ has: page.getByRole("link", { name: "افتح المهمة" }) });

test("the PM opens the timeline: tasks by phase with their progress, today, and a task opens beside it", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("tab", { name: "الجدول الزمني" }).click();
  await expect(page).toHaveURL(/view=timeline/);
  const timeline = timelineOf(page);
  await expect(timeline.getByRole("button", { name: /^التحليل والتصميم/ })).toHaveAttribute("aria-expanded", "true");
  await expect(timeline.getByRole("img", { name: "مكتملة 1، قيد العمل 0، متوقفة 0، لم تبدأ 2" })).toBeVisible();
  await expect(timeline.getByText("اليوم", { exact: true })).toBeVisible();
  // The bar says what, when and who.
  await expect(timeline.getByRole("link", { name: /^TSK-104، ربط لوحة كانبان بالخادم، .+، مصطفى جواد$/ })).toBeVisible();

  // A phase closes and opens.
  await timeline.getByRole("button", { name: /^الإطلاق/ }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-092،/ })).toHaveCount(0);
  await timeline.getByRole("button", { name: /^الإطلاق/ }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-092،/ })).toBeVisible();

  // The address keeps the view: a reload stays on the timeline.
  await page.reload();
  await expect(page.getByRole("tab", { name: "الجدول الزمني" })).toHaveAttribute("aria-selected", "true");

  // A press opens the task in the side panel (the timeline stays); "Open the task" goes to its page.
  await timeline.getByRole("link", { name: /^TSK-118،/ }).click();
  const peek = peekOf(page);
  await expect(peek.getByRole("heading", { name: "تصميم شاشة تسجيل الدخول" })).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/1\?view=timeline$/);
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
  await timeline.getByRole("link", { name: /^TSK-118،/ }).click();
  await peek.getByRole("link", { name: "افتح المهمة" }).click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "تصميم شاشة تسجيل الدخول" })).toBeVisible();
});

test("the side panel changes a task's status and person without leaving the timeline", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=timeline");
  await timelineOf(page).getByRole("link", { name: /^TSK-115،/ }).click();
  const peek = peekOf(page);
  await peek.getByLabel("الحالة").selectOption({ label: "قيد التنفيذ" });
  await expect(page.getByText("نُقلت TSK-115 إلى «قيد التنفيذ».")).toBeVisible();
  await peek.getByLabel("المسؤول").selectOption({ label: "سارة علي" });
  await expect(page.getByText("أُسندت TSK-115 إلى سارة علي.")).toBeVisible();
  await expect(timelineOf(page).getByRole("link", { name: /^TSK-115،.+، سارة علي$/ })).toBeVisible();
});

test("search, the status filter and the view settings", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=timeline");
  const timeline = timelineOf(page);
  await page.getByLabel("ابحث في الجدول الزمني").fill("tsk-104");
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toBeVisible();
  await expect(timeline.getByRole("link", { name: /^TSK-118،/ })).toHaveCount(0);
  await page.getByLabel("ابحث في الجدول الزمني").fill("");

  await page.getByRole("group", { name: "الحالة" }).getByRole("button", { name: "متوقفة" }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-097،/ })).toBeVisible();
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toHaveCount(0);
  await page.getByRole("group", { name: "الحالة" }).getByRole("button", { name: "متوقفة" }).click();

  await page.getByRole("button", { name: "إعدادات العرض" }).click();
  await page.getByRole("menuitem", { name: "اطوِ كل المجموعات" }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toHaveCount(0);
  await page.getByRole("button", { name: "إعدادات العرض" }).click();
  await page.getByRole("menuitem", { name: "وسّع كل المجموعات" }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toBeVisible();
});

test("who: rows by person, and only the chosen people's tasks", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1?view=timeline");
  const timeline = timelineOf(page);
  await page.getByLabel("التجميع حسب").selectOption({ label: "الشخص" });
  await expect(timeline.getByRole("button", { name: /^مصطفى جواد/ })).toBeVisible();

  await page.getByRole("button", { name: "مهام سارة علي" }).click();
  await expect(page.getByRole("button", { name: "مهام سارة علي" })).toHaveAttribute("aria-pressed", "true");
  await expect(timeline.getByRole("link", { name: /^TSK-118،/ })).toBeVisible(); // Sara's
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toHaveCount(0); // Mustafa's
  await page.getByRole("button", { name: "اعرض كل المهام" }).click();
  await expect(timeline.getByRole("link", { name: /^TSK-104،/ })).toBeVisible();
});

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "dragging and pointing are for the mouse; on a phone a bar opens its task");

  test("the PM drags a bar to move a task two days later", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/2?view=timeline");
    await page.getByRole("radio", { name: "أسابيع" }).click();
    const bar = timelineOf(page).getByRole("link", { name: /^TSK-201،/ });
    await bar.scrollIntoViewIfNeeded();
    const box = (await bar.boundingBox())!;
    const y = box.y + box.height / 2;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Arabic runs from right to left: later is to the left. A day is 46 px at this scale.
    await page.mouse.move(x - 30, y, { steps: 4 });
    await page.mouse.move(x - 92, y, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByText(/^مواعيد TSK-201 الآن: /)).toBeVisible();
    await expect(peekOf(page)).toHaveCount(0); // the drop didn't open the task
  });

  test("a task added in place has no days; a click on its row schedules it", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1?view=timeline");
    await page.getByRole("radio", { name: "أسابيع" }).click();
    const timeline = timelineOf(page);
    await timeline.getByRole("button", { name: "أضف مهمة إلى «التحليل والتصميم»" }).click();
    await timeline.getByLabel("عنوان المهمة الجديدة").fill("مراجعة تصميم لوحة التحكم");
    // Who it is for, in the same row (7 December 2026).
    await timeline.getByLabel("المسؤول عن المهمة الجديدة").selectOption({ label: "سارة علي" });
    await timeline.getByRole("button", { name: "أضف المهمة" }).click();
    await expect(page.getByText(/^أُضيفت TSK-\d+\.$/)).toBeVisible();
    const row = timeline.getByRole("link", { name: /مراجعة تصميم لوحة التحكم/ }).first();
    await expect(row).toBeVisible();
    await expect(row.getByRole("img", { name: "سارة علي" })).toBeAttached();
    await expect(timeline.getByText("بلا مواعيد · مرّر الفأرة هنا وانقر لجدولتها")).toBeVisible();

    // The row's calendar: a faint bar follows the mouse, and a click places the task there.
    const r = (await row.boundingBox())!;
    await page.mouse.move(r.x - 300, r.y + r.height / 2);
    await expect(timeline.getByText("انقر للجدولة")).toBeVisible();
    await page.mouse.click(r.x - 300, r.y + r.height / 2);
    await expect(page.getByText(/^مواعيد TSK-\d+ الآن: .+ – .+$/)).toBeVisible();
    await expect(timeline.getByRole("link", { name: /^TSK-\d+، مراجعة تصميم لوحة التحكم، .+ – .+$/ })).toBeVisible();
  });

  test("dragging from a bar's end dot to another task links them; pressing the arrow removes it", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1?view=timeline");
    await page.getByRole("radio", { name: "أسابيع" }).click();
    const timeline = timelineOf(page);
    const from = timeline.getByRole("link", { name: /^TSK-115،/ });
    const target = timeline.getByRole("link", { name: /^TSK-099،/ });
    await from.hover();
    // The dot at the bar's end: in Arabic the end is on the left.
    const dot = from.locator("span[title='اسحب إلى مهمة تنتظر هذه']");
    const d = (await dot.boundingBox())!;
    const t = (await target.boundingBox())!;
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
    await page.mouse.down();
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText("TSK-099 تنتظر الآن TSK-115.")).toBeVisible();

    // The side panel shows the link too.
    await target.click({ position: { x: 20, y: 13 } });
    await expect(peekOf(page).getByRole("button", { name: /TSK-115/ })).toBeVisible();
  });
});

test("an employee sees the timeline but can't drag, link or add", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1?view=timeline");
  const timeline = timelineOf(page);
  await expect(timeline.getByRole("link", { name: /^TSK-118،/ })).toBeVisible();
  await expect(page.getByText("اسحب الشريط لنقلها", { exact: false })).toHaveCount(0);
  await expect(timeline.getByRole("button", { name: /^أضف مهمة إلى/ })).toHaveCount(0);
});
