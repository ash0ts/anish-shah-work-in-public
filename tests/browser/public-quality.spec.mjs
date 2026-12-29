import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectRoomReady } from "./helpers/room-readiness.mjs";

const routes = ["/", "/about", "/card", "/work", "/play", "/play/rig", "/sources", "/privacy"];
const widths = [320, 390, 640, 768, 1024, 1440, 1920];

test("public metadata stays in the head after hydration and navigation", async ({ page }) => {
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute("content", /\S/);
    // The synthetic preview deliberately prefixes browser titles, not public
    // social titles. Compare the underlying title without that exact marker.
    await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute("content", (await page.title()).replace(/^\[PR #1\] /, ""));
    const canonical = page.locator('head link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    expect(new URL(await canonical.getAttribute("href")).href).toBe(new URL(route, "https://anish-shah-is.online").href);
    await expect(page.locator('body meta[name="description"]')).toHaveCount(0);
  }
  await page.getByRole("navigation", { name: "Primary navigation", exact: true }).getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", "https://anish-shah-is.online/about");
  await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute("content", (await page.title()).replace(/^\[PR #1\] /, ""));
});

test("clearer signals and project notes retain keyboard, source and history access", async ({ page }) => {
  await page.goto("/");
  const signals = page.locator("[data-signal-circuit] details");
  await expect(signals).toHaveCount(3);
  await expect(page.locator("[data-mcp-supporting-metrics]")).toBeVisible();
  await expect(page.locator("[data-mcp-supporting-metrics]").getByRole("link", {name:"5,000+ users", exact:true})).toBeVisible();
  await expect(page.locator("[data-mcp-supporting-metrics]").getByRole("link", {name:"500 WREUs", exact:true})).toBeVisible();
  await expect(page.locator("[data-mcp-supporting-metrics]")).toContainText("Owner-reported");
  await signals.first().locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(signals.first()).toHaveAttribute("open", "");
  await expect(signals.first()).toContainText("Tool calls through the W&B MCP Server.");
  await expect(signals.first()).toContainText("Owner-reviewed November 14, 2026");
  await signals.first().getByRole("link", {name:/Source & definition/}).click();
  await expect(page.getByRole("heading", {level:1})).toBeVisible();
  await page.goto("/work/wandb-mcp-server");
  for (const title of ["Work done", "Skills / tools"]) {
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  await expect(page.getByText("5,000+", {exact:true})).toBeVisible();
  await expect(page.getByText("WREUs", {exact:true})).toBeVisible();
  await expect(page.getByText("≈4,800", {exact:true})).not.toBeVisible();
  await page.getByText("Earlier figures", {exact:true}).click();
  await expect(page.getByText("≈4,800", {exact:true})).toBeVisible();
  for (const width of [320,390,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});
    expect((await pageOverflow(page)).documentWidth).toBeLessThanOrEqual(width + 1);
  }
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  // Chromium can switch the background before repainting the disclosure labels.
  // Verify both labels adopted the system text color before the full Axe scan.
  const labels = page.locator(
    'section:is([aria-labelledby="appearances-title"], [aria-labelledby="related-context-title"]) > details > summary > i',
  );
  await expect(labels).toHaveCount(2);
  await expect.poll(() => labels.evaluateAll(nodes =>
    matchMedia("(forced-colors: active)").matches &&
    nodes.length === 2 && nodes.every(node =>
      getComputedStyle(node).color === getComputedStyle(node.closest("section")).color),
  )).toBe(true);
  expect((await new AxeBuilder({page}).include("main").analyze()).violations).toEqual([]);
  await page.goto("/sources#metric:project:wandb-mcp-server:lifetime-identities:2026-10-22");
  const old = page.locator('[id="metric:project:wandb-mcp-server:lifetime-identities:2026-10-22"]');
  await expect(old).toBeVisible();
  await expect(old).toContainText("≈4,800");
});

test("clearer disclosures remain usable without JavaScript", async ({browser}) => {
  const context = await browser.newContext({javaScriptEnabled:false, viewport:{width:320,height:900}});
  const page = await context.newPage();
  await page.goto("/");
  await page.locator("[data-signal-circuit] summary").first().click();
  await expect(page.getByText("Tool calls through the W&B MCP Server.", {exact:true})).toBeVisible();
  await page.goto("/work/wandb-mcp-server");
  await page.getByText("Earlier figures", {exact:true}).click();
  await expect(page.getByText("≈4,800", {exact:true})).toBeVisible();
  expect((await pageOverflow(page)).documentWidth).toBeLessThanOrEqual(321);
  await context.close();
});

test("October projects retain semantic evidence and honest nonpublic-material states", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const auditContext = await browser.newContext();
  const auditPage = await auditContext.newPage();
  const projects = [
    ["aria", "ARIA, the research agent inside Weights & Biases", false],
    ["agent-lens-evaluation", "Agent Lens: failure analysis and judge evaluation", false],
    ["your-agent-learned-to-cheat", "Your Agent Learned to Cheat", false],
    ["autoresearch-labs", "AutoResearch labs", true],
    ["rl-fine-tuning-workshop", "Reinforcement learning fine-tuning workshop", true],
    ["demo-generation-tooling", "Demo-generation tooling", true],
  ];
  for (const [slug, title, nonpublic] of projects) {
    const response = await page.goto(`/work/${slug}`);
    expect(response.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    if (nonpublic) {
      await expect(page.getByText("Materials not public", { exact: true })).toBeVisible();
      await expect(page.locator("main > header").getByRole("link", { name: /Open|Read|Watch/ })).toHaveCount(0);
      await expect(page.getByText("Status", { exact: true })).toBeVisible();
    }
    const html = await response.text();
    expect(html).not.toMatch(/slack\.com\/archives|hex\.tech|github\.com\/(?:wandb\/(?:core|ai-sidequests|demo_gen)|ash0ts\/workshop)(?:\/|")|\/Users\//i);
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect((await pageOverflow(page)).documentWidth).toBeLessThanOrEqual(width + 1);
    }
    // Axe injects JavaScript; inspect separately without weakening the no-JS path.
    await auditPage.goto(`/work/${slug}`, { waitUntil: "networkidle" });
    const axe = await new AxeBuilder({ page: auditPage }).include("main").analyze();
    expect(axe.violations).toEqual([]);
  }
  await page.goto("/work/agent-lens-evaluation");
  await page.locator("details > summary").filter({ hasText: "Sources" }).click();
  await expect(page.getByText(/neither ranks the models in general/)).toBeVisible();
  await page.goto("/sources#owner-reviewed-work");
  await page.locator("#owner-reviewed-work > summary").click();
  await expect(page.getByText(/materials are not public, so readers can’t inspect them/)).toBeVisible();
  await context.close();
  await auditContext.close();
});

async function pageOverflow(page) {
  return page.evaluate(() => {
    const limit = window.innerWidth + 1;
    const isInsideBoundedScroller = (element) => {
      let ancestor = element.parentElement;
      while (ancestor && ancestor !== document.body) {
        const overflowX = getComputedStyle(ancestor).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") {
          const box = ancestor.getBoundingClientRect();
          return box.left >= -1 && box.right <= limit;
        }
        ancestor = ancestor.parentElement;
      }
      return false;
    };
    const offenders = [...document.querySelectorAll("body *")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return (
          (box.right > limit || box.left < -1) &&
          !isInsideBoundedScroller(element)
        );
      })
      .slice(0, 12)
      .map((element) => ({
        tag: element.tagName.toLowerCase(),
        id: element.id,
        className: String(element.className).slice(0, 120),
      }));
    return {
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      offenders,
    };
  });
}

function parseNeedleAngle(transform) {
  const match = /^rotate\((-?\d+(?:\.\d+)?) 210 210\)$/.exec(
    transform ?? "",
  );
  if (!match) throw new Error(`Unexpected Spotify needle transform: ${transform}`);
  return Number(match[1]);
}

function circularAngleDistance(left, right) {
  const normalized = (angle) => ((angle % 360) + 360) % 360;
  const distance = Math.abs(normalized(left) - normalized(right));
  return Math.min(distance, 360 - distance);
}

test("About and Work load only approved first-party brand artwork", async ({
  baseURL,
  page,
}) => {
  const firstPartyOrigin = new URL(baseURL).origin;
  const remoteImageRequests = [];
  page.on("request", (request) => {
    if (request.resourceType() !== "image") return;
    const url = new URL(request.url());
    if (url.origin !== firstPartyOrigin) {
      remoteImageRequests.push(request.url());
    }
  });

  for (const [route, expectedCount] of [
    ["/about", 1],
    ["/work", 5],
  ]) {
    await page.goto(route, { waitUntil: "networkidle" });
    const artwork = page.locator('img[src^="/assets/organizations/"]');
    await expect(artwork).toHaveCount(expectedCount);
    for (const src of await artwork.evaluateAll((images) =>
      images.map((image) => image.getAttribute("src")),
    )) {
      expect(src).toMatch(/^\/assets\/organizations\/[a-z0-9.-]+\.(?:svg|png)$/u);
    }
  }

  await page.locator("#work-organizations > summary").click();
  const textFallback = page.getByRole("link", { name: /^LangChain:/u });
  await expect(textFallback.getByText("LangChain", { exact: true })).toBeVisible();
  await expect(textFallback.locator("img")).toHaveCount(0);
  expect(remoteImageRequests).toEqual([]);
});

test("the About speaker profile copies bounded visible text and preserves focus", async ({
  browser,
}) => {
  const successContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await successContext.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          globalThis.__copiedSpeakerProfile = value;
        },
      },
    });
  });
  const successPage = await successContext.newPage();
  await successPage.goto("/about", { waitUntil: "networkidle" });
  await expect(successPage.locator("#speaker-profile")).not.toHaveAttribute("open", "");
  const copyButton = successPage.getByRole("button", {
    name: "Copy speaker profile",
  });
  await expect(copyButton).toBeVisible();
  await copyButton.click();
  await expect(copyButton).toBeFocused();
  await expect(successPage.locator('p[role="status"]')).toHaveText(
    "Speaker profile copied.",
  );
  const copied = await successPage.evaluate(
    () => globalThis.__copiedSpeakerProfile,
  );
  expect(copied).toContain(
    "Anish Shah builds AI systems and teaches people how to build, test, and run their own.",
  );
  expect(copied).toContain(
    "Before W&B, he worked on analytics, recommendation systems, and production machine learning at SAP.",
  );
  expect(copied).toContain(
    "• AI agents — Tools, MCP, multi-step workflows, and the ways agents fail.",
  );
  expect(copied).toContain(
    "• Evaluation & tracing — Test sets, LLM judges, human review, and traces that show why a run failed.",
  );
  expect(copied).toContain(
    "• LLMs & fine-tuning — Prompting, retrieval, and fine-tuning open and hosted models.",
  );
  expect(copied).toContain(
    "• MLOps — Experiment tracking, reproducible training, model management, and deployment.",
  );
  expect(copied).toMatch(
    /Contact on LinkedIn: https:\/\/www\.linkedin\.com\/in\/anish-shah\/?/u,
  );
  expect(copied).not.toMatch(
    /mailto:|\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|credential\s+id|street\s+address/iu,
  );
  await successPage.goto("/about#speaker-title", { waitUntil: "networkidle" });
  await expect(successPage.locator("#speaker-profile")).toHaveAttribute("open", "");
  await successPage.locator("#speaker-profile > summary").click();
  await expect(successPage.locator("#speaker-profile")).not.toHaveAttribute("open", "");
  await successPage.evaluate(() => { window.location.hash = ""; });
  await successPage.evaluate(() => { window.location.hash = "speaker-title"; });
  await expect(successPage.locator("#speaker-profile")).toHaveAttribute("open", "");
  await successContext.close();

  const failureContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await failureContext.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("clipboard_denied");
        },
      },
    });
  });
  const failurePage = await failureContext.newPage();
  await failurePage.goto("/about", { waitUntil: "networkidle" });
  const failureButton = failurePage.getByRole("button", {
    name: "Copy speaker profile",
  });
  await failureButton.click();
  await expect(failureButton).toBeFocused();
  await expect(failurePage.locator('p[role="status"]')).toHaveText(
    "Copy failed. Select the profile text instead.",
  );
  await expect(
    failurePage.getByText(
      /Anish Shah builds AI systems and teaches people how to build/,
    ),
  ).toBeVisible();
  await expect(
    failurePage.getByText(
      "Tools, MCP, multi-step workflows, and the ways agents fail.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(
    await failurePage.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(391);
  await failureContext.close();
});

test("the v2.2 public runtime keeps Simulation fully disabled", async ({
  page,
  request,
}) => {
  const response = await page.goto("/play", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("link", { name: "REVEAL THE SIMULATION" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("There is another signal behind the room."),
  ).toHaveCount(0);

  expect((await request.get("/simulation")).status()).toBe(404);
  expect((await request.get("/api/simulation/session")).status()).toBe(404);
  expect(
    (
      await request.post("/api/simulation/turn", {
        data: {},
      })
    ).status(),
  ).toBe(404);

  // A disabled route intentionally rejects before reading its body. Keep the
  // next request on the same pooled client: older Wrangler proxies returned
  // the 404, then killed the server while forwarding the following request.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const rejected = await request.post("/api/simulation/turn", { data: {} });
    expect(rejected.status()).toBe(404);
    expect((await request.get("/")).status()).toBe(200);
  }

  const loadedResources = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => entry.name),
  );
  expect(
    loadedResources.filter((url) =>
      /RevealSimulation|SimulationCampaign|ActionArena|phaser/i.test(url),
    ),
  ).toEqual([]);
});

for (const route of routes) {
  test(`public route ${route} fits all supported viewports`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.status(), route).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const overflow = await page.evaluate(() => {
        const limit = window.innerWidth + 1;
        const isInsideBoundedScroller = (element) => {
          let ancestor = element.parentElement;
          while (ancestor && ancestor !== document.body) {
            const overflowX = getComputedStyle(ancestor).overflowX;
            if (overflowX === "auto" || overflowX === "scroll") {
              const box = ancestor.getBoundingClientRect();
              return box.left >= -1 && box.right <= limit;
            }
            ancestor = ancestor.parentElement;
          }
          return false;
        };
        const offenders = [...document.querySelectorAll("body *")]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return (
              (box.right > limit || box.left < -1) &&
              !isInsideBoundedScroller(element)
            );
          })
          .slice(0, 12)
          .map((element) => ({
            tag: element.tagName.toLowerCase(),
            id: element.id,
            className: String(element.className).slice(0, 120),
          }));
        return {
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          offenders,
        };
      });
      expect(overflow, `${route}: ${JSON.stringify(overflow.offenders)}`).toMatchObject({
        documentWidth: expect.any(Number),
        viewportWidth: width,
        offenders: [],
      });
      expect(overflow.documentWidth).toBeLessThanOrEqual(width + 1);
    }
  });
}

for (const route of routes) {
  test(`${route} has no serious or critical Axe findings`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route, { waitUntil: "networkidle" });
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const blocking = result.violations.filter(({ impact }) =>
      ["serious", "critical"].includes(impact),
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  });
}

test("skip navigation reaches the main content", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const skip = page.locator('a[href="#main"]').first();
  await skip.focus();
  await expect(skip).toBeFocused();
  await skip.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator("#main")).toBeVisible();
});

test("the primary navigation signal lens follows the active route", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const navigation = page.getByRole("navigation", {
    name: "Primary navigation",
  });
  const home = navigation.getByRole("link", { name: "Anish Shah, home" });
  const about = navigation.getByRole("link", { name: "About" });
  const work = navigation.getByRole("link", { name: "Work" });
  const play = navigation.getByRole("link", { name: "Play" });
  const indicator = navigation.locator("[data-primary-navigation-indicator]");
  // The server header and hydrated navigation share one CSS module. Check
  // the rules that actually arrived, independent of hashed bundle names.
  const indicatorSheets = await indicator.evaluate((element) => {
    const selector = "." + CSS.escape(element.classList[0]);
    return [...document.styleSheets].filter((sheet) =>
      [...sheet.cssRules].some((rule) => rule.selectorText === selector),
    ).length;
  });
  expect(indicatorSheets).toBe(1);
  const siteHeader = page.getByRole("banner");
  const initialHeaderHeight = await siteHeader.evaluate(
    (element) => element.getBoundingClientRect().height,
  );

  await expect(navigation).toHaveAttribute("data-enhanced", "true");
  await expect(navigation).toHaveAttribute("data-active-key", "home");
  await expect(home).toHaveAttribute("aria-current", "page");
  await expect(about).not.toHaveAttribute("aria-current", "page");
  await expect(work).not.toHaveAttribute("aria-current", "page");
  await expect(play).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);

  await about.click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(navigation).toHaveAttribute("data-active-key", "about");
  await expect(about).toHaveAttribute("aria-current", "page");
  await expect(home).not.toHaveAttribute("aria-current", "page");
  await expect(work).not.toHaveAttribute("aria-current", "page");
  await expect(play).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);

  await work.click();
  await expect(page).toHaveURL(/\/work$/);
  await expect(navigation).toHaveAttribute("data-active-key", "work");
  await expect(work).toHaveAttribute("aria-current", "page");
  await expect(about).not.toHaveAttribute("aria-current", "page");
  await expect(home).not.toHaveAttribute("aria-current", "page");
  await expect(play).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);

  await play.click();
  await expect(page).toHaveURL(/\/play$/);
  await expect(navigation).toHaveAttribute("data-active-key", "play");
  await expect(play).toHaveAttribute("aria-current", "page");
  await expect(about).not.toHaveAttribute("aria-current", "page");
  await expect(home).not.toHaveAttribute("aria-current", "page");
  await expect(work).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);
  await expect(indicator).toBeVisible();

  await home.focus();
  await expect(home).toBeFocused();
  await home.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(navigation).toHaveAttribute("data-active-key", "home");
  await expect(home).toHaveAttribute("aria-current", "page");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);
  await expect
    .poll(() =>
      page
        .getByRole("banner")
        .evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBe(initialHeaderHeight);
});

test("the Work highlight stays within the header before the next resize frame", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/work/wandb-mcp-server");
  const navigation = page.locator("[data-primary-navigation]");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);
  // Resize before the next animation frame can update the desktop coordinates.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(320);
  const layout = await pageOverflow(page);
  expect(layout.documentWidth).toBeLessThanOrEqual(321);
  expect(layout.offenders).toEqual([]);
});

test("reduced motion positions the primary navigation lens without a transition", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  const navigation = page.getByRole("navigation", {
    name: "Primary navigation",
  });

  await navigation.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(navigation).toHaveAttribute("data-active-key", "about");
  await expect.poll(() => signalLensAlignment(navigation)).toBeLessThanOrEqual(1);
});

async function signalLensAlignment(navigation) {
  return navigation.evaluate((element) => {
    const active = element.querySelector('[aria-current="page"]');
    const indicator = element.querySelector(
      "[data-primary-navigation-indicator]",
    );
    if (!(active instanceof HTMLElement) || !(indicator instanceof HTMLElement)) {
      return Number.POSITIVE_INFINITY;
    }
    const activeBounds = active.getBoundingClientRect();
    const indicatorBounds = indicator.getBoundingClientRect();
    return Math.max(
      Math.abs(activeBounds.left - indicatorBounds.left),
      Math.abs(activeBounds.width - indicatorBounds.width),
    );
  });
}

test("mobile Work keeps search, calendar years, and filter-sheet focus synchronized", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/work", { waitUntil: "networkidle" });

  const search = page.getByRole("searchbox", {
    name: "Search projects",
  });
  const calendar = page.getByRole("region", {
    name: /Work timeline table/,
  });
  await expect(search).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Work type" }),
  ).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Year" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Topic" })).toBeVisible();
  await expect(calendar).toBeVisible();
  const calendarBounds = await calendar.boundingBox();
  expect(calendarBounds?.y ?? Infinity).toBeLessThan(844);
  await expect(page.locator('[data-work-year="2026"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("group", {
      name: "Choose a year to view in the work calendar",
    }),
  ).toHaveAttribute("data-ready", "true");
  const initialRailAlignment = await page.locator("[data-year-rail]").evaluate(
    (rail) => {
      const selected = rail.querySelector('[data-work-year="2026"]');
      if (!(selected instanceof HTMLElement)) return Infinity;
      const railBox = rail.getBoundingClientRect();
      const buttonBox = selected.getBoundingClientRect();
      return Math.abs(
        buttonBox.left + buttonBox.width / 2 -
          (railBox.left + railBox.width / 2),
      );
    },
  );
  expect(initialRailAlignment).toBeLessThanOrEqual(2);

  await page.locator('[data-work-year="2024"]').click();
  await expect(page.locator('[data-work-year="2024"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(calendar).toHaveAttribute("data-mobile-year", "2024");
  await expect(calendar.locator('[data-timeline-year="2024"]')).toBeVisible();
  await expect(calendar.locator('[data-timeline-year="2025"]')).toBeHidden();
  const calendarWidths = await calendar.evaluate((frame) => ({
    client: frame.clientWidth,
    scroll: frame.scrollWidth,
  }));
  expect(calendarWidths.scroll).toBeLessThanOrEqual(
    calendarWidths.client + 1,
  );
  const railAlignment = await page.locator("[data-year-rail]").evaluate(
    (rail) => {
      const selected = rail.querySelector('[data-work-year="2024"]');
      if (!(selected instanceof HTMLElement)) return Infinity;
      const railBox = rail.getBoundingClientRect();
      const buttonBox = selected.getBoundingClientRect();
      return Math.abs(
        buttonBox.left + buttonBox.width / 2 -
          (railBox.left + railBox.width / 2),
      );
    },
  );
  expect(railAlignment).toBeLessThanOrEqual(2);

  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.click();
  const dialog = page.getByRole("dialog", { name: "Filter the calendar" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Format" })).toBeVisible();
  await expect(
    dialog.getByRole("combobox", { name: "Work type" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Close filters" }).click();
  await expect(filters).toBeFocused();

  await expect(page.locator("details[data-work-body][open]")).toHaveCount(0);
  await expect(page.locator("li[data-work-id]")).toHaveCount(0);
  await expect(page.locator("#work-index")).toHaveCount(0);
  const organizationLens = page.locator("#work-organizations");
  await expect(organizationLens).not.toHaveAttribute("open", "");
  await expect(
    organizationLens.getByText("Browse all organizations"),
  ).not.toBeVisible();

  await organizationLens.locator(":scope > summary").click();
  await expect(organizationLens).toHaveAttribute("open", "");
  await expect(
    organizationLens.getByText("Browse all organizations"),
  ).toBeVisible();
  await page.getByRole("link", { name: /Google Cloud:/ }).click();
  await expect(page).toHaveURL(
    /\/work\?organization=google-cloud#work-index$/,
  );
  await expect(page.locator("#work-index-title")).toHaveText(
    "Google Cloud projects",
  );
  await expect(page.locator("#work-index-title")).toBeFocused();
  await expect(page.locator("li[data-work-id]")).toHaveCount(7);
  await expect(
    page.getByRole("heading", { name: "Organizations in this view" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-variant="context"]:visible'),
  ).toHaveCount(6);
  const clearOrganization = page.getByRole("link", {
    name: "Remove Google Cloud organization filter",
  });
  await expect(clearOrganization).toHaveAttribute("href", "/work");

  await page.goto("/work", { waitUntil: "networkidle" });
  await expect(page.locator("#work-index")).toHaveCount(0);
  await page.locator('[data-work-year="2024"]').click();

  await calendar
    .getByRole("link", {
      name: /projects in Software & tools, 2024/,
    })
    .click();
  await expect(page).toHaveURL(
    /\/work\?bucket=products-open-source&year=2024#work-index$/,
  );
  await expect(page.locator("li[data-work-id]").first()).toBeVisible();
  await expect(page.locator("#work-index-title")).toBeFocused();

  await page.goto("/work?year=2024", { waitUntil: "networkidle" });
  await expect(page.locator("li[data-work-id]")).toHaveCount(24);
  const contextualOrganizationHref = await page
    .locator('[data-variant="context"]')
    .first()
    .getAttribute("href");
  expect(contextualOrganizationHref).toContain("year=2024");
  expect(contextualOrganizationHref).toContain("organization=");
  await expect(page.locator('[data-variant="context"]')).toHaveCount(6);
  await page.getByRole("link", { name: "Page 2" }).click();
  await expect(page).toHaveURL(/\/work\?year=2024&page=2#work-index$/);
  await expect(page.locator("li[data-work-id]").first()).toBeVisible();
  await expect(page.locator("#work-index-title")).toBeFocused();

  const overflow = await pageOverflow(page);
  expect(overflow.offenders).toEqual([]);
  expect(overflow.documentWidth).toBeLessThanOrEqual(391);
});

test("mobile Work keeps primary filter actions readable at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/work", { waitUntil: "networkidle" });

  const filters = page.getByRole("button", { name: /^Filters/ });
  const submit = page.getByRole("button", { name: "Show projects" });
  await expect(filters).toBeVisible();
  await expect(submit).toBeVisible();

  const actionLayout = await Promise.all([
    filters.boundingBox(),
    submit.boundingBox(),
    submit.evaluate((button) => ({
      clientWidth: button.clientWidth,
      scrollWidth: button.scrollWidth,
      whiteSpace: getComputedStyle(button).whiteSpace,
    })),
  ]);
  const [filterBox, submitBox, submitStyle] = actionLayout;
  expect(Math.abs((filterBox?.height ?? 0) - (submitBox?.height ?? 0))).toBeLessThanOrEqual(1);
  expect(submitStyle.scrollWidth).toBeLessThanOrEqual(
    submitStyle.clientWidth + 1,
  );
  expect(submitStyle.whiteSpace).toBe("nowrap");

  const selected = page.locator('[data-work-year="2026"]');
  // The server marks the year as pressed before the first frame reveals
  // and centers the mobile controls. Measure the visible rail.
  await expect(selected).toBeVisible();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  const selectedVisibility = await selected.evaluate((button) => {
    const rail = button.closest("[data-year-rail]");
    if (!(rail instanceof HTMLElement)) return false;
    const railBox = rail.getBoundingClientRect();
    const buttonBox = button.getBoundingClientRect();
    return (
      buttonBox.left >= railBox.left - 1 &&
      buttonBox.right <= railBox.right + 1
    );
  });
  expect(selectedVisibility).toBe(true);

  const organizationLens = page.locator("#work-organizations");
  await organizationLens.locator(":scope > summary").click();
  await expect(organizationLens).toHaveAttribute("open", "");
  await expect(
    organizationLens.locator('[data-variant="directory"]:visible'),
  ).toHaveCount(42);
  const employer = organizationLens.getByRole("link", { name: /^CoreWeave:/ });
  await expect(employer.locator('[data-relationship="built-at"]')).toBeVisible();
  await expect(employer.locator('[data-relationship="presented-with-or-at"]')).toBeVisible();

  const overflow = await pageOverflow(page);
  expect(overflow.offenders).toEqual([]);
  expect(overflow.documentWidth).toBeLessThanOrEqual(321);
});

test("Work supporting material is collapsed by default and fragment-safe", async ({
  page,
}) => {
  const route = "/work/architecting-and-orchestrating-ai-agents-series";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route, { waitUntil: "networkidle" });
  const appearances = page.locator(
    "details[data-supporting-disclosure]:has(#appearances-title)",
  );
  await expect(appearances).not.toHaveAttribute("open", "");
  await expect(appearances.locator(":scope > ol")).not.toBeVisible();
  await appearances.locator(":scope > summary").click();
  await expect(appearances.locator(":scope > ol")).toBeVisible();
  const firstAnchor = await appearances.locator(":scope > ol > li").first().getAttribute("id");
  expect(firstAnchor).toBeTruthy();

  await page.goto(`${route}#${firstAnchor}`, { waitUntil: "networkidle" });
  const anchored = page.locator(
    "details[data-supporting-disclosure]:has(#appearances-title)",
  );
  await expect(anchored).toHaveAttribute("open", "");
  await expect(page.locator(`[id="${firstAnchor}"]`)).toBeVisible();

  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(route, { waitUntil: "networkidle" });
  const desktopAppearances = page.locator(
    "details[data-supporting-disclosure]:has(#appearances-title)",
  );
  await expect(desktopAppearances).not.toHaveAttribute("open", "");
  await expect(desktopAppearances.locator(":scope > ol")).not.toBeVisible();
});

test("Spotify rank navigation and consent remain keyboard-first", async ({ page }) => {
  await page.route("https://open.spotify.com/embed/**", async (route) => {
    await route.fulfill({
      contentType: "text/html",
      status: 200,
      body: "<!doctype html><title>Spotify embed fixture</title>",
    });
  });

  await page.goto("/play/listen", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Top Tracks, in returned order." })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);

  const rankList = page.getByRole("list", {
    name: "Spotify Top Tracks in returned order",
  });
  const ranks = rankList.getByRole("button");
  await expect(ranks).toHaveCount(12);
  const firstRank = ranks.nth(0);
  const secondRank = ranks.nth(1);
  await expect(firstRank).toHaveAccessibleName(/^Rank 1, .+ by .+$/);
  await expect(secondRank).toHaveAccessibleName(/^Rank 2, .+ by .+$/);
  await firstRank.focus();
  await firstRank.press("ArrowRight");
  await expect(secondRank).toBeFocused();
  await expect(secondRank).toHaveAttribute("aria-pressed", "true");

  const listenHere = page.getByRole("button", { name: "Listen here" }).first();
  await listenHere.click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Load Spotify player" }).click();
  await expect(page.locator('iframe[title^="Listen to "]')).toHaveCount(1);
  await page.getByRole("button", { name: "Close player" }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(listenHere).toBeFocused();
});

test("Spotify groove needle stays continuous through interrupted selections", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/play/listen", { waitUntil: "networkidle" });

  const needle = page.locator("[data-spotify-groove-needle]");
  const controls = page.locator("[data-spotify-groove-controls] button");
  await expect(controls).toHaveCount(12);
  await expect(needle).toHaveAttribute("transform", /^rotate\(/);

  const interruptionJumps = await page.evaluate(async () => {
    const needleElement = document.querySelector(
      "[data-spotify-groove-needle]",
    );
    const buttons = [
      ...document.querySelectorAll("[data-spotify-groove-controls] button"),
    ];
    if (!(needleElement instanceof SVGGElement) || buttons.length !== 12) {
      throw new Error("The Spotify groove controls are not ready.");
    }
    const angle = () => {
      const match = /^rotate\((-?\d+(?:\.\d+)?) 210 210\)$/.exec(
        needleElement.getAttribute("transform") ?? "",
      );
      if (!match) throw new Error("The Spotify needle rotation is malformed.");
      return Number(match[1]);
    };
    const distance = (left, right) => {
      const normalize = (value) => ((value % 360) + 360) % 360;
      const difference = Math.abs(normalize(left) - normalize(right));
      return Math.min(difference, 360 - difference);
    };
    const sequence = [6, 1, 10, 3, 8, 0, 11, 5, 2, 9, 4];
    const jumps = [];
    for (const index of sequence) {
      const before = angle();
      buttons[index].click();
      const after = angle();
      jumps.push(distance(before, after));
      await new Promise((resolve) => window.setTimeout(resolve, 12));
    }
    return jumps;
  });

  expect(Math.max(...interruptionJumps)).toBeLessThanOrEqual(1);
  await expect.poll(async () => {
    return circularAngleDistance(
      parseNeedleAngle(await needle.getAttribute("transform")),
      120,
    );
  }).toBeLessThanOrEqual(1);
  await expect(controls.nth(4)).toHaveAttribute("aria-pressed", "true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await controls.nth(10).click();
  expect(
    circularAngleDistance(
      parseNeedleAngle(await needle.getAttribute("transform")),
      300,
    ),
  ).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Last approximately 6 months" }).click();
  expect(
    circularAngleDistance(
      parseNeedleAngle(await needle.getAttribute("transform")),
      0,
    ),
  ).toBeLessThanOrEqual(1);
});

test("Discogs remains lazy until the Record crate route is selected", async ({ page }) => {
  const connectorRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/connectors/discogs") {
      connectorRequests.push(request.url());
    }
  });
  await page.goto("/play", { waitUntil: "networkidle" });
  const room = await expectRoomReady(page, { context: "opening Collect without preloading its provider" });
  expect(connectorRequests).toHaveLength(0);
  await room.getByRole("button", { name: "Objects", exact: true }).click();
  const objects = room.getByRole("dialog", { name: "Objects", exact: true });
  await expect(objects).toBeVisible();
  expect(connectorRequests).toHaveLength(0);
  await objects.locator('[data-room-object-control="collect"]').click();
  await expect(page).toHaveURL(/\/play\/collect$/);
  await expect(
    page.getByRole("region", { name: "Discogs physical catalog" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Crate Archive" }),
  ).toBeVisible();
  expect(connectorRequests).toHaveLength(0);
});

test("legacy Play stream links redirect permanently and reject unknown selections", async ({
  page,
  request,
}) => {
  const redirect = await request.get("/play?stream=collect", {
    maxRedirects: 0,
  });
  expect(redirect.status()).toBe(308);
  const destination = new URL(redirect.headers().location, redirect.url());
  expect(destination.origin).toBe(new URL(redirect.url()).origin);
  expect(destination.pathname).toBe("/play/collect");

  await page.goto("/play?stream=collect", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/play\/collect$/);
  await expect(
    page.getByRole("region", { name: "Discogs physical catalog" }),
  ).toBeVisible();

  await page.reload({ waitUntil: "networkidle" });
  await expect(
    page.getByRole("region", { name: "Discogs physical catalog" }),
  ).toBeVisible();

  await page.goto("/play?stream=unknown", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/play\?stream=unknown$/);
  await expect(page.locator("[data-room-overview]")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, follow",
  );
});

test("Discogs Overview and Browse all support filters and pagination", async ({ page }) => {
  await page.goto("/play/collect", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Overview", exact: true }).click();

  const physicalTotal = page.getByText("physical items", { exact: true }).locator("..");
  const releaseTotal = page.getByText("distinct releases", { exact: true }).locator("..");
  await expect(physicalTotal.getByText("16", { exact: true })).toBeVisible();
  await expect(releaseTotal.getByText("14", { exact: true })).toBeVisible();
  const matrix = page.getByRole("table", {
    name: "Physical item counts by format and release decade",
  });
  await expect(matrix).toBeVisible();
  await expect(matrix.getByRole("columnheader", { name: "Format" })).toBeVisible();
  let axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    axe.violations.filter(({ impact }) =>
      ["serious", "critical"].includes(impact),
    ),
    JSON.stringify(axe.violations, null, 2),
  ).toEqual([]);

  await page.getByRole("button", { name: "Browse all" }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("view") === "gallery",
  );
  await expect(page.getByText("1—12 of 14 releases")).toBeVisible();
  await expect(page.locator("ol li").filter({ has: page.locator('a[href*="discogs.com/release/"]') })).toHaveCount(12);

  await page
    .getByRole("navigation", { name: "Discogs catalog pages" })
    .getByRole("link", { name: /^Next/ })
    .click();
  await expect(page.getByText("13—14 of 14 releases")).toBeVisible();
  await expect(page.locator("ol[role='list']")).toHaveAttribute("start", "13");
  await expect(page).toHaveURL(/page=2/);

  await page.getByText("Filters and sort", { exact: true }).click();
  await page.getByRole("combobox", { name: /^Per page/ }).selectOption("24");
  await expect(page.getByText("1—14 of 14 releases")).toBeVisible();
  await expect(page).toHaveURL(/pageSize=24/);

  await page.getByRole("navigation", { name: "Record formats" }).getByRole("link", { name: /^Vinyl/ }).click();
  await expect(page).toHaveURL(/format=vinyl/);
  await page.getByRole("combobox", { name: /^Sort/ }).selectOption("year");
  await expect(page).toHaveURL(/sort=year/);

  await page
    .getByRole("searchbox", { name: /^Find a title or artist/ })
    .fill("Physical Signal 12");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("1—1 of 1 releases")).toBeVisible();
  await expect(
    page.locator("[data-tactile-item] summary").filter({ hasText: "Physical Signal 12" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/q=Physical(?:\+|%20)Signal(?:\+|%20)12/);

  axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    axe.violations.filter(({ impact }) =>
      ["serious", "critical"].includes(impact),
    ),
    JSON.stringify(axe.violations, null, 2),
  ).toEqual([]);
});

test("Discogs Overview and Browse all fit 320–1920px viewports", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/play/collect", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await expect(
      page.getByRole("region", { name: "Discogs physical catalog" }),
    ).toBeVisible();

    let overflow = await pageOverflow(page);
    expect(overflow, `Overview @ ${width}px: ${JSON.stringify(overflow.offenders)}`).toMatchObject({
      documentWidth: expect.any(Number),
      viewportWidth: width,
      offenders: [],
    });
    expect(overflow.documentWidth).toBeLessThanOrEqual(width + 1);

    await page.getByRole("button", { name: "Browse all" }).click();
    await expect(page.getByText("1—12 of 14 releases")).toBeVisible();
    overflow = await pageOverflow(page);
    expect(overflow, `Browse all @ ${width}px: ${JSON.stringify(overflow.offenders)}`).toMatchObject({
      documentWidth: expect.any(Number),
      viewportWidth: width,
      offenders: [],
    });
    expect(overflow.documentWidth).toBeLessThanOrEqual(width + 1);

    await page.getByRole("button", { name: "Overview" }).click();
    await expect(
      page.getByRole("table", {
        name: "Physical item counts by format and release decade",
      }),
    ).toBeVisible();
  }
});

test("forced colors and text spacing retain readable public content", async ({ browser }) => {
  const context = await browser.newContext({
    forcedColors: "active",
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  await page.addStyleTag({
    content:
      "*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}",
  });
  await expect(page.locator("main")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await context.close();
});

test("public routes retain semantic fallbacks without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  for (const route of routes) {
    const response = await page.goto(route, { waitUntil: "load" });
    expect(response?.status(), route).toBe(200);
    await expect(page.locator("main")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  }
  await page.goto("/play", { waitUntil: "load" });
  await expect(page.locator('[data-room-overview] a[data-room-object-link]')).toHaveCount(8);
  await expect(page.locator('[data-play-rig-link]')).toHaveAttribute("href", "/play/rig");
  await expect(page.locator("iframe")).toHaveCount(0);

  await page.goto("/about", { waitUntil: "load" });
  await page.locator("#speaker-profile > summary").click();
  await expect(
    page.getByText(
      /Anish Shah builds AI systems and teaches people how to build/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Test sets, LLM judges, human review, and traces that show why a run failed.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Browse talks and workshops/u }),
  ).toHaveAttribute("href", "/work?bucket=talks-programs#work-index");
  await expect(
    page.getByText("https://www.linkedin.com/in/anish-shah", { exact: true }),
  ).toBeVisible();
  await expect(page.locator('button[hidden]')).toContainText(
    "Copy speaker profile",
  );

  await page.goto("/work", { waitUntil: "load" });
  const organizations = page.locator("#work-organizations");
  await expect(organizations).not.toHaveAttribute("open", "");
  await organizations.locator(":scope > summary").click();
  await expect(organizations).toHaveAttribute("open", "");
  await expect(
    organizations.locator('[data-variant="directory"]'),
  ).toHaveCount(42);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(391);
  await organizations.getByRole("link", { name: /^Fully Connected:/ }).click();
  await expect(page.locator("#work-index-title")).toHaveText("Fully Connected projects");
  await expect(page.locator("li[data-work-id]")).toHaveCount(4);
  await context.close();
});

test("reduced-motion preference resolves to readable final states", async ({ browser }) => {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  expect(
    await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
  ).toBe(true);
  await expect(page.locator("main")).toBeVisible();
  await context.close();
});

test("guitar rig lifts the deck and shows the preset delta in the same readout", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const forbiddenRequests = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if ((url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") || /^\/api\//.test(url.pathname)) forbiddenRequests.push(url.pathname);
  });
  await page.goto("/play/rig");
  const readout = page.locator("#rig-readout");
  const path = readout.getByRole("list", { name: "Audio path" });
  const active = readout.getByRole("list", { name: "In this sound" });
  const lift = page.locator("[data-rig-lift]");
  await expect(readout.getByRole("heading", { name: "At home", exact: true })).toBeVisible();
  await expect(readout.locator("[data-rig-active-preset]")).toHaveText("Clear");
  await expect(path.getByRole("listitem")).toHaveText(["FGN", "→Pedalboard", "→Orange Crush 20RT"]);
  await expect(page.locator("main details[open]")).toHaveCount(0);
  for (const id of ["greer-lightspeed", "keeley-dyno-my-roto"]) await expect(page.locator(`[data-device="${id}"]`)).toHaveAttribute("data-active", "false");
  await lift.focus();
  await page.keyboard.press("Enter");
  await expect(lift).toHaveText("Lower deck");
  await expect(lift).toBeFocused();
  await expect(page.locator("[data-rig-diagram]")).toHaveAttribute("data-deck", "lower");
  await expect(page.locator('[data-device="keeley-compressor-plus"]')).toHaveAttribute("data-active", "true");
  await expect(page.locator('[data-device="gigrig-genx4lc"]')).toBeVisible();
  await expect(page.locator('[data-device="greer-lightspeed"]')).toHaveCount(0);
  await lift.click();
  // Preset links carry the current deck. Wait for the server navigation
  // so we exercise the upper pedals instead of reselecting the lower deck.
  await expect(page.locator("[data-rig-diagram]")).toHaveAttribute("data-deck", "upper");
  const dyno = page.locator('[data-rig-preset="10"]');
  await expect(dyno).toHaveAttribute("href", /[?&]deck=upper(?:&|#|$)/);
  await dyno.click();
  await expect(readout.locator("[data-rig-active-preset]")).toHaveText("Dyno edge");
  for (const id of ["greer-lightspeed", "keeley-dyno-my-roto"]) await expect(page.locator(`[data-device="${id}"]`)).toHaveAttribute("data-active", "true");
  await expect(active).toContainText("Lightspeed");
  await expect(active).toContainText("Dyno My Roto");
  await expect(path).toContainText("Orange Crush 20RT");
  await page.locator('[data-device="greer-lightspeed"] a').press("Enter");
  await expect(readout.locator('[data-rig-inspection="greer-lightspeed"]')).toContainText("Owned");
  await expect(path).toContainText("Orange Crush 20RT");
  await page.locator('[data-rig-object="duo"]').press("Enter");
  await expect(readout.locator('[data-rig-inspection="fender-duo-sonic"]')).toContainText("Duo-Sonic");
  await expect(path).toContainText("Duo-Sonic");
  await expect(readout.locator("[data-rig-active-preset]")).toHaveText("Dyno edge");
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    // Let the visual viewport, media queries and focused SVG link repaint.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const layout = await pageOverflow(page);
    expect(layout.viewportWidth).toBe(width);
    expect(layout.documentWidth, JSON.stringify(layout.offenders)).toBeLessThanOrEqual(width + 1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const audit = async () => (await new AxeBuilder({ page }).include("[data-gear-rig]").analyze()).violations
    .map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }));
  expect(await audit()).toEqual([]);
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await lift.click();
  await expect(page.locator('[data-rig-diagram][data-deck="lower"]')).toBeVisible();
  expect(await audit()).toEqual([]);
  expect(forbiddenRequests).toEqual([]);
});

test("guitar rig keeps both banks, three routes, downloads and gear deep links without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    await page.goto("/play/rig?bank=1&preset=5&deck=upper");
    const main = page.locator("[data-gear-rig]");
    const readout = main.locator("#rig-readout");
    const diagram = main.locator("[data-rig-diagram]");
    const route = readout.getByRole("list", { name: "Audio path" });
    const setup = main.getByRole("navigation", { name: "Choose a setup" });
    await expect(main.getByRole("heading", { name: "Guitar rig", level: 1 })).toBeVisible();
    await expect(route).toContainText("Orange Crush 20RT");
    await expect(diagram.locator("[data-cable]")).toHaveCount(2);
    await expect(main.locator("[data-rig-preset]")).toHaveCount(14);
    await main.getByRole("link", { name: "Fender / Duo-Sonic", exact: true }).tap();
    await expect(diagram).toHaveAttribute("data-guitar", "duo");
    await main.getByRole("link", { name: "Lift deck", exact: true }).tap();
    await expect(diagram).toHaveAttribute("data-deck", "lower");
    await expect(diagram.locator('[data-device="keeley-compressor-plus"]')).toHaveAttribute("data-active", "true");
    await main.getByRole("link", { name: "02 / Guitar + tape", exact: true }).tap();
    await expect(main.locator("[data-rig-preset]")).toHaveCount(7);
    await setup.getByRole("link", { name: "To tape", exact: true }).tap();
    await expect(route).toContainText("Headphones");
    await expect(diagram.locator('[data-cable="g3-op1-control"]')).toHaveCount(1);
    await expect(diagram.locator('[data-cable="board-orange"]')).toHaveCount(0);
    await expect(diagram.locator('[data-cable="board-opus"]')).toHaveCount(1);
    await main.getByText("Wiring & build notes", { exact: true }).tap();
    await expect(main.locator('[data-route="opus-op1"]')).toContainText("LINE IN");
    await expect(main.getByText("CC 105", { exact: true })).toBeVisible();
    await setup.getByRole("link", { name: "Out loud", exact: true }).tap();
    await expect(route).toContainText("EP-35");
    await expect(route).not.toContainText("EP-127");
    await expect(diagram.locator('[data-cable="op1-phones"]')).toHaveCount(0);
    await expect(diagram.locator('[data-cable="ep127-control"]')).toHaveCount(1);
    await readout.getByText("Inspect gear", { exact: true }).tap();
    await readout.getByRole("link", { name: "EP-127 K.O. pedal", exact: true }).tap();
    await expect(page).toHaveURL(/bank=2&preset=5&deck=lower&scene=portable&guitar=duo&inspect=te-ep127#rig-readout$/u);
    await expect(readout.locator('[data-rig-inspection="te-ep127"]')).toContainText("Owned");
    await expect(route).toContainText("EP-35");
    await main.getByRole("link", { name: "01 / Guitar only", exact: true }).tap();
    await expect(diagram.locator('[data-cable="g3-op1-control"]')).toHaveCount(0);
    await expect(readout.locator("[data-rig-active-preset]")).toHaveText("Heavy");
    for (const [id, text] of [["boss-rc1", "Owned and kept off this board plan"], ["fishman-fluence", "exact model code is still to be checked"]]) {
      await page.goto(`/play/rig#gear-${id}`);
      const entry = main.locator(`[id="gear-${id}"]`).locator("xpath=ancestor::details[1]");
      await expect(entry).toHaveAttribute("open", "");
      await expect(entry).toContainText(text);
    }
    await main.getByText("Sources & downloads", { exact: true }).tap();
    await expect(main.getByRole("link", { name: /Download gear data/ })).toHaveAttribute("href", "/data/gear.v1.json");
    const response = await page.request.get("/data/gear.v1.json");
    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    expect(data.manifest.build.revision).toBe("07");
    expect(data.manifest.items.find(item => item.id === "canvas-power-6").status).toBe("owned");
    expect((await pageOverflow(page)).documentWidth).toBeLessThanOrEqual(391);
  } finally { await context.close(); }
});

test("the business card shares only the public homepage after an explicit action", async ({ page }) => {
  const canonical = "https://anish-shah-is.online/";
  await page.addInitScript(() => {
    window.cardCalls = [];
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async url => {
        if (window.blockCopy) throw new DOMException("Denied", "NotAllowedError");
        window.cardCalls.push({ copy: url });
      },
    } });
    Object.defineProperty(navigator, "share", { value: async data => {
      if (window.cancelShare) throw new DOMException("Cancelled", "AbortError");
      window.cardCalls.push({ share: data });
    } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const opener = page.getByRole("link", { name: "Business card", exact: true });
  await opener.press("Enter");
  await expect(page).toHaveURL("/card");
  await expect(opener).toHaveAttribute("aria-current", "page");
  await page.goto("/card?from=fixture#example");
  const main = page.locator("main");
  await expect(main.getByRole("img")).toBeInViewport({ ratio: 1 });
  await expect(main.locator('a[href="https://anish-shah-is.online/"]')).toBeVisible();
  const share = main.getByRole("button", { name: "Share", exact: true });
  const copy = main.getByRole("button", { name: "Copy link" });
  await expect(share).toBeVisible();
  expect(await page.evaluate(() => window.cardCalls)).toEqual([]);
  await share.click();
  await copy.click();
  await expect(main.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => window.cardCalls)).toEqual([
    { share: { title: "Anish Shah", url: canonical } },
    { copy: canonical },
  ]);
  await page.evaluate(() => { window.blockCopy = true; window.cancelShare = true; });
  await share.click();
  await expect(main.getByRole("status")).toBeEmpty();
  await copy.click();
  await expect(main.getByRole("status")).toContainText("web address");
});

test("the business card and download work without scripts on a small phone", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } });
  try {
    await page.goto("/about");
    await page.getByRole("link", { name: "Business card", exact: true }).click();
    await expect(page).toHaveURL("/card");
    const code = page.locator('main img[src="/assets/card/portfolio.svg"]');
    await expect(code).toBeInViewport({ ratio: 1 });
    expect(await code.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    await expect(page.locator("main button")).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Save contact" }).click();
    expect((await download).suggestedFilename()).toBe("anish-shah.vcf");
  } finally { await page.close(); }
});
