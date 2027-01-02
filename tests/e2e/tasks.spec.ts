import { expect, test, type Page } from "@playwright/test";
import { dayFromNow, openCard, settled, signInAs } from "./helpers";

const column = (page: Page, name: string) => page.getByRole("region", { name: `عمود ${name}` });
const card = (page: Page, code: string) => page.getByRole("link", { name: new RegExp(code) });

/** Drags a card to a column with the mouse, in small steps (a real drag, not a jump). */
async function drag(page: Page, code: string, to: string) {
  await settled(page);
  await column(page, to).scrollIntoViewIfNeeded();
  await expect(card(page, code)).toBeInViewport();
  // The "turn on notifications" bar can show just now and push the board down, so the mouse would press where the card
  // was. Pick it up again until it is under the mouse and the board says a drag began.
  const heard = page.locator('[id^="DndLiveRegion"]');
  await expect(async () => {
    const from = await card(page, code).boundingBox();
    if (!from) throw new Error("not on screen");
    await page.mouse.move(from.x + from.width / 2, from.y + 20);
    if (!(await card(page, code).evaluate((el) => el.matches(":hover")))) throw new Error("the card moved away");
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 10, from.y + 30, { steps: 3 });
    try {
      await expect(heard).toContainText(/بدأ سحب|فوق عمود/, { timeout: 1000 });
    } catch (e) {
      await page.mouse.up();
      throw e;
    }
  }).toPass({ timeout: 10_000 });
  const target = await column(page, to).boundingBox();
  if (!target) throw new Error("not on screen");
  await page.mouse.move(target.x + target.width / 2, target.y + 80, { steps: 12 });
  await page.mouse.up();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

test.describe("on a computer", () => {
  test.skip(({ isMobile }) => isMobile, "dragging with the mouse is a computer test");

  test("the PM drags a card to another column", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    await drag(page, "TSK-118", "قيد التنفيذ");
    await expect(page.getByText("نُقلت TSK-118 إلى «قيد التنفيذ».")).toBeVisible();
    await expect(column(page, "قيد التنفيذ").getByRole("link", { name: /TSK-118/ })).toBeVisible();
  });

  test("a card says how long it has been in its column and who moved it there", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    const before = card(page, "TSK-118").getByText(/^في هذا العمود منذ /);
    await expect(before).toBeVisible();
    await drag(page, "TSK-118", "قيد التنفيذ");
    const moved = column(page, "قيد التنفيذ").getByRole("link", { name: /TSK-118/ });
    await expect(moved.getByText("في هذا العمود منذ أقل من دقيقة")).toBeVisible();
    await expect(moved.locator("time").first()).toHaveAttribute("title", /نقلها أحمد كريم/);
  });

  test("a drag still lands on a narrower, scrolled page (the toolbar wraps)", async ({ page }) => {
    // The dragged copy once followed the page's animated box instead of the screen, so on a scrolled page it floated
    // far above the pointer and missed the column.
    await page.setViewportSize({ width: 1024, height: 680 });
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    await drag(page, "TSK-115", "قيد التنفيذ");
    await expect(page.getByText("نُقلت TSK-115 إلى «قيد التنفيذ».")).toBeVisible();
  });

  test("dropping on 'blocked' asks why, and the card shows the reason", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    // TSK-092 ("testing") is two columns from "blocked", so both are on screen together on any computer width.
    await drag(page, "TSK-092", "متوقفة");
    const dialog = page.getByRole("dialog", { name: /إيقاف TSK-092/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "أوقف المهمة" }).click();
    await expect(dialog.getByText("اكتب السبب أولاً.")).toBeVisible();
    await dialog.getByLabel("لماذا توقفت المهمة؟").fill("بانتظار تصميم الواجهة");
    await dialog.getByRole("button", { name: "أوقف المهمة" }).click();
    await expect(dialog).toBeHidden();
    await expect(column(page, "متوقفة").getByText("بانتظار تصميم الواجهة")).toBeVisible();
  });

  test("a card moves with the keyboard: Space, an arrow, Space", async ({ page }) => {
    await signInAs(page, /أحمد كريم/);
    await page.goto("/projects/1");
    // Each step waits for what a screen reader hears, so the test also checks those announcements.
    const heard = page.locator('[id^="DndLiveRegion"]');
    await card(page, "TSK-118").focus();
    await page.keyboard.press("Space");
    // "Picked up", then at once "over its own column" (the second message replaces the first).
    await expect(heard).toContainText(/بدأ سحب TSK-118|فوق عمود جديدة/);
    // Right to left: the next column ("قيد الانتظار") is on the left.
    // dnd-kit starts listening for the arrows a moment after the pick-up (a setTimeout in its KeyboardSensor), so a
    // robot-fast press can be missed. Press again until it is heard, but never again once it was.
    await expect(async () => {
      if (!(await heard.textContent())?.includes("فوق عمود قيد الانتظار")) await page.keyboard.press("ArrowLeft");
      await expect(heard).toContainText("فوق عمود قيد الانتظار", { timeout: 300 });
    }).toPass({ timeout: 5000 });
    await page.keyboard.press("Space");
    await expect(heard).toContainText("أُفلتت TSK-118 في عمود قيد الانتظار");
    await expect(column(page, "قيد الانتظار").getByRole("link", { name: /TSK-118/ })).toBeVisible();
  });
});

test("the PM adds a task, and it opens from its card", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog.getByText("اكتب عنوان المهمة.")).toBeVisible();
  await dialog.getByLabel("العنوان").fill("صفحة إعدادات الإشعارات");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "سارة علي" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();

  await column(page, "جديدة").getByRole("link", { name: /صفحة إعدادات الإشعارات/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعدادات الإشعارات" })).toBeVisible();
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByText("أنشأ المهمة")).toBeVisible();
});

test("the person a task is given to marks it done straight away; no approval needed (15 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  // She works in the project, so she may add a task (the client, 7 December 2026); editing tasks stays the managers'.
  await expect(page.getByRole("button", { name: "مهمة جديدة" })).toBeVisible();
  // TSK-109 is Sara's own task.
  await card(page, "TSK-109").click();
  await expect(page.getByRole("heading", { level: 1, name: "صفحة إعلانات الشركة" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تعديل" })).toHaveCount(0);
  // No "sends it for approval" hint for the person it is given to.
  await expect(page.getByText("اختيار حالة الإكمال يرسل طلب اعتماد إلى مدير القسم.")).toHaveCount(0);
  await page.getByLabel("الحالة").selectOption({ label: "مكتملة" });
  await expect(page.getByLabel("الحالة")).toHaveValue("completed");
  await expect(page.getByText("أُرسل طلب اعتماد الإكمال إلى مدير القسم.")).toHaveCount(0);
  await expect(page.getByText(/بانتظار اعتماد الإكمال:/)).toHaveCount(0);
});

test("the PM sends a completion back with a note", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await card(page, "TSK-099").click();
  await page.getByRole("button", { name: "أرجعها مع ملاحظة" }).click();
  const dialog = page.getByRole("dialog", { name: /إرجاع TSK-099/ });
  await dialog.getByLabel("ما الذي يحتاج إلى إصلاح؟").fill("أضف اختباراً للتنبيه المتأخر");
  await dialog.getByRole("button", { name: "أرجعها" }).click();
  await expect(page.getByText(/أُرجعت المهمة:/)).toBeVisible();
  await expect(page.getByText("«أضف اختباراً للتنبيه المتأخر»").first()).toBeVisible();
  await expect(page.getByLabel("الحالة")).toHaveValue("in_review");
});

test("comments are added, and the history says who did what", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await openCard(card(page, "TSK-097"));
  await expect(page.getByText("سبب التوقف:")).toBeVisible();
  await page.getByLabel("أضف تعليقاً").fill("حصلنا على الصلاحية، أكمل العمل.");
  await page.getByRole("button", { name: "أرسل التعليق" }).click();
  await expect(page.getByRole("tabpanel").getByText("حصلنا على الصلاحية، أكمل العمل.")).toBeVisible();
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText("أضاف تعليقاً")).toBeVisible();
  await expect(page.getByRole("tabpanel").getByText("أوقفها")).toBeVisible();
});

test("the PM changes the due date with a reason; it shows in the history", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await card(page, "TSK-118").click();
  await page.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog", { name: /تعديل TSK-118/ });
  await dialog.getByLabel("موعد التسليم").fill(dayFromNow(8));
  await dialog.getByLabel(/سبب تغيير موعد التسليم/).fill("أُضيف تقرير الفرق");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByRole("tabpanel").getByText(/غيّر موعد التسليم/)).toBeVisible();
  await expect(page.getByRole("tabpanel").getByText("«أُضيف تقرير الفرق»")).toBeVisible();
});

test("a new task can be given to anyone in the company; someone outside the project joins it", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("link", { name: /تطبيق المبيعات/ }).first().click();
  await page.getByRole("button", { name: /مهمة جديدة/ }).click();
  await page.getByLabel("العنوان").fill("مراجعة تصميم شاشة الطلبات");
  await page.getByLabel("المسؤول عنها").selectOption({ label: "هدى ناصر" });
  await expect(page.getByText("سيُضاف إلى أعضاء المشروع ويُبلَّغ.")).toBeVisible();
  await page.getByRole("button", { name: /أضف|احفظ/ }).last().click();
  // On the project's tracks, a task in none of them gathers under «بلا محور».
  await page.getByRole("tab", { name: "المحاور" }).click();
  await page.getByRole("list", { name: "محاور المشروع" }).getByRole("button", { name: /^بلا محور/ }).click();
  await expect(page.getByText("مراجعة تصميم شاشة الطلبات").first()).toBeVisible();
});

// The client, 29 November 2026: a task's comments reach the bell. Whoever is called with @ is "mentioned"; the rest of
// the project hears about the comment.
test("a comment with @: the mentioned person and the project's members get it in the bell, and it opens the task", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await openCard(card(page, "TSK-097"));
  await expect(page).toHaveURL(/\/tasks\/\d+$/);
  const taskUrl = page.url();
  const box = page.getByLabel("أضف تعليقاً");
  await box.fill("وصلت الصلاحية. ");
  await box.pressSequentially("@سا");
  await page.getByRole("listbox", { name: "اختر من تذكره" }).getByRole("button", { name: /سارة علي/ }).click();
  await box.pressSequentially("راجعيها اليوم");
  await page.getByRole("button", { name: "أرسل التعليق" }).click();
  const comment = page.getByRole("tabpanel").getByRole("listitem").filter({ hasText: "راجعيها اليوم" });
  await expect(comment.getByText("@سارة علي")).toHaveClass(/text-accent-ink/);
  await signOut(page);

  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  const bell = page.getByRole("dialog", { name: "آخر الإشعارات" });
  await bell.getByRole("link", { name: /أحمد كريم ذكرك في تعليق على TSK-097: «وصلت الصلاحية\. @سارة علي راجعيها اليوم»/ }).click();
  await expect(page).toHaveURL(taskUrl);
  await signOut(page);

  // Mustafa is in the project but wasn't called: he hears about the comment.
  await signInAs(page, /مصطفى جواد/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  await expect(page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: /أحمد كريم علّق على TSK-097: «وصلت الصلاحية/ })).toBeVisible();
});

test("the monitoring officer makes and assigns tasks like a team leader, in any project", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/projects/2");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة تقرير الزيارات");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "علي حسين" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  const card = column(page, "جديدة").getByRole("link", { name: /مراجعة تقرير الزيارات/ });
  await expect(card).toContainText("علي حسين");
  // She moves it, like a team leader.
  await card.click();
  await page.getByLabel("الحالة").selectOption({ label: "قيد التنفيذ" });
  await expect(page.getByText(/نُقلت TSK-\d+ إلى «قيد التنفيذ»\./)).toBeVisible();
});

test("an employee who made a task for a colleague edits it and finishes it with no approval (16 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة نصوص الصفحة");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "علي حسين" });
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  await column(page, "جديدة").getByRole("link", { name: /مراجعة نصوص الصفحة/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "مراجعة نصوص الصفحة" })).toBeVisible();

  // She may edit it, though it is Ali's task.
  await page.getByRole("button", { name: "تعديل" }).click();
  const edit = page.getByRole("dialog", { name: /^تعديل TSK-/ });
  await edit.getByLabel("العنوان").fill("مراجعة نصوص الصفحة الرئيسية");
  await edit.getByRole("button", { name: "احفظ" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "مراجعة نصوص الصفحة الرئيسية" })).toBeVisible();

  // And mark it done straight away: no approval request.
  await page.getByLabel("الحالة").selectOption({ label: "مكتملة" });
  await expect(page.getByLabel("الحالة")).toHaveValue("completed");
  await expect(page.getByText("أُرسل طلب اعتماد الإكمال إلى مدير القسم.")).toHaveCount(0);
});

test("cancelling a task asks why, and the reason shows in red on the task and its card (16 December 2026)", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await card(page, "TSK-118").click();
  await page.getByLabel("الحالة").selectOption({ label: "ملغاة" });
  const dialog = page.getByRole("dialog", { name: /إلغاء TSK-118/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "ألغِ المهمة" }).click();
  await expect(dialog.getByText("اكتب السبب أولاً.")).toBeVisible();
  await dialog.getByLabel("لماذا أُلغيت المهمة؟").fill("العميل ألغى هذه الشاشة");
  await dialog.getByRole("button", { name: "ألغِ المهمة" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("الحالة")).toHaveValue("cancelled");
  const reason = page.getByText("سبب الإلغاء:").locator("..");
  await expect(reason).toContainText("العميل ألغى هذه الشاشة");
  await expect(reason).toHaveClass(/text-danger/);
  await page.goto("/projects/1?view=all");
  await expect(column(page, "ملغاة").getByText("العميل ألغى هذه الشاشة")).toBeVisible();
});
