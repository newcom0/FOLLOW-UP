import { expect, test, type Page } from "@playwright/test";
import { menuLink, signInAs } from "./helpers";

// The monitoring officer follows every request: who sent it and where it is now (Yasser, 21 December 2026).
const switchTo = async (page: Page, who: RegExp) => {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: who }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
};
const ask = async (page: Page, title: string) => {
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إداري");
  await page.getByLabel("العنوان").fill(title);
  await page.getByLabel("الطلب").fill("تفاصيل الطلب.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText(title)).toBeVisible();
};

/** A request's row on "employee requests" (its steps are a list inside it). */
const rowOf = (page: Page, title: string) => page.getByRole("list", { name: "الطلبات" }).locator(":scope > li").filter({ hasText: title });

test("the monitoring officer sees who sent each request and where it is now", async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await signInAs(page, /أحمد كريم/);
  await ask(page, "شراء شاشة إضافية");
  await switchTo(page, /سارة علي/);
  await ask(page, "تغيير وقت الدوام");

  await switchTo(page, /هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const card = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "شراء شاشة إضافية" });
  await card.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(card.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  // «طلباتي» holds only her own requests; everyone's are one click away, there and in the side menu.
  const menu = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await (await menuLink(page, "طلباتي")).click();
  await page.getByRole("main").getByRole("link", { name: "طلبات الموظفين" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
  await page.goto("/dashboard");
  await (await menuLink(page, "طلبات الموظفين")).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
  // (A phone's bar has no room for these two: they are on the map.)
  if (!isMobile) {
    await expect(menu.getByRole("link", { name: "طلبات الموظفين" })).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "المتابعة", exact: true })).not.toHaveAttribute("aria-current", "page");
  }
  const ahmed = rowOf(page, "شراء شاشة إضافية");
  const sara = rowOf(page, "تغيير وقت الدوام");
  await expect(ahmed.getByText("أحمد كريم")).toBeVisible();
  // Sent to the CEO and not answered: it stays here, and says so.
  await expect(ahmed.getByText("عند المدير التنفيذي، لم يردّ بعد")).toBeVisible();
  await expect(ahmed.getByText(/^وصله /)).toBeVisible();
  await expect(sara.getByText("سارة علي")).toBeVisible();
  await expect(sara.getByText("تنتظرك")).toBeVisible();

  // By stage, and by name.
  await page.getByRole("group", { name: "مراحل الطلبات" }).getByRole("button", { name: /تنتظرك/ }).click();
  await expect(sara).toBeVisible();
  await expect(ahmed).toHaveCount(0);
  await page.getByRole("group", { name: "مراحل الطلبات" }).getByRole("button", { name: /الكل/ }).click();
  await page.getByLabel("ابحث في الطلبات").fill("أحمد");
  await expect(ahmed).toBeVisible();
  await expect(sara).toHaveCount(0);

  // The whole row opens it: the steps with their times, and the request.
  await ahmed.click({ position: { x: 5, y: 30 } });
  const dialog = page.getByRole("dialog", { name: "شراء شاشة إضافية" });
  const steps = dialog.getByRole("list", { name: "مراحل الطلب" });
  await expect(steps.getByText("أُرسل إلى المدير التنفيذي")).toBeVisible();
  await expect(steps.getByText("الخطوة التالية")).toBeVisible();
  await expect(dialog.getByText("تفاصيل الطلب.")).toBeVisible();
});

// Yasser, 23 December 2026: "the monitor should be able in «طلبات الموظفين» to send it to the CEO, the button is on another
// page; also she can always send the CEO's answers to the one that made the request, even if he only answered in comments".
test("she sends a request to the CEO from its row, and the CEO's comment back to the person who asked", async ({ page }) => {
  test.setTimeout(150_000);
  await signInAs(page, /أحمد كريم/);
  await ask(page, "كراسي جديدة للفريق");

  await switchTo(page, /هدى ناصر/);
  await page.goto("/monitoring/requests");
  const row = rowOf(page, "كراسي جديدة للفريق");
  await row.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  const forward = page.getByRole("dialog", { name: "أرسل الطلب إلى المدير التنفيذي" });
  await forward.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(page.getByText("أُرسل الطلب إلى المدير التنفيذي.")).toBeVisible();
  await expect(row.getByText("عند المدير التنفيذي، لم يردّ بعد")).toBeVisible();
  await expect(row.getByRole("button")).toHaveCount(1); // only the row itself: nothing to do until the CEO answers

  // The CEO writes in the comments only.
  await switchTo(page, /مريم العبيدي/);
  await page.goto("/inbox");
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  await inbox.getByRole("button", { name: "كراسي جديدة للفريق" }).click();
  const thread = inbox.getByRole("region", { name: /تعليقات المتابعة/ });
  for (const text of ["كم كرسياً يحتاجون؟", "موافقة على خمسة كراسي."]) {
    await thread.getByLabel("اكتب تعليقاً").fill(text);
    await thread.getByRole("button", { name: "علّق" }).click();
    await expect(thread.getByRole("list", { name: "التعليقات" }).getByText(text)).toHaveCount(1);
    await expect(thread.getByLabel("اكتب تعليقاً")).toHaveValue("");
  }

  // It waits for her; she opens it and sends the answer, not the question.
  await switchTo(page, /هدى ناصر/);
  await page.goto("/monitoring/requests?stage=to_send");
  await expect(row.getByText("ردّ ولم يُرسل لصاحبه")).toBeVisible();
  await row.getByRole("button", { name: "كراسي جديدة للفريق" }).click();
  await page.getByRole("dialog", { name: "كراسي جديدة للفريق" }).getByRole("button", { name: "أرسل الرد إلى صاحب الطلب" }).click();
  const back = page.getByRole("dialog", { name: "أرسل رد المدير التنفيذي إلى صاحب الطلب" });
  const question = back.getByRole("checkbox", { name: /كم كرسياً يحتاجون/ });
  const answer = back.getByRole("checkbox", { name: /موافقة على خمسة كراسي/ });
  await expect(question).not.toBeChecked();
  await expect(answer).toBeChecked(); // the CEO's last word is most likely the answer
  await answer.uncheck();
  await back.getByRole("button", { name: "أرسل إلى صاحب الطلب" }).click();
  await expect(back.getByText("اختر تعليقاً واحداً على الأقل.")).toBeVisible();
  await answer.check();
  await back.getByRole("button", { name: "أرسل إلى صاحب الطلب" }).click();
  await expect(page.getByText("أُرسل رد المدير التنفيذي إلى صاحب الطلب.")).toBeVisible();
  await page.getByRole("group", { name: "مراحل الطلبات" }).getByRole("button", { name: /انتهت/ }).click();
  await expect(row).toBeVisible();
  // The question was left out: she may still send it.
  await expect(row.getByRole("button", { name: "أرسل تعليقاً للمدير التنفيذي إلى صاحب الطلب" })).toBeVisible();

  // He reads the answer, and not the question.
  await switchTo(page, /أحمد كريم/);
  await page.goto("/requests");
  await page.getByRole("list", { name: "طلباتي" }).getByRole("button", { name: "كراسي جديدة للفريق" }).click();
  await expect(page.getByText("موافقة على خمسة كراسي.")).toBeVisible();
  await expect(page.getByText("كم كرسياً يحتاجون؟")).toHaveCount(0);
});

test("the CEO-only inbox sends the monitoring officer to her request tracking", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/inbox");
  await page.getByRole("main").getByRole("link", { name: "طلبات الموظفين" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "طلبات الموظفين" })).toBeVisible();
});
