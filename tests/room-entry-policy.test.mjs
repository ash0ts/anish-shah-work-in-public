import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { shouldOpenRoom, roomDirectoryHref, requestsRoomDirectory } from "../components/play/room-platform/room-entry-policy.ts";

test("Play navigation opens once, after eligibility", () => {
  const input = { directory: false, eligible: true, entered: false, failed: false, attempted: false };
  assert.equal(shouldOpenRoom(input), true);
  for (const change of [{ directory: true }, { eligible: false }, { entered: true }, { failed: true }, { attempted: true }]) {
    assert.equal(shouldOpenRoom({ ...input, ...change }), false);
  }
});
test("leaving selects the directory without losing preview state", () => {
  assert.equal(roomDirectoryHref(""), "/play?view=directory");
  assert.equal(roomDirectoryHref("?fixture=stale"), "/play?fixture=stale&view=directory");
  assert.equal(requestsRoomDirectory(new URLSearchParams("view=directory")), true);
  assert.equal(requestsRoomDirectory(new URLSearchParams("view=directory&view=other")), false);
});

test("the twelve-second deadline starts in the foreground, pauses on hide, and cleans up", async () => {
  const source = stripTypeScriptTypes(await readFile(new URL("../components/play/room-platform/room-entry-policy.ts", import.meta.url), "utf8")).replaceAll("export ", "");
  let now = 0, timeout, visibilityListener, expired = 0;
  const document = {
    visibilityState: "hidden",
    addEventListener(type, listener) { assert.equal(type, "visibilitychange"); visibilityListener = listener; },
    removeEventListener(type, listener) { assert.equal(type, "visibilitychange"); assert.equal(listener, visibilityListener); visibilityListener = undefined; },
  };
  const watch = runInNewContext(`${source}; watchRoomStartupDeadline`, {
    document, performance: { now: () => now },
    window: {
      setTimeout(fn, delay) { timeout = { fn, delay }; return 1; },
      clearTimeout() { timeout = undefined; },
    },
  });
  const stop = watch(() => expired += 1);
  assert.equal(timeout, undefined);
  document.visibilityState = "visible";
  visibilityListener();
  assert.equal(timeout.delay, 12_000);
  now = 4_000;
  document.visibilityState = "hidden";
  visibilityListener();
  assert.equal(timeout, undefined);
  now = 60_000;
  assert.equal(expired, 0);
  document.visibilityState = "visible";
  visibilityListener();
  assert.equal(timeout.delay, 8_000);
  now += timeout.delay;
  timeout.fn();
  assert.equal(expired, 1);
  assert.equal(timeout, undefined);
  assert.equal(visibilityListener, undefined);
  stop();
});
