import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the monitor makes a trial team, adds a new person, rates them with a note, decides, and sends the report to the CEO", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الفرق التجريبية" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "الفرق التجريبية" })).toBeVisible();
  await expect(page.getByText(/خاص بك وبالمدير التنفيذي: لا يراه أحد غيركما/)).toBeVisible();

  await page.getByRole("button", { name: "فريق تجريبي جديد" }).click();
  const make = page.getByRole("dialog", { name: "فريق تجريبي جديد" });
  await make.getByLabel("اسم الفريق").fill("فريق تطبيق الجوال");
  await make.getByLabel(/الهدف من التجربة/).fill("تجربة لمدة شهر قبل ضمّه إلى التطوير.");
  await make.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /فريق تطبيق الجوال/ })).toBeVisible();
  await expect(page).toHaveURL(/trials\?team=\d+/);

  // A new person (not an account: a name and what they do).
  await page.getByRole("button", { name: "عضو جديد" }).first().click();
  const add = page.getByRole("dialog", { name: "عضو جديد" });
  await add.getByRole("tab", { name: "شخص جديد" }).click();
  await add.getByLabel("الاسم", { exact: true }).fill("ياسر محمود");
  await add.getByLabel("التخصص أو العمل").fill("مطوّر تطبيقات");
  await add.getByRole("button", { name: "أضف العضو" }).click();
  const people = page.getByRole("list", { name: "أعضاء الفريق" });
  await expect(people.getByText("ياسر محمود")).toBeVisible();

  // The whole row opens him: four stars and a note, then "kept".
  await people.getByRole("button", { name: /ياسر محمود/ }).click();
  const sheet = page.getByRole("dialog", { name: "ياسر محمود" });
  await sheet.getByText("بلا درجة").waitFor();
  await sheet.locator("label").filter({ has: page.getByRole("radio", { name: /^4 ·/ }) }).click();
  await expect(sheet.getByText("جيد جداً", { exact: true })).toBeVisible();
  await sheet.getByLabel(/ملاحظة/).fill("أنهى شاشة الدخول قبل موعدها.");
  await sheet.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(sheet.getByRole("heading", { name: "السجل (1)" })).toBeVisible();
  await sheet.getByText("مقبول", { exact: true }).click();
  await expect(page.getByText("القرار: مقبول")).toBeVisible();
  await sheet.getByRole("button", { name: "إغلاق" }).click();
  await expect(people.getByText("«أنهى شاشة الدخول قبل موعدها.»")).toBeVisible();
  await expect(page.getByRole("button", { name: "PDF أو طباعة" })).toBeVisible();

  // The report to the CEO: what she will read, then sent.
  await page.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  const send = page.getByRole("dialog", { name: "أرسل التقرير إلى المدير التنفيذي" });
  await expect(send.getByText(/1\. ياسر محمود، مطوّر تطبيقات: 4 من 5/)).toBeVisible();
  await send.getByRole("button", { name: "أرسل", exact: true }).click();
  await expect(page.getByText(/أُرسل التقرير إلى المدير التنفيذي/)).toBeVisible();

  // The CEO gets the report in the inbox, and since 8 December 2026 opens the trial teams too (no "Send" for him).
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الوارد", exact: true }).click();
  await expect(page.getByRole("list", { name: "الوارد" }).getByRole("button", { name: "تقرير الفريق التجريبي: فريق تطبيق الجوال" })).toBeVisible();
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الفرق التجريبية" }).click();
  await expect(page.getByText("فرق مسؤول المتابعة التجريبية")).toBeVisible();
  await page.getByRole("list", { name: "الفرق التجريبية" }).getByRole("button", { name: /فريق تطبيق الجوال/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /فريق تطبيق الجوال/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "أرسل إلى المدير التنفيذي" })).toHaveCount(0);

  // Anyone else still doesn't: the department manager.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /أحمد كريم/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "الفرق التجريبية" })).toHaveCount(0);
  await page.goto("/trials");
  await expect(page.getByText("هذه الصفحة لمسؤول المتابعة والتقييم")).toBeVisible();
});

test("a trial team made with employees already on the platform and a new person; more employees added later", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/trials");
  await page.getByRole("button", { name: "فريق تجريبي جديد" }).click();
  const make = page.getByRole("dialog", { name: "فريق تجريبي جديد" });
  await make.getByLabel("اسم الفريق").fill("فريق البوابة الجديدة");
  // From the employees: Sara. The CEO and the admin are not in the list.
  await expect(make.getByRole("checkbox", { name: /مريم العبيدي/ })).toHaveCount(0);
  await make.getByRole("checkbox", { name: /سارة علي/ }).check();
  // And a new person typed in.
  await make.getByRole("tab", { name: "شخص جديد" }).click();
  await make.getByRole("button", { name: "أضف شخصاً جديداً" }).click();
  await make.getByLabel("اسم الشخص الجديد 1").fill("ليلى كريم");
  await make.getByLabel("عمل الشخص الجديد 1").fill("مصممة");
  await expect(make.getByText("سيُضاف: 1 من الموظفين، و1 من الأشخاص الجدد.")).toBeVisible();
  await make.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByText("أُنشئ الفريق التجريبي مع 2 من الأعضاء.")).toBeVisible();

  const people = page.getByRole("list", { name: "أعضاء الفريق" });
  await expect(people.getByRole("button", { name: /سارة علي/ })).toContainText("موظف");
  await expect(people.getByRole("button", { name: /ليلى كريم/ })).not.toContainText("موظف");

  // Later: more employees at once. Sara is already on the team, so she is not offered again.
  await page.getByRole("button", { name: "عضو جديد" }).first().click();
  const add = page.getByRole("dialog", { name: "عضو جديد" });
  await expect(add.getByRole("checkbox", { name: /سارة علي/ })).toHaveCount(0);
  await add.getByRole("checkbox", { name: /علي حسين/ }).check();
  await add.getByRole("checkbox", { name: /زينب فاضل/ }).check();
  await add.getByRole("button", { name: /^أضف 2 إلى الفريق$/ }).click();
  await expect(page.getByText("أُضيف 2 من الموظفين إلى الفريق.")).toBeVisible();
  await expect(people.getByRole("button", { name: /علي حسين/ })).toBeVisible();
  await expect(people.getByRole("button", { name: /زينب فاضل/ })).toBeVisible();
});

test("the monitor gives tasks on a trial team: one to a person, one to the whole team, moves one to done and filters", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/trials");
  await page.getByRole("button", { name: "فريق تجريبي جديد" }).click();
  const make = page.getByRole("dialog", { name: "فريق تجريبي جديد" });
  await make.getByLabel("اسم الفريق").fill("فريق المهام");
  await make.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /فريق المهام/ })).toBeVisible();
  await page.getByRole("button", { name: "عضو جديد" }).first().click();
  const add = page.getByRole("dialog", { name: "عضو جديد" });
  await add.getByRole("tab", { name: "شخص جديد" }).click();
  await add.getByLabel("الاسم", { exact: true }).fill("نور سالم");
  await add.getByLabel("التخصص أو العمل").fill("مصممة واجهات");
  await add.getByRole("button", { name: "أضف العضو" }).click();
  await expect(page.getByRole("list", { name: "أعضاء الفريق" }).getByText("نور سالم")).toBeVisible();

  // A task for Noor, with a due day.
  const section = page.getByRole("region", { name: "مهام الفريق" });
  await expect(section.getByText("لا مهام بعد")).toBeVisible();
  await section.getByRole("button", { name: "مهمة جديدة" }).click();
  let dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("عنوان المهمة").fill("صمّمي شاشة الدخول");
  await dialog.getByLabel("لمن").selectOption({ label: "نور سالم" });
  await dialog.getByLabel(/يوم التسليم/).fill("2099-01-15");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  await expect(page.getByText("أُضيفت المهمة.")).toBeVisible();

  // One for the whole team.
  await section.getByRole("button", { name: "مهمة جديدة" }).click();
  dialog = page.getByRole("dialog", { name: "مهمة جديدة" });
  await dialog.getByLabel("عنوان المهمة").fill("اقرأوا دليل الشركة");
  await dialog.getByRole("button", { name: "أضف المهمة" }).click();
  const list = section.getByRole("list", { name: "مهام الفريق" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").filter({ hasText: "اقرأوا دليل الشركة" }).getByText("الفريق كله")).toBeVisible();

  // Two taps on the circle: in progress, then done.
  await list.getByRole("button", { name: /«صمّمي شاشة الدخول» لم تبدأ/ }).click();
  await list.getByRole("button", { name: /«صمّمي شاشة الدخول» قيد العمل/ }).click();
  await expect(list.getByRole("button", { name: /«صمّمي شاشة الدخول» تمت/ })).toBeVisible();
  await expect(section.getByText("تمت 1 من 2")).toBeVisible();

  // Filters: only done; only Noor's.
  await section.getByRole("button", { name: /^تمت/ }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await section.getByRole("button", { name: /^الكل/ }).click();
  await section.getByLabel("لمن المهام").selectOption({ label: "الفريق كله" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("اقرأوا دليل الشركة")).toBeVisible();

  // The row opens the task; delete it after a question.
  await list.getByRole("button", { name: /اقرأوا دليل الشركة/ }).last().click();
  dialog = page.getByRole("dialog", { name: "المهمة" });
  await dialog.getByRole("button", { name: "احذف المهمة" }).click();
  await dialog.getByRole("button", { name: "احذفها" }).click();
  await expect(page.getByText("حُذفت المهمة.")).toBeVisible();
  await expect(section.getByText("لا مهام بهذا الاختيار.")).toBeVisible();
});

test("the monitor deletes a trial team after a question that says what goes with it; back on the list it is gone", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/trials");
  await page.getByRole("button", { name: "فريق تجريبي جديد" }).click();
  const make = page.getByRole("dialog", { name: "فريق تجريبي جديد" });
  await make.getByLabel("اسم الفريق").fill("فريق للحذف");
  await make.getByRole("button", { name: "أنشئ الفريق" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /فريق للحذف/ })).toBeVisible();

  await page.getByRole("button", { name: "احذف الفريق" }).click();
  const dialog = page.getByRole("dialog", { name: "حذف «فريق للحذف»؟" });
  await expect(dialog.getByText(/لا يمكن استرجاعه/)).toBeVisible();
  // Cancel keeps it.
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /فريق للحذف/ })).toBeVisible();

  await page.getByRole("button", { name: "احذف الفريق" }).click();
  await page.getByRole("dialog", { name: "حذف «فريق للحذف»؟" }).getByRole("button", { name: "احذف الفريق نهائياً" }).click();
  await expect(page.getByText("حُذف الفريق التجريبي «فريق للحذف».")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "الفرق التجريبية" })).toBeVisible();
  await expect(page).not.toHaveURL(/team=/);
  await expect(page.getByText("فريق للحذف", { exact: true })).toHaveCount(0);
});
