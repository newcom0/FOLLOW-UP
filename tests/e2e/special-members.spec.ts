import { expect, type Page, test } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

// Special membership (shared/lib/special.ts): Sara (rated 4.7 stars) is one (4 stars are enough since 19 December 2026); Zainab (one demo rating, 3 stars) is not;
// every manager is one already.

/** Zainab has no one-tap button (the login page shows one account per job), so she signs in with the form. */
async function signInAsZainab(page: Page) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill("zainab@demo.test");
  await page.getByLabel("كلمة المرور").fill("123456");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await toThePage(page);
  await expect(page.getByRole("heading", { level: 1, name: "المشاريع" })).toBeVisible();
}

test("the top bar button says whether you are one; Zainab learns what it is and how to earn it", async ({ page }) => {
  await signInAsZainab(page);
  await page.getByRole("button", { name: "العضوية المميّزة: لست عضواً مميّزاً بعد" }).click();
  const box = page.getByRole("dialog", { name: "العضوية المميّزة" });
  await expect(box.getByText("لست عضواً مميّزاً بعد")).toBeVisible();
  await expect(box.getByText("ترى من قرأ رسائلك ومن لم يقرأها بعد.")).toBeVisible();
  await expect(box.getByRole("heading", { name: "كيف تحصل عليها؟" })).toBeVisible();
  await expect(box.getByText("3 من 5 نجوم")).toBeVisible();
  await expect(box.getByText(/تحتاج متوسط 4 نجوم/)).toBeVisible();
});

test("Sara is a member: no 'how to earn it' for her", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: "العضوية المميّزة: أنت عضو مميّز" }).click();
  const box = page.getByRole("dialog", { name: "العضوية المميّزة" });
  await expect(box.getByText("لأن زملاءك قيّموك بـ 4 نجوم أو أكثر. أحسنت!")).toBeVisible();
  await expect(box.getByRole("heading", { name: "كيف تحصل عليها؟" })).toHaveCount(0);
});

test("a team leader is one already, by his job", async ({ page }) => {
  await signInAs(page, /مصطفى جواد/);
  await page.getByRole("button", { name: "العضوية المميّزة: أنت عضو مميّز" }).click();
  await expect(page.getByRole("dialog", { name: "العضوية المميّزة" }).getByText(/العضوية لك دائماً بصفتك/)).toBeVisible();
});

test("Sara gets her celebration once: not again on a later visit", async ({ page, context }) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.removeItem("p3.celebrations"));
  await signInAs(page, /سارة علي/);
  // Her birthday is today in the demo: its card comes first.
  const birthday = page.getByRole("dialog", { name: "عيد ميلاد سعيد يا سارة!" });
  await birthday.getByRole("button", { name: "شكراً!" }).click();
  const card = page.getByRole("dialog", { name: "أنت عضو مميّز يا سارة!" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "رائع، شكراً!" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog", { name: "أنت عضو مميّز يا سارة!" })).toHaveCount(0);
  // A new visit (a new tab) doesn't bring it back either.
  const later = await context.newPage();
  await later.goto("/my-tasks");
  await later.waitForTimeout(3500);
  await expect(later.getByRole("dialog", { name: "أنت عضو مميّز يا سارة!" })).toHaveCount(0);
});

test("the members' themes are locked for Zainab; Babylon and the special events are hers too", async ({ page }) => {
  await signInAsZainab(page);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  const looks = page.getByRole("dialog", { name: "المظهر" });
  const members = looks.getByRole("radiogroup", { name: "للأعضاء المميّزين" });
  await expect(members.getByRole("radio")).toHaveCount(5);
  for (const [name, key] of [[/^المجرّة/, "galaxy"], [/^سايبربنك/, "cyberpunk"], [/^مدينة الليل/, "noir"], [/^أسود وذهب/, "onyx"]] as const) {
    await expect(members.getByRole("radio", { name })).toHaveAttribute("aria-disabled", "true");
    await members.getByRole("radio", { name }).click({ force: true });
    await expect(page.locator("html")).not.toHaveAttribute("data-look", key);
  }
  await looks.getByRole("radio", { name: /^بابل/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "babylon");
  const events = looks.getByRole("radiogroup", { name: "مناسبات خاصة" });
  await expect(events.getByRole("radio")).toHaveCount(3);
  await events.getByRole("radio", { name: /^اليوم الوطني العراقي/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "iraq");
});

test("Sara picks Cyberpunk; Zainab after her on the same computer does not get it", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^سايبربنك/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "cyberpunk");
  await page.evaluate(() => {
    sessionStorage.clear();
    localStorage.removeItem("p3.session");
  });
  await signInAsZainab(page);
  await expect(page.locator("html")).not.toHaveAttribute("data-look", /.+/);
});

test("in the chat, members have their badge next to their name", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(messages.getByRole("listitem").filter({ hasText: "رائع، شكراً أحمد." }).getByRole("img", { name: "عضو مميّز" })).toBeVisible();
  await expect(messages.getByRole("listitem").filter({ hasText: "مطور خوادم" }).getByRole("img", { name: "عضو مميّز" })).toHaveCount(0);
});

test("pressing a name in the chat opens the person's card, like Discord", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  await messages.getByRole("button", { name: "مصطفى جواد", exact: true }).first().click();
  const card = page.getByRole("dialog", { name: /مصطفى جواد/ });
  await expect(card.getByText("قائد فريق التطوير")).toBeVisible();
  await expect(card.getByText("عضو مميّز", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "ما شاركه في هذه المحادثة" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();

  // Ali (no ratings yet) has a plain card: no member tag.
  await messages.getByRole("button", { name: "بطاقة علي حسين" }).first().click();
  const ali = page.getByRole("dialog", { name: /علي حسين/ });
  await expect(ali.getByText("مطور خوادم")).toBeVisible();
  await expect(ali.getByText("عضو مميّز", { exact: true })).toHaveCount(0);
});

test("Sara picks her badge and banner in her profile; they stay after a reload", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  const openProfile = async () => {
    await page.getByRole("button", { name: /حسابي/ }).click();
    await page.getByRole("menuitem", { name: /ملفي الشخصي/ }).click();
    const dialog = page.getByRole("dialog", { name: "ملفي الشخصي" });
    await dialog.getByRole("tab", { name: "الشارة والبانر" }).click();
    return dialog;
  };
  let profile = await openProfile();
  await profile.getByRole("radio", { name: "الشارة 👑" }).click();
  await expect(page.getByText("حُفظت الشارة.")).toBeVisible();
  await profile.getByRole("radio", { name: "البانر محيط" }).click();
  await expect(page.getByText("حُفظ البانر.")).toBeVisible();
  await page.reload();
  profile = await openProfile();
  await expect(profile.getByRole("radio", { name: "الشارة 👑" })).toHaveAttribute("aria-checked", "true");
  await expect(profile.getByRole("radio", { name: "البانر محيط" })).toHaveAttribute("aria-checked", "true");
});

test("a coloured scorpion is a badge too: it shows on the picture's corner and stays after a reload (17 December 2026)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /ملفي الشخصي/ }).click();
  const profile = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await profile.getByRole("tab", { name: "الشارة والبانر" }).click();
  await expect(profile.getByRole("radio", { name: /^الشارة عقرب/ })).toHaveCount(6);
  await profile.getByRole("radio", { name: "الشارة عقرب ذهبي" }).click();
  await expect(page.getByText("حُفظت الشارة.")).toBeVisible();
  await page.keyboard.press("Escape");
  const corner = page.getByRole("button", { name: /^العضوية المميّزة/ }).getByRole("img", { name: "عقرب ذهبي" });
  await expect(corner).toHaveAttribute("src", "/badges/scorpion-gold.webp");
  await page.reload();
  await expect(corner).toBeVisible();
});

test("Zainab's profile says the badge and banner are for members", async ({ page }) => {
  await signInAsZainab(page);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /ملفي الشخصي/ }).click();
  const profile = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await profile.getByRole("tab", { name: "الشارة والبانر" }).click();
  await expect(profile.getByRole("heading", { name: "الشارة والبانر" })).toBeVisible();
  await expect(profile.getByRole("radio", { name: /الشارة/ })).toHaveCount(0);
});

test("Sara puts on the night city: its scene is behind the map, the dashboard and a window", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  await page.getByRole("dialog", { name: "المظهر" }).getByRole("radio", { name: /^مدينة الليل/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "noir");
  await expect(page.locator("html")).toHaveClass(/dark/);
  for (const path of ["/", "/dashboard", "/tasks/104"]) {
    await page.goto(path);
    await expect(page.locator(".look-scene canvas").first()).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
