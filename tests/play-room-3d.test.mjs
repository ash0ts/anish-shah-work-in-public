import { rooftopCity } from "../components/play/room-3d/after-dark-city.ts";
import { rooftopAt, rooftopLayout } from "../components/play/room-3d/rooftop-layout.ts";
import { RIG_RENDER_METRICS, AFTER_DARK_METRICS } from "../components/play/room-3d/room-render-metrics.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { stripTypeScriptTypes } from "node:module";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Ray, Scene, SphereGeometry, Texture, Vector3 } from "three";
import { linkPocketRoomPrograms, pocketDrawFence } from "../components/play/room-3d/room-program-handoff.ts";
import { prepareRoomFrame } from "../components/play/room-3d/room-preparation.ts";
import { buildRigRoomMesh, buildRigRoomSteps } from "../components/play/room-3d/rig-room-model.ts";

import {
  collectViteStaticDependencyClosure,
  findViteManifestEntryBySource,
  subtractManifestFiles,
} from "../scripts/lib/vite-manifest-closure.mjs";

import {
  evaluateRoomCapability,
  probeWebGL2InWorker,
  POCKET_ROOM_MINIMUM_VIEWPORT_HEIGHT,
  POCKET_ROOM_MINIMUM_VIEWPORT_WIDTH,
  ROOM_MINIMUM_VIEWPORT_WIDTH,
} from "../components/play/room-3d/room-capability.ts";
import {
  adjacentPocketRoomRotation,
  clampRoomRotation,
  crossedRoomDragThreshold,
  POCKET_ROOM_DRAG_THRESHOLD_PX,
  rotationFromPocketPointerDelta,
  ROOM_DRAG_THRESHOLD_PX,
  rotationFromPointerDelta,
} from "../components/play/room-3d/room-math.ts";
import {
  FISHEYE_FRAME_RENDER_BUDGET,
  ROOM_RENDER_BUDGET,
  ROOM_RENDER_METRICS,
} from "../components/play/room-3d/room-render-metrics.ts";
import { roomApproachEase, roomApproachPoint, ROOM_APPROACH_POSES } from "../components/play/room-3d/room-approach.ts";
import { fitRoomCamera, roomCameraPosition, roomFisheyeResolution, roomSurfaceDpr } from "../components/play/room-3d/room-camera-framing.ts";
import { ROOM_ZOOM_STEPS, stepRoomZoom, zoomFromPinch } from "../components/play/room-platform/room-view.ts";
import {
  createFisheyeHealthState,
  recordCompletedFisheyeFrame,
} from "../components/play/room-3d/room-fisheye-health.ts";
import {
  isCompetingRoomPointer,
  isRoomInteractivePointer,
} from "../components/play/room-3d/room-pointer-policy.ts";
import { resolveRoomRayHit } from "../components/play/room-3d/room-hit-resolution.ts";
import {
  conservativeTravelZoomScale,
  evaluateTravelGlobeCapability,
} from "../components/play/travel/travel-globe-capability.ts";
import {
  countryTexturePixel,
  crossedTravelGlobeDragThreshold,
  latLngToVector3,
  resolveTravelGlobeGesture,
  TRAVEL_GLOBE_COUNTRY_SURFACE_YAW,
  travelGlobeSurfaceLongitudeFromTextureU,
  travelGlobeSurfaceQuaternion,
  travelRegionTripCounts,
  TRAVEL_GLOBE_DRAG_THRESHOLD_PX,
  vector3ToLatLng,
} from "../components/play/travel/travel-globe-math.ts";

const capableEnvironment = {
  viewportWidth: ROOM_MINIMUM_VIEWPORT_WIDTH,
  viewportHeight: 900,
  finePointer: true,
  reducedMotion: false,
  forcedColors: false,
  zoomScale: 1,
  saveData: false,
  documentVisible: true,
  webgl2Available: true,
};
const ROOM_RENDERER_GZIP_OPTIMIZATION_TARGET_BYTES = 225 * 1024;
const ROOM_RENDERER_GZIP_HARD_CEILING_BYTES = 325 * 1024;

test("graphics startup waits for paint, with bounded fallbacks for absent or silent observers", async () => {
  const source = stripTypeScriptTypes(await readFile(new URL("../components/play/room-3d/room-first-paint.ts", import.meta.url), "utf8")).replace("export ", "");
  const load = (globals) => runInNewContext(`${source}; afterRoomFirstPaint`, globals);
  const frames = [];
  await load({ performance: { getEntriesByName: () => [{}] } })();
  const fallback = load({ performance: { getEntriesByName: () => [] }, requestAnimationFrame: cb => frames.push(cb), cancelAnimationFrame() {} });
  let done = false;
  const waiting = fallback().then(() => { done = true; });
  assert.equal(frames.length, 1);
  frames.shift()();
  await Promise.resolve();
  assert.equal(done, false);
  frames.shift()();
  await waiting;
  assert.equal(done, true);

  let observerCallback;
  let timeout;
  let disconnected = 0;
  const observed = load({
    performance: { getEntriesByName: () => [] },
    requestAnimationFrame: cb => frames.push(cb),
    cancelAnimationFrame: () => frames.pop(),
    setTimeout(callback, delay) {
      assert.equal(delay, 1_000);
      timeout = callback;
      return 1;
    },
    clearTimeout() { timeout = undefined; },
    PerformanceObserver: class {
      static supportedEntryTypes = ["paint"];
      constructor(callback) { observerCallback = callback; }
      observe(options) { assert.equal(options.type, "paint"); assert.equal(options.buffered, true); }
      disconnect() { disconnected += 1; }
    },
  });
  done = false;
  const painted = observed().then(() => { done = true; });
  observerCallback({ getEntries: () => [{ name: "first-paint" }] });
  await Promise.resolve();
  assert.equal(done, false);
  observerCallback({ getEntries: () => [{ name: "first-contentful-paint" }] });
  await painted;
  assert.equal(disconnected, 1);
  assert.equal(frames.length, 0);

  assert.equal(timeout, undefined);
  const missingPaint = observed();
  assert.equal(frames.length, 0, "a frame callback cannot race the compositor");
  timeout();
  await missingPaint;
  assert.equal(disconnected, 2);

  const controller = new AbortController();
  const abandoned = observed(controller.signal);
  controller.abort();
  await abandoned;
  assert.equal(disconnected, 3);
  assert.equal(timeout, undefined);
  assert.equal(frames.length, 0);
});

test("the graphics worker keeps only a successful probe context alive for handoff", async () => {
  const source = stripTypeScriptTypes(await readFile(new URL("../components/play/room-3d/room-capability.worker.ts", import.meta.url), "utf8"));
  for (const mode of ["supported", "unavailable", "throws"]) {
    const replies = [];
    let extensionRequests = 0;
    let closed = 0;
    const context = { getExtension() { extensionRequests += 1; throw Error("Driver teardown stalled"); } };
    const scope = {
      postMessage(data) { replies.push(data.supported); },
      close() { closed += 1; },
    };
    runInNewContext(source, {
      OffscreenCanvas: class {
        getContext(kind) {
          assert.equal(kind, "webgl2");
          if (mode === "throws") throw Error("Graphics unavailable");
          if (mode === "unavailable") return null;
          return context;
        }
      },
      self: scope,
    });
    assert.deepEqual(replies, [mode === "throws" ? null : mode === "supported"]);
    assert.equal(extensionRequests, 0, "worker termination owns context cleanup");
    assert.equal(closed, mode === "supported" ? 0 : 1);
    assert.equal(scope.roomProbeContext, mode === "supported" ? context : undefined);
  }
});

test("the off-thread probe terminates immediately for unsupported or malformed replies", async () => {
  for (const [data, verdict] of [[{ supported: false }, "unsupported"], [{ supported: "true" }, "probe-failed"], [null, "probe-failed"]]) {
    let terminated = 0;
    const worker = { onmessage: null, onerror: null, terminate() { terminated += 1; } };
    const result = probeWebGL2InWorker(() => worker);
    const reply = worker.onmessage;
    reply({ data });
    assert.deepEqual(await result, { verdict });
    reply({ data: { supported: true } });
    assert.equal(terminated, 1);
  }
});

test("a successful probe stays live until handoff, cancellation, worker error, or its wall-clock deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const end of ["handoff", "abort", "error", "timeout"]) {
    const controller = new AbortController();
    let terminated = 0;
    const worker = { onmessage: null, onerror: null, terminate() { terminated += 1; } };
    const result = probeWebGL2InWorker(() => worker, 3_000, controller.signal);
    worker.onmessage({ data: { supported: true } });
    const probe = await result;
    assert.equal(probe.verdict, "supported");
    t.mock.timers.tick(3_001);
    assert.equal(terminated, 0, "reply deadline does not kill the active handoff");
    if (end === "handoff") probe.release();
    if (end === "abort") controller.abort();
    if (end === "error") worker.onerror({});
    if (end === "timeout") t.mock.timers.tick(12_000);
    assert.equal(terminated, 1, end);
    probe.release();
    controller.abort();
    assert.equal(terminated, 1, "cleanup is idempotent");
  }
});

test("blocked, failed, stalled, and cancelled graphics workers never claim unsupported hardware", async () => {
  assert.deepEqual(await probeWebGL2InWorker(() => { throw Error("blocked"); }), { verdict: "probe-failed" });
  for (const fail of [true, false]) {
    let terminated = 0;
    const worker = { onmessage: null, onerror: null, terminate() { terminated += 1; } };
    const result = probeWebGL2InWorker(() => worker, 5);
    if (fail) worker.onerror({});
    assert.deepEqual(await result, { verdict: "probe-failed" });
    assert.equal(terminated, 1);
  }
  const controller = new AbortController();
  let terminated = 0;
  const slow = probeWebGL2InWorker(() => ({ onmessage: null, onerror: null, terminate() { terminated += 1; } }), undefined, controller.signal);
  controller.abort();
  assert.deepEqual(await slow, { verdict: "cancelled" });
  assert.equal(terminated, 1);
});

test("a failed graphics worker does not poison the cache for later attempts", async () => {
  const source = stripTypeScriptTypes(await readFile(new URL("../components/play/room-3d/room-capability.ts", import.meta.url), "utf8"))
    .replaceAll("export ", "").replace("import.meta.url", '"https://local.test/room-capability.ts"');
  let workers = 0;
  const prepare = runInNewContext(`${source}; prepareRoomWebGL2Support`, {
    URL, setTimeout, clearTimeout, OffscreenCanvas: class {},
    Worker: class {
      constructor() {
        const first = ++workers === 1;
        queueMicrotask(() => first ? this.onerror() : this.onmessage({ data: { supported: true } }));
      }
      terminate() {}
    },
  });
  assert.equal((await prepare()).verdict, "probe-failed");
  const successful = await prepare();
  assert.equal(successful.verdict, "supported");
  successful.release();
  const cached = await prepare();
  assert.equal(cached.verdict, "supported");
  assert.equal(cached.release, undefined, "only the verdict is cached");
  assert.equal(workers, 2);
});

test("Pocket builds the complete rig before spending a new frame on the facade", (t) => {
  let time = 0;
  t.mock.method(performance, "now", () => time += 4);
  let rig;
  const rigWork = (function* () { rig = yield* buildRigRoomSteps(); })();
  let painted = false;
  const interior = (function* () { painted = true; yield; })();
  const pending = new Set([rigWork, interior]);
  const reference = buildRigRoomMesh();
  for (const device of reference.objects) {
    assert.equal(prepareRoomFrame(pending), true, device.id);
    assert.equal(rig, undefined);
    assert.equal(painted, false);
  }
  assert.equal(prepareRoomFrame(pending), true);
  assert.deepEqual(rig, reference);
  assert.equal(painted, false);
  assert.equal(prepareRoomFrame(pending), true);
  assert.equal(painted, true);
  assert.equal(prepareRoomFrame(pending), true);
  assert.equal(prepareRoomFrame(pending), false);
});

test("Pocket prepares the same skyline across frames and releases an interrupted bake", () => {
  const draws = [];
  let disposals = 0;
  const previous = {};
  let active = previous;
  let warmed;
  let passDisposals = 0;
  const renderer = {
    compile(samples) {
      assert.notEqual(active, previous);
      warmed = active;
      warmed.addEventListener("dispose", () => { passDisposals++; });
      samples.children[0].geometry.addEventListener("dispose", () => { disposals++; });
    },
    getContext: () => ({ getExtension: () => null }),
    info: { programs: [] },
    getRenderTarget: () => active,
    setRenderTarget: target => { active = target; },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor: color => color,
    getClearAlpha: () => 1,
    setClearColor() {}, clear() {}, initRenderTarget() {}, copyTextureToTexture() {},
    render(scene) {
      if (warmed) assert.equal(active, warmed);
      const { geometry } = scene.children.at(-1);
      assert.ok(geometry.boundingSphere?.radius > 0);
      const hash = createHash("sha256");
      for (const attribute of [geometry.attributes.position, geometry.attributes.color, geometry.index]) {
        hash.update(attribute.array);
      }
      draws.push(hash.digest("hex"));
    },
  };
  // Unlit slots exercise the facades and window transforms without a DOM canvas.
  const direct = rooftopCity(renderer, true, 390, 686, []);
  const startup = { current: null };
  const staged = rooftopCity(renderer, true, 390, 686, [], startup);
  let frames = 0;
  while (!startup.current.next().done) {
    assert.equal(active, previous);
    assert.equal(draws.length, 1);
    assert.ok(++frames < 60);
  }
  assert.ok(frames > 3);
  assert.equal(active, previous);
  assert.equal(draws.length, 2);
  assert.equal(draws[1], draws[0]);
  assert.deepEqual(staged.windows, direct.windows);
  assert.equal(disposals, 1);

  const interrupted = rooftopCity(renderer, true, 390, 686, [], startup);
  for (let frame = 0; frame < frames; frame++) startup.current.next();
  startup.current.return();
  assert.equal(disposals, 2);
  assert.equal(passDisposals, 2);
  assert.equal(active, previous);
  assert.equal(draws.length, 2);

  // Unmounting after GPU submission must release the fence and render pass
  // without waiting for the GPU or issuing another draw.
  let deleted = 0;
  renderer.getContext = () => ({
    getExtension: () => null, fenceSync: () => ({}), flush() {},
    deleteSync() { deleted++; },
  });
  const submitted = rooftopCity(renderer, true, 390, 686, [], startup);
  for (let frame = 0; frame <= frames; frame++) assert.equal(startup.current.next().done, false);
  assert.equal(draws.length, 3);
  assert.equal(passDisposals, 2);
  startup.current.return();
  assert.equal(deleted, 1);
  assert.equal(passDisposals, 3);
  assert.equal(disposals, 3);
  for (const city of [direct, staged, interrupted, submitted]) city.target.dispose();
});

test("Pocket checks submitted startup frames without blocking the browser", () => {
  const sync = {};
  let result = 1;
  const calls = [];
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 7, TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2,
    fenceSync(condition, flags) { calls.push([condition, flags]); return sync; },
    flush() { calls.push("flush"); },
    clientWaitSync(handle, flags, timeout) {
      assert.equal(handle, sync);
      assert.deepEqual([flags, timeout], [0, 0]);
      return result;
    },
    deleteSync(handle) { assert.equal(handle, sync); calls.push("dispose"); },
  };
  const fence = pocketDrawFence(gl);
  assert.equal(fence.ready(), false);
  result = 3;
  assert.equal(fence.ready(), true);
  fence.dispose();
  assert.deepEqual(calls, [[7, 0], "flush", "dispose"]);
  assert.equal(pocketDrawFence({}), null);
  assert.equal(pocketDrawFence({ fenceSync: () => null }), null);
  const failed = pocketDrawFence(gl);
  result = 2;
  assert.throws(() => failed.ready(), /Room draw failed/);
  failed.dispose();
});

test("Pocket uploads the visible atlas once before checking each linked program on its own frame", () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const texture = new Texture();
  const atlas = new MeshBasicMaterial({ map: texture });
  const rig = new MeshBasicMaterial({ vertexColors: true });
  const geometry = new BoxGeometry();
  const invisible = new Group();
  invisible.visible = false;
  invisible.add(new Mesh(geometry, new MeshBasicMaterial({ map: new Texture() })));
  scene.add(new Mesh(geometry, atlas), new Mesh(geometry, atlas), new Mesh(geometry, rig), invisible);
  const setup = (parallel) => {
    let finished = false;
    const reflected = [];
    const uploads = [];
    const programs = [0, 1].map(index => ({
      program: {},
      getUniforms() { reflected.push(index); },
    }));
    const context = {
      getExtension(name) {
        assert.equal(name, "KHR_parallel_shader_compile");
        return parallel ? { COMPLETION_STATUS_KHR: 0x91b1 } : null;
      },
      getProgramParameter(program, property) {
        assert.ok(parallel);
        assert.ok(programs.some(candidate => candidate.program === program));
        assert.equal(property, 0x91b1);
        return finished;
      },
    };
    const linked = linkPocketRoomPrograms({
      compile(samples, view, target) {
        assert.deepEqual(samples.children.map(mesh => mesh.material), [atlas, rig]);
        assert.ok(samples.children.every(mesh => mesh.geometry === geometry));
        assert.equal(view, camera);
        assert.equal(target, scene);
      },
      getContext: () => context,
      initTexture(map) { uploads.push(map); },
      info: { programs },
    }, scene, camera);
    assert.deepEqual(uploads, []);
    assert.equal(linked(), false);
    assert.deepEqual(uploads, [texture]);
    assert.deepEqual(reflected, []);
    return { linked, reflected, finish: () => { finished = true; } };
  };
  const parallel = setup(true);
  assert.equal(parallel.linked(), false);
  assert.deepEqual(parallel.reflected, []);
  parallel.finish();
  assert.equal(parallel.linked(), false);
  assert.deepEqual(parallel.reflected, [0]);
  assert.equal(parallel.linked(), false);
  assert.equal(parallel.linked(), true);
  assert.deepEqual(parallel.reflected, [0, 1]);
  const sequential = setup(false);
  assert.equal(sequential.linked(), false);
  assert.deepEqual(sequential.reflected, [0]);
  assert.equal(sequential.linked(), false);
  assert.equal(sequential.linked(), true);
  assert.deepEqual(sequential.reflected, [0, 1]);
});

test("room capability fails closed for every ineligible environment", () => {
  assert.deepEqual(evaluateRoomCapability(capableEnvironment), {
    eligible: true,
    tier: "desktop-fisheye",
    reasons: [],
  });

  const cases = [
    [
      "viewportWidth",
      POCKET_ROOM_MINIMUM_VIEWPORT_WIDTH - 1,
      "narrow-viewport",
    ],
    ["reducedMotion", true, "reduced-motion"],
    ["forcedColors", true, "forced-colors"],
    ["zoomScale", 2, "zoomed"],
    ["saveData", true, "save-data"],
    ["documentVisible", false, "document-hidden"],
    ["webgl2Available", false, "webgl2-unavailable"],
  ];

  for (const [key, value, reason] of cases) {
    const result = evaluateRoomCapability({
      ...capableEnvironment,
      [key]: value,
    });
    assert.equal(result.eligible, false);
    assert.equal(result.tier, "static");
    assert.deepEqual(result.reasons, [reason]);
  }

  assert.deepEqual(
    evaluateRoomCapability({
      ...capableEnvironment,
      viewportWidth: 390,
      viewportHeight: 844,
      finePointer: false,
    }),
    { eligible: true, tier: "pocket", reasons: [] },
  );

  assert.deepEqual(
    evaluateRoomCapability({ ...capableEnvironment, finePointer: false }),
    { eligible: true, tier: "pocket", reasons: [] },
  );

  assert.deepEqual(
    evaluateRoomCapability({
      ...capableEnvironment,
      viewportWidth: 390,
      viewportHeight: POCKET_ROOM_MINIMUM_VIEWPORT_HEIGHT - 1,
      finePointer: false,
    }),
    { eligible: false, tier: "static", reasons: ["narrow-viewport"] },
  );

  assert.deepEqual(
    evaluateRoomCapability({
      ...capableEnvironment,
      viewportHeight: POCKET_ROOM_MINIMUM_VIEWPORT_HEIGHT - 1,
    }),
    { eligible: true, tier: "desktop-fisheye", reasons: [] },
    "A short desktop window keeps the existing desktop room",
  );
});

test("room pointer math preserves the eight-pixel click dead zone", () => {
  assert.equal(
    crossedRoomDragThreshold([0, 0], [ROOM_DRAG_THRESHOLD_PX, 0]),
    false,
  );
  assert.equal(
    crossedRoomDragThreshold([0, 0], [ROOM_DRAG_THRESHOLD_PX + 0.01, 0]),
    true,
  );
});

test("Pocket releases keep intermediate angles and buttons advance to the next authored view", () => {
  assert.equal(
    crossedRoomDragThreshold(
      [0, 0],
      [POCKET_ROOM_DRAG_THRESHOLD_PX, 0],
      POCKET_ROOM_DRAG_THRESHOLD_PX,
    ),
    false,
  );
  assert.deepEqual(rotationFromPocketPointerDelta({ x: 4, y: 0 }, 80, 90), {
    x: 7,
    y: 12,
  });
  const partial = rotationFromPocketPointerDelta({ x: 3, y: 0 }, -35, 0);
  assert.deepEqual(partial, { x: 3, y: -7 });
  assert.deepEqual(adjacentPocketRoomRotation(partial, 1), { x: 3, y: 0 });
  assert.deepEqual(adjacentPocketRoomRotation(partial, -1), { x: 3, y: -12 });
  assert.deepEqual(adjacentPocketRoomRotation({ x: 0, y: 0 }, -1), {
    x: 0,
    y: -12,
  });
  assert.deepEqual(adjacentPocketRoomRotation({ x: 0, y: 12 }, 1), {
    x: 0,
    y: 12,
  });
});

test("desktop detail stays sharp within the physical cube face budget", () => {
  for (const [w, h] of [[1100, 650], [1440, 900], [1920, 1080], [3840, 2160]]) {
    const dpr = roomSurfaceDpr(w, h, 2, false);
    const physical = roomFisheyeResolution(w, h, dpr) * dpr;
    assert.ok(physical > 640 * dpr && physical <= 1024.0001);
  }
  assert.ok(roomFisheyeResolution(1100, 650, .6) * .6 < 1024);
});

test("room zoom steps and pinch stay bounded; fitting doesn't enlarge the GPU budget", () => {
  for (const [index, step] of ROOM_ZOOM_STEPS.entries()) {
    assert.equal(stepRoomZoom(step, 1), ROOM_ZOOM_STEPS[Math.min(3, index + 1)]);
    assert.equal(stepRoomZoom(step, -1), ROOM_ZOOM_STEPS[Math.max(0, index - 1)]);
  }
  assert.equal(stepRoomZoom(1.35, 1), 1.4);
  assert.equal(stepRoomZoom(1.35, -1), 1.2);
  assert.equal(zoomFromPinch(1, 40, 80), 1.6);
  assert.equal(zoomFromPinch(1.6, 80, 40), 1);
  assert.equal(zoomFromPinch(1.2, 0, 0), 1.2);
  for (const [projection, width, height, pixelBudget, dprMax] of [
    ["pocket-perspective", 914, 644, 650_000, 1.15],
    ["pocket-perspective", 372, 667, 650_000, 1.15],
    ["fisheye", 1398, 739, 1_225_000, 1.25],
    ["wide-perspective", 1878, 907, 1_225_000, 1.25],
  ]) {
    const fit = fitRoomCamera(projection, width, height);
    const initial = roomCameraPosition(fit, 1);
    const near = roomCameraPosition(fit, 1.6);
    assert.ok(initial.distanceTo(fit.target) > near.distanceTo(fit.target));
    assert.ok(near.distanceTo(fit.target) >= fit.nearDistance - 0.0001);
    assert.ok(near.clone().sub(fit.target).normalize().distanceTo(fit.back) < 0.0001);
    const dpr = roomSurfaceDpr(width, height, 3, projection === "pocket-perspective");
    assert.ok(dpr > 0 && dpr <= dprMax);
    assert.ok(width * height * dpr ** 2 <= pixelBudget + 1);
  }
});

test("travel globe math preserves geography and the eight-pixel drag threshold", () => {
  for (const [lat, lng] of [
    [0, 0],
    [40.7, -74],
    [-33.9, 151.2],
    [64.1, -21.9],
  ]) {
    const roundTrip = vector3ToLatLng(latLngToVector3(lat, lng));
    assert.ok(Math.abs(roundTrip.lat - lat) < 0.000_001);
    assert.ok(Math.abs(roundTrip.lng - lng) < 0.000_001);
  }
  assert.equal(
    crossedTravelGlobeDragThreshold(
      [0, 0],
      [TRAVEL_GLOBE_DRAG_THRESHOLD_PX, 0],
    ),
    false,
  );
  assert.equal(
    crossedTravelGlobeDragThreshold(
      [0, 0],
      [TRAVEL_GLOBE_DRAG_THRESHOLD_PX + 0.01, 0],
    ),
    true,
  );
  for (let index = 0; index < 20; index += 1) {
    assert.deepEqual(
      resolveTravelGlobeGesture(
        false,
        [index, index * 2],
        [index + TRAVEL_GLOBE_DRAG_THRESHOLD_PX + 1, index * 2],
      ),
      { dragged: true, suppressSelection: true },
      `pin-origin drag ${index + 1} must cross the shared selection guard`,
    );
  }
  assert.deepEqual(countryTexturePixel(90, -180, 1024, 512), [0, 0]);
  assert.deepEqual(countryTexturePixel(-90, 179.999, 1024, 512), [1023, 511]);
});

test("travel globe country surface aligns the rendered map with pins and click decoding", () => {
  // Three SphereGeometry places the texture's prime meridian 90 degrees east
  // of the geographic +Z meridian used by pins and CPU click sampling. Rotate
  // only that UV-bearing surface so every equirectangular longitude lands on
  // its matching geographic point.
  assert.equal(TRAVEL_GLOBE_COUNTRY_SURFACE_YAW, -Math.PI / 2);
  for (const longitude of [-180, 0, -74.006, 139.6917, 179.999, 180]) {
    const textureU = (longitude + 180) / 360;
    const rendered = travelGlobeSurfaceLongitudeFromTextureU(textureU);
    assert.ok(Math.abs(rendered - longitude) < 0.000_001);
  }

  const tokyo = latLngToVector3(35.6762, 139.6503).normalize();
  const haloNormal = new Vector3(0, 0, 1).applyQuaternion(
    travelGlobeSurfaceQuaternion(35.6762, 139.6503),
  );
  assert.ok(haloNormal.distanceTo(tokyo) < 0.000_001);
});

test("travel region counts remain scoped to the selected country", () => {
  const counts = travelRegionTripCounts(
    [
      {
        places: [
          { countryCode: "US", admin1Code: "13" },
          { countryCode: "US", admin1Code: "13" },
        ],
      },
      { places: [{ countryCode: "JP", admin1Code: "13" }] },
      { places: [{ countryCode: "US", admin1Code: "CA" }] },
    ],
    "US",
  );
  assert.deepEqual([...counts], [["13", 1], ["CA", 1]]);
});

test("travel globe capability keeps complete accessibility fallbacks", () => {
  const capable = {
    reducedMotion: false,
    forcedColors: false,
    saveData: false,
    zoomScale: 1,
    webgl2Available: true,
  };
  assert.deepEqual(evaluateTravelGlobeCapability(capable), {
    eligible: true,
    reasons: [],
  });
  for (const [key, value, reason] of [
    ["reducedMotion", true, "reduced-motion"],
    ["forcedColors", true, "forced-colors"],
    ["saveData", true, "save-data"],
    ["zoomScale", 2, "high-zoom"],
    ["webgl2Available", false, "webgl2-unavailable"],
  ]) {
    assert.deepEqual(evaluateTravelGlobeCapability({ ...capable, [key]: value }), {
      eligible: false,
      reasons: [reason],
    });
  }
  assert.equal(
    conservativeTravelZoomScale({
      visualScale: 1,
      outerWidth: 1440,
      innerWidth: 720,
      coarsePrimaryPointer: false,
    }),
    2,
  );
  assert.equal(
    conservativeTravelZoomScale({
      visualScale: 1,
      outerWidth: 780,
      innerWidth: 390,
      coarsePrimaryPointer: true,
    }),
    1,
  );
  assert.equal(
    conservativeTravelZoomScale({
      visualScale: 2.5,
      outerWidth: 780,
      innerWidth: 390,
      coarsePrimaryPointer: true,
    }),
    2.5,
  );
});

test("Postcard Planet is demand-driven, pixel-bordered, and semantically navigable", async () => {
  const [planet, stage, gate, noScriptAtlas] = await Promise.all([
    readFile(
      new URL("../components/play/travel/PostcardPlanet.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../components/play/travel/TravelGlobeStage.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../components/play/travel/TravelGlobeGate.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../components/play/travel/TravelNoScriptAtlas.tsx", import.meta.url),
      "utf8",
    ),
  ]);

  assert.match(stage, /frameloop="demand"/);
  assert.match(stage, /dpr=\{\[1, 1\.5\]\}/);
  assert.match(stage, /idTexel/);
  assert.match(stage, /countryEdge = step\(0\.5 \/ 255\.0, neighborDelta\)/);
  assert.match(stage, /mix\(shaded, borderInk, countryEdge \* 0\.82\)/);
  assert.match(stage, /resolveTravelGlobeGesture/);
  assert.match(stage, /webglcontextlost/);
  assert.match(stage, /lostpointercapture/);
  assert.match(stage, /visibilitychange/);
  assert.match(stage, /if \(material && sampler && readyFrames\.current < 2\)/);
  assert.match(stage, /onTextureFailure/);
  assert.match(stage, /const PIN_HIT_RADIUS = 0\.1;/);
  assert.match(stage, /const PIN_VISUAL_RADIUS = 0\.035;/);
  assert.match(
    stage,
    /const PIN_VISUAL_SCALE = PIN_VISUAL_RADIUS \/ PIN_HIT_RADIUS;/,
  );
  assert.match(stage, /position \* \$\{PIN_VISUAL_SCALE\.toFixed\(2\)\}/);
  assert.match(stage, /<sphereGeometry args=\{\[PIN_HIT_RADIUS, 8, 6\]\}/);
  assert.match(
    stage,
    /rotation=\{\[0, TRAVEL_GLOBE_COUNTRY_SURFACE_YAW, 0\]\}/,
  );
  assert.match(stage, /quaternion=\{selectedPlaceMarker\.quaternion\}/);
  assert.match(stage, /data-travel-globe-hovered-place/);
  assert.match(stage, /if \(pinching\.current\) \{[\s\S]*?cancelGesture\(\)/);
  assert.match(
    stage,
    /<group[\s\S]*?onPointerCancel=\{cancelDrag\}[\s\S]*?onPointerDown=\{startDrag\}[\s\S]*?onPointerMove=\{drag\}[\s\S]*?onPointerUp=\{endDrag\}/,
  );
  assert.equal((stage.match(/if \(consumeSelectionSuppression\(\)\)/g) ?? []).length, 1);
  assert.match(stage, /pressedPlaceId\.current === place\.id/);
  assert.doesNotMatch(stage, /hoveredPlaceId\.current === place\.id/);
  assert.match(stage, /pointer-up ray intersects[\s\S]*?recorded pointer-down identity/);
  assert.match(stage, /if \(shouldSelect\) onSelectPlace\(place\.id\)/);
  assert.match(stage, /boundaryLayers\(admin1, atlas, selectedRegionCode\)/);
  assert.match(stage, /"selected", SELECTED_REGION/);
  assert.match(stage, /count >= 3[\s\S]*?"3\+"/);
  assert.doesNotMatch(stage, /onWheel|wheel|OrbitControls|autoRotate/);
  assert.doesNotMatch(stage, /wireframe/);
  assert.match(planet, /data-travel-atlas-back/);
  assert.match(planet, /data-travel-place-inspector/);
  assert.match(planet, /geography\.countries\.map/);
  assert.match(planet, /tripCount: 0/);
  assert.match(planet, />World<\/button>/);
  assert.match(planet, /aria-label="Reset globe view"/);
  assert.match(planet, /Map boundaries from/);
  assert.match(planet, /Natural Earth/);
  assert.match(planet, /handleGlobeFailure/);
  assert.match(planet, /restoreDirectoryFocus/);
  assert.match(planet, /<img/);
  assert.doesNotMatch(planet, /Canvas|TextureLoader|from "three"/);
  assert.match(gate, /requestAnimationFrame/);
  assert.doesNotMatch(gate, /innerWidth\s*(?:<|>)|pointer: fine|hover: hover/);
  assert.match(noScriptAtlas, /<noscript>/);
  assert.match(noScriptAtlas, /Published travel countries/);
  assert.match(noScriptAtlas, /const pathname = `\/play\/travel\/trips\/\$\{slug\}`/);
  assert.match(noScriptAtlas, /href=\{tripHref\(trip\.slug, previewFixture\)\}/);
});

test("room pointer policy reserves WebGL gestures for one mouse or pen", () => {
  assert.equal(isRoomInteractivePointer("mouse"), true);
  assert.equal(isRoomInteractivePointer("pen"), true);
  assert.equal(isRoomInteractivePointer("touch"), false);
  assert.equal(isRoomInteractivePointer("touch", true), true);
  assert.equal(isRoomInteractivePointer(""), false);
  assert.equal(isCompetingRoomPointer(null, 2), false);
  assert.equal(isCompetingRoomPointer(2, 2), false);
  assert.equal(isCompetingRoomPointer(2, 3), true);
});

test("room hit resolution accepts only the nearest unoccluded object", () => {
  const material = new MeshBasicMaterial();
  const geometry = new BoxGeometry(1, 1, 1);
  const target = new Mesh(geometry, material);
  target.position.z = -4;
  target.userData.roomObjectId = "watch";
  target.updateMatrixWorld(true);

  const occluder = new Mesh(geometry, material);
  occluder.position.z = -2;
  occluder.userData.roomOccluder = true;
  occluder.updateMatrixWorld(true);

  const ray = new Ray(new Vector3(0, 0, 0), new Vector3(0, 0, -1));
  assert.equal(resolveRoomRayHit(ray, [target], []), "watch");
  assert.equal(resolveRoomRayHit(ray, [target], [occluder]), null);

  occluder.position.z = -6;
  occluder.updateMatrixWorld(true);
  assert.equal(resolveRoomRayHit(ray, [target], [occluder]), "watch");

  geometry.dispose();
  material.dispose();
});

test("rays hit the grouped globe on its surface and hit the Music player through the gap beside its stand", () => {
  const material = new MeshBasicMaterial();
  const ballGeometry = new SphereGeometry(.5);
  const standGeometry = new BoxGeometry(.16, .7, .16);
  const playerGeometry = new BoxGeometry(1.4, 1.8, .3);
  const globe = new Group();
  globe.position.z = -2;
  globe.userData.roomObjectId = "travel";
  const ball = new Mesh(ballGeometry, material);
  const stand = new Mesh(standGeometry, material);
  ball.position.y = .8;
  stand.position.y = .35;
  globe.add(ball, stand);
  globe.updateMatrixWorld(true);
  const player = new Mesh(playerGeometry, material);
  player.position.set(0, .7, -4);
  player.userData.roomObjectId = "listen";
  player.updateMatrixWorld(true);
  const hitAt = (x, y) => resolveRoomRayHit(
    new Ray(new Vector3(x, y, 0), new Vector3(0, 0, -1)), [player, globe], [],
  );
  try {
    assert.equal(hitAt(.35, .2), "listen");
    assert.equal(hitAt(.35, .8), "travel");
    assert.equal(hitAt(0, .2), "travel");
  } finally {
    ballGeometry.dispose();
    standGeometry.dispose();
    playerGeometry.dispose();
    material.dispose();
  }
});

test("room presentation rotation clamps to reviewed bounds", () => {
  assert.deepEqual(clampRoomRotation({ x: -100, y: 100 }), {
    x: -7,
    y: 12,
  });
  assert.deepEqual(rotationFromPointerDelta({ x: 0, y: 0 }, 1000, 1000), {
    x: 7,
    y: 12,
  });
});

test("room renderer remains demand-driven and first-party", async () => {
  const [stage, objects, controller] = await Promise.all([
    readFile(
      new URL("../components/play/room-3d/RoomStage.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL(
        "../components/play/room-3d/DioramaObjects.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../components/play/room-3d/RoomInteractionController.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);

  assert.match(stage, /frameloop="demand"/);
  assert.match(stage, /dpr=\{surface\.dpr\}/);
  assert.match(stage, /useRoomSurface\(false\)/);
  const scene = await readFile(new URL("../components/play/room-3d/RoomScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /<RoomViewCamera[\s\S]*zoom=\{zoom\}/);
  assert.match(scene, /<AfterDarkSky projection=\{projection\}/);
  assert.match(scene, /<AfterDarkInterior \/>/);
  assert.match(stage, /<RoomScene[\s\S]*projection=\{projection\}/);
  assert.match(stage, /data-projection=\{projection\}/);
  assert.match(stage, /fov: ROOM_CAMERA_FRAMING\.desktop\.fov/);
  assert.match(stage, /position: \[\.\.\.ROOM_CAMERA_FRAMING\.desktop\.position\]/);
  const { ROOM_CAMERA_FRAMING } = await import("../components/play/room-3d/room-camera-framing.ts");
  assert.equal(ROOM_CAMERA_FRAMING.desktop.fov, 46);
  assert.equal(ROOM_CAMERA_FRAMING.pocket.fov, 44);
  for (const camera of Object.values(ROOM_CAMERA_FRAMING)) {
    assert.equal(camera.position.length, 3);
    assert.equal(camera.target.length, 3);
    assert.ok([...camera.position, ...camera.target].every(Number.isFinite));
    assert.ok(camera.position[2] > camera.target[2]);
  }
  assert.match(stage, /setClearColor\(ROOM_PALETTE\.backdrop, 1\)/);
  assert.match(stage, /function ResponsiveFisheye/);
  assert.match(stage, /key=\{sizeKey\}/);
  assert.match(stage, /<ResponsiveFisheye>\{roomScene\}<\/ResponsiveFisheye>/);
  assert.match(stage, /resolution=\{roomFisheyeResolution\(width, height, dpr\)\}/);
  assert.match(stage, /segments=\{32\}/);
  assert.match(stage, /zoom=\{ROOM_FISHEYE_LENS\}/);
  assert.match(stage, /<FisheyeFrameMonitor/);
  assert.match(stage, /"fisheye" \| "wide-perspective"/);
  assert.match(stage, /sessionStorage\.setItem\(FISHEYE_SESSION_DOWNGRADE_KEY/);
  assert.match(stage, /ROOM_OBJECT_BY_ID\[selectedId\]\.approachPoseId/);
  assert.match(stage, /webglcontextlost/);
  assert.match(stage, /failIfMajorPerformanceCaveat: true/);
  assert.doesNotMatch(`${stage}\n${objects}`, /https?:\/\//);
  assert.match(objects, /setMeshoptDecoder\(MeshoptDecoder\)/);

  assert.match(objects, /objectIds\.map/);
  assert.match(controller, /crossedRoomDragThreshold/);
  assert.match(controller, /isRoomInteractivePointer/);
  assert.match(controller, /isCompetingRoomPointer/);
  assert.match(controller, /visibilitychange/);
  assert.match(controller, /onLostPointerCapture/);
  assert.match(controller, /target instanceof Element/);
  assert.match(controller, /onRotationPreview\(nextView\)/);
  assert.match(controller, /onRotationCommit\(current\.latestView\)/);
  assert.match(controller, /resumeHoverFromRelease/);
  assert.match(controller, /usePathname/);
  assert.match(controller, /resolveRoomRayHit/);
  assert.doesNotMatch(controller, /onClick=/);
  assert.match(objects, /roomOccluder = true/);
  assert.match(objects, /manifest\.occluders\.map/);
  assert.match(objects, /registerOccluder=\{registerOccluder\}/);
  const manifest = JSON.parse(await readFile(new URL("../components/play/room-3d/diorama.generated.json", import.meta.url)));
  assert.equal(manifest.occluders.length, 3);
  for (const occluder of manifest.occluders) {
    assert.ok(occluder.position.every(Number.isFinite));
    assert.ok(occluder.size.every(size => Number.isFinite(size) && size > 0));
  }
  assert.equal(FISHEYE_FRAME_RENDER_BUDGET.cubemapFaces, 6);
  assert.ok(
    FISHEYE_FRAME_RENDER_BUDGET.actualDrawCalls >
      ROOM_RENDER_BUDGET.visibleDrawCalls,
  );
});

test("pocket renderer is a separate intent-loaded perspective stage", async () => {
  const [runtime, runtimeStyles, overviewStyles, pocket, desktop] = await Promise.all([
    readFile(
      new URL(
        "../components/play/room-platform/RoomRuntime.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../components/play/room-platform/RoomRuntime.module.css",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../components/play/room-platform/RoomOverview.module.css",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL("../components/play/room-3d/PocketRoomStage.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../components/play/room-3d/RoomStage.tsx", import.meta.url),
      "utf8",
    ),
  ]);

  assert.match(runtime, /import\("\.\.\/room-3d\/PocketRoomStage"\)/);
  assert.match(runtime, /import\("\.\.\/room-3d\/RoomStage"\)/);
  assert.match(runtime, /capability\.tier === "pocket"/);
  assert.match(runtime, /readyCapability === capability/);
  assert.doesNotMatch(runtime, /animate\(|setPocketEntryPhase/);
  assert.match(runtime, /data-pocket-entry-phase/);
  assert.match(runtimeStyles, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
  assert.doesNotMatch(runtimeStyles, /pocket-dock-rise|480px/);
  assert.match(overviewStyles, /@media \(max-width: 900px\)/);
  assert.match(overviewStyles, /min-height: 43svh/);
  assert.match(pocket, /data-projection="pocket-perspective"/);
  assert.match(pocket, /dpr=\{surface\.dpr\}/);
  assert.match(pocket, /useRoomSurface\(true\)/);
  assert.match(pocket, /<RoomScene[\s\S]*projection="pocket-perspective"[\s\S]*zoom=\{zoom\}/);
  assert.match(pocket, /frameloop="demand"/);
  assert.match(pocket, /presentation="pocket"/);
  assert.match(pocket, /failIfMajorPerformanceCaveat: true/);
  assert.match(pocket, /duration > 33/);
  assert.match(pocket, /}, 450\)/);
  assert.match(pocket, /}, 520\)/);
  assert.doesNotMatch(pocket, /Fisheye|postprocessing|OrbitControls/);
  assert.match(desktop, /<ResponsiveFisheye>/);
});

test("the first Play render keeps overview styles and copy on the server side of the entry boundary", async () => {
  const read = (file) => readFile(new URL(`../components/play/room-platform/${file}.tsx`, import.meta.url), "utf8");
  const [overview, entry, provider] = await Promise.all([
    read("RoomOverview"), read("RoomEntryControl"), read("RoomExperienceProvider"),
  ]);
  assert.match(overview, /RoomOverview\.module\.css/);
  assert.match(overview, /messages=\{entryMessages\} classes=\{entryClasses\}/);
  assert.doesNotMatch(entry, /RoomOverview\.module\.css|@\/lib\/copy/);
  assert.doesNotMatch(provider, /room-registry|@\/lib\/copy/);
  assert.match(provider, /announcementLabels\[activeRouteObject\]/);
});

test("fisheye health ignores warmup and downgrades only after sustained misses", () => {
  let state = createFisheyeHealthState();
  for (const duration of [90, 80, 70, 60]) {
    ({ state } = recordCompletedFisheyeFrame(state, duration));
  }
  assert.equal(state.samples.length, 0);

  for (const duration of [16, 18, 60, 17, 19]) {
    const result = recordCompletedFisheyeFrame(state, duration);
    state = result.state;
    assert.equal(result.downgrade, false);
  }

  state = createFisheyeHealthState();
  for (const duration of [16, 16, 16, 16, 40, 42]) {
    ({ state } = recordCompletedFisheyeFrame(state, duration));
  }
  const degraded = recordCompletedFisheyeFrame(state, 41);
  assert.equal(degraded.downgrade, true);
  assert.equal(
    recordCompletedFisheyeFrame(degraded.state, 90).downgrade,
    false,
  );

  state = createFisheyeHealthState();
  for (const duration of [16, 16, 16, 16, 55]) {
    ({ state } = recordCompletedFisheyeFrame(state, duration));
  }
  assert.equal(recordCompletedFisheyeFrame(state, 56).downgrade, true);
});

test("the static room poster is first-party, content-hashed, and bounded", async () => {
  const [overview, runtime] = await Promise.all([
    readFile(
      new URL(
        "../components/play/room-platform/RoomOverview.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../components/play/room-platform/RoomRuntime.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);
  // One SSR poster remains usable through startup; the runtime must not mount
  // another late image. Validate every actual variant, not old pinned names.
  assert.doesNotMatch(runtime, /my-room-2001-neutral|RoomPosterFallback/);
  const filenames = [...new Set([...overview.matchAll(
    /\/assets\/play\/(my-room-2001-neutral(?:-mobile)?\.[a-f0-9]{12}\.(?:avif|webp))/g,
  )].map((match) => match[1]))];
  assert.equal(filenames.length, 4, "The poster needs desktop/mobile AVIF and WebP");
  for (const variant of ["neutral.", "neutral-mobile."]) {
    for (const extension of [".avif", ".webp"]) {
      assert.equal(filenames.filter((name) => name.includes(variant) && name.endsWith(extension)).length, 1);
    }
  }
  for (const filename of filenames) {
    const url = new URL(`../public/assets/play/${filename}`, import.meta.url);
    const [bytes, metadata] = await Promise.all([readFile(url), stat(url)]);
    const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    assert.ok(filename.includes(`.${digest}.`));
    assert.ok(metadata.size <= 200_000);
  }

  assert.match(overview, /<picture>/);
  assert.match(overview, /alt=""/);
  assert.match(overview, /fetchPriority="high"/);
  assert.equal((overview.match(/rel="preload" as="image"/g) ?? []).length, 2);
  assert.match(overview, /media="\(min-width: 768px\)"/);
  assert.match(overview, /media="\(max-width: 767px\)"/);
  assert.doesNotMatch(overview, /https?:\/\//);
});

test("Vite manifest closure traversal includes transitive static files once", () => {
  const manifest = {
    "src/RoomStage.tsx": {
      file: "assets/RoomStage.js",
      src: "src/RoomStage.tsx",
      imports: ["_three.js", "_shared.js"],
      dynamicImports: ["src/OptionalInspector.tsx"],
      css: ["assets/RoomStage.css"],
    },
    "_three.js": {
      file: "assets/three.js",
      imports: ["_shared.js"],
    },
    "_shared.js": {
      file: "assets/shared.js",
      assets: ["assets/shared.bin"],
    },
    "src/OptionalInspector.tsx": {
      file: "assets/OptionalInspector.js",
    },
  };
  const entryKey = findViteManifestEntryBySource(
    manifest,
    "src/RoomStage.tsx",
  );
  const closure = collectViteStaticDependencyClosure(manifest, entryKey);

  assert.deepEqual([...closure.entryKeys].sort(), [
    "_shared.js",
    "_three.js",
    "src/RoomStage.tsx",
  ]);
  assert.deepEqual([...closure.files].sort(), [
    "assets/RoomStage.css",
    "assets/RoomStage.js",
    "assets/shared.bin",
    "assets/shared.js",
    "assets/three.js",
  ]);
  assert.deepEqual(
    [...subtractManifestFiles(closure.files, new Set(["assets/shared.js"]))]
      .sort(),
    [
      "assets/RoomStage.css",
      "assets/RoomStage.js",
      "assets/shared.bin",
      "assets/three.js",
    ],
  );
});

test("the deferred room renderer reports its target and stays below its hard ceiling", async () => {
  const client = new URL("../dist/client/", import.meta.url);
  const manifest = JSON.parse(
    await readFile(new URL(".vite/manifest.json", client), "utf8"),
  );
  const stageKey = findViteManifestEntryBySource(
    manifest,
    "components/play/room-3d/RoomStage.tsx",
  );
  const runtimeKey = findViteManifestEntryBySource(
    manifest,
    "components/play/room-platform/RoomRuntime.tsx",
  );
  const stageClosure = collectViteStaticDependencyClosure(manifest, stageKey);
  const runtimeClosure = collectViteStaticDependencyClosure(
    manifest,
    runtimeKey,
  );
  const deferredFiles = subtractManifestFiles(
    stageClosure.files,
    runtimeClosure.files,
  );

  assert.ok(stageClosure.entryKeys.size > 1);
  assert.ok(stageClosure.files.size > 1);
  assert.ok(deferredFiles.has(manifest[stageKey].file));

  let gzipBytes = 0;
  for (const outputFile of deferredFiles) {
    gzipBytes += gzipSync(await readFile(new URL(outputFile, client))).byteLength;
  }
  assert.ok(
    ROOM_RENDERER_GZIP_OPTIMIZATION_TARGET_BYTES <
      ROOM_RENDERER_GZIP_HARD_CEILING_BYTES,
  );
  assert.ok(
    gzipBytes <= ROOM_RENDERER_GZIP_HARD_CEILING_BYTES,
    `Deferred RoomStage manifest closure is ${gzipBytes} gzip bytes (optimization target ${ROOM_RENDERER_GZIP_OPTIMIZATION_TARGET_BYTES}; hard ceiling ${ROOM_RENDERER_GZIP_HARD_CEILING_BYTES})`,
  );
});

test("procedural scene stays inside reviewed draw and material budgets", async () => {
  assert.ok(
    ROOM_RENDER_METRICS.visibleDrawCallUpperBound <=
      ROOM_RENDER_BUDGET.visibleDrawCalls,
  );
  assert.ok(
    ROOM_RENDER_METRICS.materialSlots <=
      ROOM_RENDER_BUDGET.materialSlots,
  );
  assert.ok(
    ROOM_RENDER_METRICS.visibleTriangleUpperBound <=
      ROOM_RENDER_BUDGET.visibleTriangles,
  );
  assert.equal(ROOM_RENDER_METRICS.hitTargetCount, 8);
  const manifest = JSON.parse(await readFile(new URL("../components/play/room-3d/diorama.generated.json", import.meta.url), "utf8"));
  assert.equal(ROOM_RENDER_METRICS.visibleTriangleUpperBound, manifest.triangles + RIG_RENDER_METRICS.triangles + AFTER_DARK_METRICS.triangles);
  assert.equal(ROOM_RENDER_METRICS.visibleDrawCallUpperBound, manifest.drawCalls + RIG_RENDER_METRICS.drawCalls + AFTER_DARK_METRICS.drawCalls);
  assert.equal(ROOM_RENDER_METRICS.materialSlots, manifest.materials + RIG_RENDER_METRICS.materials + AFTER_DARK_METRICS.materials);

});

test("every registered object has one authored approach pose", () => {
  assert.deepEqual(Object.keys(ROOM_APPROACH_POSES).sort(), [
    "collect-approach",
    "listen-approach",
    "move-approach",
    "play-approach",
    "read-approach",
    "rig-approach",
    "travel-approach",
    "watch-approach",
  ]);
  for (const [name, pose] of Object.entries(ROOM_APPROACH_POSES)) {
    assert.equal(name, pose.id + "-approach");
    const desktop = roomApproachPoint(name, false);
    const pocket = roomApproachPoint(name, true);
    assert.ok(desktop.toArray().every(Number.isFinite));
    assert.ok(desktop.add(new Vector3(0,.55,0)).multiplyScalar(.92)
      .distanceTo(pocket.add(new Vector3(0,.8,0))) < 1e-6);
  }
});

test("the camera orbits at fixed radius and approaches with bounded reversible motion", () => {
  const fit = fitRoomCamera("fisheye", 1440, 750);
  const start = roomCameraPosition(fit, 1.2);
  for (const y of [-12,-7,5,12]) {
    const end = roomCameraPosition(fit, 1.2, {x: 4, y});
    assert.ok(Math.abs(end.distanceTo(fit.target) - start.distanceTo(fit.target)) < 1e-6);
    assert.ok(end.y > start.y);
    assert.ok(start.distanceTo(end) > .01);
  }
  assert.equal(roomApproachEase(-.1), 0);
  assert.equal(roomApproachEase(1.1), 1);
  for (const t of [.05,.25,.5,.8,.95]) {
    assert.ok(roomApproachEase(t) > roomApproachEase(t-.01));
    assert.ok(Math.abs(roomApproachEase(t) + roomApproachEase(1-t) - 1) < 1e-6);
  }
});

test("each rooftop light and its sign resolve to the same project in every layout", () => {
  for (const [width, height] of [[320, 399], [390, 565], [539, 760], [768, 790], [1024, 608], [1440, 685], [1920, 872]]) {
    const { W, H, points, mast } = rooftopLayout(width / height < 1.12, width, height);
    assert.equal(points.length, 3);
    assert.equal(rooftopAt(mast.x / W, mast.tip / H, width, height), 3);
    assert.ok(mast.bottom * height / H >= 44 && mast.radius * 2 * width / W >= 44);
    for (const [index, [x, y, w]] of points.entries()) {
      assert.ok(x - w / 2 > 0 && x + w / 2 < W);
      assert.ok(y - w / 4 - 10 > 0 && y + w / 4 < H);
      for (const offset of [0, -w * .235 - 9.5, w / 4]) {
        assert.equal(rooftopAt(x / W, (y + offset) / H, width, height), index);
      }
    }
    assert.equal(rooftopAt(.5, .5, width, height), null);
  }
});
