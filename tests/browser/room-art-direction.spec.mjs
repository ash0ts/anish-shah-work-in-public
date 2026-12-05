import { mkdir } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectRoomReady } from "./helpers/room-readiness.mjs";

for (const width of [320, 390, 768, 944, 1024, 1440, 1920]) {
  test(`complete gothic Room at ${width}px`, async ({ page }) => {
    await mkdir(".playwright/room-art", { recursive: true });
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
    const requests = [];
    const errors = [];
    page.on("request", request => requests.push(new URL(request.url()).pathname));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/play");
    const room = await expectRoomReady(page, { context: `gothic room at ${width}` });
    await expect(room.locator("[data-room-blockout]")).toHaveCount(0);
    await expect(room.locator("[data-room-art-preview]")).toHaveCount(0);
    await expect(room.locator("[data-room-object-control]")).toHaveCount(0);
    const widthRatio = await room.locator("[data-room-poster-stage]").evaluate(el =>
      el.clientWidth / el.closest("[data-room-runtime]").clientWidth);
    expect(widthRatio).toBeGreaterThanOrEqual(0.9);
    const toolbar = room.locator("[data-room-view-controls]");
    await expect(toolbar.locator("button")).toHaveCount(5);
    const expectOneRow = async () => {
      const controls = await toolbar.locator("button").evaluateAll(elements =>
        elements.map(el => [el.offsetWidth, el.offsetHeight, el.offsetTop]));
      expect(controls.every(([w, h, top]) => w >= 44 && h >= 44 && top === controls[0][2]),
        JSON.stringify({ dimensionsAndRow: controls })).toBe(true);
      expect(await toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    };
    await expectOneRow();
    if (width === 320) {
      // Some platforms overlay scrollbars instead of reserving layout width.
      // Exercise the classic-scrollbar width on those platforms as well.
      await room.evaluate(el => {
        // The root's clientWidth can include its stable scrollbar gutter
        // even when the fixed Room itself is already narrower.
        const reserve = Math.max(0, el.clientWidth - (innerWidth - 15));
        if (reserve) el.style.insetInlineEnd = `${reserve}px`;
      });
      await expectOneRow();
      await room.evaluate(el => el.style.removeProperty("inset-inline-end"));
    }
    await expect(page.locator('a[href="/simulation"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(requests.filter(path => /\/api\/(?:connectors|connector-artwork|travel|simulation)/.test(path))).toEqual([]);
    expect(requests.filter(path => /(?:Simulation|Campaign|phaser|gemini).*\.js$/i.test(path))).toEqual([]);
    expect(requests.filter(path => /\/_next\/static\/chunks\/copy-[^/]+\.js$/u.test(path))).toEqual([]);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `.playwright/room-art/room-${width}.png`, fullPage: true });
    if (width === 1440 || width === 390 || width === 944) {
      await room.locator("[data-room-poster-stage]").screenshot({ path: `.playwright/room-art/stage-${width}.png` });
      const axe = await new AxeBuilder({ page }).include("[data-room-runtime]").analyze();
      expect(axe.violations).toEqual([]);
    }
    await toolbar.getByRole("button", { name: "Objects", exact: true }).click();
    const panel = room.getByRole("dialog", { name: "Objects", exact: true });
    await expect(panel.locator("[data-room-object-control]")).toHaveCount(8);
    await expect(panel.locator("[data-room-object-control] svg")).toHaveCount(8);
    if (width === 390) {
      const axe = await new AxeBuilder({ page }).include("[data-room-panel]").analyze();
      expect(axe.violations).toEqual([]);
    }
    await panel.getByRole("button", { name: "Close", exact: true }).press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: "Objects", exact: true })).toBeFocused();
  });
}

test("Simulation stays dormant in the Room preview", async ({ request }) => {
  expect((await request.get("/simulation")).status()).toBe(404);
  for (const route of ["/api/simulation/session", "/api/simulation/turn"]) {
    expect((await request.post(route, { data: {} })).status()).toBe(404);
  }
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/simulation");
});
