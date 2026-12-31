import { defineConfig, devices } from "@playwright/test";

// Browser tests: they serve the built site (`npm run build` first, with NEXT_PUBLIC_USE_MOCK=true) on port 3100.
// Everywhere they use Playwright's own small Chromium (once: `npx playwright install chromium-headless-shell`). Not the
// installed Chrome: each new one tries an empty Windows password, and ten wrong ones lock the person out of the computer.
// E2E_CHROME=true: the installed Chrome all the same.
// E2E_STATIC=true: test the plain-files build instead (`npm run build:static` first), served like Cloudflare Pages does.
const PORT = 3100;
const STATIC = process.env.E2E_STATIC === "true";
const channel = process.env.E2E_CHROME === "true" ? "chrome" : undefined;
// The scenes behind the pages are drawn by the graphics card. Without one the small Chromium draws them with the processor,
// which then has no time left for the tests: on a Windows machine it is told to use the card.
const launchOptions = process.platform === "win32" && !process.env.CI ? { args: ["--use-angle=d3d11", "--enable-gpu"] } : {};

// Every demo person has already chosen their design, so the first sign-in's question does not open over each test
// (its own tests start without it: tests/e2e/design.spec.ts).
const chosen = (design: "dashboard" | "nodes") => Array.from({ length: 9 }, (_, i) => ({ name: `p3.design.${i + 1}`, value: design }));

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  // On a developer's machine at most 6 browsers at once: with ~200 tests (many sign in two or three times) and the
  // sign-in page's animations, 12 at once made random tests time out. Jenkins keeps Playwright's own default.
  workers: process.env.CI ? undefined : 6,
  retries: process.env.CI ? 1 : 0,
  // Many tests run at once: give a page up to 10 s to show what a test waits for (the default is 5 s).
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? "line" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // Celebrations (a team celebrated, birthdays) open over the page by themselves; the demo always has a birthday
    // today and one in a week, so every test starts with them off (the account menu switch). Their own tests turn them on.
    // The reminder of the themes hangs over a corner of the page, so it is off too (tests/e2e/theme-reminder.spec.ts).
    // A project opens on the view its person last picked (its tracks at first): the tests start as someone who last used
    // the board, the page most of them were written for; the other views' own tests open them.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: "p3.celebrations", value: "off" }, { name: "p3.project-view", value: "board" }, { name: "p3.theme-reminder", value: "off" }, ...chosen("dashboard")] }] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel, launchOptions } },
    { name: "phone", use: { ...devices["Pixel 7"], channel, launchOptions } },
  ],
  webServer: {
    command: STATIC ? `node scripts/serve-static.mjs ${PORT}` : `npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
