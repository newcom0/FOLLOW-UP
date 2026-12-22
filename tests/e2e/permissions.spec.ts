import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The permissions page (TSK-1181, 21 December 2026): the monitor (and the system admin) make a role without touching
// the database: pages hidden, read only, or read and write, and its actions; changed lines show «not saved yet» and
// a turning circle while saving (BUG-2); then she puts Sara in it, and Sara can read the bugs but not report one.

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

test("the monitor makes a read-only role on the permissions page and gives it to Sara, who reads the bugs but can't change them", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /هدى ناصر/);
  // From her account menu.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "الصلاحيات" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "الصلاحيات" })).toBeVisible();

  await page.getByRole("button", { name: "دور جديد" }).click();
  await page.getByLabel("الاسم بالعربية").fill("مدقق");
  await page.getByLabel("الاسم بالإنجليزية").fill("Auditor");
  // The bugs: read only.
  await page.getByRole("radiogroup", { name: "صفحة الأخطاء البرمجية" }).getByRole("radio", { name: "قراءة فقط" }).click();
  const bar = page.getByRole("region", { name: "حفظ الصلاحيات" });
  await expect(bar.getByText("تغييرات لم تُحفظ بعد")).toBeVisible();
  await expect(bar.getByRole("img", { name: "لم يُحفظ بعد" })).toBeVisible();
  await bar.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظت الصلاحيات. تسري على أصحابها الآن.")).toBeVisible();
  await expect(bar).toHaveCount(0);

  // A saved role: a change marks its own line only.
  await page.getByRole("radiogroup", { name: "صفحة الإعلانات" }).getByRole("radio", { name: "مخفية" }).click();
  await expect(page.getByRole("radiogroup", { name: "صفحة الإعلانات" }).locator("..").getByRole("img", { name: "لم يُحفظ بعد" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "صفحة المحادثات" }).locator("..").getByRole("img", { name: "لم يُحفظ بعد" })).toHaveCount(0);
  await bar.getByRole("button", { name: "تراجع" }).click();
  await expect(bar).toHaveCount(0);

  // Sara goes into the role with her switch.
  const people = page.getByRole("region", { name: "من في هذا الدور" });
  await people.getByRole("switch", { name: "سارة علي في هذا الدور" }).click();
  await expect(page.getByText("صار سارة علي في «مدقق».")).toBeVisible();
  await expect(people.getByRole("switch", { name: "سارة علي في هذا الدور" })).toHaveAttribute("aria-checked", "true");
  await signOut(page);

  // Sara: the bugs open, say they are read only, and a report is refused.
  await signInAs(page, /سارة علي/);
  await page.goto("/projects/1/bugs");
  await expect(page.getByText("صفحة «الأخطاء البرمجية» للقراءة فقط لدورك.")).toBeVisible();
  await page.getByRole("button", { name: "سجّل مشكلة" }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل مشكلة برمجية" });
  await dialog.getByLabel("العنوان").fill("زر لا يعمل");
  await dialog.getByRole("button", { name: "سجّل المشكلة" }).click();
  await expect(page.getByText("دورك يقرأ هذه الصفحة فقط، فلم يُحفظ التغيير.").first()).toBeVisible();
  // Other pages are hers to change: no note there.
  await page.goto("/projects/1");
  await expect(page.getByText(/للقراءة فقط لدورك/)).toHaveCount(0);
});

test("a role can start from the view-only employee: his pages are read only, and Noor gets it", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/permissions");
  await page.getByRole("button", { name: "دور جديد" }).click();
  await page.getByRole("combobox", { name: "يبدأ مثل" }).selectOption("viewer");
  await page.getByLabel("الاسم بالعربية").fill("زائر");
  await page.getByLabel("الاسم بالإنجليزية").fill("Visitor");

  const projects = page.getByRole("radiogroup", { name: "صفحة المشاريع" });
  await expect(projects.getByRole("radio", { name: "قراءة فقط" })).toHaveAttribute("aria-checked", "true");
  await expect(projects.getByRole("radio", { name: "قراءة وتعديل" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "صفحة المحادثات" }).getByRole("radio", { name: "قراءة وتعديل" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radiogroup", { name: "صفحة التقارير" }).getByRole("radio", { name: "مخفية" }).click();
  await page.getByRole("region", { name: "حفظ الصلاحيات" }).getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظت الصلاحيات. تسري على أصحابها الآن.")).toBeVisible();
  await page.getByRole("region", { name: "من في هذا الدور" }).getByRole("switch", { name: "نور جاسم في هذا الدور" }).click();
  await expect(page.getByText("صار نور جاسم في «زائر».")).toBeVisible();
  await signOut(page);

  // Noor: the hidden page left the menu, the others stay.
  await signInAs(page, /نور جاسم/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByRole("link", { name: "المشاريع" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "التقارير" })).toHaveCount(0);
});

test("a PM can't open the permissions page", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/permissions");
  await expect(page.getByText("الصلاحيات للمدير التنفيذي ومسؤول النظام ومسؤول المتابعة")).toBeVisible();
});
