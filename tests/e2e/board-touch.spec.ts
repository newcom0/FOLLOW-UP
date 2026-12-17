import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The board with a finger, on the phone only (TSK-1139, 17 December 2026: the board barely moved left and right on a
// phone). Real touch events go through Chrome's own input, so the browser scrolls exactly as it does under a finger.

/** A finger: down at (x, y), then `steps` small moves by (dx, dy) in all, then up. `hold` waits before moving (a long press). */
async function finger(cdp: CDPSession, page: Page, x: number, y: number, dx: number, dy: number, hold = 0) {
  const at = (i: number) => ({ x: Math.round(x + (dx * i) / 20), y: Math.round(y + (dy * i) / 20) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= 20; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i)] });
    await page.waitForTimeout(15);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

/** How far the board has scrolled sideways (negative in Arabic, which scrolls from the right). */
const boardLeft = (page: Page) =>
  page.getByRole("region", { name: /^عمود / }).first().evaluate((col) => {
    let el: HTMLElement | null = col.parentElement;
    while (el && getComputedStyle(el).overflowX !== "auto") el = el.parentElement;
    return el ? el.scrollLeft : NaN;
  });

test("on a phone, a swipe that starts on a card moves the board sideways, and a long press still drags the card", async ({ page, context, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await signInAs(page, /أحمد كريم/);
  await page.goto("/projects/1");
  const first = page.getByRole("region", { name: "عمود جديدة" }).getByRole("link").first();
  await first.scrollIntoViewIfNeeded();
  const cdp = await context.newCDPSession(page);
  const box = (await first.boundingBox())!;

  // A slightly diagonal swipe starting in the middle of a card. In Arabic the next columns are on the left, so the finger
  // moves right to bring them in.
  expect(Math.round(await boardLeft(page))).toBe(0);
  await finger(cdp, page, box.x + box.width / 2 - 100, box.y + 30, 200, -25);
  await expect.poll(() => boardLeft(page)).toBeLessThan(-100);
  // And back.
  await finger(cdp, page, box.x + box.width / 2 + 100, box.y + 30, -200, 25);
  await expect.poll(async () => Math.round(await boardLeft(page))).toBeGreaterThan(-20);

  // A long press picks the card up; sliding it into the next column moves the task there.
  const code = (await first.textContent())!.match(/TSK-\d+/)![0];
  const next = page.getByRole("region", { name: "عمود قيد الانتظار" });
  const from = (await first.boundingBox())!;
  const to = (await next.boundingBox())!;
  const x1 = Math.min(Math.max(to.x + to.width / 2, 15), page.viewportSize()!.width - 15);
  await finger(cdp, page, from.x + from.width / 2, from.y + 30, x1 - (from.x + from.width / 2), 50, 450);
  await expect(next.getByRole("link", { name: new RegExp(code) })).toBeVisible();
});
