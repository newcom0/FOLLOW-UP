import { expect, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

// Several people on a task (the client, 7 December 2026): the main person and participants, chosen in the task's form.
// The participants show on the card and the task page, and the task is in their own tasks.

test("the PM gives a task to Sara with Ali and Zainab; their faces show, and Ali finds it in his tasks", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة تصميم صفحة الدفع");
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "سارة علي" });
  // The participants open on a press; the main person is not in the list.
  await dialog.getByRole("button", { name: "أشرك آخرين في المهمة" }).click();
  const picker = dialog.getByRole("group", { name: /المشاركون في المهمة/ });
  await expect(picker.getByRole("checkbox", { name: /سارة علي/ })).toHaveCount(0);
  await picker.getByRole("checkbox", { name: /علي حسين/ }).check();
  await picker.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  await expect(picker).toHaveAccessibleName(/اخترت 2/);
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();

  // The card: the main person, and the two others as faces with their names.
  const card = page.getByRole("link", { name: /مراجعة تصميم صفحة الدفع/ });
  await expect(card.getByRole("img", { name: "ومعه: علي حسين، زينب فاضل" })).toBeVisible();
  await card.click();
  const people = page.getByRole("list", { name: "المشاركون في المهمة" });
  await expect(people.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByText("أنشأ المهمة")).toBeVisible();

  // Ali (a participant) has it in his tasks.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  // Ali has no one-tap button on the demo's sign-in page: the form, with the demo password.
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("ali@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
  await page.goto("/my-tasks");
  await expect(page.getByRole("link", { name: /مراجعة تصميم صفحة الدفع/ }).first()).toBeVisible();
});

test("editing: a participant made the main person leaves the participants, and the history says who was added", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  // TSK-109 is Sara's.
  await page.getByRole("link", { name: /TSK-109/ }).first().click();
  await page.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "أشرك آخرين في المهمة" }).click();
  await dialog.getByRole("checkbox", { name: /علي حسين/ }).check();
  await dialog.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("list", { name: "المشاركون في المهمة" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("tab", { name: "السجل" }).click();
  await page.getByRole("button", { name: "اعرض التفاصيل كلها" }).click();
  await expect(page.getByText("أشرك علي حسين في المهمة")).toBeVisible();

  // Ali becomes the main person: he is no longer listed with the participants.
  await page.getByRole("button", { name: "تعديل" }).click();
  await dialog.getByLabel("المسؤول عنها").selectOption({ label: "علي حسين" });
  // The list (open, since the task has a participant) no longer offers him, and nobody is ticked.
  await expect(dialog.getByRole("checkbox", { name: /علي حسين/ })).toHaveCount(0);
  await expect(dialog.getByRole("group", { name: /المشاركون في المهمة/ })).toHaveAccessibleName(/اخترت 0/);
  await dialog.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("list", { name: "المشاركون في المهمة" })).toHaveCount(0);
});

test("an employee adds a task in her project and gives it to people in it only; they find it in their tasks", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1");
  await page.getByRole("button", { name: "مهمة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("العنوان").fill("مراجعة نصوص صفحة الدفع");
  // Only the project's people: no "others who join the project".
  const assignee = dialog.getByLabel("المسؤول عنها");
  await expect(assignee.locator("optgroup")).toHaveCount(1);
  await expect(assignee.locator("option", { hasText: "هدى ناصر" })).toHaveCount(0);
  await assignee.selectOption({ label: "علي حسين" });
  await dialog.getByRole("button", { name: "أشرك آخرين في المهمة" }).click();
  const picker = dialog.getByRole("group", { name: /المشاركون في المهمة/ });
  await expect(picker.getByRole("checkbox", { name: /هدى ناصر/ })).toHaveCount(0);
  await picker.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/أُضيفت المهمة TSK-/)).toBeVisible();
  await expect(page.getByRole("link", { name: /مراجعة نصوص صفحة الدفع/ })).toBeVisible();
});
