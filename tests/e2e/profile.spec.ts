import { deflateSync, crc32 } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { signInAs, toThePage } from "./helpers";

/** A small real PNG, made here (no file on disk, no real photo): a wine and blush pattern. */
function makePng(w = 64, h = 48) {
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(body.length);
    const typed = Buffer.concat([Buffer.from(type, "ascii"), body]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([head, typed, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = y * (w * 3 + 1) + 1 + x * 3;
      const wine = (x + y) % 16 < 8;
      rows.set(wine ? [124, 14, 68] : [242, 218, 206], at);
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const accountButton = (page: Page) => page.getByRole("button", { name: /حسابي/ });

test("a person sets their picture: it shows in the top bar at once and after a reload; then they remove it", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await expect(accountButton(page).locator("img")).toHaveCount(0);

  // The camera on the big avatar opens the window straight on choosing a picture.
  await accountButton(page).click();
  await page.getByRole("menuitem", { name: "غيّر صورتك الشخصية" }).click();
  const dialog = page.getByRole("dialog", { name: "صورتي الشخصية" });
  await expect(dialog).toBeVisible();

  // A file that is not a picture says so clearly.
  await dialog.locator("input[type=file]").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("نص") });
  await expect(dialog.getByRole("alert")).toHaveText("اختر صورة بصيغة JPEG أو PNG أو WebP.");

  await dialog.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: makePng() });
  await expect(dialog.getByRole("application")).toBeVisible();
  await dialog.getByLabel("التكبير").fill("1.5");
  await dialog.getByRole("button", { name: "احفظ الصورة" }).click();
  await expect(page.getByText("حُفظت صورتك.")).toBeVisible();
  await expect(dialog).toBeHidden();

  // The top bar shows the small square the browser made, without a reload.
  const img = accountButton(page).locator("img");
  await expect(img).toHaveAttribute("src", /^data:image\/(webp|jpeg);base64,/);
  const size = await img.evaluate((el: HTMLImageElement) => ({ w: el.naturalWidth, h: el.naturalHeight }));
  expect(size).toEqual({ w: 256, h: 256 });
  await page.reload();
  await expect(accountButton(page).locator("img")).toHaveAttribute("src", /^data:image\//);

  // Removing it asks first, then the initial is back.
  await accountButton(page).click();
  await page.getByRole("menuitem", { name: "ملفي الشخصي" }).click();
  await page.getByRole("dialog", { name: "ملفي الشخصي" }).getByRole("button", { name: "غيّر صورتك الشخصية" }).click();
  await dialog.getByRole("button", { name: "أزل الصورة" }).click();
  await dialog.getByRole("button", { name: "نعم، أزِلها" }).click();
  await expect(page.getByText("أُزيلت صورتك.")).toBeVisible();
  // Back in the profile, as before.
  await expect(page.getByRole("dialog", { name: "ملفي الشخصي" })).toBeVisible();
  await expect(accountButton(page).locator("img")).toHaveCount(0);
});

test("the account menu: keyboard, Escape gives the focus back, and it fits the screen", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await accountButton(page).focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "حسابي" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /^حالتي/ })).toBeVisible();
  // From the keyboard, the first item (the picture) takes the focus; the arrows move on.
  await expect(menu.getByRole("menuitem", { name: "غيّر صورتك الشخصية" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: /^حالتي/ })).toBeFocused();
  // On to my own pages: a phone has "My projects today" between them, a computer has it in its top bar.
  if (page.viewportSize()!.width < 768) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "ملفي الشخصي" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "تسجيل الخروج" })).toBeFocused();

  const box = (await menu.boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  // Every row the same: the circles in one line at one edge, what each is set to at the other.
  const edges = await menu.locator(".am-list .am-row:visible, .am-foot .am-row").evaluateAll((rows) => rows.map((r) => r.querySelector(".am-dot")!.getBoundingClientRect()).map((r) => Math.round(r.left + r.width / 2)));
  expect(new Set(edges).size).toBe(1);
  expect(edges.length).toBeGreaterThan(8);

  // An employee has "My performance"; it opens their own page.
  await expect(menu.getByRole("menuitem", { name: "أدائي" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(accountButton(page)).toBeFocused();
});

test("a picture one person sets is what everyone else sees: the dashboard, the board, the task", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /سارة علي/);
  await accountButton(page).click();
  await page.getByRole("menuitem", { name: "غيّر صورتك الشخصية" }).click();
  const dialog = page.getByRole("dialog", { name: "صورتي الشخصية" });
  await dialog.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: makePng() });
  await dialog.getByRole("button", { name: "احفظ الصورة" }).click();
  await expect(page.getByText("حُفظت صورتك.")).toBeVisible();

  // Someone else: the CEO.
  await accountButton(page).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name: /مريم العبيدي/ }).click();
  await toThePage(page);
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toBeAttached();
  await page.goto("/dashboard");
  const staff = page.getByRole("region", { name: "ملخص الموظفين" });
  await expect(staff.getByRole("listitem").filter({ hasText: "سارة علي" }).locator("img")).toHaveAttribute("src", /^data:image\//);
  // Her card on the project's board, and her name on the task.
  await page.goto("/projects/1");
  await page.getByRole("tab", { name: "لوحة المهام" }).click();
  const card = page.getByRole("link", { name: /TSK-118/ }).first();
  await expect(card.locator("img")).toHaveAttribute("src", /^data:image\//);
  await page.goto("/tasks/1");
  await expect(page.locator("dd").filter({ hasText: "سارة علي" }).locator("img")).toHaveAttribute("src", /^data:image\//);
});

test("anyone changes their own password from their profile; the new one signs in", async ({ page }) => {
  test.setTimeout(60_000);
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "ملفي الشخصي" }).click();
  const dialog = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await dialog.getByRole("tab", { name: "كلمة المرور" }).click();
  await dialog.getByLabel("كلمة المرور الحالية").fill("wrong-one");
  await dialog.getByLabel("كلمة المرور الجديدة", { exact: true }).fill("Sara-Mine-2026");
  await dialog.getByLabel("تأكيد كلمة المرور الجديدة").fill("Sara-Mine-2026");
  await dialog.getByRole("button", { name: "احفظ كلمة المرور" }).click();
  await expect(dialog.getByText("كلمة المرور الحالية غير صحيحة.")).toBeVisible();
  await dialog.getByLabel("كلمة المرور الحالية").fill("123456");
  await dialog.getByRole("button", { name: "احفظ كلمة المرور" }).click();
  await expect(page.getByText("تغيّرت كلمة المرور.")).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByLabel("البريد الإلكتروني").fill("employee@demo.test");
  await page.getByLabel("كلمة المرور", { exact: true }).fill("Sara-Mine-2026");
  await page.getByRole("button", { name: "دخول", exact: true }).click();
  await expect(page.getByRole("button", { name: /حسابي: سارة علي/ })).toBeVisible();
});

test("anyone changes their own name from their profile; the top bar shows the new one (TSK-1061)", async ({ page }) => {
  await signInAs(page, /سارة علي/);
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: "ملفي الشخصي" }).click();
  const dialog = page.getByRole("dialog", { name: "ملفي الشخصي" });
  await dialog.getByLabel("الاسم", { exact: true }).fill("");
  await dialog.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(dialog.getByText("اكتب اسمك.")).toBeVisible();
  await dialog.getByLabel("الاسم", { exact: true }).fill("سارة علي حسن");
  await dialog.getByLabel("الاسم بالإنجليزية").fill("Sara Ali Hasan");
  // What is written stays while another part is looked at.
  await dialog.getByRole("tab", { name: "كلمة المرور" }).click();
  await expect(dialog.getByLabel("كلمة المرور الحالية")).toBeVisible();
  await dialog.getByRole("tab", { name: "بياناتي" }).click();
  // Nor is it lost in the picture's step, or by Escape, which asks first.
  await dialog.getByRole("button", { name: "غيّر صورتك الشخصية" }).click();
  await page.getByRole("dialog", { name: "صورتي الشخصية" }).getByRole("button", { name: "إلغاء" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("alert")).toContainText("لم يُحفظ ما كتبته");
  await dialog.getByRole("button", { name: "أكمل الكتابة" }).click();
  await expect(dialog.getByRole("button", { name: "اعرض ملفي" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "احفظ", exact: true }).click();
  await expect(page.getByText("حُفظ ملفك.")).toBeVisible();
  await expect(dialog.getByLabel("الاسم", { exact: true })).toHaveValue("سارة علي حسن");
  await expect(dialog.getByLabel("الاسم بالإنجليزية")).toHaveValue("Sara Ali Hasan");
  await expect(dialog.getByRole("button", { name: "اعرض ملفي" })).toBeVisible();
  // At the top of the window, and in the top bar.
  await expect(dialog.locator(".me-head")).toContainText("سارة علي حسن");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /حسابي: سارة علي حسن/ })).toBeVisible();
});
