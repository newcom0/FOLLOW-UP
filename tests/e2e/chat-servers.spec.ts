import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Servers and channels in the chat, like Discord (Yasser, 14 December 2026).
const servers = (page: Page) => page.getByRole("navigation", { name: "الخوادم" });
const channels = (page: Page, server: string) => page.getByRole("navigation", { name: `قنوات ${server}` });

test("Mustafa makes a server: it opens on #general, he adds a channel and a person, and writes in it", async ({ page, isMobile }) => {
  test.skip(isMobile, "the making steps are the same on a phone; the phone layout is checked below");
  await signInAs(page, /مصطفى جواد/);
  await page.goto("/chat");
  await servers(page).getByRole("button", { name: "أضف خادماً" }).click();
  const make = page.getByRole("dialog", { name: "خصّص خادمك" });
  await expect(make.getByLabel(/اسم الخادم/)).toHaveValue("خادم مصطفى");
  await make.getByLabel(/اسم الخادم/).fill("فريق التطوير");
  await make.getByRole("button", { name: "أنشئ", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/c-\d+$/);
  await expect(servers(page).getByRole("link", { name: "فريق التطوير" })).toHaveAttribute("aria-current", "page");
  await expect(channels(page, "فريق التطوير").getByRole("link", { name: /عام/ })).toHaveAttribute("aria-current", "page");

  // A new channel in the first category: its name is written the channel way.
  await page.getByRole("button", { name: "أنشئ قناة في القنوات النصية" }).click();
  const create = page.getByRole("dialog", { name: /أنشئ قناة/ });
  await expect(create.getByRole("radio", { name: /صوتية/ })).toBeDisabled();
  await create.getByLabel("اسم القناة").fill("Code Review");
  await create.getByRole("button", { name: "أنشئ القناة" }).click();
  await expect(page.getByRole("link", { name: /code-review/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("اكتب رسالة")).toHaveAttribute("placeholder", "اكتب في #code-review");

  // Invite Sara from the server's menu.
  await page.getByRole("button", { name: "فريق التطوير" }).first().click();
  await page.getByRole("menuitem", { name: "ادعُ زملاءك" }).click();
  const invite = page.getByRole("dialog", { name: /ادعُ زملاءك/ });
  await invite.getByRole("checkbox", { name: /سارة علي/ }).check();
  await invite.getByRole("button", { name: "أضفهم" }).click();
  await expect(page.getByRole("complementary", { name: "أعضاء القناة" }).getByText("سارة علي")).toBeVisible();
  // The member list refreshes a moment before the window closes: typing before that lands behind the open window.
  await expect(invite).toBeHidden();

  await page.getByLabel("اكتب رسالة").fill("أهلاً بكم في قناة المراجعة");
  await page.getByLabel("اكتب رسالة").press("Enter");
  await expect(page.getByText("أهلاً بكم في قناة المراجعة")).toBeVisible();
});

test("an employee sees the server's channels but not its private one, and can't add servers or channels", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/s-1");
  const list = channels(page, "استوديو منصة الحجز");
  await expect(list.getByRole("link", { name: /عام/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /القادة/ })).toHaveCount(0);
  await expect(servers(page).getByRole("button", { name: "أضف خادماً" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /أنشئ قناة في/ })).toHaveCount(0);
  // Her menu has only "Leave server" (her role gives no permissions).
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await expect(page.getByRole("menuitem")).toHaveText(["غادر الخادم"]);
  // A channel she can't see is like one that doesn't exist.
  await page.goto("/chat/c-4");
  await expect(page.getByText("لم يُعثر على المحادثة")).toBeVisible();
});

test("the owner renames the server and picks a banner in its settings; Escape closes them", async ({ page, isMobile }) => {
  test.skip(isMobile, "the settings are checked on a computer");
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  await page.getByLabel("الاسم", { exact: true }).fill("استوديو الحجز");
  await page.getByRole("radio", { name: "سماوي" }).click();
  await page.getByRole("button", { name: "احفظ التغييرات" }).click();
  await expect(page.getByRole("region", { name: "تغييرات غير محفوظة" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(servers(page).getByRole("link", { name: "استوديو الحجز" })).toBeVisible();
});

test("the owner gives the server any colour, like Discord: the any-colour tile, a typed #FFFFFF, and its cover is that colour", async ({ page, isMobile }) => {
  test.skip(isMobile, "the settings are checked on a computer");
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  await page.getByRole("radio", { name: "لون من اختيارك" }).click();
  await expect(page.getByRole("radio", { name: "لون من اختيارك" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("الرمز").fill("#FFFFFF");
  await page.getByRole("button", { name: "احفظ التغييرات" }).click();
  await expect(page.getByRole("region", { name: "تغييرات غير محفوظة" })).toBeHidden();
  // Its cover is that colour, here and on its card where people look for servers; its circle in the list stays ink.
  await page.reload();
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  await expect(page.getByLabel("الرمز")).toHaveValue(/#ffffff/i);
  await expect(page.locator("div.h-24[style]")).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("the colour square and the rainbow bar, like Discord's: dragging past the square's top right corner gives the bar's pure colour (Ali, TSK-1105)", async ({ page, isMobile }) => {
  test.skip(isMobile, "the settings are checked on a computer");
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat/c-1");
  await page.getByRole("button", { name: "استوديو منصة الحجز" }).first().click();
  await page.getByRole("menuitem", { name: /إعدادات الخادم/ }).click();
  await page.getByRole("radio", { name: "لون من اختيارك" }).click();
  const hex = page.getByLabel("الرمز");
  // The bar to green (hue 120), then the square's top right corner: the strongest, brightest green.
  await page.getByRole("slider", { name: "درجة اللون" }).fill("120");
  const square = page.getByRole("slider", { name: "مربع الألوان" });
  const box = (await square.boundingBox())!;
  // Dragged from the middle to beyond a corner: the square keeps the pointer and stops at its edge (its corners are
  // rounded, so the very corner can't be clicked).
  const drag = async (x: number, y: number) => {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.up();
  };
  await drag(box.x + box.width + 30, box.y - 30);
  await expect(hex).toHaveValue("#00ff00");
  // Its bottom left is black; the arrows step from there.
  await drag(box.x - 30, box.y + box.height + 30);
  await expect(hex).toHaveValue("#000000");
  await square.press("Shift+ArrowUp");
  await expect(hex).not.toHaveValue("#000000");
});

test("on a phone: the server's channels, then the channel with a way back", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/s-1");
  await channels(page, "استوديو منصة الحجز").getByRole("link", { name: /عام/ }).click();
  await expect(channels(page, "استوديو منصة الحجز")).toBeHidden();
  await expect(page.getByText("أهلاً بالجميع في خادم المنصة", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole("link", { name: "رجوع إلى قنوات استوديو منصة الحجز" }).click();
  await expect(channels(page, "استوديو منصة الحجز")).toBeVisible();
});

test("what each person does shows next to their name: in messages, the members list and a private chat's header", async ({ page, isMobile }) => {
  await signInAs(page, /سارة علي/);
  await page.goto("/chat/c-1");
  const messages = page.getByRole("list", { name: "الرسائل" });
  await expect(messages.getByRole("listitem").filter({ hasText: "رفعت رموز الخادم" }).getByText("قائد فريق التطوير")).toBeVisible();
  if (!isMobile) await expect(page.getByRole("complementary", { name: "أعضاء القناة" }).getByText("مختبِرة جودة")).toBeVisible();
  await page.goto("/chat/d-1");
  await expect(page.getByRole("button", { name: /معلومات المحادثة وأعضاؤها: أحمد كريم/ }).getByText("مدير القسم")).toBeVisible();
});
