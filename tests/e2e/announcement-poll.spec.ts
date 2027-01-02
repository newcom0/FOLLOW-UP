// A poll in an announcement (TSK-1655): its writer adds it, people vote, and the result shows.
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const SUNDAY = /^الأحد/, MONDAY = /^الإثنين/;
const poll = (page: Page) => page.getByRole("region", { name: "التصويت", exact: true });

async function signOut(page: Page) {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
}

/** The CEO posts an announcement with a poll of two days and is on its page. */
async function postPoll(page: Page) {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/announcements");
  await page.getByRole("button", { name: "إعلان جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "إعلان جديد" });
  await dialog.getByLabel("العنوان").fill("رحلة الشركة");
  await dialog.getByRole("button", { name: /أضف تصويتاً/ }).click();
  await dialog.getByLabel("السؤال (اختياري)").fill("أي يوم يناسبك؟");
  await dialog.getByLabel("الخيار 1", { exact: true }).fill("الأحد");
  // One option is not a poll: it says so, and nothing is posted.
  await dialog.getByRole("button", { name: "انشر لكل الشركة" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("اكتب خيارين على الأقل.");
  // Enter goes on to the next box, and after the last one makes a new box.
  await dialog.getByLabel("الخيار 1", { exact: true }).press("Enter");
  await expect(dialog.getByLabel("الخيار 2", { exact: true })).toBeFocused();
  await dialog.getByLabel("الخيار 2", { exact: true }).fill("الإثنين");
  await dialog.getByLabel("الخيار 2", { exact: true }).press("Enter");
  await expect(dialog.getByLabel("الخيار 3", { exact: true })).toBeFocused();
  await dialog.getByRole("button", { name: "انشر لكل الشركة" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "رحلة الشركة" })).toBeVisible();
  return page.url();
}

test("the CEO asks, Sara votes and changes her vote, and the CEO sees who chose what and ends it", async ({ page }) => {
  // Three sign-ins in one test: more time than the usual 30 s.
  test.setTimeout(90_000);
  const url = await postPoll(page);
  await expect(poll(page).getByRole("heading", { name: "أي يوم يناسبك؟" })).toBeVisible();
  await expect(poll(page).getByRole("listitem")).toHaveCount(2); // the empty third box is left out
  await expect(page.getByRole("region", { name: "من صوّت" }).getByText("لم يصوّت أحد بعد.")).toBeVisible();
  await signOut(page);

  await signInAs(page, /سارة علي/);
  await page.goto("/announcements");
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "رحلة الشركة" }).getByText("ينتظر صوتك")).toBeVisible();
  await page.goto(url);
  // Nobody is led: no numbers before one has voted. And one is told that a vote is not secret.
  await expect(poll(page).getByRole("button", { name: SUNDAY })).toBeVisible();
  await expect(poll(page).getByText("100%")).toHaveCount(0);
  await expect(poll(page).getByText("يرى كاتب الإعلان والإدارة من اختار ماذا.")).toBeVisible();
  await expect(poll(page).getByRole("button", { name: "أنهِ التصويت" })).toHaveCount(0);
  await poll(page).getByRole("button", { name: SUNDAY }).click();
  await expect(poll(page).getByRole("button", { name: SUNDAY })).toHaveAttribute("aria-pressed", "true");
  await expect(poll(page).getByRole("button", { name: SUNDAY })).toContainText("100%");
  await poll(page).getByRole("button", { name: MONDAY }).click();
  await expect(poll(page).getByRole("button", { name: SUNDAY })).toHaveAttribute("aria-pressed", "false");
  await expect(poll(page).getByRole("button", { name: MONDAY })).toContainText("صوت واحد");
  await expect(poll(page).getByText(/^صوّت 1 من 9/)).toBeVisible();
  // It was sent, and it is kept.
  await expect(poll(page).getByRole("list")).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(poll(page).getByRole("button", { name: MONDAY })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "من صوّت" })).toHaveCount(0);
  await signOut(page);

  await signInAs(page, /مريم العبيدي/);
  await page.goto(url);
  await expect(page.getByRole("region", { name: "من صوّت" }).getByRole("listitem").filter({ hasText: "سارة علي" })).toContainText("الإثنين");
  await poll(page).getByRole("button", { name: "أنهِ التصويت" }).click();
  await page.getByRole("dialog", { name: "إنهاء التصويت" }).getByRole("button", { name: "أنهِ التصويت" }).click();
  await expect(poll(page).getByText("انتهى التصويت")).toBeVisible();
  await expect(poll(page).getByRole("button")).toHaveCount(0);
});

test("once somebody has voted only the poll's last day can change", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  await page.goto("/announcements/1");
  await page.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog", { name: "تعديل الإعلان" });
  await expect(dialog.getByText(/صوّت شخصان، فلا يتغيّر السؤال/)).toBeVisible();
  await expect(dialog.getByLabel("الخيار 1", { exact: true })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "له آخر يوم" }).check();
  await dialog.getByRole("button", { name: "احفظ التعديل" }).click();
  await expect(dialog).toBeHidden();
  await expect(poll(page).getByText(/اختر خياراً واحداً، حتى/)).toBeVisible();
});

test("on the map a poll is voted on in the announcement's window", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.design.5", "nodes"));
  await signInAs(page, /سارة علي/);
  await page.goto("/announcements/1");
  await poll(page).getByRole("button", { name: /^في القاعة/ }).click();
  await expect(poll(page).getByRole("button", { name: /^في القاعة/ })).toHaveAttribute("aria-pressed", "true");
  await expect(poll(page).getByText(/^صوّت 3 من 9/)).toBeVisible();
});
