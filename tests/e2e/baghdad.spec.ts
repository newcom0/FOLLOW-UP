import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The Baghdad theme (30 December 2026): its sky is the real one. The weather service is played here: one hour ago and in
// one hour, both with rain. Nothing in these tests asks the real one.

const SERVICE = "https://api.met.no/**";
const hour = (from: number) => ({
  time: new Date(Date.now() + from * 3_600_000).toISOString(),
  data: {
    instant: { details: { air_temperature: 11.6, cloud_area_fraction: 92, relative_humidity: 80, wind_speed: 4, wind_from_direction: 300 } },
    next_1_hours: { summary: { symbol_code: "heavyrain" }, details: { precipitation_amount: 3 } },
  },
});
async function weather(page: Page) {
  const asked: string[] = [];
  await page.route(SERVICE, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ json: { type: "Feature", properties: { timeseries: [-1, 1, 2].map(hour) } }, headers: { "access-control-allow-origin": "*" } });
  });
  return asked;
}
const looks = async (page: Page) => {
  await page.getByRole("button", { name: /حسابي/ }).click();
  await page.getByRole("menuitem", { name: /^المظهر/ }).click();
  return page.getByRole("dialog", { name: "المظهر" });
};

test("Baghdad says what its sky is like now, and whose numbers these are; it is asked once", async ({ page }) => {
  const asked = await weather(page);
  await signInAs(page, /سارة علي/);
  const box = await looks(page);
  expect(asked).toEqual([]);
  await box.getByRole("radio", { name: /^بغداد الآن/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "baghdad");
  await expect(box.getByText("بغداد الآن: مطر غزير، 12°")).toBeVisible();
  await expect(box.getByRole("link", { name: "Data from MET Norway" })).toHaveAttribute("href", "https://www.met.no/en");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-look", "baghdad");
  await page.waitForTimeout(1500);
  expect(asked).toHaveLength(1);
  // Only the place of the city, nothing about the person.
  expect([...new URL(asked[0]).searchParams.keys()]).toEqual(["lat", "lon"]);
});

test("without the service it is a usual day of the season, and it says so", async ({ page }) => {
  await page.route(SERVICE, (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem("p3.look", "baghdad"));
  await signInAs(page, /سارة علي/);
  const box = await looks(page);
  await expect(box.getByText(/الطقس الحقيقي غير متاح الآن/)).toBeVisible();
});
