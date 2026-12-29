import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// TSK-1138 (17 December 2026): on a phone the chat list "came out cut". With a long list the page itself scrolled far
// past the chat (the list's screen-reader words escaped its scroll box), so the chat slid under the top bar and its
// list ended halfway down the screen. The chat must fill the screen and the page must never scroll, however long the list.
test("the chat fills the screen and the page never scrolls, even with a long list of chats", async ({ page }) => {
  await signInAs(page, /أحمد كريم/);
  await page.goto("/chat");
  const list = page.getByRole("navigation", { name: "قائمة المحادثات" });
  await expect(list.getByRole("listitem").first()).toBeVisible();

  // A long list, like a real company's: the rows copied 40 times.
  await list.evaluate((nav) => {
    const ul = nav.querySelector("ul")!;
    const row = ul.querySelector("li")!;
    for (let i = 0; i < 40; i++) ul.appendChild(row.cloneNode(true));
  });

  await expect.poll(() => page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
  // The list's box ends on the screen, and the list scrolls inside it.
  const box = await list.evaluate((nav) => {
    const b = nav.getBoundingClientRect();
    const scroller = nav.querySelector("ul")!.parentElement!;
    return { bottom: b.bottom, top: b.top, inner: innerHeight, scrolls: scroller.scrollHeight > scroller.clientHeight };
  });
  expect(box.top).toBeGreaterThan(0);
  expect(Math.round(box.bottom)).toBeLessThanOrEqual(box.inner); // (heights come with small fractions of a pixel)
  expect(box.scrolls).toBe(true);
});

// Ali, 29 December 2026: "when I sent a picture with words there was an empty space". A message with a picture is narrower
// than one of words only, and long words made what is around it wider than the message itself.
test("my picture with long words stands at the same edge as my other messages, with its buttons beside it", async ({ page }) => {
  await signInAs(page, /مريم العبيدي/);
  // Wider than the picture's place in a message.
  const picture = await page.screenshot({ clip: { x: 0, y: 0, width: page.viewportSize()!.width, height: 160 } });
  await page.goto("/chat/p-1");
  const words = "أحتاج صلاحيات على المستودع حتى أكمل ربط النشر، وبعدها يصل كل تعديل إلى الموقع بشكل تلقائي من دون أي خطوة أخرى.";
  const mine = page.getByRole("list", { name: "الرسائل" }).locator('[data-side="mine"]');
  const before = await mine.count();
  const send = async (body: string, withPicture: boolean) => {
    if (withPicture) await page.locator('input[type="file"]').first().setInputFiles({ name: "لقطة.png", mimeType: "image/png", buffer: picture });
    await page.getByLabel("اكتب رسالة").fill(body);
    await page.getByRole("button", { name: "أرسل" }).click();
  };
  await send(`بصورة: ${words}`, true);
  await expect(mine).toHaveCount(before + 1);
  await send(`بلا صورة: ${words}`, false);
  await expect(mine).toHaveCount(before + 2);

  const places = () =>
    mine.evaluateAll((rows) =>
      rows.slice(-2).map((row) => {
        const bubble = row.querySelector(".cm-bubble")!.getBoundingClientRect();
        const box = row.querySelector(".cm-wrap")!.getBoundingClientRect();
        return { right: Math.round(bubble.right), around: Math.round(box.width - bubble.width) };
      }),
    );
  await expect.poll(async () => (await places())[0].right - (await places())[1].right).toBe(0);
  expect((await places()).map((p) => p.around)).toEqual([0, 0]);
});
