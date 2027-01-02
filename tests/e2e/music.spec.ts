// The themes' music: two pieces for each theme, and the person's choice between them (Yasser, 27 December 2026).
import { expect, test } from "@playwright/test";
import { withoutCard } from "./helpers";

test("a theme has two pieces: the first plays, the other when it is chosen, and the choice is kept", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("p3.look", "babylon"));
  const file = (name: string) => page.waitForResponse((r) => r.url().endsWith(`/music/${name}.m4a`) && r.ok());
  await page.goto("/login");
  const first = file("babylon");
  await page.getByRole("button", { name: "شغّل موسيقى الثيم" }).click();
  await first;
  const pieces = page.getByRole("radiogroup", { name: "المقطوعة" });
  await expect(pieces.getByRole("radio")).toHaveCount(2);
  await expect(pieces.getByRole("radio", { name: /ليلة عند بوابة عشتار/ })).toBeChecked();

  // The whole line can be pressed, not only its words.
  const second = file("babylon-procession");
  await pieces.locator("label").nth(1).click({ position: { x: 8, y: 8 } });
  await second;
  await expect(pieces.getByRole("radio", { name: /موكب بابل/ })).toBeChecked();

  await page.reload();
  await page.getByRole("button", { name: /موسيقى الثيم/ }).click();
  await expect(pieces.getByRole("radio", { name: /موكب بابل/ })).toBeChecked();
});

test("the galaxy has three, and begins with the slow organ", async ({ page }) => {
  await withoutCard(page);
  await page.addInitScript(() => localStorage.setItem("p3.look", "galaxy"));
  await page.goto("/login");
  const first = page.waitForResponse((r) => r.url().endsWith("/music/galaxy-tide.m4a") && r.ok());
  await page.getByRole("button", { name: "شغّل موسيقى الثيم" }).click();
  await first;
  const pieces = page.getByRole("radiogroup", { name: "المقطوعة" });
  await expect(pieces.getByRole("radio")).toHaveCount(3);
  await expect(pieces.getByRole("radio", { name: /المدّ البعيد/ })).toBeChecked();
});

test("choosing a piece while the music is off turns it on, and another theme keeps its own choice", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("p3.look")) localStorage.setItem("p3.look", "halloween");
    if (!localStorage.getItem("p3.music")) localStorage.setItem("p3.music", '{"on":true,"volume":0.4,"pieces":{"iraq":"iraq-jurjina"}}');
  });
  await page.goto("/login");
  await page.getByRole("button", { name: /موسيقى الثيم/ }).click();
  const box = page.getByRole("dialog", { name: "موسيقى الثيم" }), on = box.getByRole("switch", { name: "موسيقى الثيم" });
  await on.click();
  await expect(on).not.toBeChecked();
  await box.getByText("رقصة العظام").click();
  await expect(on).toBeChecked();

  await page.evaluate(() => localStorage.setItem("p3.look", "iraq"));
  await page.reload();
  await page.getByRole("button", { name: /موسيقى الثيم/ }).click();
  await expect(box.getByRole("radio", { name: /الجورجينا/ })).toBeChecked();
});
