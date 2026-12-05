import { chromium, expect, test } from "@playwright/test";
import * as chromeLauncher from "chrome-launcher";

// Diagnostic only. Each observation is one cold Chromium process drawing the
// same loopback /play document at the release viewport. This records raw time,
// not a Lighthouse score, and never qualifies as release evidence.
test("profile three cold Pocket Room draws", async ({ baseURL }) => {
  test.setTimeout(90_000);
  for (let sample = 1; sample <= 3; sample += 1) {
    const chrome = await chromeLauncher.launch({
      chromePath: chromium.executablePath(),
      chromeFlags: ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"],
    });
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${chrome.port}`);
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      });
      await page.addInitScript(() => {
        const methods = [
          "getParameter", "getExtension", "createShader", "shaderSource",
          "compileShader", "createProgram", "attachShader", "linkProgram",
          "getShaderParameter", "getShaderInfoLog", "getProgramParameter",
          "getProgramInfoLog", "getActiveUniform", "getActiveAttrib",
          "getUniformLocation", "getAttribLocation", "useProgram",
          "texImage2D", "texSubImage2D", "texStorage2D", "generateMipmap",
          "bufferData", "bufferSubData", "createBuffer", "bindBuffer",
          "createVertexArray", "bindVertexArray", "vertexAttribPointer",
          "drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced",
          "clear", "viewport", "finish", "flush", "readPixels",
        ];
        const round = value => Number(value.toFixed(3));
        const frames = [];
        const outside = new Map();
        let current = null;
        let frameNumber = 0;

        function measure(name, elapsed) {
          const group = current?.operations ?? outside;
          const stats = group.get(name) ?? { count: 0, totalMs: 0, maxMs: 0 };
          stats.count += 1;
          stats.totalMs += elapsed;
          stats.maxMs = Math.max(stats.maxMs, elapsed);
          group.set(name, stats);
          if (current && name.startsWith("draw")) current.draws += 1;
        }
        function wrap(owner, method, shouldRecord = () => true) {
          let descriptor;
          while (owner && !(descriptor = Object.getOwnPropertyDescriptor(owner, method))) {
            owner = Object.getPrototypeOf(owner);
          }
          if (!descriptor?.configurable || typeof descriptor.value !== "function") return;
          const native = descriptor.value;
          Object.defineProperty(owner, method, {
            ...descriptor,
            value(...args) {
              if (frames.length >= 4 || !shouldRecord(args)) return Reflect.apply(native, this, args);
              const start = performance.now();
              try {
                return Reflect.apply(native, this, args);
              } finally {
                measure(method, performance.now() - start);
              }
            },
          });
        }
        wrap(HTMLCanvasElement.prototype, "getContext", args => args[0] === "webgl2");
        for (const method of methods) wrap(WebGL2RenderingContext.prototype, method);

        const nativeRaf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => nativeRaf(time => {
          if (frames.length >= 4) return callback(time);
          const start = performance.now();
          const frame = { number: ++frameNumber, start, draws: 0, operations: new Map() };
          current = frame;
          try {
            callback(time);
          } finally {
            current = null;
            if (frame.draws) {
              frames.push({ ...frame, durationMs: round(performance.now() - start) });
            } else {
              for (const [name, stats] of frame.operations) {
                const sum = outside.get(name) ?? { count: 0, totalMs: 0, maxMs: 0 };
                sum.count += stats.count;
                sum.totalMs += stats.totalMs;
                sum.maxMs = Math.max(sum.maxMs, stats.maxMs);
                outside.set(name, sum);
              }
            }
          }
        });

        function report(operations) {
          return [...operations]
            .map(([name, stats]) => ({
              name, count: stats.count, totalMs: round(stats.totalMs), maxMs: round(stats.maxMs),
            }))
            .sort((a, b) => b.totalMs - a.totalMs);
        }
        window.__readFirstDrawProfile = () => ({
          beforeDraw: report(outside),
          frames: frames.map(frame => ({
            number: frame.number, startMs: round(frame.start), durationMs: frame.durationMs,
            draws: frame.draws, operations: report(frame.operations),
          })),
        });
      });
      const server = new URL(baseURL);
      expect(server.hostname).toBe("127.0.0.1");
      // Match the historical Lighthouse asset mix for the direct comparison
      // while still using the project's isolated synthetic Worker.
      await page.goto(new URL("/play", server).href, { waitUntil: "domcontentloaded" });
      const room = page.locator('[data-room-runtime][data-room-ready="true"]');
      await expect(room).toBeVisible({ timeout: 16_000 });
      await expect(room).toHaveAttribute("data-room-presentation-tier", "pocket");
      const profile = await page.evaluate(() => window.__readFirstDrawProfile());
      expect(profile.frames[0]?.draws).toBeGreaterThan(5);
      console.log("ROOM_DRAW_PROFILE", JSON.stringify({ sample, ...profile }));
    } finally {
      await browser.close();
      await chrome.kill();
    }
  }
});

// Measure context allocation independently of the application and the shader.
// These treatments are diagnostic fixtures, not changes to the release audit.
test("isolate cold context allocation and probe teardown", async ({ baseURL }) => {
  test.setTimeout(130_000);
  const modes = ["dom-alone", "dom-after-dispose", "dom-after-live", "dom-desynchronized", "worker-render-target"];
  for (let sample = 1; sample <= 3; sample += 1) {
    for (const mode of modes) {
      const browser = await chromium.launch({
        args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"],
      });
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.route("**/__fixture/room-context-profile.mjs", route => route.fulfill({
          contentType: "text/javascript",
          body: `
            self.onmessage = ({ data: { canvas, options } }) => {
              const start = performance.now();
              const graphics = (canvas ?? new OffscreenCanvas(1, 1)).getContext("webgl2", options);
              self.postMessage({ supported: !!graphics, ms: performance.now() - start });
              self.profileGraphics = graphics;
            };
          `,
        }));
        await page.goto(new URL("/play?view=directory", baseURL).href, { waitUntil: "load" });
        const observation = await page.evaluate(async treatment => {
          const options = { alpha: false, antialias: false, depth: true, failIfMajorPerformanceCaveat: true, powerPreference: "low-power", stencil: false };
          const canvas = document.createElement("canvas");
          canvas.style.visibility = "hidden";
          document.body.append(canvas);
          let worker;
          const startWorker = (target = null) => new Promise((resolve, reject) => {
            worker = new Worker("/__fixture/room-context-profile.mjs", { type: "module" });
            worker.onmessage = event => resolve(event.data);
            worker.onerror = reject;
            worker.postMessage({ canvas: target, options: target ? options : { ...options, alpha: true } }, target ? [target] : []);
          });
          let probe;
          try {
            if (treatment === "worker-render-target") return { target: await startWorker(canvas.transferControlToOffscreen()) };
            if (treatment === "dom-after-dispose" || treatment === "dom-after-live") probe = await startWorker();
            if (treatment === "dom-after-dispose") worker.terminate();
            const start = performance.now();
            const graphics = canvas.getContext("webgl2", { ...options, desynchronized: treatment === "dom-desynchronized" });
            return { probe, target: { supported: !!graphics, ms: performance.now() - start } };
          } finally {
            worker?.terminate();
            canvas.remove();
          }
        }, mode);
        expect(observation.target.supported).toBe(true);
        console.log("ROOM_CONTEXT_PROFILE", JSON.stringify({ sample, mode, ...observation }));
      } finally {
        await browser.close();
      }
    }
  }
});
