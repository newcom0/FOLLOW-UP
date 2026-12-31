import { expect, test, type Locator, type Page } from "@playwright/test";
import { downloadFrom } from "./helpers";

// The Nodes design is one page (Yasser, 23 December 2026: "no pages or dashboard in this design… if I press the projects
// node it should create a line to new nodes, the projects… if I want to make a new project it shows a small window near
// the node… all nodes here, when I press one it creates the nodes connected to it").
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("p3.celebrations", "off");
    localStorage.setItem("p3.theme-reminder", "off");
    for (let id = 1; id < 12; id++) if (!localStorage.getItem(`p3.design.${id}`)) localStorage.setItem(`p3.design.${id}`, "nodes");
  });
});

const map = (page: Page) => page.locator(".nd-map");
/** A node in sight: the open one, what it holds, or one on the way back (not the small dots). */
const node = (page: Page, key: string) => page.locator(`.nd-node:not([data-role="dot"]) > [data-node="${key}"]`);
const hub = (page: Page) => page.locator('.nd-node[data-role="hub"] > .nd-circle');

async function signIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.locator(".nd-map")).toBeVisible({ timeout: 30_000 });
  await arrived(page);
}

/** The camera is there, and what the open node holds has shot out. */
async function arrived(page: Page) {
  await expect(page.locator('.nd-node[data-role="leaf"]:not([data-out])')).toHaveCount(0);
  // Still for twelve frames, not only between two looks: a busy computer draws few of them.
  await page.locator(".nd-world").evaluate(
    (el) =>
      new Promise<void>((done) => {
        let last = "", still = 0;
        const look = () => {
          const now = (el as HTMLElement).style.transform;
          still = now === last ? still + 1 : 0;
          last = now;
          if (still >= 12) done();
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
}
const middleOf = async (el: Locator) => {
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Presses a node where it is, like a person: at home it never stands quite still, and Playwright's click() waits for that. */
async function press(page: Page, key: string) {
  await expect(node(page, key)).toBeVisible();
  await arrived(page);
  const at = await middleOf(node(page, key));
  await page.mouse.click(at.x, at.y);
}

/** The circles in sight: none on another, none cut by the side of the screen. */
async function apart(page: Page) {
  const discs = await page
    .locator('.nd-node:is([data-role="hub"], [data-role="leaf"]) > .nd-circle > .nd-disc')
    .evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 })));
  const width = page.viewportSize()!.width;
  discs.forEach((a, i) => {
    expect(a.x - a.r).toBeGreaterThanOrEqual(-1);
    expect(a.x + a.r).toBeLessThanOrEqual(width + 1);
    discs.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r));
  });
  return discs.length;
}

test("a project grows its tracks, a track its tasks, a task its sub-tasks: all on one page that never reloads", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, /هدى ناصر/);
  await expect(page).toHaveURL(/\/\?at=home$/);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  expect(await apart(page)).toBeGreaterThan(8);
  await page.evaluate(() => ((window as unknown as { same: boolean }).same = true));

  await press(page, "projects");
  await expect(page).toHaveURL(/\/$/);
  await expect(node(page, "p1")).toBeVisible();
  await arrived(page);
  await apart(page);
  await press(page, "p1");
  await expect(page).toHaveURL(/\/projects\/1$/);
  await expect(node(page, "t2")).toBeVisible();
  await arrived(page);
  await apart(page);
  await press(page, "t2");
  await expect(page).toHaveURL(/\/projects\/1\?track=2$/);
  await expect(node(page, "k4")).toBeVisible();
  await arrived(page);
  await apart(page);
  await press(page, "k4");
  await expect(page).toHaveURL(/\/tasks\/4\?project=1$/);

  // The task's window is beside its node, and its sub-tasks are nodes to tick.
  const win = page.getByRole("dialog", { name: "ربط لوحة كانبان بالخادم" });
  await expect(win.getByText("TSK-104").first()).toBeVisible();
  await win.getByRole("button", { name: "إغلاق" }).click();
  await expect(win).toBeHidden();
  const step = page.locator('.nd-node[data-role="leaf"] > .nd-circle[role="checkbox"][aria-checked="false"]').first();
  await expect(step).toBeVisible();
  const key = (await step.getAttribute("data-node"))!;
  await arrived(page);
  await apart(page);
  const over = Number(await node(page, "done").innerText().then((t) => /\d+/.exec(t)![0]));
  const at = await middleOf(step);
  await page.mouse.click(at.x, at.y);
  // Ticked: it is with the completed ones now, and there it can be taken back.
  await expect(page.locator(`.nd-node[data-role="leaf"]:not([data-out]) > [data-node="${key}"]`)).toHaveCount(0);
  await expect(node(page, "done")).toContainText(String(over + 1));
  await press(page, "done");
  await expect(page).toHaveURL(/\/tasks\/4\?project=1&done=1$/);
  await expect(node(page, key)).toHaveAttribute("aria-checked", "true");
  await page.goBack();
  await expect(hub(page)).toHaveAttribute("data-node", "k4");
  await arrived(page);
  // Pressing the open node brings its window back.
  const mid = await middleOf(hub(page));
  await page.mouse.click(mid.x, mid.y);
  await expect(win).toBeVisible();

  // Back goes one node back, on the same page all along.
  await page.goBack();
  await expect(hub(page)).toHaveAttribute("data-node", "t2");
  await page.goBack();
  await expect(hub(page)).toHaveAttribute("data-node", "p1");
  expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
  // So does a node on the way back, and the path in the top row.
  await page.getByRole("navigation", { name: "أين أنت" }).getByRole("link", { name: "المشاريع", exact: true }).click();
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await page.getByRole("link", { name: /^البداية/ }).click();
  await expect(page).toHaveURL(/\/\?at=home$/);
});

// Yasser, 27 December 2026: "when I press projects it shows me projects, one project only its tracks, a track its tasks,
// a task its sub-tasks, and a place to press to see the completed projects, tracks, tasks and sub-tasks".
test("every level holds only its own things, and has one place for the completed ones", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, /أحمد كريم/);
  const held = () => page.locator('.nd-node[data-role="leaf"][data-out] > .nd-circle').evaluateAll((all) => all.map((x) => (x as HTMLElement).dataset.node!));
  const others = (own: RegExp) => expect.poll(async () => (await held()).filter((k) => !own.test(k)).sort());
  await page.goto("/");
  await expect(node(page, "p1")).toBeVisible({ timeout: 20_000 });
  await others(/^p\d+$/).toEqual(["about", "done", "new-folder", "new-project"]);
  await page.goto("/projects/1");
  await expect(node(page, "t2")).toBeVisible({ timeout: 20_000 });
  // Its chat stands beside it too (the CEO, 29 December 2026, TSK-1501).
  await others(/^t\d+$/).toEqual(["about", "chat", "done", "new-track"]);
  await page.goto("/projects/1?track=2");
  await expect(node(page, "k4")).toBeVisible({ timeout: 20_000 });
  await others(/^k\d+$/).toEqual(["about", "done", "new-task"]);
  await page.goto("/tasks/4?project=1");
  await expect(node(page, "new-step")).toBeVisible({ timeout: 20_000 });
  await others(/^s\d+$/).toEqual(["comments", "done", "new-step"]);

  // A completed project, and the track in it, hang from the place of the completed ones; inside, all of it shows at once.
  await page.goto("/?show=done");
  await expect(hub(page)).toHaveAttribute("data-node", "done", { timeout: 20_000 });
  const old = page.locator('.nd-node[data-role="leaf"] > .nd-circle[data-node^="p"]').first();
  const key = (await old.getAttribute("data-node"))!;
  await press(page, key);
  await expect(hub(page)).toHaveAttribute("data-node", key);
  await expect(page.locator('.nd-node[data-role="past"] > [data-node="done"]')).toBeAttached();
  await expect(page.locator('.nd-node[data-role="leaf"] > [data-node="done"]')).toHaveCount(0);
});

test("a new project is written in a small window beside its node, and then it is a node", async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  await signIn(page, /أحمد كريم/);
  await press(page, "projects");
  await press(page, "new-project");
  const form = page.getByRole("dialog", { name: "مشروع جديد" });
  await expect(form).toBeVisible();
  if (!isMobile) {
    // Beside the node, not on it.
    await expect(form).toHaveAttribute("data-near", "beside");
    // (The map moves aside for it.)
    await expect
      .poll(async () => {
        const a = (await form.boundingBox())!, b = (await node(page, "new-project").boundingBox())!;
        return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      })
      .toBe(true);
  }
  await form.getByLabel("اسم المشروع", { exact: true }).fill("مشروع من الخريطة");
  await form.getByLabel("تاريخ البدء").fill("2026-12-24");
  await form.getByRole("button", { name: "أنشئ المشروع" }).click();
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await expect(hub(page)).toContainText("مشروع من الخريطة");
  // A task written the same way hangs on it, among the ones in no track.
  await press(page, "new-task");
  const task = page.getByRole("dialog", { name: /مهمة جديدة/ });
  await task.getByLabel(/^العنوان|^عنوان/).first().fill("أول مهمة هنا");
  await task.getByRole("button", { name: /^أضف|^أنشئ|^احفظ/ }).last().click();
  await expect(task).toBeHidden();
  const leaf = page.locator('.nd-node[data-role="leaf"] > .nd-circle');
  await leaf.filter({ hasText: "بلا محور" }).click();
  await expect(leaf.filter({ hasText: "أول مهمة هنا" })).toBeVisible();
});

test("a link to a task opens it on the map, with the nodes it hangs from", async ({ page }) => {
  await signIn(page, /هدى ناصر/);
  await page.goto("/tasks/4");
  await expect(hub(page)).toHaveAttribute("data-node", "k4", { timeout: 20_000 });
  for (const key of ["me", "projects", "p1", "t2"]) await expect(page.locator(`.nd-node[data-role="past"] > [data-node="${key}"]`)).toBeAttached();
  await expect(page).toHaveTitle(/ربط لوحة كانبان بالخادم/);
});

test("the keyboard walks the map: arrows, Enter in, Escape out", async ({ page, isMobile }) => {
  test.skip(isMobile, "With a keyboard.");
  await signIn(page, /هدى ناصر/);
  await node(page, "projects").focus();
  await page.keyboard.press("Enter");
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await arrived(page);
  await hub(page).focus();
  await page.keyboard.press("ArrowLeft");
  const at = await page.evaluate(() => document.activeElement?.getAttribute("data-node"));
  expect(at).toBeTruthy();
  expect(at).not.toBe("projects");
  await node(page, "p1").focus();
  await page.keyboard.press("Enter");
  await expect(hub(page)).toHaveAttribute("data-node", "p1");
  await page.keyboard.press("Escape");
  await expect(hub(page)).toHaveAttribute("data-node", "projects");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/\?at=home$/);
});

test("a node can be pulled and springs back; the empty space moves the map, and a button brings it back", async ({ page, isMobile }) => {
  test.skip(isMobile, "With the mouse.");
  await signIn(page, /أحمد كريم/);
  const teams = node(page, "teams");
  const from = await middleOf(teams);
  const far = async (x: number, y: number) => {
    const at = await middleOf(teams);
    return Math.hypot(at.x - x, at.y - y);
  };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(180, 260, { steps: 12 });
  await expect.poll(() => far(180, 260)).toBeLessThan(30);
  await page.mouse.up();
  await page.mouse.move(20, 500);
  await expect.poll(() => far(from.x, from.y)).toBeLessThan(24);
  await expect(page).toHaveURL(/\/\?at=home$/);
  // The empty space.
  await page.mouse.move(60, 500);
  await page.mouse.down();
  await page.mouse.move(260, 560, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => far(from.x, from.y)).toBeGreaterThan(120);
  await page.getByRole("button", { name: "أعدها إلى الوسط" }).click();
  await expect.poll(() => far(from.x, from.y)).toBeLessThan(24);
});

for (const [who, name, paths] of [
  ["the monitoring officer", /هدى ناصر/, ["/", "/teams", "/ratings", "/monitoring", "/monitoring/requests", "/requests", "/dashboard", "/performance", "/quick-actions", "/announcements", "/chat", "/projects/1", "/projects/1/files", "/reports", "/bugs", "/?at=manage", "/users", "/admin", "/audit", "/permissions", "/notifications"]],
  ["the CEO", /مريم العبيدي/, ["/", "/inbox", "/dashboard", "/advanced", "/audit", "/projects/1/settings", "/performance/5", "/people/5", "/teams/1"]],
  ["a developer", /سارة علي/, ["/", "/my-tasks", "/chat/g-1", "/requests", "/performance", "/tasks/4", "/announcements"]],
] as const) {
  test(`every address is somewhere on the map: ${who}`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await signIn(page, name);
    for (const path of paths) {
      await page.goto(path);
      await expect(map(page), path).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('.nd-node[data-role="past"] > [data-node="me"]'), path).toBeAttached({ timeout: 20_000 });
      await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeAttached({ timeout: 20_000 });
      expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]), path).toEqual([0, 0]);
      // Flat: no glow of the night designs, which is grey smoke on a light page.
      const smoke = await page.locator(".nodes-panel").evaluate((panel) =>
        [...panel.querySelectorAll("*")]
          .filter((el) => {
            const c = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return r.width > 0 && c.display !== "none" && (c.backgroundImage.includes("radial-gradient") || c.filter.includes("blur"));
          })
          .map((el) => String(el.getAttribute("class"))),
      );
      expect(smoke, path).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("with reduced motion the nodes are simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, /هدى ناصر/);
  await press(page, "projects");
  await expect(node(page, "p1")).toBeVisible();
  await expect(page.locator('.nd-node[data-role="leaf"]:not([data-out])')).toHaveCount(0, { timeout: 1500 });
  // A place that was just written is drawn with the next picture: until then the browser still tells the one before.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await apart(page);
});

test("ticking a step in a long window never scrolls its title away", async ({ page }) => {
  await signIn(page, /هدى ناصر/);
  await page.goto("/tasks/4");
  const win = page.locator(".nd-win");
  await expect(win).toBeVisible({ timeout: 20_000 });
  await win.getByRole("tab", { name: /^الفرعية/ }).click();
  const step = win.locator(".st-tick").last();
  await step.scrollIntoViewIfNeeded();
  await step.click();
  expect(await win.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(win.getByRole("button", { name: "إغلاق" })).toBeInViewport();
});

test("what was written in a form is not thrown away by one key", async ({ page, isMobile }) => {
  test.skip(isMobile, "With a keyboard.");
  await signIn(page, /أحمد كريم/);
  await press(page, "projects");
  await press(page, "new-project");
  const form = page.getByRole("dialog", { name: "مشروع جديد" });
  const name = form.getByLabel("اسم المشروع", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("لا أريد أن أفقد هذا");
  await page.keyboard.press("Escape");
  await expect(form.getByRole("alert")).toContainText("لم يُحفظ ما كتبته");
  await form.getByRole("button", { name: "أكمل الكتابة" }).click();
  await expect(name).toHaveValue("لا أريد أن أفقد هذا");
  await page.keyboard.press("Escape");
  await form.getByRole("button", { name: "اتركه" }).click();
  await expect(form).toBeHidden();
  // Nothing written: it closes at once.
  await press(page, "new-project");
  await expect(form).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
});

test("Escape closes only the menu of the top row, and the map behind it stays", async ({ page, isMobile }) => {
  test.skip(isMobile, "With a keyboard.");
  await signIn(page, /هدى ناصر/);
  await page.goto("/projects/1");
  await expect(hub(page)).toHaveAttribute("data-node", "p1", { timeout: 20_000 });
  for (const button of [/^الإشعارات/, /^حسابي|^افتح قائمة/]) {
    await page.getByRole("banner").getByRole("button", { name: button }).first().click();
    await page.keyboard.press("Escape");
    await expect(hub(page)).toHaveAttribute("data-node", "p1");
    await expect(page).toHaveURL(/\/projects\/1$/);
  }
});

test("closing what was opened from another part of the map goes back there", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, /هدى ناصر/);
  await page.goto("/teams/1");
  await expect(hub(page)).toHaveAttribute("data-node", "t1", { timeout: 20_000 });
  await arrived(page);
  const person = page.locator('.nd-node[data-role="leaf"] > .nd-circle[href*="/performance/"], .nd-node[data-role="leaf"] > .nd-circle[href*="person="]').first();
  await expect(person).toBeVisible();
  const from = page.url();
  const at = await middleOf(person);
  await page.mouse.click(at.x, at.y);
  await expect(page).not.toHaveURL(from);
  await page.getByRole("navigation", { name: "أين أنت" }).getByRole("link", { name: "رجوع" }).click();
  await expect(page).toHaveURL(from);
});

test("on a phone a window can be let down, and the circles behind it can be pressed", async ({ page, isMobile }) => {
  test.skip(!isMobile, "On a phone.");
  await signIn(page, /هدى ناصر/);
  await page.goto("/tasks/4");
  const win = page.locator(".nd-win");
  await expect(win).toBeVisible({ timeout: 20_000 });
  const list = page.locator('.nd-node[data-role="hub"] > ul');
  await expect(list).toHaveAttribute("inert", "");
  await page.getByRole("button", { name: /^أنزل النافذة/ }).click();
  await expect(list).not.toHaveAttribute("inert", "");
  await arrived(page);
  await apart(page);
  const step = page.locator('.nd-node[data-role="leaf"] > .nd-circle[role="checkbox"][aria-checked="false"]').first();
  const key = (await step.getAttribute("data-node"))!;
  const at = await middleOf(step);
  await page.mouse.click(at.x, at.y);
  // Ticked, it goes to the place of the completed ones.
  await expect(page.locator(`.nd-node[data-role="leaf"] > [data-node="${key}"]`)).toHaveCount(0);
  await expect(node(page, "done")).toContainText("4");
  await page.getByRole("button", { name: "ارفع النافذة" }).click();
  await expect(list).toHaveAttribute("inert", "");
});

test("changing to the dashboard shows the page of the address, and so does going back", async ({ page, isMobile }) => {
  test.skip(isMobile, "The same on a phone, from the account menu.");
  test.setTimeout(60_000);
  await signIn(page, /هدى ناصر/);
  await press(page, "projects");
  await press(page, "p1");
  await expect(page).toHaveURL(/\/projects\/1$/);
  await page.getByRole("button", { name: "التصميم" }).first().click();
  await page.locator(".design-card").filter({ hasText: "لوحة تحكم" }).click();
  // The same place, as a page.
  await expect(page.getByRole("heading", { level: 1 })).toContainText("منصة الحجز الإلكتروني", { timeout: 20_000 });
  await expect(page).toHaveURL(/\/projects\/1$/);
  await page.goBack();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("المشاريع", { timeout: 20_000 });
});

/** Another person, on the same browser: what the first one did is there. */
async function asSomeoneElse(page: Page, name: RegExp) {
  await page.evaluate(() => sessionStorage.clear());
  await page.getByRole("button", { name: /^حسابي/ }).click();
  await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await page.getByRole("button", { name }).click();
  await expect(page.locator(".nd-map")).toBeVisible({ timeout: 30_000 });
}

test("the archive's list is saved from a node beside the reports, and an Excel report is downloaded, not opened", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive");
  await press(page, "add-report");
  const form = page.getByRole("dialog", { name: "أضف تقريراً إلى الأرشيف" });
  await form.locator('input[type="file"]').setInputFiles({ name: "ميزانية_الشهر.xlsx", mimeType: "", buffer: Buffer.from("a sheet") });
  await form.getByRole("button", { name: "أضف إلى الأرشيف" }).click();
  const report = page.getByRole("region", { name: "ميزانية الشهر" }).or(page.getByRole("dialog", { name: "ميزانية الشهر" }));
  await expect(report.getByText(/^Excel/)).toBeVisible();
  await expect(report.getByRole("link", { name: "افتح التقرير" })).toHaveCount(0); // a browser can't show a sheet
  const file = page.waitForEvent("download");
  await report.getByRole("link", { name: "نزّله" }).click();
  expect((await file).suggestedFilename()).toBe("ميزانية_الشهر.xlsx");

  await page.goto("/reports?tab=archive");
  await press(page, "export");
  const choices = page.getByRole("dialog", { name: "صدّر القائمة" });
  const list = page.waitForEvent("download");
  await choices.getByRole("button", { name: /^Word/ }).click();
  expect((await list).suggestedFilename()).toMatch(/^أرشيف-التقارير-.*\.docx$/);
  await expect(choices).toHaveCount(0);
  await expect(map(page)).toBeVisible();
});

test("a PDF report opens over its own window, and the exported list shows its pages first", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, /هدى ناصر/);
  await page.goto("/reports?tab=archive&report=1");
  const open = page.getByRole("dialog", { name: "تقرير المتابعة الشهري" }).getByRole("link", { name: "افتح التقرير" });
  await open.click();
  // Its own window has the same name, and is under it.
  const shown = page.locator("dialog[open]");
  await expect(shown).toHaveAccessibleName("تقرير المتابعة الشهري");
  await expect(shown).not.toHaveCSS("border-top-left-radius", "0px"); // a window of its own, not a box inside the other
  await expect(shown.locator('iframe[src^="blob:"]').or(shown.getByText("هذا المتصفح لا يعرض ملفات PDF"))).toBeVisible();
  expect((await downloadFrom(page, shown)).name).toBe("تقرير-المتابعة-الشهري.pdf");
  await page.keyboard.press("Escape"); // the PDF only: the report's window stays, and the keyboard is back on its button
  await expect(shown).toHaveCount(0);
  await expect(open).toBeFocused();

  await page.goto("/reports?tab=archive");
  await press(page, "export");
  await page.getByRole("dialog", { name: "صدّر القائمة" }).getByRole("button", { name: /^PDF/ }).click();
  const list = page.getByRole("dialog", { name: "أرشيف التقارير" });
  await expect(list.getByRole("img", { name: "الصفحة 1 من 1" })).toBeVisible();
  await expect(list.getByRole("button", { name: "اطبع" })).toBeEnabled();
  expect((await downloadFrom(page, list)).name).toMatch(/^أرشيف-التقارير-.*\.pdf$/);
  await list.getByRole("button", { name: "إغلاق" }).click();
  await expect(list).toHaveCount(0);
  await expect(map(page)).toBeVisible();
});

test("a request goes to the CEO from its window on the map, and the CEO's comment back to the person who asked", async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page, /أحمد كريم/);
  await page.goto("/requests");
  await press(page, "new-request");
  const ask = page.getByRole("dialog");
  await ask.getByLabel("الموضوع").fill("إداري");
  await ask.getByLabel("العنوان").fill("كراسي جديدة للفريق");
  await ask.getByLabel("الطلب").fill("خمسة كراسي.");
  await ask.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page).toHaveURL(/note=\d+/);
  const id = new URL(page.url()).searchParams.get("note");

  await asSomeoneElse(page, /هدى ناصر/);
  await page.goto(`/monitoring/requests?note=${id}`);
  const open = page.locator(".nd-win");
  await open.getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await page.getByRole("dialog", { name: "أرسل الطلب إلى المدير التنفيذي" }).getByRole("button", { name: "أرسل إلى المدير التنفيذي" }).click();
  await expect(page.getByText("أُرسل الطلب إلى المدير التنفيذي.")).toBeVisible();
  await expect(open.getByRole("button", { name: "أجب بنفسك" })).toHaveCount(0);

  await asSomeoneElse(page, /مريم العبيدي/);
  await page.goto(`/inbox?note=${id}`);
  const thread = open.getByRole("region", { name: /تعليقات المتابعة/ });
  await thread.getByLabel("اكتب تعليقاً").fill("موافقة على خمسة كراسي.");
  await thread.getByRole("button", { name: "علّق" }).click();
  await expect(thread.getByRole("list", { name: "التعليقات" }).getByText("موافقة على خمسة كراسي.")).toBeVisible();

  await asSomeoneElse(page, /هدى ناصر/);
  await page.goto("/monitoring/requests");
  await expect(node(page, `n${id}`)).toContainText("أرسل له الرد");
  await press(page, `n${id}`);
  await open.getByRole("button", { name: "أرسل الرد إلى صاحب الطلب" }).click();
  const back = page.getByRole("dialog", { name: "أرسل رد المدير التنفيذي إلى صاحب الطلب" });
  await expect(back.getByRole("checkbox", { name: /موافقة على خمسة كراسي/ })).toBeChecked();
  await back.getByRole("button", { name: "أرسل إلى صاحب الطلب" }).click();
  await expect(page.getByText("أُرسل رد المدير التنفيذي إلى صاحب الطلب.")).toBeVisible();

  await asSomeoneElse(page, /أحمد كريم/);
  await page.goto(`/requests?note=${id}`);
  await expect(open.getByText("موافقة على خمسة كراسي.")).toBeVisible();
});

// The speed of the map (TSK-1219): it wrote every circle's place and size in every picture, also behind a window that
// someone was reading, and asked where the window stands in between: 33 pictures a second on a weak laptop.
test("while a window is read and scrolled the map does no work, and a mouse beside it moves no circle", async ({ page, isMobile }) => {
  await signIn(page, /أحمد كريم/);
  await page.goto("/tasks/1");
  const body = page.locator(".nd-win .nd-win-body");
  await expect(body).toBeVisible();
  await arrived(page);
  await page.waitForTimeout(1800);
  // Counts what the map writes on its circles and how often it asks where its window stands.
  await page.evaluate(() => {
    const seen = ((window as never as { seen: { writes: number; asked: number } }).seen = { writes: 0, asked: 0 });
    new MutationObserver((all) => (seen.writes += all.filter((m) => (m.target as Element).matches(".nd-node, .nd-disc, .nd-words, .nd-world")).length)).observe(document.querySelector(".nd-map")!, { attributes: true, attributeFilter: ["style"], subtree: true });
    const ask = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.matches("[data-map-window]")) seen.asked++;
      return ask.call(this);
    };
  });
  const seen = () => page.evaluate(() => ({ ...(window as never as { seen: { writes: number; asked: number } }).seen }));
  await body.evaluate((el) => el.scrollTo({ top: 200 }));
  if (!isMobile) {
    const at = await middleOf(body);
    await page.mouse.move(at.x, at.y);
    await page.mouse.move(at.x + 20, at.y + 20, { steps: 5 });
    await page.mouse.wheel(0, 200);
  }
  await page.waitForTimeout(700);
  expect(await seen()).toEqual({ writes: 0, asked: 0 });
  if (isMobile) return;
  // Beside the window: on its other side of the screen.
  const win = (await page.locator(".nd-win").boundingBox())!;
  const free = win.x > page.viewportSize()!.width / 2 ? 40 : page.viewportSize()!.width - 60;
  await page.mouse.move(free, 400);
  await page.mouse.move(free + 20, 420, { steps: 5 });
  await page.waitForTimeout(700);
  expect((await seen()).writes).toBe(0);
});

test("the circles stay in their places while the mouse moves over the page; the one under it grows", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no mouse");
  await signIn(page, /أحمد كريم/);
  await page.goto("/projects/1");
  await arrived(page);
  await page.waitForTimeout(1800);
  const places = () => page.evaluate(() => [...document.querySelectorAll(".nd-map .nd-disc")].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }));
  const was = await places();
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(12 + i * 3, 260 + (i % 4) * 40);
    await page.waitForTimeout(60);
    expect(await places()).toEqual(was);
  }
  const leaf = page.locator('.nd-node[data-role="leaf"] .nd-disc').first();
  const box = (await leaf.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 - 3, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
  await expect.poll(async () => (await leaf.boundingBox())!.width).toBeGreaterThan(box.width * 1.1);
});

// Yasser, 27 December 2026: "after I press on chat it should show a node for chats, so I enter and then it shows me the
// chats, and a node for servers, and a node for channels" — "and a node for project chats".
test("the chats are sorted: chats with people, project chats, servers and channels, each behind its own circle", async ({ page }) => {
  await signIn(page, /مريم العبيدي/);
  await press(page, "chat");
  await arrived(page);
  for (const kind of ["people", "teams", "projects", "servers", "channels"]) await expect(node(page, `talk-${kind}`)).toBeVisible();
  // No chat among them, only the circles.
  await expect(node(page, "p-1")).toHaveCount(0);

  await press(page, "talk-projects");
  await expect(page).toHaveURL(/\/chat\?open=projects$/);
  await press(page, "p-1");
  await expect(page).toHaveURL(/\/chat\/p-1$/);
  await expect(page.getByRole("textbox", { name: /رسالة/ }).first()).toBeVisible({ timeout: 20_000 });
  // Closed, it goes back to the project chats, and from there to the four circles.
  await page.goto("/chat?open=projects");
  await arrived(page);
  await press(page, "chat");
  await expect(node(page, "talk-servers")).toBeVisible();

  await press(page, "talk-servers");
  await expect(node(page, "join-server")).toBeVisible();
  await press(page, "s-1");
  await expect(page).toHaveURL(/\/chat\/s-1$/);
});

// The CEO, 30 December 2026 (TSK-1556): "add chat with teams". The team's chat stands beside its people, and closed it is
// among the teams' chats.
test("a team's chat: from the team itself, and from the circle of the team chats", async ({ page }) => {
  await signIn(page, /مريم العبيدي/);
  await page.goto("/teams/1");
  await arrived(page);
  await press(page, "chat");
  await expect(page).toHaveURL(/\/chat\/t-1$/);
  await expect(page.getByRole("textbox", { name: /رسالة/ }).first()).toBeVisible({ timeout: 20_000 });
  await page.goto("/chat?open=teams");
  await arrived(page);
  await press(page, "t-1");
  await expect(page).toHaveURL(/\/chat\/t-1$/);
});

test("a project manager sees the team, but not a way into its chat: they are not in it", async ({ page }) => {
  await signIn(page, /أحمد كريم/);
  await page.goto("/teams/1");
  await arrived(page);
  await expect(node(page, "u5")).toBeVisible();
  await expect(node(page, "chat")).toHaveCount(0);
});
