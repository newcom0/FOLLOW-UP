import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// TSK-1138 (17 December 2026): on a phone the chat list "came out cut". With a long list the page itself scrolled far
// past the chat (the list's screen-reader words escaped its scroll box), so the chat slid under the top bar and its
// list ended halfway down the screen. The chat must fill the screen and the page must never scroll, however long the list.
test("the chat fills the screen and the page never scrolls, even with a long list of chats", async ({ page, isMobile }) => {
  // The phone's list: on a computer the chats are stars round the Chat planet.
  test.skip(!isMobile, "on a computer the chats are stars");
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
  expect(box.bottom).toBeLessThanOrEqual(box.inner);
  expect(box.scrolls).toBe(true);
});
