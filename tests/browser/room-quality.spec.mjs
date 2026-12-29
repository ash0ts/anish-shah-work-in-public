import { expect, test } from "@playwright/test";
import { SKYLINE_ORDER } from "../../lib/play-side-projects.ts";
import AxeBuilder from "@axe-core/playwright";
import { expectRoomReady, openRoomIfNeeded } from "./helpers/room-readiness.mjs";
import { projectedRoomPoints } from "./helpers/room-projection.mjs";
import { ROOM_STARTUP_BUDGET_MS } from "../../components/play/room-platform/room-entry-policy.ts";
import { securityPolicy } from "../../worker/security-headers.ts";

import { objectFixtures as objects } from "./helpers/object-fixtures.mjs";

async function expectPlayOverview(page, options = {}) {
  await expect(page).toHaveURL((url) => url.pathname === "/play", options);
}

const practiceTools = [
  { id: "pedal-partner", name: "PedalPartner", action: "vex-screen" },
  { id: "naviwatch", name: "NaviWatch", action: "navi-cue" },
  { id: "home-pi", name: "Home Pi", action: "pi-missed", before: /08:15.*No alert/, after: /08:00.*15 minutes/ },
];

async function exerciseTool(study, { action, before, after }) {
  if (action === "vex-screen") {
    await study.locator('label[for="vex-screen"]').click();
    await expect(study.locator("#vex-screen")).toBeChecked();
    await expect(study.locator('img[src$="listening_riff.png"]')).toBeVisible();
    return;
  }
  if (action === "navi-cue") {
    await expect(study.locator('img[src$="01-run.png"]')).toBeVisible();
    await study.locator('label[for="navi-cue"]').click();
    await expect(study.locator('img[src$="03-speak-now.png"]')).toBeVisible();
    await study.locator("#navi-cue").press("ArrowRight");
    const answer = study.locator("#navi-answer");
    await expect(answer).toBeChecked();
    await expect(answer).toBeFocused();
    await expect(study.locator('label[for="navi-answer"]')).toBeInViewport({ ratio: 1 });
    // Native focus scrolls to the radio's box, even when only the label is painted.
    expect(await answer.evaluate(input => {
      const target = input.getBoundingClientRect();
      const label = input.labels[0].getBoundingClientRect();
      return target.top >= label.top && target.bottom <= label.bottom;
    })).toBe(true);
    await expect(study.locator('img[src$="04-interval-answer.png"]')).toBeVisible();
    return;
  }
  const reading = study.locator("[data-exhibition]").getByRole("status");
  await study.locator('label[for="pi-lamp"]').click();
  await expect(study.locator("#pi-lamp")).not.toBeChecked();
  await expect(reading).toHaveText(before, { useInnerText: true });
  await study.locator(`label[for="${action}"]`).click();
  await expect(study.locator(`#${action}`)).toBeChecked();
  await expect(reading).toHaveText(after, { useInnerText: true });
}

async function tuneTower(room, frequency) {
  await room.locator("[data-tune-tower]").click();
  await expect(room).toHaveAttribute("data-skyline", frequency);
  await expect(room).not.toHaveAttribute("data-tuning", "true");
}

const entryControl = room => room.getByRole("button", { name: "Objects", exact: true });
const objectControl = (panel, id) => panel.locator(`[data-room-object-control="${id}"]`);
async function openObjects(room) {
  await entryControl(room).click();
  const panel = room.getByRole("dialog", { name: "Objects", exact: true });
  await expect(panel).toBeVisible();
  return panel;
}
async function chooseStaticList(room) {
  const panel = await openObjects(room);
  await panel.getByRole("button", { name: "Use objects list" }).click();
}
async function openView(room) {
  await room.getByRole("button", { name: "View", exact: true }).click();
  const panel = room.getByRole("dialog", { name: "View", exact: true });
  await expect(panel).toBeVisible();
  return panel;
}
async function expectObjectReturn(room, id) {
  await expect(entryControl(room)).toBeFocused();
  const panel = await openObjects(room);
  await expect(objectControl(panel, id)).toBeFocused();
  await panel.getByRole("button", { name: "Close", exact: true }).press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(entryControl(room)).toBeFocused();
}

function runtimeChunkRequests(page) {
  const urls = [];
  page.on("request", (request) => {
    if (
      request.resourceType() === "script" &&
      /(?:RoomRuntime|RoomStage|react-three|three(?:[.-]|$))/i.test(
        new URL(request.url()).pathname,
      )
    ) {
      urls.push(request.url());
    }
  });
  return urls;
}

async function instrumentDrawCalls(page) {
  await page.addInitScript(() => {
    const metrics = {
      currentFrame: 0,
      currentTriangles: 0,
      maximumFrame: 0,
      maximumTriangles: 0,
      total: 0,
    };
    Object.defineProperty(window, "__roomDrawMetrics", {
      configurable: false,
      value: metrics,
    });

    for (const contextName of ["WebGL2RenderingContext", "WebGLRenderingContext"]) {
      const Context = window[contextName];
      if (!Context) continue;
      for (const method of [
        "drawArrays",
        "drawElements",
        "drawArraysInstanced",
        "drawElementsInstanced",
      ]) {
        const original = Context.prototype[method];
        if (typeof original !== "function") continue;
        Context.prototype[method] = function (...args) {
          metrics.currentFrame += 1;
          metrics.total += 1;
          const mode = args[0];
          const count = method.startsWith("drawArrays") ? args[2] : args[1];
          const instances = method.endsWith("Instanced")
            ? args[method.startsWith("drawArrays") ? 3 : 4]
            : 1;
          const primitiveTriangles =
            mode === 0x0004
              ? Math.floor(count / 3)
              : mode === 0x0005 || mode === 0x0006
                ? Math.max(0, count - 2)
                : 0;
          metrics.currentTriangles += primitiveTriangles * instances;
          return original.apply(this, args);
        };
      }
    }

    const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      nativeRequestAnimationFrame((time) => {
        metrics.currentFrame = 0;
        metrics.currentTriangles = 0;
        try {
          callback(time);
        } finally {
          metrics.maximumFrame = Math.max(
            metrics.maximumFrame,
            metrics.currentFrame,
          );
          metrics.maximumTriangles = Math.max(
            metrics.maximumTriangles,
            metrics.currentTriangles,
          );
        }
      });
  });
}

async function instrumentRoomBufferSize(page) {
  await page.addInitScript(() => {
    window.__roomBufferMeasurements = 0;
    window.__roomBufferChanges = [];
    window.__roomProbePaints = [];
    window.__roomGraphicsContexts = 0;
    const contexts = new WeakSet();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      const context = getContext.call(this, type, ...options);
      if (type === "webgl2" && context && this.closest("[data-room-pocket-stage]") && !contexts.has(context)) {
        contexts.add(context);
        window.__roomGraphicsContexts += 1;
      }
      return context;
    };
    const usableOverview = () => {
      const overview = document.querySelector("[data-room-overview]");
      return document.visibilityState === "visible" && overview &&
        !overview.hasAttribute("inert") &&
        overview.querySelector("[data-room-static-stage]")?.getClientRects().length > 0 &&
        Boolean(overview.querySelector("[data-room-object-link]"));
    };
    let lastUsableFrame = -1;
    let usableFrames = 0;
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => frame((time) => {
      if (!window.__roomProbePaints.length && time !== lastUsableFrame && usableOverview()) {
        lastUsableFrame = time;
        usableFrames += 1;
      }
      callback(time);
    });
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        if (String(url).includes("room-capability.worker")) {
          window.__roomProbePaints.push({
            firstPaint: performance.getEntriesByName("first-contentful-paint").length > 0,
            usableFrames,
            overviewUsable: usableOverview(),
          });
        }
      }
    };
    const bounds = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.firstElementChild instanceof HTMLCanvasElement) {
        window.__roomBufferMeasurements += 1;
      }
      return bounds.call(this);
    };
    for (const dimension of ["width", "height"]) {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, dimension);
      Object.defineProperty(HTMLCanvasElement.prototype, dimension, {
        ...descriptor,
        set(value) {
          const previous = descriptor.get.call(this);
          descriptor.set.call(this, value);
          if (previous !== descriptor.get.call(this)) {
            window.__roomBufferChanges.push({ dimension, value });
          }
        },
      });
    }
  });
}

async function expectTransformIndependentBuffer(page) {
  const before = await page.evaluate(() => ({
    measurements: window.__roomBufferMeasurements,
    changes: window.__roomBufferChanges.length,
  }));
  await page.evaluate(() => {
    document.querySelector("[data-room-stage-shell]").style.transform = "scale(0.8)";
    window.dispatchEvent(new Event("resize"));
  });
  // Wait for the actual measurement, not an arbitrary animation delay.
  await expect.poll(() => page.evaluate(() => window.__roomBufferMeasurements)).toBeGreaterThan(before.measurements);
  await nextAnimationFrame(page);
  await nextAnimationFrame(page);
  expect(await page.evaluate(() => window.__roomBufferChanges.length), "CSS transforms must not reallocate the drawing buffer").toBe(before.changes);
  await page.evaluate(() => {
    document.querySelector("[data-room-stage-shell]").style.removeProperty("transform");
    window.dispatchEvent(new Event("resize"));
  });
}

async function instrumentDragLatency(page) {
  await page.addInitScript(() => {
    const metrics = {
      pendingPointerMoves: [],
      samples: [],
    };
    Object.defineProperty(window, "__roomDragLatency", {
      configurable: false,
      value: metrics,
    });
    window.addEventListener(
      "pointermove",
      (event) => {
        if ((event.buttons & 1) === 0) return;
        metrics.pendingPointerMoves.push(performance.now());
      },
      true,
    );

    const contexts = [
      window.WebGLRenderingContext,
      window.WebGL2RenderingContext,
    ].filter(Boolean);
    const methods = [
      "drawArrays",
      "drawElements",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ];
    for (const Context of contexts) {
      for (const method of methods) {
        const original = Context.prototype[method];
        if (typeof original !== "function") continue;
        Context.prototype[method] = function (...args) {
          if (metrics.pendingPointerMoves.length > 0) {
            const renderedAt = performance.now();
            for (const startedAt of metrics.pendingPointerMoves.splice(0)) {
              metrics.samples.push(Math.max(0, renderedAt - startedAt));
            }
          }
          return original.apply(this, args);
        };
      }
    }
  });
}

const ROOM_OBJECT_ANCHORS = {
  watch: { wide: [0.40, 0.49], compact: [0.40, 0.49] },
  read: { wide: [0.47, 0.40], compact: [0.47, 0.40] },
  listen: { wide: [0.42, 0.59], compact: [0.42, 0.59] },
  collect: { wide: [0.33, 0.60], compact: [0.33, 0.60] },
  play: { wide: [0.62, 0.53], compact: [0.62, 0.53] },
  move: { wide: [0.58, 0.74], compact: [0.58, 0.74] },
  rig: { wide: [0.42, 0.74], compact: [0.42, 0.74] },
  travel: { wide: [0.49, 0.63], compact: [0.49, 0.63] },
};
const ROOM_ANCHOR_OFFSETS = [
  [0, 0],
  [-0.025, 0],
  [0.025, 0],
  [0, -0.035],
  [0, 0.035],
];
const ROOM_POINTER_SEARCH_DEADLINE_MS = 12_000;

async function nextAnimationFrame(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
}

function roomPoint(bounds, normalizedX, normalizedY) {
  return {
    x: bounds.x + bounds.width * Math.min(0.98, Math.max(0.02, normalizedX)),
    y: bounds.y + bounds.height * Math.min(0.98, Math.max(0.02, normalizedY)),
  };
}

async function stableRoomHit(page, stage, point, expectedId = null) {
  await page.mouse.move(point.x, point.y);
  // One frame is enough for each coarse probe. A possible match receives a
  // second rendered frame before it is accepted, preserving real R3F raycast
  // coverage without paying two frames for every empty grid coordinate.
  await nextAnimationFrame(page);
  const first = await stage.getAttribute("data-room-hovered-object");
  if (!first || (expectedId && first !== expectedId)) return null;
  await nextAnimationFrame(page);
  const second = await stage.getAttribute("data-room-hovered-object");
  return second === first ? { id: first, ...point } : null;
}

function likelyRoomPoints(bounds, id) {
  const anchorSet = ROOM_OBJECT_ANCHORS[id];
  // The room camera switches to its tighter composition well before the
  // semantic page becomes mobile-sized. Treat the 1200px regression viewport
  // as compact so probes follow the projected props after the resize.
  const anchor = anchorSet?.[bounds.width < 1300 ? "compact" : "wide"];
  if (!anchor) return [];
  return ROOM_ANCHOR_OFFSETS.map(([x, y]) =>
    roomPoint(bounds, anchor[0] + x, anchor[1] + y),
  );
}

async function primeRoomPointerSearch(page, bounds) {
  const viewport = page.viewportSize();
  const candidates = [
    { x: 1, y: 1 },
    { x: Math.max(1, (viewport?.width ?? 2) - 2), y: 1 },
    { x: 1, y: Math.max(1, (viewport?.height ?? 2) - 2) },
  ];
  const outside = candidates.find(
    ({ x, y }) =>
      x < bounds.x ||
      x > bounds.x + bounds.width ||
      y < bounds.y ||
      y > bounds.y + bounds.height,
  );
  await page.mouse.move(outside?.x ?? 1, outside?.y ?? 1);
  await nextAnimationFrame(page);
}

function coarseRoomPoints(bounds) {
  const points = [];
  // This bounded fallback covers the authored object band without scanning
  // the empty ceiling and floor margins of the fisheye stage.
  for (let row = 0; row < 7; row += 1) {
    for (let column = 0; column < 12; column += 1) {
      points.push(
        roomPoint(bounds, 0.08 + column * 0.076, 0.24 + row * 0.085),
      );
    }
  }
  return points;
}

async function findInteractiveRoomPoint(page) {
  const stage = page.locator("[data-room-poster-stage]");
  const bounds = await stage.boundingBox();
  if (!bounds) throw new Error("The interactive room has no visible stage.");

  await primeRoomPointerSearch(page, bounds);
  const deadline = Date.now() + ROOM_POINTER_SEARCH_DEADLINE_MS;
  for (const { id } of objects) {
    for (const point of likelyRoomPoints(bounds, id)) {
      if (Date.now() >= deadline) break;
      const hit = await stableRoomHit(page, stage, point, id);
      if (hit) return hit;
    }
  }
  for (const point of coarseRoomPoints(bounds)) {
    if (Date.now() >= deadline) break;
    const hit = await stableRoomHit(page, stage, point);
    if (hit) return hit;
  }

  throw new Error("No procedural room object responded to a real pointer ray.");
}

async function findAllInteractiveRoomPoints(page) {
  const stage = page.locator("[data-room-poster-stage]");
  const bounds = await stage.boundingBox();
  if (!bounds) throw new Error("The interactive room has no visible stage.");

  const points = new Map();
  const projected = await projectedRoomPoints(page);
  await primeRoomPointerSearch(page, bounds);

  // Every object gets a real two-frame probe, even when software rendering
  // takes several seconds per hit. Only the extra search is time-bounded.
  for (const { id } of objects) {
    const { x, y } = projected.get(id);
    const hit = await stableRoomHit(page, stage, { x, y });
    // A nearer prop can cover the target. Keep the ID reported by the raycast.
    if (hit && !points.has(hit.id)) points.set(hit.id, hit);
  }

  const deadline = Date.now() + ROOM_POINTER_SEARCH_DEADLINE_MS;
  for (const { id } of objects) {
    if (points.has(id)) continue;
    const hint = projected.get(id);
    for (const point of [
      ...ROOM_ANCHOR_OFFSETS.slice(1).map(([x, y]) => ({ x: hint.x + x * bounds.width, y: hint.y + y * bounds.height })),
      ...likelyRoomPoints(bounds, id),
    ]) {
      if (Date.now() >= deadline) break;
      // Anchors are search hints, not expected raycast results. Keep every
      // stable real hit: a different projection can put the treadmill near
      // the globe hint. Discarding it wastes the bounded search deadline.
      const hit = await stableRoomHit(page, stage, point);
      if (hit) {
        if (!points.has(hit.id)) points.set(hit.id, hit);
        if (hit.id === id) break;
      }
    }
  }

  if (points.size < objects.length) {
    for (const point of coarseRoomPoints(bounds)) {
      if (points.size === objects.length || Date.now() >= deadline) break;
      const hit = await stableRoomHit(page, stage, point);
      if (hit && !points.has(hit.id)) points.set(hit.id, hit);
    }
  }

  return points;
}

async function resolveProjectedPocketRoomPoint(page, stage, expectedId, point) {
  const bounds = await stage.boundingBox();
  if (!bounds) throw new Error("The Pocket Room has no visible stage.");
  const offsets = [
    [0, 0],
    [-18, 0],
    [18, 0],
    [-36, 0],
    [36, 0],
    [0, -24],
    [0, 24],
    [-36, -24],
    [-36, 24],
    [-60, 0],
    [-60, -32],
    [-60, 32],
  ];

  for (const [offsetX, offsetY] of offsets) {
    const candidate = {
      id: expectedId,
      x: Math.min(
        bounds.x + bounds.width - 8,
        Math.max(bounds.x + 8, point.x + offsetX),
      ),
      y: Math.min(
        bounds.y + bounds.height - 8,
        Math.max(bounds.y + 8, point.y + offsetY),
      ),
    };
    await page.mouse.move(candidate.x, candidate.y);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    if ((await stage.getAttribute("data-room-hovered-object")) === expectedId) {
      return candidate;
    }
  }

  throw new Error(`${expectedId} did not resolve near its projected hit target.`);
}

// Keep pointer-policy tests independent of SwiftShader stalls. The dedicated
// slow-frame test below uses the real clock and checks the directory fallback.
async function usePocketGestureClock(context) {
  await context.addInitScript(() => {
    const nativeNow = performance.now.bind(performance);
    let lastReal = nativeNow();
    let virtualNow = lastReal;
    Object.defineProperty(performance, "now", {
      configurable: true,
      value: () => {
        const currentReal = nativeNow();
        virtualNow += Math.min(16, Math.max(0, currentReal - lastReal));
        lastReal = currentReal;
        return virtualNow;
      },
    });
  });
}

async function dispatchTouch(client, type, points = []) {
  await client.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: points.map(({ id = 1, x, y }) => ({
      force: 1,
      id: typeof id === "number" ? id : 1,
      radiusX: 2,
      radiusY: 2,
      x: Math.round(x),
      y: Math.round(y),
    })),
  });
}

async function touchTap(client, point) {
  await dispatchTouch(client, "touchStart", [point]);
  await dispatchTouch(client, "touchEnd");
}

async function touchSwipe(client, point, deltaX) {
  await dispatchTouch(client, "touchStart", [point]);
  await dispatchTouch(client, "touchMove", [
    { ...point, x: point.x + deltaX / 2 },
  ]);
  await dispatchTouch(client, "touchMove", [
    { ...point, x: point.x + deltaX },
  ]);
  await dispatchTouch(client, "touchEnd");
}

async function touchSwipeAcrossRenderedFrames(client, page, point, deltaX) {
  await dispatchTouch(client, "touchStart", [point]);
  for (let step = 1; step <= 6; step += 1) {
    await dispatchTouch(client, "touchMove", [
      { ...point, x: point.x + (deltaX * step) / 6 },
    ]);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    );
  }
  await dispatchTouch(client, "touchEnd");
}

async function selectPocketView(room, view) {
  await room.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(room).toHaveAttribute("data-room-turn", "0");
  if (view !== 2) {
    const panel = await openView(room);
    await panel.getByRole("button", { name: view === 1 ? "Turn left" : "Turn right" }).click();
    await panel.getByRole("button", { name: "Close", exact: true }).click();
  }
  await expect(room).toHaveAttribute("data-room-turn", String((view - 2) * 12));
  await new Promise((resolve) => setTimeout(resolve, 360));
}

for (const [width, projection] of [[944, "pocket-perspective"], [1440, "fisheye"], [1440, "wide-perspective"]]) {
  test(`camera zoom keeps real hit targets aligned in ${projection}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    if (projection === "wide-perspective") {
      await page.addInitScript(() => sessionStorage.setItem("anish-room-fisheye-downgrade-v2", "1"));
    }
    await page.goto("/play?fixture=ready");
    const room = await expectRoomReady(page);
    const stage = room.locator("[data-room-poster-stage]");
    const camera = room.getByRole("group", { name: "3D room camera" });
    const plus = room.getByRole("button", { name: "Zoom in", exact: true });
    const minus = room.getByRole("button", { name: "Zoom out", exact: true });
    await expect(stage).toHaveAttribute("data-projection", projection);
    await expect(minus).toBeDisabled();
    for (const zoom of ["1.20", "1.40", "1.60"]) {
      await plus.click();
      await expect(room).toHaveAttribute("data-room-zoom", zoom);
    }
    await expect(plus).toBeDisabled();
    await camera.press("-");
    await expect(room).toHaveAttribute("data-room-zoom", "1.40");
    await camera.press("ArrowRight");
    const turn = width === 944 ? "12" : "4";
    await expect(room).toHaveAttribute("data-room-turn", turn);
    await camera.press("ArrowUp");
    await expect(room).toHaveAttribute("data-room-tilt", "-4");
    const bounds = await stage.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.wheel(0, 100);
    await expect(room).toHaveAttribute("data-room-zoom", "1.40");

    const { x, y } = await resolveProjectedPocketRoomPoint(
      page, stage, "watch", (await projectedRoomPoints(page)).get("watch"),
    );
    await page.mouse.click(x, y);
    await expect(page).toHaveURL(/\/play\/watch\?fixture=ready$/);
    await page.goBack({ waitUntil: "commit" });
    await expectRoomReady(page);
    await expectObjectReturn(room, "watch");
    await expect(room).toHaveAttribute("data-room-zoom", "1.40");
    await expect(room).toHaveAttribute("data-room-turn", turn);
    await expect(room).toHaveAttribute("data-room-tilt", "-4");
    await room.getByRole("button", { name: "Fit", exact: true }).click();
    await expect(room).toHaveAttribute("data-room-zoom", "1.00");
    await expect(room).toHaveAttribute("data-room-turn", "0");
    await expect(room).toHaveAttribute("data-room-tilt", "0");
    await expect(stage).toHaveAttribute("data-projection", projection);
  });
}

test("a Pocket pinch zooms the scene and cannot activate either prop", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "Multi-touch uses a Chromium CDP touch session.");
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    await usePocketGestureClock(context);
    const page = await context.newPage();
    await page.goto("/play?fixture=ready");
    const room = await expectRoomReady(page);
    const stage = room.locator("[data-room-poster-stage]");
    const point = await resolveProjectedPocketRoomPoint(
      page, stage, "watch", (await projectedRoomPoints(page)).get("watch"),
    );
    const client = await context.newCDPSession(page);
    await dispatchTouch(client, "touchStart", [{ ...point, id: 1 }]);
    await dispatchTouch(client, "touchStart", [point, { id: 2, x: point.x + 40, y: point.y }]);
    await dispatchTouch(client, "touchMove", [point, { id: 2, x: point.x + 64, y: point.y }]);
    await expect(room).toHaveAttribute("data-room-zoom", "1.60");
    await dispatchTouch(client, "touchEnd");
    await expectPlayOverview(page);
    await room.getByRole("button", { name: "Fit", exact: true }).click();
    await expect(room).toHaveAttribute("data-room-zoom", "1.00");
    await touchSwipe(client, point, 40);
    await expect(room).toHaveAttribute("data-room-turn", "8");
    await expectPlayOverview(page);
    await room.getByRole("button", { name: "Fit", exact: true }).click();
    await room.getByRole("button", { name: "Zoom in" }).click();
    const zoomedPoint = await resolveProjectedPocketRoomPoint(
      page, stage, "watch", (await projectedRoomPoints(page)).get("watch"),
    );
    await dispatchTouch(client, "touchStart", [zoomedPoint]);
    await page.setViewportSize({ width: 394, height: 844 });
    await dispatchTouch(client, "touchEnd");
    await expectPlayOverview(page);
    const afterResize = await resolveProjectedPocketRoomPoint(
      page, stage, "watch", (await projectedRoomPoints(page)).get("watch"),
    );
    await touchTap(client, afterResize);
    await expect(page).toHaveURL(/\/play\/watch\?fixture=ready$/);
  } finally {
    await context.close();
  }
});

async function activeElementReport(page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    const runtime = document.querySelector("[data-room-runtime]");
    const watch = document.querySelector('[data-room-object-control="watch"]');
    if (!(element instanceof HTMLElement)) return null;
    return {
      tag: element.tagName.toLowerCase(),
      text: element.textContent?.trim().slice(0, 80) ?? "",
      roomControl: element.dataset.roomObjectControl ?? null,
      roomLink: element.dataset.roomObjectLink ?? null,
      className: element.className,
      runtimeInert: runtime?.hasAttribute("inert") ?? null,
      runtimeAriaHidden: runtime?.getAttribute("aria-hidden") ?? null,
      runtimePresenting: runtime?.getAttribute("data-presenting") ?? null,
      watchInsideInert: Boolean(watch?.closest("[inert]")),
    };
  });
}

const roomRuntimeChunk = "**/_next/static/chunks/RoomRuntime-*.js";
const roomProbeChunk = "**/room-capability.worker-*.js";
const roomStageChunk = "**/_next/static/chunks/RoomStage-*.js";
const isRuntimeResponse = response => /\/_next\/static\/chunks\/RoomRuntime-[^/]+\.js$/u.test(new URL(response.url()).pathname);

test.describe("Play startup and illustrated chooser", () => {
  test("the illustrated chooser has matching cards and native object links", async ({ page, browser }) => {
    const overview = page.locator("[data-room-overview]");
    const cards = overview.locator("a[data-room-object-link]");
    const runtimeScripts = runtimeChunkRequests(page);
    await page.goto("/play?view=directory&fixture=ready");
    await expect(cards).toHaveCount(8);
    await expect(cards.locator('svg[aria-hidden="true"][focusable="false"]')).toHaveCount(8);
    const paths = await cards.evaluateAll(links => links.map(link => link.getAttribute("href")));
    expect(paths).toEqual(objects.map(({ id }) => `/play/${id}?fixture=ready`));
    async function checkDirectoryLayout(view, width, height = 900) {
      await view.setViewportSize({ width, height });
      await expect.poll(() => view.evaluate(() => window.innerWidth)).toBe(width);
      // The no-script context never invokes animation frame callbacks.
      if (view === page) await nextAnimationFrame(view);
      const links = view.locator("[data-room-overview] a[data-room-object-link]");
      const boxes = await links.evaluateAll(nodes => nodes.map(link => {
        const { left, width, height } = link.getBoundingClientRect();
        return { left, width, height, fits: link.scrollWidth <= link.clientWidth + 1 };
      }));
      expect(boxes).toHaveLength(8);
      expect(await view.evaluate(() => document.documentElement.scrollWidth), `${width}px document`).toBeLessThanOrEqual(width + 1);
      expect(new Set(boxes.map(box => Math.round(box.left))).size).toBe(width > 360 && width <= 900 ? 2 : 1);
      expect(boxes.every(box => box.fits && box.height >= 44 && Math.abs(box.width - boxes[0].width) < 1)).toBe(true);
      const heights = boxes.map(box => box.height);
      expect(Math.max(...heights) - Math.min(...heights), `${width}px card heights`).toBeLessThan(1);
    }
    for (const width of [320, 360, 361, 375, 390, 768, 900, 901, 1024, 1440, 1920]) {
      await checkDirectoryLayout(page, width);
    }
    const rigLink = cards.last();
    await rigLink.focus();
    await expect(rigLink).toBeFocused();
    await page.emulateMedia({ forcedColors: "active" });
    await expect.poll(() => page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const axe = await new AxeBuilder({ page }).include("[data-room-overview]").analyze();
    expect(axe.violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)])).toEqual([]);
    expect(runtimeScripts).toEqual([]);

    const native = await browser.newContext({ javaScriptEnabled: false, hasTouch: true, viewport: { width: 390, height: 844 } });
    try {
      await native.route("**/*.woff2", route => route.abort());
      const phone = await native.newPage();
      await phone.goto("/play?fixture=ready");
      // 375px also models the usable width of a 390px window with a classic scrollbar.
      for (const width of [361, 375, 390]) await checkDirectoryLayout(phone, width, 844);
      await expect(phone.locator("[data-room-entry-status]")).toHaveText("Every object opens without 3D.");
      await expect(phone.locator("[data-room-overview] svg[aria-hidden=true]")).toHaveCount(8);
      await expect(phone.locator("[data-room-project-links] a")).toHaveCount(15);
      await expect(phone.locator("[data-room-project-links] a").last()).toHaveAttribute("href", "/play/projects/home-pi");
      await phone.locator('[data-room-overview] [data-room-object-link="rig"]').tap();
      await expect(phone).toHaveURL(/\/play\/rig\?fixture=ready$/u);
      await expect(phone.getByRole("heading", { name: "Guitar rig", level: 1 })).toBeVisible();
      await expect(phone.locator("canvas")).toHaveCount(0);
    } finally { await native.close(); }
  });

  test("foreground entry opens even if Paint Timing never reports", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      window.__showRoomTab = false;
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__showRoomTab ? "visible" : "hidden" });
      const getEntries = performance.getEntriesByName.bind(performance);
      performance.getEntriesByName = (name, type) => name === "first-contentful-paint" ? [] : getEntries(name, type);
      if (typeof PerformanceObserver !== "undefined") {
        const observe = PerformanceObserver.prototype.observe;
        PerformanceObserver.prototype.observe = function (options) {
          if (options.type !== "paint") return observe.call(this, options);
        };
      }
    });
    const runtimeScripts = runtimeChunkRequests(page);
    const providerRequests = [];
    let probes = 0;
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (/\/api\/(?:connectors|connector-artwork|travel|simulation)/u.test(path)) providerRequests.push(path);
      if (path.includes("room-capability.worker-")) probes += 1;
    });
    await page.goto("/play", { waitUntil: "networkidle" });
    await expect(page.locator("[data-room-entry-status]")).toHaveText("Every object opens without 3D.");
    await expect(page.locator("[data-room-measurement-fallback]")).toHaveCount(0);
    expect(runtimeScripts).toEqual([]);
    expect(probes).toBe(0);
    await page.evaluate(() => { window.__showRoomTab = true; document.dispatchEvent(new Event("visibilitychange")); });
    await expectRoomReady(page, { context: "bringing the Play tab to the foreground without a paint event" });
    expect(probes).toBe(1);
    expect(providerRequests).toEqual([]);
  });

  for (const [label, pattern, reason, failRequest] of [
    ["graphics worker", roomProbeChunk, "room-probe-failed", route => route.abort("failed")],
    ["renderer download", roomRuntimeChunk, "room-runtime-chunk-failed", route => route.abort("failed")],
    ["scene module download", roomStageChunk, "room-runtime-failed", route => route.fulfill({
      status: 503, headers: { "cache-control": "no-store" }, body: "Temporary test failure",
    })],
  ]) {
    test(`a failed ${label} can be retried from a fresh document`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      let requests = 0;
      await page.route(pattern, route => { requests += 1; return failRequest(route); });
      await page.goto("/play?fixture=ready");
      const overview = page.locator("[data-room-overview]");
      await expect(overview.locator(`[data-room-startup-failure="${reason}"]`)).toHaveText("3D room didn’t open. Choose an object or retry.");
      await expect(overview).not.toHaveAttribute("inert", "");
      await expect(overview.locator("[data-room-object-link]")).toHaveCount(8);
      expect(requests).toBe(1);
      const timeOrigin = await page.evaluate(() => performance.timeOrigin);
      const retry = overview.getByRole("link", { name: "Retry 3D room", exact: true });
      await expect(retry).toHaveAttribute("href", "/play?fixture=ready");
      await page.unroute(pattern);
      let repaired;
      if (reason !== "room-probe-failed") {
        const chunkPrefix = pattern.split("/").at(-1).replace("*.js", "");
        repaired = page.waitForResponse(response =>
          response.ok() && response.request().resourceType() === "fetch" &&
          new URL(response.url()).pathname.split("/").at(-1).startsWith(chunkPrefix),
        );
      }
      await retry.click();
      if (repaired) await repaired;
      await expectRoomReady(page, { context: `retrying the ${label}` });
      expect(await page.evaluate(() => performance.timeOrigin)).toBeGreaterThan(timeOrigin);
      await expect(page).toHaveURL(/\/play\?fixture=ready$/u);
    });
  }

  test("selecting an object cancels a pending retry instead of opening Play late", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let release, refillFinished;
    const gate = new Promise(resolve => { release = resolve; });
    const finished = new Promise(resolve => { refillFinished = resolve; });
    await page.route(roomRuntimeChunk, async route => {
      if (route.request().resourceType() !== "fetch") return route.abort("failed");
      await gate;
      try { await route.continue(); }
      catch { /* An interrupted navigation can cancel the refill. */ }
      finally { refillFinished(); }
    });
    try {
      await page.goto("/play?fixture=ready");
      const overview = page.locator("[data-room-overview]");
      const retry = overview.getByRole("link", { name: "Retry 3D room" });
      await expect(retry).toBeVisible();
      const refilling = page.waitForRequest(request =>
        request.resourceType() === "fetch" && request.url().includes("/RoomRuntime-"),
      );
      await retry.click();
      await refilling;
      await overview.locator('[data-room-object-link="rig"]').click();
      release();
      await finished;
      await page.waitForLoadState("networkidle");
      await expect(page).toHaveURL(/\/play\/rig\?fixture=ready$/u);
      await expect(page.getByRole("heading", { name: "Guitar rig", level: 1 })).toBeVisible();
    } finally { release(); }
  });

  test("a stalled download times out without hiding the chooser or reopening late", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(roomRuntimeChunk, async route => { await gate; await route.continue(); });
    try {
      await page.goto("/play", { waitUntil: "domcontentloaded" });
      const overview = page.locator("[data-room-overview]");
      await expect(overview.locator("[data-room-entry-status]")).toHaveText("Opening the room");
      const read = overview.locator('[data-room-object-link="read"]');
      await read.focus();
      await expect(overview.locator('[data-room-startup-failure="room-startup-timeout"]')).toBeVisible({ timeout: ROOM_STARTUP_BUDGET_MS + 2_000 });
      await expect(read).toBeFocused();
      const loaded = page.waitForResponse(isRuntimeResponse);
      release();
      await loaded;
      await expect(page.locator("[data-room-runtime]")).toHaveCount(0);
      await expect(overview).not.toHaveAttribute("inert", "");
    } finally { release(); }
  });

  test("a directory choice wins while startup and the object's navigation are pending", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let releaseRuntime, releaseRoute, runtimeRequested, routeRequested;
    const runtimeGate = new Promise(resolve => { releaseRuntime = resolve; });
    const routeGate = new Promise(resolve => { releaseRoute = resolve; });
    const booting = new Promise(resolve => { runtimeRequested = resolve; });
    const navigating = new Promise(resolve => { routeRequested = resolve; });
    await page.route(roomRuntimeChunk, async route => { runtimeRequested(); await runtimeGate; await route.continue(); });
    await page.route(url => url.pathname === "/play/rig", async route => { routeRequested(); await routeGate; await route.continue(); });
    try {
      await page.goto("/play", { waitUntil: "domcontentloaded" });
      await booting;
      const overview = page.locator("[data-room-overview]");
      const click = overview.locator('[data-room-object-link="rig"]').click();
      await navigating;
      await expect(overview.locator("[data-room-entry-status]")).not.toHaveText("Opening the room");
      const loaded = page.waitForResponse(isRuntimeResponse);
      releaseRuntime();
      await loaded;
      await expect(page.locator("[data-room-runtime]")).toHaveCount(0);
      await expect(overview).not.toHaveAttribute("inert", "");
      releaseRoute();
      await click;
      await expect(page.getByRole("heading", { name: "Guitar rig", level: 1 })).toBeVisible();
      await expect(page.locator("[data-room-runtime]")).toHaveCount(0);
    } finally { releaseRuntime(); releaseRoute(); }
  });
});

test.describe("My Room 2001 browser quality", () => {
  for (const width of [390, 1440]) {
    test(`production CSP loads the real Room decoder at ${width}px on direct and client navigation`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      // Local fixtures need NODE_ENV=development for isolated auth/state, but
      // must not hide production CSP failures behind development unsafe-eval.
      await page.route("**/*", async (route) => {
        if (route.request().resourceType() !== "document") return route.continue();
        const response = await route.fetch();
        const headers = response.headers();
        const nonce = headers["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
        expect(nonce).toBeTruthy();
        // The parser executes this probe in the page's CSP context; browser
        // automation evaluate (including synchronously inserted scripts) has
        // privileged evaluation semantics and cannot prove eval is denied.
        const probe = `<script nonce="${nonce}">try { new Function("return 1")(); document.documentElement.dataset.evalProbe = "allowed"; } catch { document.documentElement.dataset.evalProbe = "blocked"; }</script>`;
        const body = (await response.text()).replace("</body>", `${probe}</body>`);
        await route.fulfill({ response, body, headers: { ...headers, "content-security-policy": securityPolicy(nonce, false, "production") } });
      });
      const errors = [];
      const providerRequests = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("request", (request) => {
        if (/^\/api\/(connectors|travel|simulation)/.test(new URL(request.url()).pathname)) providerRequests.push(request.url());
      });
      await page.goto("/play");
      await expectRoomReady(page, { context: "direct entry under production CSP" });
      await page.goto("/");
      await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Play", exact: true }).click();
      await expectRoomReady(page, { context: "Home-to-Play navigation under production CSP" });
      expect(errors).toEqual([]);
      expect(providerRequests).toEqual([]);
      await expect(page.locator("html")).toHaveAttribute("data-eval-probe", "blocked");
    });
  }

  test("the explicit directory and project pages stay provider-free without the renderer", async ({
    page,
  }) => {
    const connectors = [];
    const media = [];
    const runtimeScripts = runtimeChunkRequests(page);
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/api\/(connectors|travel|simulation)\b/.test(path)) connectors.push(request.url());
      if (path.startsWith("/assets/play/projects/")) media.push(path);
    });

    const response = await page.goto("/play?view=directory", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "My Room, 2001" }),
    ).toBeVisible();
    await expect(page.locator("[data-room-overview] a[data-room-object-link]")).toHaveCount(8);
    await expect(page.locator("[data-room-project-links] a")).toHaveCount(15);
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(media).toEqual([]);
    await page.goto("/play/projects/drop-d", { waitUntil: "networkidle" });
    await expect(page.locator('#rooftop[data-study="drop-d"] h1')).toBeInViewport();
    await expect(page.locator('audio[preload="none"]')).toHaveCount(5);
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(media).toEqual([]);
    expect(connectors).toEqual([]);
    expect(runtimeScripts).toEqual([]);
  });

  test("non-Play routes never request the room renderer", async ({ page }) => {
    const runtimeScripts = runtimeChunkRequests(page);
    for (const route of ["/", "/work", "/sources", "/privacy"]) {
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), route).toBe(200);
    }
    expect(runtimeScripts).toEqual([]);
  });

  test("the poster and links remain usable while direct-entry modules load", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let releaseRuntime;
    let runtimeRequested;
    const released = new Promise(resolve => { releaseRuntime = resolve; });
    const requested = new Promise(resolve => { runtimeRequested = resolve; });
    await page.route(/\/RoomRuntime-[^/]+\.js(?:\?.*)?$/, async route => {
      runtimeRequested();
      await released; await route.continue();
    });
    try {
      await page.goto("/play", { waitUntil: "domcontentloaded" });
      await requested;
      await expect(page.locator("[data-room-overview] img")).toBeVisible();
      await expect(page.locator('[data-room-object-link="watch"]')).toBeVisible();
      await expect(page.locator("header").getByRole("link", { name: "Work", exact: true })).toBeVisible();
    } finally { releaseRuntime(); }
    await expectRoomReady(page);
  });

  test("the original poster stays usable until the mobile scene is ready", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const probe = { started: 0, released: 0, readyOnRelease: false };
      window.__roomProbeHandoff = probe;
      const NativeWorker = window.Worker;
      window.Worker = class extends NativeWorker {
        constructor(url, options) {
          super(url, options);
          this.roomProbe = String(url).includes("room-capability.worker-");
          if (this.roomProbe) probe.started += 1;
        }
        terminate() {
          if (this.roomProbe) {
            probe.released += 1;
            probe.readyOnRelease = Boolean(document.querySelector('[data-room-ready="true"] canvas'));
          }
          super.terminate();
        }
      };
    });
    let releaseModel;
    let modelRequested;
    const released = new Promise(resolve => { releaseModel = resolve; });
    const requested = new Promise(resolve => { modelRequested = resolve; });
    await page.route(/\/assets\/play\/diorama\.[a-f0-9]+\.glb$/, async route => {
      modelRequested();
      await released;
      await route.continue();
    });
    try {
      await page.goto("/play", { waitUntil: "domcontentloaded" });
      await requested;
      const overview = page.locator("[data-room-overview]");
      await expect(overview.locator("img")).toBeVisible();
      const posterBounds = await overview.locator("img").boundingBox();
      expect(posterBounds.width).toBeGreaterThanOrEqual(375);
      expect(posterBounds.height / posterBounds.width).toBeGreaterThanOrEqual(.89);
      expect(posterBounds.height / posterBounds.width).toBeLessThan(1.34);
      const previewNotice = page.locator(".preview-environment-notice");
      if (await previewNotice.isVisible()) {
        const notice = await previewNotice.boundingBox();
        const heading = await overview.locator("h1").boundingBox();
        expect(heading.y).toBeGreaterThanOrEqual(notice.y + notice.height);
      }
      await expect(overview).not.toHaveAttribute("inert", "");
      const watch = overview.locator('[data-room-object-link="watch"]');
      await watch.focus();
      await expect(watch).toBeFocused();
      await expect(page.locator("[data-room-runtime]")).not.toBeVisible();
      await expect(page.locator("[data-room-poster-fallback]")).toHaveCount(0);
      expect(await page.evaluate(() => window.__roomProbeHandoff)).toEqual({ started: 1, released: 0, readyOnRelease: false });
    } finally { releaseModel(); }
    await expectRoomReady(page);
    await expect(page.locator("[data-room-runtime]")).toBeVisible();
    await expect(page.locator("[data-room-overview]")).toHaveAttribute("inert", "");
    await expect.poll(() => page.evaluate(() => window.__roomProbeHandoff)).toEqual({ started: 1, released: 1, readyOnRelease: true });
  });

  test("direct routes render the selected provider foundation without unrelated browser reads", async ({ page }) => {
    const requests = [];
    page.on("request", (request) => {
      const pathname = new URL(request.url()).pathname;
      if (pathname.startsWith("/api/connectors/")) requests.push(pathname);
    });

    for (const object of objects) {
      requests.length = 0;
      await page.goto(`/play/${object.id}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: object.title })).toBeVisible();
      await expect(page.getByText(object.foundation, { exact: false })).toBeVisible();
      expect(requests).toEqual([]);
    }
  });

  test("an explicit preview scenario survives semantic and room navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play?fixture=long-title", { waitUntil: "networkidle" });
    const readLink = page.locator('a[data-room-object-link="read"]');
    await expect(readLink).toHaveAttribute(
      "href",
      "/play/read?fixture=long-title",
    );

    await openRoomIfNeeded(page);
    const room = await expectRoomReady(page, {
      context: "selecting the long-title preview object",
    });
    await objectControl(await openObjects(room), "read").click();
    await expect(page).toHaveURL(/\/play\/read\?fixture=long-title$/);
    await page.getByRole("searchbox", { name: "Find a title" }).fill("記憶");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByText(/記憶と機械/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to room" })).toHaveAttribute(
      "href",
      "/play?fixture=long-title",
    );
  });

  test("Discogs pagination preserves the explicit preview scenario", async ({ page }) => {
    await page.goto(
      "/play/collect?fixture=maximum-density&pageSize=12",
      { waitUntil: "domcontentloaded" },
    );
    await expect(page.getByRole("button", { name: "Browse all" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator('input[name="fixture"]')).toHaveValue(
      "maximum-density",
    );
    const nextHref = await page
      .getByRole("link", { name: "Next" })
      .getAttribute("href");
    expect(nextHref).not.toBeNull();
    expect(
      new URL(nextHref, "http://preview.test").searchParams.get("fixture"),
    ).toBe("maximum-density");
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/fixture=maximum-density/);
    await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
    await expect(page.getByText("Page 2 of 3", { exact: true })).toBeVisible();
  });

  test("selecting a room object does not recurse through the fisheye portal", async ({
    page,
  }) => {
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play?fixture=ready", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const room = await expectRoomReady(page);

    const watch = objectControl(await openObjects(room), "watch");
    await expect(watch).toBeVisible();
    await watch.click();
    await expect(page).toHaveURL(/\/play\/watch\?fixture=ready$/);
    expect(
      pageErrors.filter((message) =>
        message.includes("Maximum update depth exceeded"),
      ),
    ).toEqual([]);
  });

  for (const viewport of [
    { height: 900, label: "desktop", width: 1440 },
    { height: 844, label: "Pocket Room", width: 390 },
  ]) {
    test(`the sound control never covers ${viewport.label} room controls`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        hasTouch: viewport.width === 390,
        viewport: { width: viewport.width, height: viewport.height },
      });
      const page = await context.newPage();
      await page.goto("/play", { waitUntil: "networkidle" });
      await openRoomIfNeeded(page);
      const room = await expectRoomReady(page, {
        context: `checking the ${viewport.label} audio placement`,
        expectedTier: viewport.width === 390 ? "pocket" : undefined,
      });

      const placement = room.locator(
        '[data-experience-audio-control][data-experience-audio-placement="embedded"]',
      );
      await expect(page.getByRole("button", { name: "Sound on" })).toHaveCount(0);
      const view = await openView(room);
      await expect(placement).toHaveCount(1);
      const intersections = await page.evaluate(() => {
        const audio = document
          .querySelector("[data-experience-audio-control]")
          ?.getBoundingClientRect();
        if (!audio) return ["missing audio control"];
        return [
          ...document.querySelectorAll(
            "[data-room-panel] button:not([data-experience-audio-control] button)",
          ),
        ]
          .filter((element) => {
            const target = element.getBoundingClientRect();
            return !(
              audio.right <= target.left ||
              audio.left >= target.right ||
              audio.bottom <= target.top ||
              audio.top >= target.bottom
            );
          })
          .map((element) =>
            element.getAttribute("data-room-object-control") ??
            element.textContent?.trim() ??
            element.tagName,
          );
      });
      expect(intersections).toEqual([]);
      await expect(
        view.getByRole("button", { name: "Sound on" }),
      ).toBeVisible();
      await context.close();
    });
  }

  test("direct entry preserves navigation and Objects list stays closed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    await expect(entryControl(room)).toBeFocused();
    await expect(page.locator("body > header")).not.toHaveAttribute("inert", "");
    await expect(page.locator(".skip-link")).toHaveAttribute("href", "#room-main");
    await expect(room.locator("canvas")).toHaveAttribute("aria-hidden", "true");
    await expect(room.locator("canvas")).toHaveAttribute("tabindex", "-1");
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter(({ impact }) => ["serious", "critical"].includes(impact))).toEqual([]);
    await chooseStaticList(room);
    await expect(page).toHaveURL(/view=directory/);
    await expect(room).toHaveCount(0);
    await expect(page.locator('[data-room-object-link="watch"]')).toBeFocused();
    await page.waitForTimeout(500);
    await expect(room).toHaveCount(0);
    await page.getByRole("link", { name: "Open 3D room", exact: true }).click();
    await expectRoomReady(page);
    await page.keyboard.press("Escape");
    await expect(room).toHaveCount(0);
    await expect(page).toHaveURL(/view=directory/);
    await page.locator("header").getByRole("link", { name: "Play", exact: true }).click();
    await expectRoomReady(page);
  });


  test("After Dark returns focus on Escape when the dialog animation stalls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    await room.getByRole("button", { name: "Side projects", exact: true }).click();
    await tuneTower(room, "featured");
    const orbit = room.locator('[data-open-sign="orbit"]');
    // Pause the animation timeline, leaving real input and timers active.
    const client = await page.context().newCDPSession(page);
    await client.send("Animation.enable");
    await client.send("Animation.setPlaybackRate", { playbackRate: 0 });
    try {
      await orbit.press("Enter");
      const dialog = room.locator("dialog[open]");
      const scrub = dialog.locator("input[data-orbit-scrub]");
      await scrub.press("End");
      await expect(scrub).toHaveAttribute("data-sky-value", "40");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(orbit).toBeFocused();
      await expectPlayOverview(page);
    } finally {
      await client.send("Animation.setPlaybackRate", { playbackRate: 1 });
      await client.detach();
    }
  });

  test("After Dark releases the project controls even when animation frames stop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    await room.getByRole("button", { name: "Side projects", exact: true }).click();
    const tower = room.locator("[data-tune-tower]");
    await tower.focus();
    // Leave timers and keyboard events running while the WebGL frame loop is stalled.
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await page.keyboard.press("Enter");
    await expect(room).toHaveAttribute("data-skyline", "featured");
    await expect(room).not.toHaveAttribute("data-tuning", "true");
    await expect(tower).toBeEnabled();
    const sign = room.locator('[data-open-sign="reabd"]');
    await expect(sign).toBeEnabled();
    await sign.focus();
    await page.keyboard.press("Enter");
    await expect(room.locator('dialog[open] [data-study="three-keys"]')).toHaveCount(1);
  });

  test("After Dark accepts a click on the skyline even when animation frames stop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    await room.getByRole("button", { name: "Side projects", exact: true }).click();
    await expect(room).toHaveAttribute("data-skyline", "tools");
    const tower = await room.locator('[data-roof-slot="3"]').boundingBox();
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await page.mouse.click(tower.x + tower.width / 2, tower.y + tower.height * .35);
    await expect(room).toHaveAttribute("data-skyline", "featured");
    await expect(room).not.toHaveAttribute("data-tuning", "true");
  });

  test("After Dark changes the skyline without compiling its shaders again", async ({ page }) => {
    // Only the skyline's signs are drawn with an alpha test.
    await page.addInitScript(() => {
      const { prototype } = WebGL2RenderingContext;
      const { shaderSource } = prototype;
      window.signShaders = 0;
      prototype.shaderSource = function (shader, source) {
        if (source.includes("#define USE_ALPHATEST")) window.signShaders += 1;
        return shaderSource.call(this, shader, source);
      };
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    const compiled = await page.evaluate(() => window.signShaders);
    expect(compiled).toBeGreaterThan(0);
    await room.getByRole("button", { name: "Side projects", exact: true }).click();
    await tuneTower(room, "featured");
    await tuneTower(room, "sound");
    expect(await page.evaluate(() => window.signShaders)).toBe(compiled);
  });

  for (const [width, height, touch] of [[1440, 900, false], [390, 844, true]]) {
    test(`After Dark keeps every frequency separate from the eight collections at ${width}px`, async ({ browser }) => {
      test.setTimeout(110_000);
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
      try {
        const requests = [];
        page.on("request", request => requests.push(request.url()));
        await page.goto("/play");
        const room = await expectRoomReady(page);
        const details = room.locator("#room-project-details");
        const projects = room.getByRole("button", { name: "Side projects", exact: true });
        const tab = room.getByRole("button", { name: "Room", exact: true });
        const activate = async (slot, offset = .13) => {
          const light = room.locator(`[data-roof-slot="${slot}"]`);
          const bounds = await light.boundingBox();
          const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height * offset;
          if (touch) await page.touchscreen.tap(x, y);
          else await page.mouse.click(x, y);
          return light;
        };
        await projects.click();
        await expect(details.locator("[data-open-sign]")).toHaveCount(3);
        await expect(room.locator("[data-frequency]")).toHaveCount(0);
        await expect(room.locator('a[href="/play/projects"]')).toBeVisible();
        await expect(room).toHaveAttribute("data-skyline", "tools");
        await tuneTower(room, "featured");
        const namedSign = details.locator('[data-open-sign="reabd"]');
        await namedSign.click();
        await expect(details.locator('dialog[open] [data-study="three-keys"]')).toBeVisible();
        await details.locator('dialog[open] button').first().click();
        await expect(namedSign).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(tab).toBeFocused();
        const actions = [
          ["featured", 0, "three-keys", 'a[data-film="irony"]'],
          ["featured", 1, "sunrise", 'label[for="dense"]'],
          ["featured", 2, "orbit", "input[data-orbit-scrub]"],
          ["sound", 0, "drop-d", "audio"],
          ["sound", 1, "chord-positions", 'label[for$="-high"]'],
          ["sound", 2, "at-the-station", 'label[for="particle-1"]'],
          ["games", 0, "lantern-crew", 'label[for="lantern-support"]'],
          ["games", 1, "psp-listings", '[name="psp-example"][data-sky-value="2"] + label'],
          ["games", 2, "namecode", '[for="namecode-circle"]'],
          ["fieldwork", 0, "cedar-trace", 'label[for="cedar-1"]'],
          ["fieldwork", 1, "ridgeway", 'label[for="road-3"]'],
          ["fieldwork", 2, "hero-hold", 'label[for="plan-1"]'],
        ];
        let current = "featured";
        for (const [frequency, slot, id, action] of actions) {
          if (current !== frequency) {
            await activate(3, .35);
            await expect(room).toHaveAttribute("data-skyline", frequency);
            await expect(room).not.toHaveAttribute("data-tuning", "true");
            current = frequency;
          }
          const light = await activate(slot);
          const sign = room.locator("dialog[open] [data-study]");
          await expect(sign).toHaveAttribute("data-study", id);
          const destination = await sign.locator("[data-project-page]").getAttribute("href");
          expect(destination.split("#")[0]).toBe(`/play/projects/${id}`);
          await expectPlayOverview(page);
          if (action === "audio") {
            expect(requests.filter(url => url.endsWith(".wav"))).toEqual([]);
            await expect(sign.locator("audio")).toHaveCount(5);
            await sign.locator("audio").nth(1).evaluate(player => player.play());
          } else if (id === "orbit") {
            await sign.locator(action).press("End");
            await expect(sign.locator(action)).toHaveAttribute("data-sky-value", "40");
          } else {
            if (id === "three-keys") await sign.locator(action).scrollIntoViewIfNeeded();
            await sign.locator(action).click();
          }
          await expect(room).toHaveAttribute("data-sky-response", id);
          if (id === "lantern-crew") {
            await sign.getByRole("link", { name: "Boxjack" }).click();
            await expect(sign).toHaveAttribute("data-study", "namecode");
            await sign.locator('[for="namecode-circle"]').click();
            await sign.locator('[data-action="miss"]').click();
            await expect(sign.locator('[data-step="miss"]')).toBeVisible();
            const reset = sign.locator('button[type="reset"]');
            await expect(reset).toBeFocused();
            // Also exercise native Escape when a control loses focus.
            if (!touch) await reset.blur();
            await expect(room.locator("dialog[open]")).toBeVisible();
          }
          await page.keyboard.press("Escape");
          await expect(room.locator("dialog[open]")).toHaveCount(0);
          await expect(light).toBeFocused();
          await expect(light).toHaveAttribute("data-visited", "true");
          await expectPlayOverview(page);
        }
        for (const id of ["tools", "featured", "sound", "games", "fieldwork", "tools", "featured"]) {
          await tuneTower(room, id);
          await expect(room.locator("[data-open-sign]")).toHaveCount(3);
          await expect(room.locator("[data-open-sign][data-visited]")).toHaveCount(id === "tools" ? 0 : 3);
          await expect(room.locator("[data-roof-slot]")).toHaveCount(4);
        }
        const keyboardRoof = room.locator('[data-roof-slot="2"]');
        await keyboardRoof.focus();
        await page.keyboard.press("Enter");
        await expect(room.locator("dialog[open] [data-study]")).toHaveAttribute("data-study", "orbit");
        await page.keyboard.press("Escape");
        await expect(keyboardRoof).toBeFocused();
        await expectPlayOverview(page);
        const panel = await openObjects(room);
        await expect(panel.locator("[data-room-object-control]")).toHaveCount(8);
        expect(requests.filter(url => /github\.com|\/api\/connectors|\/simulation\//.test(url))).toEqual([]);
      } finally { await page.close(); }
    });

    test(`After Dark lets all three tools signal the skyline at ${width}px`, async ({ browser }) => {
      // Exercise the opening lights and each full room transition on software WebGL.
      test.setTimeout(60_000);
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
      try {
        await page.goto("/play");
        const room = await expectRoomReady(page);
        await room.getByRole("button", { name: "Side projects", exact: true }).click();
        await expect(room).toHaveAttribute("data-skyline", "tools");
        await expect(room.locator("[data-tune-tower]")).toContainText("1/5");
        for (const [slot, tool] of practiceTools.entries()) {
          const button = room.locator(`[data-open-sign="${tool.id}"]`);
          const light = room.locator(`[data-roof-slot="${slot}"]`);
          await expect(light).toHaveAccessibleName(tool.name);
          if (touch) await button.tap();
          else await button.click();
          const study = room.locator(`dialog[open] [data-study="${tool.id}"]`);
          await expect(study.locator("[data-project-page]")).toHaveAttribute("href", `/play/projects/${tool.id}`);
          await exerciseTool(study, tool);
          await expect(room).toHaveAttribute("data-sky-response", tool.id);
          await page.keyboard.press("Escape");
          await expect(button).toBeFocused();
          await expect(light).toHaveAttribute("data-visited", "true");
        }
        await expect(room.locator("[data-open-sign][data-visited]")).toHaveCount(3);
        await tuneTower(room, "featured");
        await expect(room.locator("[data-open-sign][data-visited]")).toHaveCount(0);
        await expectPlayOverview(page);
      } finally { await page.close(); }
    });
  }

  test("the shipped fisheye room stays inside its measured composite-render gate", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await instrumentDrawCalls(page);
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const stage = page.locator('[data-projection]');
    expect(await stage.getAttribute("data-projection"), await stage.getAttribute("data-projection-reason")).toBe("fisheye");
    const room = await expectRoomReady(page);
    const view = await openView(room);
    await view.getByRole("button", { name: "Turn right" }).click();
    await view.getByRole("button", { name: "Close", exact: true }).click();
    await page.waitForTimeout(150);

    const metrics = await page.evaluate(() => window.__roomDrawMetrics);
    expect(metrics.total).toBeGreaterThan(0);
    expect(metrics.maximumFrame).toBeLessThanOrEqual(320);
    expect(metrics.maximumTriangles).toBeGreaterThan(0);
    expect(metrics.maximumTriangles).toBeLessThanOrEqual(190_000);
    const pixelRatio = await page.locator("canvas").evaluate((canvas) => ({
      x: canvas.width / canvas.clientWidth,
      y: canvas.height / canvas.clientHeight,
    }));
    expect(pixelRatio.x).toBeLessThanOrEqual(1.26);
    expect(pixelRatio.y).toBeLessThanOrEqual(1.26);

    // The decorative familiar follows actual keyboard focus. Interrupt its
    // rightward reaction, then verify the whole room returns to demand-idle.
    const panel = await openObjects(room);
    await objectControl(panel, "play").focus();
    await page.waitForTimeout(100);
    await objectControl(panel, "read").focus();
    await page.evaluate(() => {
      window.__roomIdleProbe = {
        changedAt: performance.now(),
        total: window.__roomDrawMetrics.total,
      };
    });
    await page.waitForFunction(() => {
      const probe = window.__roomIdleProbe;
      const total = window.__roomDrawMetrics.total;
      if (total !== probe.total) {
        probe.changedAt = performance.now();
        probe.total = total;
      }
      return performance.now() - probe.changedAt >= 350;
    });
    const idleStart = await page.evaluate(() => window.__roomDrawMetrics.total);
    await page.waitForTimeout(500);
    const idleEnd = await page.evaluate(() => window.__roomDrawMetrics.total);
    expect(idleEnd).toBe(idleStart);
  });

  test("sustained slow completed fisheye frames downgrade for the session", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.__roomForceSlowFrame = false;
      let animationFrame = 0;
      let delayedAnimationFrame = -1;
      const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) =>
        nativeRequestAnimationFrame((time) => {
          animationFrame += 1;
          callback(time);
        });

      for (const Context of [
        window.WebGL2RenderingContext,
        window.WebGLRenderingContext,
      ].filter(Boolean)) {
        for (const method of [
          "drawArrays",
          "drawElements",
          "drawArraysInstanced",
          "drawElementsInstanced",
        ]) {
          const original = Context.prototype[method];
          if (typeof original !== "function") continue;
          Context.prototype[method] = function (...args) {
            if (
              window.__roomForceSlowFrame &&
              delayedAnimationFrame !== animationFrame
            ) {
              delayedAnimationFrame = animationFrame;
              const startedAt = performance.now();
              while (performance.now() - startedAt < 55) {
                // Test-only simulation of a completed frame missing its budget.
              }
            }
            return original.apply(this, args);
          };
        }
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const room = page.getByRole("main", { name: "Interactive room" });
    await expect(page.locator('[data-projection="fisheye"]')).toBeVisible();
    await expectRoomReady(page);

    const view = await openView(room);
    await view.getByRole("button", { name: "Turn right" }).click();
    await view.getByRole("button", { name: "Turn left" }).click();
    await page.evaluate(() => {
      window.__roomForceSlowFrame = true;
    });
    await view.getByRole("button", { name: "Turn right" }).click();
    await view.getByRole("button", { name: "Turn left" }).click();
    await expect(page.locator('[data-projection="wide-perspective"]')).toBeVisible();

    await view.getByRole("button", { name: "Close", exact: true }).click();
    await chooseStaticList(room);
    await page.reload({ waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    await expect(page.locator('[data-projection="wide-perspective"]')).toBeVisible();
    await expectRoomReady(page);
  });

  test("WebGL context loss recovers missing entry focus without taking it from the header", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    const loseContext = async (beforeEntryFocus) => {
      await page.locator("canvas").evaluate((canvas, clearFocus) => {
        if (clearFocus) {
          document.activeElement.blur();
          if (document.activeElement !== document.body) throw new Error("Expected pending entry focus");
        }
        canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
      }, beforeEntryFocus);
      await expect(room).toHaveCount(0);
      await expect(page.locator('[data-room-startup-failure="webgl-context-lost"]')).toBeVisible();
    };

    // The room can be ready one frame before the entry button takes focus.
    await room.locator("[data-room-runtime-entry-focus]").focus();
    await loseContext(true);
    await expect(page.locator('[data-room-overview] [data-room-object-link="watch"]')).toBeFocused();
    await page.getByRole("link", { name: "Retry 3D room", exact: true }).click();
    await expectRoomReady(page);
    const work = page.locator('[data-primary-navigation] [data-navigation-key="work"]');
    await work.focus();
    await loseContext(false);
    await expect(work).toBeFocused();
  });

  test("WebGL context loss restores focus and its announcement even when animation frames stop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play");
    const room = await expectRoomReady(page);
    await room.locator("[data-room-runtime-entry-focus]").focus();
    // A failing GPU can stop drawing while timers and keyboard events still run.
    await page.locator("canvas").evaluate((canvas) => {
      window.requestAnimationFrame = () => 0;
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(room).toHaveCount(0);
    await expect(page.locator('[data-room-overview] [data-room-object-link="watch"]')).toBeFocused();
    await expect(page.locator("[data-room-announcer]")).toContainText("interactive room is unavailable");
  });

  test("WebGL context loss restores the static semantic room until an explicit retry", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    await expectRoomReady(page);
    await page.locator("canvas").evaluate(async (canvas) => {
      // A real loss drops queued GPU work. Let it finish before simulating one.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      canvas.dispatchEvent(
        new Event("webglcontextlost", { bubbles: false, cancelable: true }),
      );
    });

    await expect(page.getByRole("main", { name: "Interactive room" })).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("[data-room-overview]")).toBeVisible();
    await expect(page.locator("[data-room-overview]")).not.toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(page.locator("body > header")).not.toHaveAttribute("inert", "");
    await expect(
      page.locator('[data-room-overview] [data-room-object-link="watch"]'),
    ).toBeFocused();
    await expect(page.locator("[data-room-announcer]")).toContainText(
      "interactive room is unavailable",
    );
    await expect(page.getByRole("link", { name: "Open 3D room" })).toHaveCount(0);
    await page.setViewportSize({ width: 1430, height: 900 });
    await expect(page.locator('[data-room-startup-failure="webgl-context-lost"]'))
      .toHaveText("3D room stopped. Choose an object or retry.");
    await expect(page.locator("canvas")).toHaveCount(0);
    await page.getByRole("link", { name: "Retry 3D room", exact: true }).click();
    await expectRoomReady(page, { context: "retrying after context loss" });
  });

  test("twenty real drags never open an object and twenty real clicks open the hit object", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await instrumentDragLatency(page);
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    await expectRoomReady(page);
    const points = await findAllInteractiveRoomPoints(page);
    expect([...points.keys()].sort()).toEqual(objects.map(({ id }) => id).sort());
    const point = points.get("watch") ?? (await findInteractiveRoomPoint(page));
    const room = page.getByRole("main", { name: "Interactive room" });

    for (let index = 0; index < 20; index += 1) {
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x + 12, point.y + (index % 2 ? 2 : -2));
      await page.mouse.up();
      await expectPlayOverview(page);
      await room.getByRole("button", { name: "Fit", exact: true }).click();
      await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
    }

    const latency = await page.evaluate(() => {
      const samples = [...window.__roomDragLatency.samples].sort(
        (left, right) => left - right,
      );
      return {
        count: samples.length,
        p95: samples[Math.max(0, Math.ceil(samples.length * 0.95) - 1)] ?? Infinity,
      };
    });
    expect(latency.count).toBeGreaterThanOrEqual(20);
    expect(latency.p95).toBeLessThan(20);

    for (let index = 0; index < 20; index += 1) {
      await page.mouse.move(point.x, point.y);
      await page.waitForTimeout(25);
      await expect(page.locator("[data-room-poster-stage]")).toHaveAttribute(
        "data-room-hovered-object",
        point.id,
      );
      await page.mouse.down();
      await page.waitForTimeout(20);
      await page.mouse.up();
      await expect(page).toHaveURL(new RegExp(`/play/${point.id}$`), {
        timeout: 10_000,
      });
      await page.keyboard.press("Escape");
      await expectPlayOverview(page, { timeout: 10_000 });
      await expect(room).toBeVisible();
      await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
      await expect(entryControl(room)).toBeFocused();
    }
  });

  test("projected hit regions stay aligned through hover motion, resize, and pointer capture", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    await expectRoomReady(page);

    const stage = page.locator("[data-room-poster-stage]");
    const points = await findAllInteractiveRoomPoints(page);
    expect([...points.keys()].sort()).toEqual(objects.map(({ id }) => id).sort());
    const initialBounds = await stage.boundingBox();
    if (!initialBounds) throw new Error("The interactive room has no visible stage.");

    const watch = points.get("watch");
    if (!watch) throw new Error("The television has no pointer hit region.");
    await page.mouse.move(watch.x, watch.y);
    await expect(stage).toHaveAttribute("data-room-hovered-object", "watch");
    await page.waitForTimeout(450);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL(/\/play\/watch$/, { timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expectPlayOverview(page, { timeout: 10_000 });
    await expect(
      page.getByRole("main", { name: "Interactive room" }),
    ).toHaveAttribute("data-room-transition-phase", "idle");

    await page.setViewportSize({ width: 1200, height: 700 });
    await page.waitForFunction(
      () =>
        (document.querySelector("[data-room-poster-stage]")?.getBoundingClientRect()
          .width ?? 0) > 1080 && innerWidth === 1200,
    );
    const resizedPoints = await findAllInteractiveRoomPoints(page);
    expect([...resizedPoints.keys()].sort()).toEqual(
      objects.map(({ id }) => id).sort(),
    );
    const resizedBounds = await stage.boundingBox();
    if (!resizedBounds) throw new Error("The resized room has no visible stage.");
    // A changed aspect ratio legitimately changes normalized screen positions.
    // Each newly projected hit region must still identify the correct object.
    for (const [id, point] of resizedPoints) {
      await page.mouse.move(point.x, point.y);
      await expect(stage).toHaveAttribute("data-room-hovered-object", id);
    }
    // The globe's former box stole this visible reel at the compact size.
    // Use its exact point, not a search result elsewhere on the Music player.
    const musicPlayer = (await projectedRoomPoints(page)).get("listen");
    await page.mouse.move(musicPlayer.x, musicPlayer.y);
    await expect(stage).toHaveAttribute("data-room-hovered-object", "listen");
    await page.mouse.click(musicPlayer.x, musicPlayer.y);
    await expect(page).toHaveURL(/\/play\/listen$/, { timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expectPlayOverview(page, { timeout: 10_000 });
    await expect(page.getByRole("main", { name: "Interactive room" })).toHaveAttribute(
      "data-room-transition-phase", "idle",
    );
    const collectBeforeDrag = resizedPoints.get("collect");
    if (!collectBeforeDrag) {
      throw new Error("The record crate has no pointer hit region.");
    }
    await page.mouse.move(collectBeforeDrag.x, collectBeforeDrag.y);
    await page.mouse.down();
    await page.mouse.move(resizedBounds.x - 20, resizedBounds.y - 20);
    await page.mouse.up();
    const pointsAfterDrag = await findAllInteractiveRoomPoints(page);
    const collect = pointsAfterDrag.get("collect");
    if (!collect) {
      throw new Error("The record crate lost its pointer hit region after drag.");
    }
    await page.mouse.move(collect.x, collect.y);
    await expect(stage).toHaveAttribute("data-room-hovered-object", "collect");
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL(/\/play\/collect$/, { timeout: 10_000 });
  });

  test("room-originated Back and Escape use browser history and restore exact focus", async ({
    browserName,
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    let room = await expectRoomReady(page, {
      context: "opening the first room object",
    });
    await objectControl(await openObjects(room), "watch").click();
    await expect(page).toHaveURL(/\/play\/watch$/);
    await expect(page.locator("[data-room-screen-entry-focus]")).toBeFocused();
    await expect(page.locator("[data-room-announcer]")).toContainText(
      `Opened ${objects[0].label}: ${objects[0].title}.`,
    );

    await page.getByRole("link", { name: "Back to room" }).click();
    await expectPlayOverview(page);
    room = page.getByRole("main", { name: "Interactive room" });
    await expect(room).toBeVisible();
    await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
    await expectRoomReady(page, { context: "using the returned room" });
    await expect(
      entryControl(room),
      JSON.stringify(await activeElementReport(page)),
    ).toBeFocused();
    // On macOS WebKit's default settings, Option-Tab includes native buttons.
    const nextControlKey = browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab";
    const panel = await openObjects(room);
    await expect(objectControl(panel, "watch")).toBeFocused();
    await objectControl(panel, "watch").press(nextControlKey);
    await expect(objectControl(panel, "read")).toBeFocused();
    await page.waitForTimeout(300);
    await expect(objectControl(panel, "read")).toBeFocused();
    await objectControl(panel, "read").press("Escape");
    await expect(panel).toHaveCount(0);
    await expectPlayOverview(page);

    await page.goForward({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/play\/watch$/);
    await expect(page.locator("[data-room-screen-entry-focus]")).toBeFocused();
    await page.goBack({ waitUntil: "domcontentloaded" });
    room = page.getByRole("main", { name: "Interactive room" });
    await expect(room).toBeVisible();
    await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
    await expectRoomReady(page, { context: "using browser history in the room" });
    await expectObjectReturn(room, "watch");

    for (const object of objects.filter(({ id }) => id !== "watch")) {
      await objectControl(await openObjects(room), object.id).click();
      await expect(page).toHaveURL(new RegExp(`/play/${object.id}$`), {
        timeout: 10_000,
      });
      await expect(page.locator("[data-room-screen-entry-focus]")).toBeFocused();
      await page.keyboard.press("Escape");
      await expectPlayOverview(page, { timeout: 10_000 });
      room = page.getByRole("main", { name: "Interactive room" });
      await expect(room).toBeVisible();
      await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
      await expectRoomReady(page, {
        context: `returning from the ${object.id} object`,
      });
      await expectObjectReturn(room, object.id);
    }
  });

  test("a pending history return is acknowledged immediately without exposing controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play?fixture=ready", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    let room = await expectRoomReady(page, {
      context: "starting the slow-return scenario",
    });
    await objectControl(await openObjects(room), "collect").click();
    await expect(page).toHaveURL(/\/play\/collect\?fixture=ready$/);

    // History restoration may reuse a client-cached page without a request.
    // Hold the standard browser operation, not a framework-specific RSC URL,
    // so this always exercises the pending state before the real history move.
    await page.evaluate(() => {
      const back = window.history.back.bind(window.history);
      window.__roomPendingReturn = { calls: 0, release: back };
      window.history.back = () => {
        window.__roomPendingReturn.calls += 1;
      };
    });

    try {
      await page.getByRole("link", { name: "Back to room" }).click();
      await expect.poll(() => page.evaluate(() => window.__roomPendingReturn.calls)).toBe(1);
      await expect(page).toHaveURL(/\/play\/collect\?fixture=ready$/);
      const status = page.locator("[data-room-runtime-announcer]");
      await expect(status).toContainText("Returning to the room.");
      room = page.locator("[data-room-runtime]");
      await expect(room).toBeVisible();
      await expect(room).toHaveAttribute("data-room-transition-phase", "returning");
      await expect(room).toHaveAttribute("inert", "");
    } finally {
      await page.evaluate(() => {
        const { calls, release } = window.__roomPendingReturn;
        window.history.back = release;
        delete window.__roomPendingReturn;
        if (calls > 0) release();
      });
    }

    await expect(page).toHaveURL(/\/play\?fixture=ready$/, { timeout: 10_000 });
    room = await expectRoomReady(page, { context: "completing the slow room return" });
    await expectObjectReturn(room, "collect");
  });

  test("direct object return pushes the room route and restores each semantic link", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    for (const object of objects) {
      await page.goto(`/play/${object.id}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: object.title })).toBeVisible();
      await expect(page.getByRole("main", { name: "Interactive room" })).toHaveCount(0);
      await expect(page.locator("[data-room-announcer]")).toContainText(
        `Opened ${object.label}: ${object.title}.`,
      );
      await page.keyboard.press("Escape");
      await expectPlayOverview(page, { timeout: 10_000 });
      const returned = await expectRoomReady(page);
      await expectObjectReturn(returned, object.id);

      if (object.id === "watch") {
        await openRoomIfNeeded(page);
        const room = await expectRoomReady(page, {
          context: "checking the direct-route return path",
        });
        await expect(room).toBeVisible();
        await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
        await chooseStaticList(room);
        await expect(room).toHaveCount(0);
      }

      await page.goBack({ waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(new RegExp(`/play/${object.id}$`));
      await expect(page.getByRole("heading", { name: object.title })).toBeVisible();
      await expect(page.getByRole("main", { name: "Interactive room" })).toHaveCount(0);
    }
  });

  test("a directly loaded object route stays semantic and does not initialize the room", async ({
    page,
  }) => {
    await page.goto("/play/read", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Bedside Shelf" })).toBeVisible();
    await expect(page.locator("main[data-room-screen]")).toHaveCount(1);
    await expect(page.getByRole("main", { name: "Interactive room" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Back to room" })).toBeVisible();
  });

  test("a newer object selection cancels an in-flight room transition", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const room = page.getByRole("main", { name: "Interactive room" });
    await expect(room).toBeVisible();
    await expectRoomReady(page);

    let signalWatchRequest;
    let releaseWatchRequest;
    const watchRequestStarted = new Promise((resolve) => {
      signalWatchRequest = resolve;
    });
    const watchRequestReleased = new Promise((resolve) => {
      releaseWatchRequest = resolve;
    });
    await page.route((url) => url.pathname === "/play/watch", async (route) => {
      if (route.request().headers().rsc !== "1") {
        await route.continue();
        return;
      }
      signalWatchRequest();
      await watchRequestReleased;
      await route.continue();
    });

    try {
      await objectControl(await openObjects(room), "watch").click();
      await watchRequestStarted;
      // A delayed route keeps the lit, fully framed stage available.
      await expect(room).toBeVisible();
      await expect(room).toHaveCSS("opacity", "1");
      await expect(room.locator("[data-room-stage-shell]")).toHaveCSS("opacity", "1");
      await expect(room.locator("[data-room-stage-shell]")).toHaveCSS("transform", "none");
      await objectControl(await openObjects(room), "play").click();
    } finally {
      releaseWatchRequest();
    }

    await expect(page).toHaveURL(/\/play\/play$/, { timeout: 10_000 });
    await expect(page.getByRole("heading", { name: "Desktop Library" })).toBeVisible();
    await expect(page.locator("[data-room-screen-entry-focus]")).toBeFocused();
    await page.getByRole("link", { name: "Back to room" }).click();
    await expectPlayOverview(page, { timeout: 10_000 });
    await expectRoomReady(page, {
      context: "returning after a superseded object selection",
    });
    await expectObjectReturn(room, "play");
  });

  for (const capability of [
    "reduced-motion",
    "forced-colors",
    "save-data",
    "zoom-200",
    "zoom-400",
    "webgl2-unavailable",
  ]) {
    test(`${capability} keeps the static room and never requests the 3D runtime`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: capability === "reduced-motion" ? "reduce" : "no-preference",
        forcedColors: capability === "forced-colors" ? "active" : "none",
      });
      if (capability === "save-data") {
        await context.addInitScript(() => {
          Object.defineProperty(navigator, "connection", {
            configurable: true,
            value: { saveData: true },
          });
        });
      }
      if (capability === "zoom-200" || capability === "zoom-400") {
        await context.addInitScript((scale) => {
          if (!window.visualViewport) return;
          Object.defineProperty(window.visualViewport, "scale", {
            configurable: true,
            get: () => scale,
          });
        }, capability === "zoom-200" ? 2 : 4);
      }
      let capabilityProbeIntercepted = false;
      if (capability === "webgl2-unavailable") {
        // Modern Room entry probes off-thread; keep both the Worker and the
        // legacy DOM-canvas fixture unavailable without loading the renderer.
        await context.route(/\/room-capability\.worker-[\w-]+\.js$/, route => {
          capabilityProbeIntercepted = true;
          return route.fulfill({
            contentType: "text/javascript",
            body: "self.postMessage({supported:false}); self.close();",
          });
        });
        await context.addInitScript(() => {
          const nativeGetContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...options) {
            if (type === "webgl2") return null;
            return nativeGetContext.call(this, type, ...options);
          };
        });
      }
      const page = await context.newPage();
      const runtimeScripts = runtimeChunkRequests(page);
      await page.goto("/play", { waitUntil: "networkidle" });
      if (capability === "webgl2-unavailable") {
        await expect.poll(() => capabilityProbeIntercepted).toBe(true);
      }
      await expect(page.locator("[data-room-overview] a[data-room-object-link]")).toHaveCount(8);
      await expect(page.getByRole("link", { name: "Open 3D room" })).toHaveCount(0);
      await expect(page.locator("canvas")).toHaveCount(0);
      expect(runtimeScripts).toEqual([]);
      await context.close();
    });
  }

  test("Pocket Room keeps all eight links if the visible canvas cannot acquire WebGL2", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        if (type === "webgl2" && this.closest("[data-room-pocket-stage]")) return null;
        return getContext.call(this, type, ...options);
      };
    });
    await page.goto("/play");
    const overview = page.locator("[data-room-overview]");
    await expect(overview.getByRole("link", { name: "Retry 3D room" })).toBeVisible();
    await expect(overview).not.toHaveAttribute("inert", "");
    await expect(overview.locator("a[data-room-object-link]")).toHaveCount(8);
    await expect(page.locator("canvas")).toHaveCount(0);
    await overview.locator('a[data-room-object-link="rig"]').click();
    await expect(page).toHaveURL(/\/play\/rig$/u);
  });

  for (const capability of ["mobile", "coarse-pointer"]) {
    test(`${capability} opens the touch-native Pocket Room directly`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        hasTouch: capability === "mobile",
        viewport:
          capability === "mobile"
            ? { width: 390, height: 844 }
            : { width: 1024, height: 768 },
      });
      if (capability === "coarse-pointer") {
        await context.addInitScript(() => {
          const nativeMatchMedia = window.matchMedia.bind(window);
          window.matchMedia = (query) => {
            if (query !== "(pointer: fine)") return nativeMatchMedia(query);
            return {
              matches: false,
              media: query,
              onchange: null,
              addEventListener() {},
              addListener() {},
              dispatchEvent: () => true,
              removeEventListener() {},
              removeListener() {},
            };
          };
        });
      }

      const page = await context.newPage();
      const runtimeScripts = runtimeChunkRequests(page);
      await instrumentDrawCalls(page);
      await instrumentRoomBufferSize(page);
      await page.goto("/play", { waitUntil: "networkidle" });
      await expectRoomReady(page);
      const room = await expectRoomReady(page, {
        context: `opening the ${capability} Pocket Room`,
        expectedTier: "pocket",
      });
      const startupDraws = await page.evaluate(() => window.__roomDrawMetrics.total);
      expect(await page.evaluate(() => window.__roomGraphicsContexts), "Pocket must reuse one visible WebGL2 context").toBe(1);
      expect(startupDraws, "Pocket startup must not render an invisible entrance tween").toBeLessThanOrEqual(160);
      await nextAnimationFrame(page);
      await nextAnimationFrame(page);
      expect(await page.evaluate(() => window.__roomDrawMetrics.total), "Ready Pocket Room must idle without drawing").toBe(startupDraws);
      const startupProbes = await page.evaluate(() => window.__roomProbePaints);
      expect(startupProbes, "Entry and renderer share one graphics probe").toHaveLength(1);
      const [probe] = startupProbes;
      expect(probe.overviewUsable).toBe(true);
      expect(probe.firstPaint || probe.usableFrames >= 2,
        "Driver initialization must follow Paint Timing or two usable foreground frames").toBe(true);
      await expectTransformIndependentBuffer(page);
      await expect(page.locator('[data-projection="pocket-perspective"]')).toBeVisible();
      const view = await openView(room);
      await expect(view.getByRole("button", { name: "Turn left" })).toBeVisible();
      await expect(view.getByRole("button", { name: "Turn right" })).toBeVisible();
      await view.getByRole("button", { name: "Close", exact: true }).click();
      await expect(objectControl(await openObjects(room), "watch")).toBeVisible();
      expect(runtimeScripts.length).toBeGreaterThan(0);
      expect(
        runtimeScripts.some((url) => /\/RoomStage-[^/]+\.js$/.test(new URL(url).pathname)),
      ).toBe(false);
      await context.close();
    });
  }

  test("Pocket Room rejects twenty 3D swipe activations per object", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    await usePocketGestureClock(context);

    const page = await context.newPage();
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const room = await expectRoomReady(page, {
      context: "testing Pocket Room swipe rejection",
      expectedTier: "pocket",
    });

    const client = await context.newCDPSession(page);
    await selectPocketView(room, 2);
    const objectTouchTargets = await projectedRoomPoints(page);
    const stage = page.locator("[data-room-poster-stage]");
    for (const object of objects) {
      const point = objectTouchTargets.get(object.id);
      if (!point) throw new Error(`${object.id} has no projected touch target.`);
      objectTouchTargets.set(
        object.id,
        await resolveProjectedPocketRoomPoint(
          page,
          stage,
          object.id,
          point,
        ),
      );
    }

    for (const object of objects) {
      const target = objectTouchTargets.get(object.id);
      if (!target) throw new Error(`${object.id} has no 3D touch target.`);
      for (let index = 0; index < 20; index += 1) {
        await selectPocketView(room, 2);
        await touchSwipe(
          client,
          target,
          index % 2 === 0 ? 48 : -48,
        );
        await expectPlayOverview(page);
      }
    }

    await context.close();
  });

  test("Pocket Room activates every object and resets readiness after resize", async ({
    browser,
  }) => {
    test.setTimeout(720_000);
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    await usePocketGestureClock(context);
    const page = await context.newPage();
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    let room = await expectRoomReady(page, {
      context: "testing Pocket Room activation",
      expectedTier: "pocket",
    });

    const client = await context.newCDPSession(page);

    for (const object of objects) {
      for (let index = 0; index < 20; index += 1) {
        const control = objectControl(await openObjects(room), object.id);
        await control.tap();
        await expect(page).toHaveURL(new RegExp(`/play/${object.id}$`), {
          timeout: 10_000,
        });
        await page.keyboard.press("Escape");
        await expectPlayOverview(page, { timeout: 10_000 });
        room = page.getByRole("main", { name: "Interactive room" });
        await expect(room).toHaveAttribute("data-room-transition-phase", "idle");
        await expect(entryControl(room)).toBeFocused();
      }
    }

    const stage = page.locator("[data-room-poster-stage]");
    const stageBounds = await stage.boundingBox();
    if (!stageBounds) throw new Error("The Pocket Room has no visible stage.");
    const stagePoint = {
      x: stageBounds.x + stageBounds.width / 2,
      y: stageBounds.y + stageBounds.height / 2,
    };
    await touchSwipe(client, stagePoint, 48);
    await expect.poll(async () => Number(await room.getAttribute("data-room-turn"))).toBeCloseTo(9.6);
    await room.getByRole("button", { name: "Fit", exact: true }).click();

    const directPoint = await findInteractiveRoomPoint(page);
    await touchTap(client, directPoint);
    await expect(page).toHaveURL(new RegExp(`/play/${directPoint.id}$`), {
      timeout: 10_000,
    });
    await page.keyboard.press("Escape");
    await expectPlayOverview(page, { timeout: 10_000 });
    room = page.getByRole("main", { name: "Interactive room" });

    await dispatchTouch(client, "touchStart", [directPoint]);
    await dispatchTouch(client, "touchCancel");
    await expectPlayOverview(page);

    await dispatchTouch(client, "touchStart", [directPoint]);
    await dispatchTouch(client, "touchMove", [
      directPoint,
      { id: 2, x: directPoint.x + 18, y: directPoint.y + 4 },
    ]);
    await dispatchTouch(client, "touchEnd");
    await expectPlayOverview(page);

    await selectPocketView(room, 2);
    await dispatchTouch(client, "touchStart", [directPoint]);
    await page.evaluate(() => {
      // Observe actual capability and readiness, not copy for a removed
      // intermediate loading animation. The poster stays usable until ready.
      const states = [];
      window.__pocketBootStates = states;
      const runtime = document.querySelector("[data-room-runtime]");
      const record = () => {
        const state = runtime.dataset.roomPresentationTier === "static"
          ? "static" : runtime.dataset.pocketEntryPhase;
        if (state && states.at(-1) !== state) states.push(state);
      };
      new MutationObserver(record).observe(runtime, {
        attributes: true,
        attributeFilter: ["data-room-presentation-tier", "data-pocket-entry-phase"],
      });
      record();
    });
    await page.setViewportSize({ width: 844, height: 500 });
    await dispatchTouch(client, "touchEnd");
    const hiddenRuntime = page.locator("[data-room-runtime]");
    await expect(hiddenRuntime).toHaveAttribute("data-room-presentation-tier", "static");
    await expect(hiddenRuntime).toHaveAttribute("data-room-ready", "false");
    await expect(hiddenRuntime).not.toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    const staticOverview = page.locator("[data-room-overview]");
    await expect(staticOverview.locator("img")).toBeVisible();
    await expect(staticOverview).not.toHaveAttribute("inert", "");
    await staticOverview.locator('[data-room-object-link="watch"]').focus();
    await expect(staticOverview.locator('[data-room-object-link="watch"]')).toBeFocused();

    await page.setViewportSize({ width: 390, height: 844 });
    room = await expectRoomReady(page, {
      context: "restoring Pocket Room after resize",
      expectedTier: "pocket",
    });
    const bootStates = await page.evaluate(() => window.__pocketBootStates);
    expect(bootStates).toEqual(["ready", "static", "opening", "ready"]);

    await context.close();
  });

  test("Pocket Room ignores idle gaps and downgrades after sustained slow frames", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    await context.addInitScript(() => {
      window.__pocketForceSlowFrame = false;
      let animationFrame = 0;
      let delayedAnimationFrame = -1;
      const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) =>
        nativeRequestAnimationFrame((time) => {
          animationFrame += 1;
          callback(time);
        });

      for (const Context of [
        window.WebGL2RenderingContext,
        window.WebGLRenderingContext,
      ].filter(Boolean)) {
        for (const method of [
          "drawArrays",
          "drawElements",
          "drawArraysInstanced",
          "drawElementsInstanced",
        ]) {
          const original = Context.prototype[method];
          if (typeof original !== "function") continue;
          Context.prototype[method] = function (...args) {
            if (
              window.__pocketForceSlowFrame &&
              delayedAnimationFrame !== animationFrame
            ) {
              delayedAnimationFrame = animationFrame;
              const startedAt = performance.now();
              while (performance.now() - startedAt < 55) {
                // Test-only simulation of a completed Pocket frame missing budget.
              }
            }
            return original.apply(this, args);
          };
        }
      }
    });

    const page = await context.newPage();
    await page.goto("/play", { waitUntil: "networkidle" });
    await openRoomIfNeeded(page);
    const room = await expectRoomReady(page, {
      context: "measuring Pocket Room interaction frames",
      expectedTier: "pocket",
    });

    await page.waitForTimeout(1_200);
    const view = await openView(room);
    await view.getByRole("button", { name: "Turn right" }).click();
    await view.getByRole("button", { name: "Close", exact: true }).click();
    await expect(room).toBeVisible();
    await room.getByRole("button", { name: "Fit", exact: true }).click();

    const client = await context.newCDPSession(page);
    const stage = page.locator("[data-room-poster-stage]");
    const stageBounds = await stage.boundingBox();
    if (!stageBounds) throw new Error("The Pocket Room has no visible stage.");
    const stagePoint = {
      x: stageBounds.x + stageBounds.width / 2,
      y: stageBounds.y + stageBounds.height / 2,
    };

    await page.evaluate(() => {
      window.__pocketForceSlowFrame = true;
    });
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (!(await stage.isVisible().catch(() => false))) break;
      await touchSwipeAcrossRenderedFrames(
        client,
        page,
        stagePoint,
        attempt % 2 === 0 ? 72 : -72,
      );
    }

    await expect(room).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator("[data-room-overview]")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open the pocket room" })).toHaveCount(0);
    await expect(page.locator("[data-room-announcer]")).toContainText(
      "interactive room is unavailable",
    );
    await context.close();
  });
});


test("music-corner choices return to the room and restore its object focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/play", { waitUntil: "networkidle" });
  await openRoomIfNeeded(page);
  const room = await expectRoomReady(page, { context: "opening the music corner" });
  await objectControl(await openObjects(room), "rig").click();
  await expect(page.locator('[data-room-screen][data-object="rig"]')).toBeVisible();
  await page.getByRole("navigation", { name: "Choose the guitar" }).getByRole("link", { name: "Fender / Duo-Sonic", exact: true }).click();
  await expect(page.locator("svg[data-guitar]")).toHaveAttribute("data-guitar", "duo");
  await page.getByRole("navigation", { name: "Choose a setup" }).getByRole("link", { name: "To tape", exact: true }).click();
  await expect(page.locator("svg[data-scene]")).toHaveAttribute("data-scene", "tape");
  const recorder = page.locator('[data-rig-object="op1"]');
  await recorder.focus();
  await recorder.press("Enter");
  await expect(page).toHaveURL(/guitar=duo&inspect=op1-field#rig-readout$/);
  await expect(page.locator('[data-rig-inspection="op1-field"]')).toContainText("LINE IN");
  await page.getByRole("link", { name: "Back to room", exact: true }).click();
  await expectPlayOverview(page);
  const returned = await expectRoomReady(page, { context: "returning from music-corner choices" });
  await expectObjectReturn(returned, "rig");
});

test("Pocket Room rig opens by touch and restores the Objects control on Back", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    await page.goto("/play");
    const room = await expectRoomReady(page, { context: "Pocket Room rig touch" });
    await entryControl(room).tap();
    await objectControl(room.getByRole("dialog", { name: "Objects" }), "rig").tap();
    await expect(page.locator("[data-gear-rig]")).toBeVisible();
    await page.goBack({ waitUntil: "commit" });
    await expectPlayOverview(page);
    const returned = await expectRoomReady(page);
    await expectObjectReturn(returned, "rig");
  } finally { await context.close(); }
});

async function followSign(page, name, study) {
  if (await page.locator("[data-exhibition]").count()) {
    await page.getByRole("link", { name: "Objects list", exact: true }).click();
    await expect(page).toHaveURL("/play?view=directory");
  }
  await page.locator("[data-room-project-links]").getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(`/play/projects/${study}`);
  const article = page.locator(`#rooftop[data-study="${study}"]`);
  await expect(article.locator("h1")).toBeInViewport();
  await expect(page.locator("[data-study]")).toHaveCount(1);
  await expect(page.locator("[data-room-static-stage]")).toHaveCount(0);
}

test("the directory opens one rooftop at a time without JavaScript or the 3D room", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.goto("/play?view=directory");
    await expect(page.locator("a[data-room-object-link]")).toHaveCount(8);
    await expect(page.locator("[data-study]")).toHaveCount(0);
    await expect(page.locator("[data-room-project-links] a")).toHaveCount(15);
    await page.getByRole("link", { name: "Side projects", exact: true }).click();
    await expect(page).toHaveURL("/play/projects");
    await expect(page.locator("main ol > li")).toHaveCount(15);
    await expect(page.locator('main a[href^="/play/projects/"]')).toHaveCount(15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.locator('#cedar-trace').click();
    await expect(page).toHaveURL("/play/projects/cedar-trace");
    await expect(page.locator("#cedar-4")).toBeChecked();
    await expect(page.locator('dl[data-plan="4"] dd')).toHaveText(["1", "3", "1", "3"]);
    await expect(page.locator("#cedar-budget-185000-result dd")).toHaveText(["1 / 220", "0 / 4", "5 / 699"]);
    await page.locator('label[for="cedar-budget-200000"]').click();
    await expect(page.locator("#cedar-budget-200000-result dd")).toHaveText(["2 / 220", "1 / 4", "12 / 699"]);
    await page.locator('label[for="cedar-3"]').click();
    await expect(page.locator("#cedar-3-result")).toBeVisible();
    await expect(page.locator('dl[data-plan="3"] dd')).toHaveText(["4", "3", "4", "5"]);
    await expect(page.locator('dl[data-plan="4"]')).toBeHidden();
    await page.locator("#rooftop summary").click();
    await expect(page.locator("#rooftop details table").first()).toBeVisible();
    await followSign(page, "EcoCorridor", "ridgeway");
    await page.locator('label[for="road-2"]').click();
    await expect(page.locator("#road-2-result")).toBeVisible();
    const road = page.locator('g[data-case="2"]');
    await expect(road.locator('g[data-layer="1"] rect:visible')).toHaveCount(48);
    await page.locator('label[for="road-before"]').click();
    await expect(road.locator('g[data-layer="0"] rect:visible')).toHaveCount(48);
    await expect(road.locator('g[data-layer="1"]')).toBeHidden();
  } finally { await page.close(); }
});

test("the directory lets all three tools change readings without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.goto("/play?view=directory");
    for (const tool of practiceTools) {
      await followSign(page, tool.name, tool.id);
      await exerciseTool(page.locator("#rooftop"), tool);
      if (tool.id === "pedal-partner") {
        await expect(page.locator("#project-note, #refinger, #night-shift")).toHaveCount(0);
        await page.locator('label[for="vex-inside"]').click();
        await expect(page.locator('img[src$="/vex/inside.webp"]')).toBeVisible();
        await page.locator('label[for="vex-screen"]').click();
        await page.locator('label[for="vex-bend"]').click();
        await expect(page.locator('img[src$="drill_bend.png"]')).toBeVisible();
      }
      await expect(page.locator("#project-note")).toHaveCount(0);
      await expect(page.locator("canvas")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
  } finally { await page.close(); }
});

test("the directory opens one rooftop memorial and paginates without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.goto("/play?view=directory");
    await followSign(page, "Myrient", "psp-listings");
    await expect(page.locator('#rooftop img[src$="/psp.webp"]')).toBeVisible();
    const panel = page.locator("#rooftop fieldset");
    await expect(panel.getByText("2,147", { exact: true })).toBeVisible();
    await panel.locator('[name="psp-example"][data-sky-value="1"] + label').click();
    await expect(panel.getByText("1,441", { exact: true })).toBeVisible();
    await panel.locator('[name="psp-example"][data-sky-value="2"] + label').click();
    await expect(panel.getByText("2.13 TiB", { exact: true })).toBeVisible();
    await expect(panel.getByText("587.6 MiB", { exact: true })).toBeVisible();
    const rows = page.locator("#psp-directory tbody tr");
    await expect(rows).toHaveCount(24);
    await expect(rows.locator("a, button, summary, [download]")).toHaveCount(0);
    await expect(page.locator("#rooftop")).not.toContainText(/\.zip|filename/i);
    await page.locator('#psp-directory input[name="page"]').fill("144");
    await page.locator('#psp-directory input[name="page"]').press("Enter");
    await expect(rows).toHaveCount(17);
    await page.locator("#listing-search").fill("Clannad Disc 2");
    await page.locator("#listing-search").press("Enter");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Clannad");
    await expect(rows.first()).toContainText("Disc 2");
    await expect(rows.first()).toContainText("1.2 GiB");
    await expect(page.locator("#psp-directory a[href*=edition]")).toHaveCount(0);
    // Existing bookmarks may highlight a row, but no listing emits a link.
    await page.goto("/play/projects/psp-listings?edition=411#edition-411");
    await expect(page.locator("#psp-directory tr:target")).toContainText("Disc 2");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { await page.close(); }
});

test("the directory opens one rooftop camera study at a time without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.goto("/play?view=directory");
    await followSign(page, "FlowBlock", "orbit");
    await expect(page.locator('input[name="orbit-side"]')).toHaveCount(3);
    await expect(page.getByText(/walk into the gear case/)).toBeVisible();
    await page.locator('input[data-sky-value="right"] + label').click();
    await expect(page.getByText(/light stand blocks the camera/)).toBeVisible();
    await page.locator('input[data-sky-value="left"] + label').click();
    await expect(page.getByText("Clear path", { exact: true })).toBeVisible();
    await followSign(page, "Check the take", "hero-hold");
    await page.locator('label[for="plan-1"]').click();
    await expect(page.getByText("Timing matches", { exact: false })).toBeVisible();
    await expect(page.locator("[data-study]")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expect(page.locator("canvas")).toHaveCount(0);
  } finally { await page.close(); }
});

test("the directory opens one rooftop print or music video study and returns without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.goto("/play?view=directory");
    await followSign(page, "Etch", "sunrise");
    await page.locator('label[for="etch-contour"]').click();
    await page.locator('label[for="dense"]').click();
    await expect(page.locator('#rooftop img[src$="dense.webp"]').first()).toBeVisible();
    await followSign(page, "Reabd", "three-keys");
    await expect(page.locator('#screening video[controls][preload="none"]')).toHaveCount(1);
    await expect(page.locator('#screening a[data-film][href$=".mp4"]')).toHaveCount(5);
    await expect(page.locator('#cue-notes, #rooftop details, #rooftop img[src$="01-F4.png"]')).toHaveCount(0);
    await page.getByRole("link", { name: "Objects list", exact: true }).click();
    await expect(page).toHaveURL("/play?view=directory");
    await expect(page.locator("a[data-room-object-link]")).toHaveCount(8);
    await expect(page.locator("[data-study]")).toHaveCount(0);
    await page.goto("/play?view=directory&rooftop=cedar-trace#rooftop");
    await expect(page.locator('#rooftop[data-study="cedar-trace"] h2')).toBeInViewport();
    await expect(page.locator("[data-room-static-stage]")).toHaveCount(1);
  } finally { await page.close(); }
});

test("Reabd changes the selected film without starting or fetching a soundtrack", async ({ page }) => {
  const requests = [];
  page.on("request", request => {
    if (request.url().endsWith(".mp4")) requests.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/play/projects");
  await page.locator("#three-keys").click();
  const player = page.locator("#screening video");
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute("preload", "none");
  await expect(page.locator("#film-warning")).toContainText("flashing");
  // A pending smooth scroll to a track can move the warning offscreen
  // even after the player has focus and the warning initially appears.
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await expect(page.locator("#screening a[data-film]")).toHaveCount(5);
  for (const slug of ["chimera", "irony", "anata", "red-eyes", "right-back"]) {
    const item = page.locator(`a[data-film="${slug}"]`);
    await item.press("Enter");
    await expect(item).toHaveAttribute("aria-current", "true");
    await expect(player).toBeFocused();
    await expect(player).toHaveAttribute("src", `/assets/play/projects/reabd/${slug}.mp4`);
    await expect(player).toHaveAttribute("poster", `/assets/play/projects/reabd/${slug}.jpg`);
    await expect(player).toHaveJSProperty("paused", true);
    await expect(player).toHaveJSProperty("muted", false);
    await expect(player).toHaveJSProperty("readyState", 0);
    await expect(page.locator("#film-warning")).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(requests).toEqual([]);
});

test("VEX rotates only on request and shows the actual display screens", async ({ page }) => {
  const media = [];
  page.on("request", request => {
    if (request.url().includes("/vex/")) media.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/play/projects/pedal-partner");
  const control = page.getByRole("slider", { name: "Turn the pedal" });
  await expect(control).toBeVisible();
  expect(media.some(url => url.endsWith(".wav") || url.endsWith("angle-23.webp"))).toBe(false);
  await control.press("End");
  await expect(control).toHaveAttribute("aria-valuetext", "345°");
  const turned = page.locator('img[src$="angle-23.webp"]');
  await expect(turned).toBeVisible();
  await expect.poll(() => turned.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  const box = await control.boundingBox();
  expect(box.y + box.height).toBeLessThan((await page.locator('label[for="vex-screen"]').boundingBox()).y);
  await expect(page.locator("#night-shift, #refinger, #rooftop audio, #project-note")).toHaveCount(0);
  await page.locator('label[for="vex-screen"]').click();
  await page.locator('label[for="vex-level"]').click();
  await expect(page.locator('img[src$="levelup_banner.png"]')).toBeVisible();
  await page.locator('label[for="vex-object"]').click();
  await expect(turned).toBeVisible();
});

test("Etch and FlowBlock respond to keyboard controls and preserve the selected view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/play/projects/sunrise");
  await page.locator('label[for="etch-split"]').click();
  const divider = page.locator("#rooftop input[type=range]");
  await divider.press("Home");
  await expect(divider).toHaveAttribute("aria-valuetext", "0%");
  await page.locator('label[for="etch-lake"]').click();
  await page.locator('label[for="dense"]').click();
  await expect(divider).toHaveAttribute("aria-valuetext", "0%");
  await expect(page.locator('#rooftop [data-print="dense"]')).toBeVisible();
  await page.goto("/play/projects/orbit");
  const control = page.locator("[data-orbit-scrub]");
  await page.locator('input[name="orbit-side"]:checked').press("ArrowLeft");
  await expect(page.getByText("Clear path", { exact: true })).toBeVisible();
  await page.getByRole("button", {name:"Play the move"}).click();
  await expect.poll(() => control.evaluate(el => el.valueAsNumber)).toBeLessThan(20);
  await page.getByRole("button", {name:"Pause", exact:true}).click();
  await control.press("End");
  await expect(control).toHaveAttribute("data-sky-value", "40");
  await control.press("Home");
  for (let i = 0; i < 20; i++) await control.press("ArrowRight");
  await page.getByRole("button", {name:"Play the move"}).click();
  await page.getByRole("button", {name:"Pause", exact:true}).click();
  expect(await control.evaluate(el => el.valueAsNumber)).toBeGreaterThanOrEqual(20);
  await page.locator('#rooftop a[href="/play/projects/hero-hold"]').first().click();
  await page.locator('label[for="hold-75"]').click();
  await page.locator('label[for="plan-1"]').click();
  await expect(page.locator("#hold-75")).toBeChecked();
  await expect(page.getByText("Timing matches", {exact:false})).toBeVisible();
});

test("Myrient’s handheld changes sections without navigating to a download", async ({ page }) => {
  await page.goto("/play/projects/psp-listings");
  const menu = page.locator('#rooftop fieldset');
  await expect(page.locator('#rooftop [download], #rooftop a[href*="edition="], #psp-directory tbody a')).toHaveCount(0);
  await menu.locator('label[title="Next"]:visible').click();
  await expect(menu.getByText("1,441", { exact: true })).toBeVisible();
  await menu.locator("input:checked").press("ArrowRight");
  await expect(menu.getByText("587.6 MiB", { exact: true })).toBeVisible();
  await menu.locator('label[title="Previous"]:visible').click();
  await expect(menu.getByText("1,441", { exact: true })).toBeVisible();
  await expect(page).toHaveURL("/play/projects/psp-listings");
  await page.locator("#listing-search").fill("Clannad");
  await page.locator("#listing-search").press("Enter");
  await expect(page.locator("#psp-directory tbody tr")).toHaveCount(4);
  await expect(page.locator("#psp-directory")).toContainText("3.03 GiB");
  await page.locator("#listing-search").fill("Clannad Disc");
  await page.locator("#listing-search").press("Enter");
  await expect(page.locator("#psp-directory tbody tr")).toHaveCount(2);
  await expect(page.locator("#psp-directory")).toContainText("2.50 GiB");
});

test("object-first exhibitions fit phone and desktop, with visible titles and keyboard access", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const id of SKYLINE_ORDER) {
    await page.goto("/play/projects/" + id);
    const exhibition = page.locator("[data-exhibition]");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('[data-experience-audio-placement="embedded"]')).toHaveCount(1);
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(exhibition.locator("h1")).toBeInViewport();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: id }).toBeLessThanOrEqual(width);
    }
    const axe = await new AxeBuilder({ page }).include("[data-exhibition]").analyze();
    const findings = axe.violations.filter(({ impact }) => ["serious", "critical"].includes(impact));
    expect.soft(findings.map(({ id, nodes }) => [id, nodes.map(node => node.target)]), id).toEqual([]);
  }
});

test("practice the station dialogue by switching subtitles and filling the gap without JavaScript", async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled: false, viewport: {width: 320, height: 740}});
  try {
    await page.goto("/play/projects/at-the-station");
    const captions = page.locator("#rooftop figcaption p:visible");
    await expect(captions).toHaveCount(2);
    await page.locator('label[for="en"]').click();
    await expect(captions).toHaveText("Where shall we meet?");
    await page.locator('label[for="hide"]').click();
    await expect(captions).toHaveCount(0);
    await page.locator('label[for="particle-0"]').click();
    const result = page.locator("#rooftop fieldset [role=status]");
    await expect(result).toContainText("destination", {useInnerText: true});
    await page.locator("#particle-0").press("ArrowRight");
    await expect(result).toContainText("That’s it", {useInnerText: true});
    await expect(page.locator('#rooftop p[lang=ja]:visible')).toHaveText(/^えき\s*で\s*あいましょう。$/u, {useInnerText: true});
  } finally { await page.close(); }
});

test("tabletop games support every reveal, reset and a shared card without JavaScript", async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled: false, viewport: {width: 360, height: 780}});
  try {
    await page.goto("/play/projects/lantern-crew");
    await page.locator('label[for="inspect-bell"]').click();
    await expect(page.locator('[data-portrait="bell"]')).toBeVisible();
    const totals = page.locator('#rooftop [role="status"] dd:visible');
    await expect(totals).toHaveText(["$16.00", "$8.00", "5", "$8.00"]);
    await page.locator('label[for="lantern-support"]').click();
    await expect(totals).toHaveText(["$16.00", "$11.50", "7", "$4.50"]);
    await page.locator('label[for="lantern-watch"]').click();
    await expect(totals).toHaveText(["$16.00", "$18.25", "8", "$2.25"]);
    await page.locator('label[for="lantern-missing"]').click();
    await expect(totals).toHaveText(["$16.00", "$14.00", "8", "Unknown"]);
    await page.getByRole("link", {name:"Boxjack"}).click();
    const game = page.locator("#rooftop form");
    for (const [owner, count] of Object.entries({blue: 8, red: 7, neutral: 4, assassin: 1})) {
      await expect(game.locator('[data-owner="' + owner + '"]')).toHaveCount(count);
    }
    for (const [tile, outcome] of Object.entries({circle:"miss", pick:"confirm", diamond:"red", peaks:"assassin"})) {
      await game.locator('label[for="namecode-' + tile + '"]').click();
      await expect(game.locator('[data-step="pending"]')).toBeVisible();
      await game.locator('[data-action="' + outcome + '"]').click();
      await expect(game.locator('[data-step="' + outcome + '"]')).toBeVisible();
      await game.locator('button[type="reset"]').click();
      await expect(game.locator('[data-step="clue"]')).toBeVisible();
      await expect(game.locator("input:checked")).toHaveCount(0);
    }
  } finally { await page.close(); }
});

test("guitar demos expose native controls and both chord positions without scripts", async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled: false, viewport: {width:320, height:740}});
  try {
    await page.goto("/play/projects/chord-positions");
    const sound = page.locator('#rooftop audio[preload="none"][controls]:visible');
    await expect(sound).toHaveAttribute("src", /original-1.wav$/);
    await page.locator('label[for$="-high"]').click();
    await page.locator('label[for$="Am7"]').click();
    await expect(sound).toHaveAttribute("src", /moved-4.wav$/);
    await page.getByRole("link", {name:"Toraneko", exact:true}).click();
    await expect(sound).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { await page.close(); }
});

test("guitar demos only request a clip on play and stop the previous part", async ({page}) => {
  const samples = [];
  page.on("request", request => { if (request.url().endsWith(".wav")) samples.push(request.url()); });
  await page.goto("/play/projects/chord-positions");
  await page.locator('label[for$="-high"]').click();
  await page.locator('label[for$="Am7"]').click();
  const play = page.getByRole("button", {name:"Play Am7"});
  await expect(play).toBeVisible();
  await expect(page.locator("#rooftop")).toContainText("C5", {useInnerText:true});
  expect(samples).toEqual([]);
  await play.click();
  await expect(page.getByRole("button", {name:"Pause Am7"})).toBeVisible();
  // Native WebKit media loads can happen outside Playwright's request listener.
  // Check the selected resource and the advancing playback clock in both engines.
  const active = page.locator('#rooftop [data-playing] audio');
  await expect.poll(() => active.evaluate(a => a.currentSrc)).toMatch(/moved-4\.wav$/);
  await expect.poll(() => active.evaluate(a => a.currentTime)).toBeGreaterThan(0);
  await page.locator('label[for$="-open"]').click();
  await expect(play).toBeVisible();
  await expect(page.locator("#rooftop")).toContainText("E4", {useInnerText:true});
  await page.getByRole("link", {name:"Toraneko",exact:true}).click();
  const rack = page.locator("#rooftop audio");
  await expect(rack).toHaveCount(5);
  await page.getByRole("button", {name:"Play Full mix"}).click();
  await expect.poll(() => rack.first().evaluate(a => a.currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", {name:"Play Rhythm guitar"}).click();
  await expect.poll(() => rack.evaluateAll(items => items.map(a => a.paused))).toEqual([true,false,true,true,true]);
  await expect.poll(() => rack.first().evaluate(a => a.currentTime)).toBe(0);
  await page.getByRole("button", {name:"Pause Rhythm guitar"}).click();
  await expect.poll(() => rack.evaluateAll(items => items.every(a => a.paused))).toBeTruthy();
});
