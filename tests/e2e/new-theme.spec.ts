import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

// "A sign or number to notify them of a new theme, and it is gone when they click on the new theme" (Yasser, 31 December
// 2026). The clock stands at a day when one theme is new, so the test means the same next year.
const NEW = "مدينة الليل";

for (const [who, member] of [["a special member, who puts it on", true], ["somebody it does not open for", false]] as const) {
  test(`a new theme is counted on the palette until it is pressed: ${who}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-01-02T09:00:00Z"));
    await signInAs(page, member ? /مريم العبيدي/ : /سارة علي/);
    const palette = page.getByRole("button", { name: /^المظهر: اختر ثيماً/ });
    await expect(palette).toHaveAccessibleName("المظهر: اختر ثيماً. ثيمات جديدة: 1");
    await palette.click();
    const card = page.getByRole("dialog").getByRole("radio", { name: NEW });
    await expect(card).toHaveAccessibleDescription(/جديد/);
    // Seeing the list is not enough: it says so until the theme itself is pressed.
    await page.keyboard.press("Escape");
    await expect(palette).toHaveAccessibleName(/ثيمات جديدة: 1/);
    await palette.click();
    await card.click();
    await expect(card).not.toHaveAccessibleDescription(/جديد/);
    await expect(page.locator("html")).toHaveAttribute("data-look", member ? "noir" : /^$/);
    await page.reload();
    await expect(palette).toHaveAccessibleName("المظهر: اختر ثيماً");
  });
}
