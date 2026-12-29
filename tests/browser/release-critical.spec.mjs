import { test, expect } from "@playwright/test";
import { ROOM_OBJECT_CONTRACT } from "../../components/play/room-platform/room-object-contract.ts";

test("release smoke: public routes and protected owner routes", async ({ request }) => {
  for (const route of ["/", "/about", "/card", "/work", "/play?view=directory", "/sources", "/privacy"]) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(200);
    expect(response.headers()["content-security-policy"], route).toBeTruthy();
    const body = await response.text();
    expect((body.match(/<h1(?:\s|>)/g) ?? []).length, route).toBe(1);
  }
  for (const route of ["/api/studio/health", "/api/studio/publication-checkpoint"]) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.status(), route).toBeGreaterThanOrEqual(400);
  }
  const simulation = await request.get("/simulation");
  expect(simulation.status()).toBe(404);
});

test("release smoke: directory and Work are usable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const requests = [];
    page.on("request", (request) => requests.push(new URL(request.url()).pathname));
    await page.goto("/play?view=directory");
    await expect(page.locator("canvas, iframe")).toHaveCount(0);
    for (const { route } of ROOM_OBJECT_CONTRACT) {
      await expect(page.locator(`a[href="${route}"]`).first()).toBeVisible();
    }
    expect(requests.filter((url) => /^\/api\/(connectors|travel|simulation)/.test(url))).toEqual([]);
    await page.goto("/work");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("table").first()).toBeVisible();
  } finally { await context.close(); }
});

// A page saved before a release, or opened in the middle of one, asks for files
// that the site no longer has. Here those requests go to names that never existed.
const REMOVABLE_FILES = [
  ["stylesheet", "**/_next/static/css/page.*.css"],
  ["first script", "**/_next/static/chunks/index-*.js"],
  ["navigation script", "**/_next/static/chunks/PrimaryNavigation-*.js"],
];

async function openHomeWithout(page, files, isMissing) {
  const home = { opened: 0, missing: 0 };
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) home.opened += 1;
  });
  for (const [, pattern] of files) {
    await page.route(pattern, (route) => {
      if (!isMissing(home.opened)) return route.continue();
      home.missing += 1;
      return route.continue({ url: route.request().url().replace(/[\w-]{8}(\.\w+)$/, "00000000$1") });
    });
  }
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => performance.getEntriesByType("navigation")[0]?.type === "reload");
  await page.waitForLoadState("networkidle");
  expect(home.missing).toBeGreaterThan(0);
  return home;
}

// Home's drawings fill the page until its own stylesheet sizes them.
const homeIsStyled = (page) => page.locator("main").evaluate((main) =>
  [...main.querySelectorAll("svg")].every((drawing) => drawing.getBoundingClientRect().width < 640));

for (const file of REMOVABLE_FILES) {
  test(`release smoke: Home left over from an earlier release replaces itself when its ${file[0]} is gone`, async ({ page }) => {
    const home = await openHomeWithout(page, [file], (opened) => opened === 1);
    expect(home.opened).toBe(2);
    expect(await homeIsStyled(page)).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}

test("release smoke: Home left over from an earlier release reloads only once and stays readable while files are missing", async ({ page }) => {
  const [stylesheet, , navigation] = REMOVABLE_FILES;
  const home = await openHomeWithout(page, [stylesheet, navigation], () => true);
  expect(home.opened).toBe(2);
  expect(await homeIsStyled(page)).toBe(false);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "About", exact: true }).first().click();
  await expect(page).toHaveURL(/\/about$/);
});
