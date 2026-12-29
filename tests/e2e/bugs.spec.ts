import { expect, test, type Page } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

// Since 14 December 2026 (Yasser) the bugs are not in the side rail: each project has its own Bugs list (the button
// next to Files on its board), and each task's page lists the bugs about it. Reporting from there is already tied to
// the project, and from a task's page to the task too.

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}
const status = (page: Page, name: string) => page.getByText(name, { exact: true }).first();

/** Zainab has no one-tap button (the login page shows one account per job), so she signs in with the form. */
async function signInAsZainab(page: Page) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

test("the whole flow from inside the project: Zainab reports, the PM assigns Sara, Sara fixes, Zainab sends it back", async ({ page }) => {
  test.slow(); // four people sign in one after another
  await signInAsZainab(page);
  // Not in the side rail any more: inside the project, next to its files.
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الأخطاء البرمجية", includeHidden: true })).toHaveCount(0);
  await page.goto("/projects/1");
  await page.getByRole("link", { name: /^الأخطاء/ }).click();
  await expect(page).toHaveURL(/\/projects\/1\/bugs$/);
  await expect(page.getByRole("heading", { level: 1, name: "الأخطاء البرمجية" })).toBeVisible();
  await page.getByRole("button", { name: "سجّل مشكلة" }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل مشكلة برمجية" });
  // The project is already chosen: no project to pick.
  await expect(dialog.getByText("منصة الحجز الإلكتروني")).toBeVisible();
  await expect(dialog.getByLabel("المشروع")).toHaveCount(0);
  await dialog.getByLabel("العنوان").fill("الصورة لا تظهر في الإعلان");
  await dialog.getByLabel("درجة الخطورة").selectOption({ label: "عالية" });
  await dialog.getByRole("button", { name: "سجّل المشكلة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "الصورة لا تظهر في الإعلان" })).toBeVisible();
  await expect(status(page, "مُسجّلة")).toBeVisible();
  // The way back is the project's bugs.
  await expect(page.getByRole("navigation", { name: "مسار الصفحة" }).getByRole("link", { name: "الأخطاء البرمجية" })).toHaveAttribute("href", "/projects/1/bugs");
  const url = page.url();
  await signOut(page);

  await signInAs(page, /أحمد كريم/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  await page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: /زينب فاضل سجّل مشكلة/ }).click();
  await page.getByRole("button", { name: "تعديل" }).click();
  const edit = page.getByRole("dialog", { name: /تعديل BUG-/ });
  await edit.getByLabel("المطور المسؤول").selectOption({ label: "سارة علي" });
  await edit.getByRole("button", { name: "احفظ" }).click();
  await expect(status(page, "مُسندة")).toBeVisible();
  await signOut(page);

  await signInAs(page, /سارة علي/);
  await page.goto(url);
  await page.getByRole("button", { name: "ابدأ الإصلاح" }).click();
  await expect(status(page, "قيد الإصلاح")).toBeVisible();
  await page.getByRole("button", { name: "أصلحتُها: إلى الاختبار" }).click();
  await expect(status(page, "قيد الاختبار")).toBeVisible();
  await signOut(page);

  await signInAsZainab(page);
  await page.goto(url);
  await page.getByRole("button", { name: "لم تُحل: أعدها للمطور" }).click();
  const back = page.getByRole("dialog", { name: /إعادة BUG-/ });
  await back.getByRole("button", { name: "أعدها للمطور" }).click();
  await expect(back.getByText("اكتب لماذا لم تُحل المشكلة.")).toBeVisible();
  await back.getByLabel("ما الذي لم يُحل؟").fill("الصورة ما زالت لا تظهر على الهاتف");
  await back.getByRole("button", { name: "أعدها للمطور" }).click();
  await expect(status(page, "أُعيدت للمطور")).toBeVisible();
  await expect(page.getByText("الصورة ما زالت لا تظهر على الهاتف")).toBeVisible();
});

test("a task's page lists only the bugs about it, and a bug reported there is tied to the task", async ({ page }) => {
  await signInAsZainab(page);
  // BUG-1 is about TSK-118: open the task from the bug.
  await page.goto("/bugs/1");
  await page.getByRole("link", { name: /TSK-118/ }).click();
  const section = page.getByRole("region", { name: /^الأخطاء البرمجية/ });
  await expect(section.getByRole("link", { name: /BUG-1/ })).toBeVisible();
  await expect(section.getByRole("link", { name: /BUG-2/ })).toHaveCount(0);

  await section.getByRole("button", { name: "سجّل مشكلة" }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل مشكلة برمجية" });
  await expect(dialog.getByText("TSK-118")).toBeVisible();
  await expect(dialog.getByLabel("المهمة المرتبطة (اختياري)")).toHaveCount(0);
  await dialog.getByLabel("العنوان").fill("حقل البريد يقبل نصاً فارغاً");
  await dialog.getByRole("button", { name: "سجّل المشكلة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "حقل البريد يقبل نصاً فارغاً" })).toBeVisible();
  await page.getByRole("link", { name: /TSK-118/ }).click();
  await expect(page.getByRole("region", { name: /^الأخطاء البرمجية/ }).getByRole("link", { name: /حقل البريد يقبل نصاً فارغاً/ })).toBeVisible();
});

test("a project's simple list (open, late, closed, all), and the totals the dashboards open", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1/bugs?show=late");
  await expect(page.getByRole("button", { name: /^المتأخرة/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: /BUG-1/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /BUG-2/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^الكل/ }).click();
  await expect(page.getByRole("link", { name: /BUG-2/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /BUG-5/ })).toBeVisible(); // closed
  await expect(page.getByRole("link", { name: /BUG-6/ })).toHaveCount(0); // another project's

  // The totals (the CEO's and the monitor's dashboards open them): every row opens that project's own list.
  await page.goto("/bugs");
  await expect(page.getByRole("heading", { level: 1, name: "الأخطاء البرمجية في المشاريع" })).toBeVisible();
  await page.getByRole("button", { name: "متأخرة", exact: true }).click();
  await expect(page).toHaveURL(/show=late/);
  await page.getByRole("region", { name: "حسب المشروع" }).getByRole("link", { name: "منصة الحجز الإلكتروني" }).click();
  await expect(page).toHaveURL(/\/projects\/1\/bugs\?show=late$/);
  await expect(page.getByRole("link", { name: /BUG-1/ })).toBeVisible();

  // An old link to one project's bugs goes on to that project.
  await page.goto("/bugs?project=2");
  await expect(page).toHaveURL(/\/projects\/2\/bugs$/);
  await expect(page.getByRole("link", { name: /BUG-6/ })).toBeVisible();
});
