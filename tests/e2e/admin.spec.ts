import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the admin adds a user, stops another, makes a team; the CEO reads it all in the audit log", async ({ page }) => {
  // Two sign-ins and many steps in one test: more time than the usual 30 s, like the other tests that sign in twice.
  test.setTimeout(60_000);
  await signInAs(page, /حسن رعد/);
  await page.goto("/admin");
  await page.getByRole("button", { name: "مستخدم جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مستخدم جديد" });
  await dialog.getByLabel("الاسم", { exact: true }).fill("ليلى سمير");
  await dialog.getByLabel("البريد الإلكتروني").fill("laila@demo.test");
  await dialog.getByLabel("كلمة المرور", { exact: true }).fill("Laila-Start-2026");
  await dialog.getByLabel("المسمى الوظيفي").fill("مصممة واجهات");
  await dialog.getByLabel("الفريق").selectOption({ label: "فريق التطوير" });
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("أُضيف المستخدم.")).toBeVisible();
  const users = page.getByRole("list", { name: "المستخدمون" });
  await expect(users.getByRole("button", { name: /ليلى سمير/ })).toBeVisible();

  await users.getByRole("button", { name: /زينب فاضل/ }).click();
  await page.getByRole("dialog", { name: /تعديل زينب فاضل/ }).getByRole("button", { name: "أوقف الحساب" }).click();
  await expect(users.getByRole("button", { name: /زينب فاضل/ }).getByText("موقوف")).toBeVisible();

  await page.getByRole("tab", { name: "الفرق" }).click();
  await page.getByRole("button", { name: "فريق جديد" }).click();
  const team = page.getByRole("dialog", { name: "فريق جديد" });
  await team.getByLabel("اسم الفريق").fill("فريق التصميم");
  await team.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByRole("list", { name: "الفرق" }).getByText("فريق التصميم")).toBeVisible();

  await page.getByRole("tab", { name: "الإعدادات وصحة البيانات" }).click();
  await expect(page.getByRole("region", { name: "صحة البيانات" }).getByText("حسابات نشطة")).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await signInAs(page, /مريم العبيدي/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "سجل العمليات" }).click();
  const log = page.getByRole("list", { name: "العمليات" });
  await expect(log.getByRole("listitem").filter({ hasText: "فريق التصميم" }).getByText(/أنشأ فريقاً/)).toBeVisible();
  await expect(log.getByRole("listitem").filter({ hasText: "زينب فاضل" }).getByText(/أوقف حساباً/)).toBeVisible();
  await expect(log.getByRole("listitem").filter({ hasText: "ليلى سمير" }).getByText(/أضاف مستخدماً/)).toBeVisible();
  await page.getByLabel("نوع العملية").selectOption({ label: "أوقف حساباً" });
  await expect(log.getByRole("listitem")).toHaveCount(1);
});

test("the top of the admin page: the numbers, the week's activity, the latest actions and the last changed accounts", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /حسن رعد/);
  await page.goto("/admin");

  // Four number cards; each small line says its numbers in words (one team all week).
  const numbers = page.getByRole("region", { name: "نظرة عامة" });
  const active = numbers.getByRole("listitem").filter({ hasText: "حسابات نشطة" });
  await expect(active).toContainText("موقوفة 0");
  await expect(numbers.getByRole("img", { name: "عدد الفرق في آخر 7 أيام: 1، 1، 1، 1، 1، 1، 1" })).toBeVisible();

  // The whole row of a recent account opens it (click anywhere): stop one from there.
  const people = page.getByRole("region", { name: "أحدث الحسابات" });
  await people.getByRole("button", { name: /سارة علي/ }).click();
  await page.getByRole("dialog", { name: /تعديل سارة علي/ }).getByRole("button", { name: "أوقف الحساب" }).click();
  await expect(page.getByText("أُوقف الحساب.")).toBeVisible();

  // The page counts again by itself: one stopped, she is the first of the recent accounts, and the newest line is hers.
  await expect(active).toContainText("موقوفة 1");
  await expect(people.getByRole("listitem").first()).toContainText("سارة علي");
  await expect(people.getByRole("listitem").first()).toContainText("موقوف");
  const latest = page.getByRole("table", { name: "آخر ما سجّله سجل العمليات" });
  await expect(latest.getByRole("row")).toHaveCount(6); // the heads and the 5 newest lines
  await expect(latest.getByRole("row").nth(1)).toContainText("أوقف حساباً: سارة علي");

  // The chart shows this week first and says each day's number in words; the other pill shows the week before.
  const activity = page.getByRole("region", { name: "النشاط" });
  await expect(activity.getByRole("img", { name: /هذا الأسبوع/ })).toBeVisible();
  await activity.getByRole("button", { name: "الأسبوع الماضي" }).click();
  await expect(activity.getByRole("button", { name: "الأسبوع الماضي" })).toHaveAttribute("aria-pressed", "true");
  await expect(activity.getByRole("img", { name: /الأسبوع الماضي/ })).toBeVisible();

  // "View all" opens the audit log.
  await page.getByRole("link", { name: /عرض الكل/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "سجل العمليات" })).toBeVisible();
});

test("wrong passwords lock the account; the sign-in page says so", async ({ page }) => {
  await page.goto("/login");
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("البريد الإلكتروني").fill("employee@demo.test");
    await page.getByLabel("كلمة المرور", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: "دخول", exact: true }).click();
    await expect(page.getByText("البريد أو كلمة المرور غير صحيحة.")).toBeVisible();
  }
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await expect(page.getByText(/الحساب مقفل مؤقتاً/)).toBeVisible();
});

test("a new account can't be saved without a password; the admin makes one, and the person signs in with it", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /حسن رعد/);
  await page.goto("/admin");
  await page.getByRole("button", { name: "مستخدم جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مستخدم جديد" });
  await dialog.getByLabel("الاسم", { exact: true }).fill("رنا علي");
  await dialog.getByLabel("البريد الإلكتروني").fill("rana@demo.test");
  await dialog.getByLabel("المسمى الوظيفي").fill("محاسبة");
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(dialog.getByText("اكتب كلمة مرور.")).toBeVisible();
  // "Make one": a strong password, shown so it can be given to the person.
  await dialog.getByRole("button", { name: "أنشئ كلمة مرور" }).click();
  const made = await dialog.getByLabel("كلمة المرور", { exact: true }).inputValue();
  expect(made).toHaveLength(12);
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("أُضيف المستخدم.")).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByLabel("البريد الإلكتروني").fill("rana@demo.test");
  await page.getByLabel("كلمة المرور", { exact: true }).fill(made);
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await expect(page.getByRole("button", { name: /حسابي: رنا علي/ })).toBeVisible();
});

test("the monitor adds a new account from Users: any job but the CEO and the system admin; she can't open those two or herself", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  // From her account menu (the top bar is full).
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "المستخدمون" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "المستخدمون" })).toBeVisible();

  // She opens the rows she may remove (not the CEO, not the system admin, not herself); changing them stays the admin's.
  const list = page.getByRole("list", { name: "المستخدمون" });
  await expect(list.getByRole("button", { name: "إزالة سارة علي من المنصة" })).toBeVisible();
  for (const name of ["مريم العبيدي", "حسن رعد", "هدى ناصر"]) {
    await expect(list.getByText(name)).toBeVisible();
    await expect(list.getByRole("button", { name: new RegExp(name) })).toHaveCount(0);
  }

  await page.getByRole("button", { name: "مستخدم جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "مستخدم جديد" });
  const roles = dialog.getByLabel("الدور");
  await expect(roles.locator("option", { hasText: "المدير التنفيذي" })).toHaveCount(0);
  await expect(roles.locator("option", { hasText: "مسؤول النظام" })).toHaveCount(0);
  await dialog.getByLabel("الاسم", { exact: true }).fill("نادية سالم");
  await dialog.getByLabel("البريد الإلكتروني").fill("nadia@demo.test");
  await roles.selectOption({ label: "قائد الفريق" });
  await dialog.getByRole("button", { name: "أنشئ كلمة مرور" }).click();
  await dialog.getByRole("button", { name: "احفظ" }).click();
  await expect(page.getByText("أُضيف المستخدم.")).toBeVisible();
  await expect(list.getByText("نادية سالم")).toBeVisible();
});

test("the monitor removes an employee from the platform (the row shows her stopped) and brings her back", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/users");
  const list = page.getByRole("list", { name: "المستخدمون" });
  // The whole row opens the window; it asks first and says nothing is deleted.
  await list.getByRole("button", { name: "إزالة زينب فاضل من المنصة" }).click();
  const dialog = page.getByRole("dialog", { name: "إزالة زينب فاضل من المنصة؟" });
  await expect(dialog.getByText(/لا يُحذف شيء/)).toBeVisible();
  await dialog.getByRole("button", { name: "أزله من المنصة" }).click();
  await expect(page.getByText("أُزيل زينب فاضل من المنصة.")).toBeVisible();
  const row = list.getByRole("button", { name: "إعادة زينب فاضل إلى المنصة" });
  await expect(row.getByText("موقوف")).toBeVisible();

  // Bring her back.
  await row.click();
  await page.getByRole("dialog", { name: "إعادة زينب فاضل إلى المنصة؟" }).getByRole("button", { name: "أعده إلى المنصة" }).click();
  await expect(page.getByText("عاد زينب فاضل إلى المنصة.")).toBeVisible();
  await expect(list.getByRole("button", { name: "إزالة زينب فاضل من المنصة" })).toBeVisible();
});

test("the monitor stops Zainab, then deletes her account after one more question; she is gone from the list (15 December 2026)", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/users");
  const list = page.getByRole("list", { name: "المستخدمون" });
  await list.getByRole("button", { name: "إزالة زينب فاضل من المنصة" }).click();
  await page.getByRole("dialog", { name: "إزالة زينب فاضل من المنصة؟" }).getByRole("button", { name: "أزله من المنصة" }).click();
  await expect(page.getByText("أُزيل زينب فاضل من المنصة.")).toBeVisible();

  await list.getByRole("button", { name: "إعادة زينب فاضل إلى المنصة" }).click();
  await page.getByRole("dialog", { name: "إعادة زينب فاضل إلى المنصة؟" }).getByRole("button", { name: "احذف الحساب" }).click();
  const sure = page.getByRole("dialog", { name: "حذف حساب زينب فاضل نهائياً؟" });
  await expect(sure.getByText(/لا يمكن إعادته/)).toBeVisible();
  await sure.getByRole("button", { name: "نعم، احذفه" }).click();
  await expect(page.getByText("حُذف حساب زينب فاضل.")).toBeVisible();
  await expect(list.getByText("زينب فاضل")).toHaveCount(0);
});
