import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the monitoring officer writes feedback on someone and sends it to the CEO; the CEO opens it, answers, and she sees the answer", async ({ page }) => {
  // Three sign-ins in one test: more time than the usual 30 s.
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "المتابعة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "المتابعة" })).toBeVisible();
  await page.getByRole("button", { name: "ملاحظة عن أي شخص" }).click();
  await page.getByLabel("عمّن").selectOption({ label: "علي حسين" });
  await page.getByLabel("العنوان").fill("تعاون ممتاز مع الفريق");
  await page.getByLabel("النص").fill("ساعد زملاءه في إصلاح مشكلة الدفع قبل موعدها.");
  await page.getByRole("button", { name: "احفظ وأرسل" }).click();
  const mine = page.getByRole("list", { name: "ما كتبته" });
  const sent = mine.getByRole("article").filter({ hasText: "تعاون ممتاز مع الفريق" });
  await expect(sent.getByText("أُرسلت، لم تُفتح بعد")).toBeVisible();
  // When it reached the CEO (16 December 2026); not opened yet, so no "opened" time.
  await expect(sent.getByText("وصلت إلى المدير التنفيذي")).toBeVisible();
  await expect(sent.getByText(/^فُتحت/)).toHaveCount(0);

  // The CEO.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  // Signed in: the menu is there (signing in goes back to the page you were on).
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "ملاحظات المتابعة", exact: true }).click();
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  await inbox.getByRole("button", { name: "تعاون ممتاز مع الفريق" }).click();
  await page.getByLabel("الرد", { exact: true }).fill("شكراً، سأشكره بنفسي.");
  await page.getByRole("button", { name: "أرسل الرد", exact: true }).click();
  await expect(inbox.getByText("شكراً، سأشكره بنفسي.")).toBeVisible();

  // Back to her: the answer is on her note.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /هدى ناصر/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/monitoring");
  await expect(page.getByRole("list", { name: "ما كتبته" }).getByText("شكراً، سأشكره بنفسي.")).toBeVisible();
  // And when the CEO opened it.
  const answered = page.getByRole("list", { name: "ما كتبته" }).getByRole("article").filter({ hasText: "تعاون ممتاز مع الفريق" });
  await expect(answered.getByText(/^فُتحت/)).toBeVisible();
});

test("other jobs don't have the monitoring workspace or the CEO's inbox", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav.getByText("المتابعة", { exact: true })).toHaveCount(0);
  await page.goto("/inbox");
  await expect(page.getByText("ملاحظات المتابعة للمدير التنفيذي")).toBeVisible();
});

test("a problem can be about anything and involve any people", async ({ page }) => {
  await signInAs(page, /هدى ناصر/);
  await page.goto("/monitoring");
  await page.getByRole("button", { name: "مشكلة تحتاج قراراً" }).click();
  await page.getByLabel("الموضوع").fill("الموافقات على الإجازات");
  await page.getByRole("group", { name: /الأشخاص المعنيون/ }).getByRole("checkbox", { name: /سارة علي/ }).check();
  await page.getByRole("group", { name: /الأشخاص المعنيون/ }).getByRole("checkbox", { name: /علي حسين/ }).check();
  await page.getByLabel("العنوان").fill("الموافقات تتأخر");
  await page.getByLabel("النص").fill("طلبات الإجازة تنتظر أكثر من أسبوع.");
  await page.getByRole("button", { name: "احفظ وأرسل" }).click();
  const card = page.getByRole("list", { name: "ما كتبته" }).getByRole("article").filter({ hasText: "الموافقات تتأخر" });
  await expect(card.getByText("الموافقات على الإجازات")).toBeVisible();
  await expect(card.getByText(/سارة علي، علي حسين/)).toBeVisible();
});

test("an employee sends the CEO a request instead of a message; it waits with the monitoring officer", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /سارة علي/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "طلباتي" }).click();
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("جهاز العمل");
  await page.getByLabel("العنوان").fill("حاسوب أسرع");
  await page.getByLabel("الطلب").fill("حاسوبي بطيء في تشغيل الاختبارات.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  const mine = page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "حاسوب أسرع" });
  await expect(mine.getByText("عند مسؤول المتابعة")).toBeVisible();
  // The CEO is not in her list for a new private chat.
  await page.goto("/chat");
  await page.getByRole("button", { name: /محادثة خاصة جديدة/ }).click();
  await expect(page.getByRole("dialog").getByText("مريم العبيدي")).toHaveCount(0);
});

test("the monitoring officer builds a report from the numbers, adds her comments and sends it to the CEO", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "المتابعة" }).click();
  await page.getByRole("link", { name: /تقرير بالأرقام/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "منشئ التقارير" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "فريق" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("الفريق").selectOption({ label: "فريق التطوير" });
  await page.getByRole("button", { name: "احسب الأرقام" }).click();
  const report = page.getByRole("article", { name: "التقرير" });
  // One row per member, each a link to the person's performance.
  await expect(report.getByRole("link", { name: "سارة علي" })).toHaveAttribute("href", /\/performance\/5/);
  await expect(page.getByLabel("نص التقرير")).toHaveValue(/كان لدى فريق التطوير/);
  await page.getByLabel("ملاحظاتي وتوصياتي").fill("أقترح توزيع المهام المتأخرة على الفريق.");
  await page.getByRole("button", { name: "احفظ وأرسل إلى المدير التنفيذي" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "المتابعة" })).toBeVisible();
  const card = page.getByRole("list", { name: "ما كتبته" }).getByRole("article").filter({ hasText: "تقرير فريق التطوير" });
  await expect(card.getByText("أُرسلت، لم تُفتح بعد")).toBeVisible();
  await expect(card.getByLabel("أرقام التقرير")).toBeVisible();
  await expect(card.getByText("أقترح توزيع المهام المتأخرة على الفريق.")).toBeVisible();
});

test("a department manager's request goes through monitoring to the CEO; the CEO answers, marks it done, finds it in Done, and can open it again", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /أحمد كريم/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "طلباتي" }).click();
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("ميزانية");
  await page.getByLabel("العنوان").fill("زيادة ميزانية الحملة");
  await page.getByLabel("الطلب").fill("نحتاج ميزانية إضافية للإعلانات.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText("زيادة ميزانية الحملة")).toBeVisible();

  // The monitoring officer gets it first, and sends it on to the CEO with a note.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /هدى ناصر/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/monitoring?show=requests");
  const waiting = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "زيادة ميزانية الحملة" });
  // She sees plainly who sent it, with the job (16 December 2026).
  await expect(waiting.getByText("مقدّم الطلب:")).toBeVisible();
  await expect(waiting.getByRole("link", { name: "أحمد كريم" })).toBeVisible();
  await waiting.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByLabel("ملاحظة للمدير التنفيذي (اختيارية)").fill("أنصح بالموافقة.");
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(waiting.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  // The CEO: no "My requests" in the menu; the request is in "To handle".
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "طلباتي" })).toHaveCount(0);
  await nav.getByRole("link", { name: "ملاحظات المتابعة", exact: true }).click();
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  // The CEO sees who wrote it (not the monitoring officer), and who passed it on.
  const forwarded = inbox.getByRole("article").filter({ hasText: "زيادة ميزانية الحملة" });
  await expect(forwarded.getByText("مقدّم الطلب:")).toBeVisible();
  await expect(forwarded.getByRole("link", { name: "أحمد كريم" })).toBeVisible();
  await expect(forwarded.getByText("· حوّله إليك: هدى ناصر")).toBeVisible();
  await inbox.getByRole("button", { name: "زيادة ميزانية الحملة" }).click();
  await page.getByLabel("الرد").fill("موافق، أرسل التفاصيل.");
  await page.getByRole("button", { name: "أرسل الرد وانقله إلى «المنجزة»" }).click();
  await expect(inbox.getByRole("button", { name: "زيادة ميزانية الحملة" })).toHaveCount(0);

  // Done keeps it, to read again; it can be opened again.
  await page.getByRole("tab", { name: /المنجزة/ }).click();
  await expect(page).toHaveURL(/show=done/);
  await inbox.getByRole("button", { name: "زيادة ميزانية الحملة" }).click();
  await expect(inbox.getByText("موافق، أرسل التفاصيل.")).toBeVisible();
  await page.getByRole("button", { name: "إعادة فتح" }).click();
  await page.getByRole("tab", { name: /للمتابعة/ }).click();
  await expect(inbox.getByRole("button", { name: "زيادة ميزانية الحملة" })).toBeVisible();
});

test("the monitoring officer answers a request herself; the answer reaches the employee and the CEO never gets it", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /سارة علي/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إجازة");
  await page.getByLabel("العنوان").fill("يوم إجازة الخميس");
  await page.getByLabel("الطلب").fill("أحتاج يوم الخميس إجازة.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText("يوم إجازة الخميس")).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /هدى ناصر/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/monitoring?show=requests");
  const waiting = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "يوم إجازة الخميس" });
  await waiting.getByRole("button", { name: "أجب بنفسك" }).click();
  await page.getByLabel("ردك").fill("اطلبيها من مدير القسم مباشرة.");
  await page.getByRole("dialog").getByRole("button", { name: "أرسل الرد" }).click();
  await expect(waiting.getByText("أجاب عنه مسؤول المتابعة")).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /سارة علي/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/requests");
  const mine = page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "يوم إجازة الخميس" });
  await expect(mine.getByText("أجاب عنه مسؤول المتابعة")).toBeVisible();
  // Her answer shows on the card, under "the monitoring officer's reply".
  await expect(mine.getByText("اطلبيها من مدير القسم مباشرة.")).toBeVisible();
});

// 14 December 2026 (Yasser): "when a monitor sends a request to the CEO she should be able to add a file with it".
test("the monitoring officer sends the CEO a request with a file; the CEO opens it and sees the file", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "طلباتي" }).click();
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("الميزانية");
  await page.getByLabel("العنوان").fill("ميزانية الربع القادم");
  await page.getByLabel("الطلب").fill("الجدول مرفق، أرجو الموافقة.");
  await page.getByLabel("أرفق ملفاً").setInputFiles({ name: "الميزانية.csv", mimeType: "text/csv", buffer: Buffer.from("بند,مبلغ\nأجهزة,1200") });
  await expect(page.getByRole("list", { name: "الملفات المرفقة" }).getByText("الميزانية.csv")).toBeVisible();
  await page.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "ميزانية الربع القادم" })).toBeVisible();

  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "ملاحظات المتابعة", exact: true }).click();
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  await inbox.getByRole("button", { name: "ميزانية الربع القادم" }).click();
  await expect(inbox.getByRole("link", { name: /الميزانية\.csv/ })).toHaveAttribute("download", "الميزانية.csv");
});

test("a request's file opens with one tap and the card stays open; a name in web-address code shows in letters (TSK-1146, 19 December 2026)", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /هدى ناصر/);
  await page.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link", { name: "طلباتي" }).click();
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("تقييم");
  await page.getByLabel("العنوان").fill("تقييم الأستاذ");
  await page.getByLabel("الطلب").fill("الملف مرفق.");
  // Some phones name a file like this: "تقييم.txt" written in web-address code.
  await page.getByLabel("أرفق ملفاً").setInputFiles({ name: `${encodeURIComponent("تقييم")}.txt`, mimeType: "text/plain", buffer: Buffer.from("نص") });
  await expect(page.getByRole("list", { name: "الملفات المرفقة" }).getByText(/%D8/)).toBeVisible();
  await page.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();

  const card = page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "تقييم الأستاذ" });
  const title = card.getByRole("button", { name: "تقييم الأستاذ" });
  await title.click();
  await expect(title).toHaveAttribute("aria-expanded", "true");
  const file = card.getByRole("link", { name: /تقييم\.txt/ });
  await expect(file).toHaveAttribute("download", "تقييم.txt");
  await expect(card.getByText(/%D8/)).toHaveCount(0);
  // The tap reaches the file (it used to land on the card's own button and close the card).
  const download = page.waitForEvent("download");
  await file.click();
  expect((await download).suggestedFilename()).toBe("تقييم.txt");
  await expect(title).toHaveAttribute("aria-expanded", "true");
});

test("a web address in a request opens in a new tab for the CEO and the card stays open (28 December 2026)", async ({ page, context }) => {
  test.setTimeout(90_000);
  // Nothing is really fetched from outside: the address answers from here.
  await context.route("https://example.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>new site</title>" }));
  const switchTo = async (who: RegExp) => {
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
    await page.getByRole("button", { name: who }).click();
    await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  };
  await signInAs(page, /سارة علي/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("الموقع");
  await page.getByLabel("العنوان").fill("مراجعة الموقع الجديد");
  await page.getByLabel("الطلب").fill("الموقع الجديد جاهز:\n\nhttps://example.com/login?next=%2F\n\nنحتاج موافقتكم.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText("مراجعة الموقع الجديد")).toBeVisible();

  // The monitoring officer sends it on, with an address in her note too.
  await switchTo(/هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const waiting = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "مراجعة الموقع الجديد" });
  await waiting.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByLabel("ملاحظة للمدير التنفيذي (اختيارية)").fill("الشرح هنا: https://example.com/guide.");
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(waiting.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  await switchTo(/مريم العبيدي/);
  await page.goto("/inbox");
  const card = page.getByRole("list", { name: "ملاحظات المتابعة" }).getByRole("article").filter({ hasText: "مراجعة الموقع الجديد" });
  const title = card.getByRole("button", { name: "مراجعة الموقع الجديد" });
  await title.click();
  await expect(title).toHaveAttribute("aria-expanded", "true");
  for (const address of ["https://example.com/login?next=%2F", "https://example.com/guide"]) {
    // A real press: it must reach the address, not the card's own button, which covers the card and would close it.
    const opened = context.waitForEvent("page");
    await card.getByRole("link", { name: address, exact: true }).click();
    const tab = await opened;
    await expect(tab).toHaveURL(address);
    await tab.close();
    await expect(title).toHaveAttribute("aria-expanded", "true");
  }
  // The words around it are still the card: pressing them closes it, as before.
  await card.getByText("نحتاج موافقتكم.").click({ position: { x: 5, y: 5 }, force: true });
  await expect(title).toHaveAttribute("aria-expanded", "false");

  // An address in a comment opens too.
  await title.click();
  const thread = card.getByRole("region", { name: /تعليقات المتابعة/ });
  await thread.getByLabel("اكتب تعليقاً").fill("انظري www.example.com/notes");
  await thread.getByRole("button", { name: "علّق" }).click();
  await expect(thread.getByRole("link", { name: "www.example.com/notes" })).toHaveAttribute("href", "https://www.example.com/notes");
});

test("on a forwarded request the monitoring officer and the CEO comment to each other; the person who asked doesn't see it (15 December 2026)", async ({ page }) => {
  test.setTimeout(90_000);
  const switchTo = async (who: RegExp) => {
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
    await page.getByRole("button", { name: who }).click();
    await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  };
  await signInAs(page, /أحمد كريم/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("تدريب");
  await page.getByLabel("العنوان").fill("دورة تدريبية للفريق");
  await page.getByLabel("الطلب").fill("دورة في الاختبارات الآلية للفريق كله.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("list", { name: "طلباتي" }).getByText("دورة تدريبية للفريق")).toBeVisible();

  // The monitoring officer sends it on, then comments on it.
  await switchTo(/هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const card = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "دورة تدريبية للفريق" });
  await expect(card.getByRole("region", { name: /تعليقات المتابعة/ })).toHaveCount(0); // not while it waits with her
  await card.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  const thread = card.getByRole("region", { name: /تعليقات المتابعة/ });
  await thread.getByLabel("اكتب تعليقاً").fill("الكلفة معقولة، وسبق أن طلبها الفريق.");
  await thread.getByRole("button", { name: "علّق" }).click();
  await expect(thread.getByRole("list", { name: "التعليقات" }).getByText("الكلفة معقولة")).toBeVisible();

  // The CEO reads it in her inbox and answers in the thread.
  await switchTo(/مريم العبيدي/);
  await page.goto("/inbox");
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  await inbox.getByRole("button", { name: "دورة تدريبية للفريق" }).click();
  const ceoThread = inbox.getByRole("region", { name: /تعليقات المتابعة/ });
  await expect(ceoThread.getByText("الكلفة معقولة، وسبق أن طلبها الفريق.")).toBeVisible();
  await ceoThread.getByLabel("اكتب تعليقاً").fill("ابحثي عن عرضين آخرين أولاً.");
  await ceoThread.getByRole("button", { name: "علّق" }).click();
  // Looked for in the list only: for a moment the writing box still holds the same words before it empties.
  await expect(ceoThread.getByRole("list", { name: "التعليقات" }).getByText("ابحثي عن عرضين آخرين أولاً.")).toHaveCount(1);
  await expect(ceoThread.getByLabel("اكتب تعليقاً")).toHaveValue("");

  // The person who asked sees the request, not the comments.
  await switchTo(/أحمد كريم/);
  await page.goto("/requests");
  const mine = page.getByRole("list", { name: "طلباتي" });
  await mine.getByRole("button", { name: "دورة تدريبية للفريق" }).click();
  await expect(page.getByText("ابحثي عن عرضين آخرين أولاً.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: /تعليقات المتابعة/ })).toHaveCount(0);
});

test("the monitoring officer edits a request she sent the CEO, the CEO sees it marked edited, then she deletes it (15 December 2026)", async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, /هدى ناصر/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("التدريب");
  await page.getByLabel("العنوان").fill("دورة تدريبية للفريق");
  await page.getByLabel("الطلب").fill("أرجو الموافقة على دورة الشهر القادم.");
  await page.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  const card = () => page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "دورة" });
  await expect(card()).toBeVisible();

  // Edit: the window opens with her text; she changes the title.
  await card().getByRole("button", { name: "عدّل" }).click();
  const edit = page.getByRole("dialog", { name: "تعديل الطلب" });
  await expect(edit.getByLabel("العنوان")).toHaveValue("دورة تدريبية للفريق");
  await edit.getByLabel("العنوان").fill("دورة تدريبية لفريق التطوير");
  await edit.getByRole("button", { name: "احفظ" }).click();
  await expect(edit).toBeHidden();
  await expect(card().getByRole("heading", { name: "دورة تدريبية لفريق التطوير" })).toBeVisible();
  await expect(card()).toContainText("عُدّل");

  // The CEO sees the new title, marked as edited.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/inbox");
  const inCeo = page.getByRole("list", { name: "ملاحظات المتابعة" }).getByRole("article").filter({ hasText: "دورة تدريبية لفريق التطوير" });
  await expect(inCeo).toContainText("عُدّل");

  // She deletes it, after one more question: it leaves her list and the CEO's inbox.
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /هدى ناصر/ }).click();
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  await page.goto("/requests");
  await card().getByRole("button", { name: "احذف" }).click();
  await page.getByRole("dialog", { name: "حذف الطلب؟" }).getByRole("button", { name: "احذف الطلب" }).click();
  await expect(card()).toHaveCount(0);
});

test("the CEO's answer to a forwarded request comes back to the monitoring officer, who sends it to the person who asked (19 December 2026)", async ({ page }) => {
  test.setTimeout(120_000);
  const switchTo = async (who: RegExp) => {
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
    await page.getByRole("button", { name: who }).click();
    await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  };
  await signInAs(page, /أحمد كريم/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("إجازة");
  await page.getByLabel("العنوان").fill("إجازة أسبوع في الشهر القادم");
  await page.getByLabel("الطلب").fill("أحتاج إجازة أسبوع من بداية الشهر القادم.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();

  await switchTo(/هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const card = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "إجازة أسبوع في الشهر القادم" });
  await card.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(card.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  // The CEO is told where the answer goes.
  await switchTo(/مريم العبيدي/);
  await page.goto("/inbox");
  const inbox = page.getByRole("list", { name: "ملاحظات المتابعة" });
  await inbox.getByRole("button", { name: "إجازة أسبوع في الشهر القادم" }).click();
  await expect(page.getByText("يصل ردك إلى مسؤول المتابعة، وهو يرسله إلى صاحب الطلب.")).toBeVisible();
  await page.getByLabel("الرد").fill("موافقة، ابدأ من الأحد الأول.");
  await page.getByRole("button", { name: "أرسل الرد وانقله إلى «المنجزة»" }).click();
  await expect(inbox.getByRole("button", { name: "إجازة أسبوع في الشهر القادم" })).toHaveCount(0);

  // The person who asked doesn't see the answer yet.
  await switchTo(/أحمد كريم/);
  await page.goto("/requests");
  const mine = page.getByRole("list", { name: "طلباتي" }).getByRole("article").filter({ hasText: "إجازة أسبوع في الشهر القادم" });
  await expect(mine).toBeVisible();
  await expect(mine.getByText("موافقة، ابدأ من الأحد الأول.")).toHaveCount(0);

  // The monitoring officer is told, sees the answer, and sends it on with a word of her own.
  await switchTo(/هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  await expect(card.getByText("موافقة، ابدأ من الأحد الأول.")).toBeVisible();
  await expect(card.getByText("لم يُرسل الرد إلى صاحب الطلب بعد")).toBeVisible();
  await card.getByRole("button", { name: "أرسل الرد إلى صاحب الطلب" }).click();
  const dialog = page.getByRole("dialog", { name: "أرسل رد المدير التنفيذي إلى صاحب الطلب" });
  await expect(dialog.getByText("موافقة، ابدأ من الأحد الأول.")).toBeVisible();
  await dialog.getByLabel("كلمة منك معه (اختيارية)").fill("سجّلها في نظام الدوام أيضاً.");
  await dialog.getByRole("button", { name: "أرسل إلى صاحب الطلب" }).click();
  await expect(page.getByText("أُرسل رد المدير التنفيذي إلى صاحب الطلب.")).toBeVisible();
  await expect(card.getByText(/^أُرسل إلى صاحب الطلب/)).toBeVisible();
  await expect(card.getByRole("button", { name: "أرسل الرد إلى صاحب الطلب" })).toHaveCount(0);

  // Now he sees the CEO's answer and her word.
  await switchTo(/أحمد كريم/);
  await page.goto("/requests");
  await expect(mine.getByText("موافقة، ابدأ من الأحد الأول.")).toBeVisible();
  await expect(mine.getByText("سجّلها في نظام الدوام أيضاً.")).toBeVisible();
});

test("the monitoring officer sends the CEO's answer on straight from her notification (21 December 2026)", async ({ page }) => {
  test.setTimeout(120_000);
  const switchTo = async (who: RegExp) => {
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
    await page.getByRole("button", { name: who }).click();
    await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeVisible();
  };
  await signInAs(page, /أحمد كريم/);
  await page.goto("/requests");
  await page.getByRole("button", { name: "طلب جديد" }).click();
  await page.getByLabel("الموضوع").fill("تدريب");
  await page.getByLabel("العنوان").fill("دورة تدريبية خارجية");
  await page.getByLabel("الطلب").fill("أرغب بحضور دورة في إدارة المشاريع.");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();

  await switchTo(/هدى ناصر/);
  await page.goto("/monitoring?show=requests");
  const card = page.getByRole("list", { name: "الطلبات الواردة" }).getByRole("article").filter({ hasText: "دورة تدريبية خارجية" });
  await card.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(card.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  await switchTo(/مريم العبيدي/);
  await page.goto("/inbox");
  await page.getByRole("list", { name: "ملاحظات المتابعة" }).getByRole("button", { name: "دورة تدريبية خارجية" }).click();
  await page.getByLabel("الرد").fill("موافقة على الدورة.");
  await page.getByRole("button", { name: "أرسل الرد وانقله إلى «المنجزة»" }).click();

  // Her notification has the button; it opens the window for this request, wherever she is.
  await switchTo(/هدى ناصر/);
  await page.getByRole("button", { name: /^الإشعارات/ }).click();
  await page.getByRole("dialog", { name: "آخر الإشعارات" }).getByRole("link", { name: "أرسل الرد إلى صاحب الطلب" }).first().click();
  const dialog = page.getByRole("dialog", { name: "أرسل رد المدير التنفيذي إلى صاحب الطلب" });
  await expect(dialog.getByText("موافقة على الدورة.")).toBeVisible();
  await dialog.getByRole("button", { name: "أرسل إلى صاحب الطلب" }).click();
  await expect(page.getByText("أُرسل رد المدير التنفيذي إلى صاحب الطلب.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByText(/^أُرسل إلى صاحب الطلب/)).toBeVisible();
});
