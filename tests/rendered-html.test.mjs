import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { SIDE_PROJECTS, PROJECT_GROUPS } from "../lib/play-side-projects.ts";
import { projectIndexOrder } from "../lib/play-project-order.ts";
import { films, filmAsset } from "../components/play/rooftops/Reabd.films.ts";
import publicBundle from "../content/public/anish-content.public.v1.json" with {
  type: "json",
};

const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DIST_ROOT = path.join(PROJECT_ROOT, "dist");
const PORT = 41_000 + (process.pid % 8_000);
const BASE_URL = `http://127.0.0.1:${PORT}`;

let server;
let serverOutput = "";

before(async () => {
  server = spawn(
    process.execPath,
    [
      "node_modules/wrangler-e2e/bin/wrangler.js",
      "dev",
      "--config",
      "dist/server/wrangler.json",
      "--compatibility-date",
      "2026-07-28",
      "--port",
      String(PORT),
      "--ip",
      "127.0.0.1",
      "--local",
      "--var",
      "NODE_ENV:development",
      "--var",
      "RATE_LIMIT_SALT:synthetic-rendered-test-salt-not-a-secret",
      "--log-level",
      "error",
      "--persist-to",
      `.wrangler/rendered-test-${process.pid}`,
    ],
    {
      cwd: PROJECT_ROOT,
      env: {
        ...process.env,
        WRANGLER_LOG_PATH: path.join(
          PROJECT_ROOT,
          `.wrangler/rendered-test-${process.pid}.log`,
        ),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });

  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (server.exitCode !== null) {
      assert.fail(`Production server exited early.\n${serverOutput}`);
    }
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
    } catch {
      // The local Worker is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`Production server did not become ready.\n${serverOutput}`);
}, { timeout: 20_000 });

after(async () => {
  if (server?.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");
  await exited;
});

async function render(pathname = "/") {
  return fetch(`${BASE_URL}${pathname}`, {
    headers: { accept: "text/html" },
  });
}

async function renderWithoutFollowingRedirect(pathname) {
  return fetch(`${BASE_URL}${pathname}`, {
    headers: { accept: "text/html" },
    redirect: "manual",
  });
}

async function renderHtml(pathname) {
  const response = await render(pathname);
  assert.equal(response.status, 200, `${pathname} did not render`);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  return response.text();
}

async function walk(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...await walk(target));
    else if (entry.isFile()) files.push(target);
  }
  return files;
}

function documentMarkup(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function decodeHtml(value) {
  const named = new Map([
    ["amp", "&"],
    ["apos", "'"],
    ["gt", ">"],
    ["lt", "<"],
    ["nbsp", " "],
    ["quot", "\""],
  ]);
  return value
    .replace(/&#x([a-f0-9]+);/gi, (_match, digits) =>
      String.fromCodePoint(Number.parseInt(digits, 16)),
    )
    .replace(/&#(\d+);/g, (_match, digits) =>
      String.fromCodePoint(Number.parseInt(digits, 10)),
    )
    .replace(/&([a-z]+);/gi, (match, name) => named.get(name) ?? match);
}

function visibleText(html) {
  return decodeHtml(documentMarkup(html).replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function initiallyVisibleText(html) {
  const markup = documentMarkup(html).replace(
    /<details(?![^>]*\bopen\b)[^>]*>([\s\S]*?)<\/details>/gi,
    (_details, body) => body.match(/<summary\b[\s\S]*?<\/summary>/i)?.[0] ?? "",
  );
  return visibleText(markup);
}

test("homepage renders four illustrated work types and one qualified signal circuit", async () => {
  const html = await renderHtml("/");
  const markup = documentMarkup(html);
  const text = visibleText(html);

  assert.match(
    html,
    /<title>Agent systems that hold up after the demo — Anish Shah<\/title>/i,
  );
  assert.match(markup, />Anish</);
  assert.match(markup, />Shah</);
  assert.match(
    text,
    /I build the systems that make AI agents useful after the demo/i,
  );
  assert.match(text, /Building tools, investigating agent behavior/i);
  for (const line of [
    "Software & tools",
    "Courses & labs",
    "Research & writing",
    "Talks & programs",
  ]) {
    assert.match(text, new RegExp(line.replaceAll("&", "&(?:amp;)?"), "i"));
  }
  assert.match(html, /See the work/i);
  assert.match(markup, /data-work-overview/);
  assert.equal((markup.match(/<li[^>]+data-bucket=/g) ?? []).length, 4);
  assert.equal(
    (markup.match(/<a\b[^>]*href="\/work\/[^"]+"/g) ?? []).length,
    0,
  );
  assert.equal(
    (markup.match(/<a\b[^>]*href="\/work\?bucket=[^"&]+#work-index"/g) ?? [])
      .length,
    4,
  );
  assert(
    (markup.match(
      /<a\b[^>]*href="\/work\?bucket=[^"]+(?:&amp;|&)topic=[^"]+#work-index"/g,
    ) ?? []).length === 0,
  );
  for (const value of ["1M+", "10K+", "$8M+"]) {
    assert.match(
      text,
      new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
  assert.match(text, /Three signals\. One method\./i);
  assert.match(
    text,
    /Independent measures; no shared scale\./i,
  );
  assert.match(text, /Method/i);
  assert.doesNotMatch(text, /What happened after the work shipped/i);
  assert.equal((markup.match(/data-impact-track=/g) ?? []).length, 3);
  assert.equal((markup.match(/data-signal-circuit/g) ?? []).length, 1);
  assert.equal(
    (markup.match(/<details\b[^>]*name="home-signal"/g) ?? []).length,
    3,
  );
  assert.match(text, /Tool calls through the W&B MCP Server/i);
  assert.match(text, /Enrollments across three AI courses/i);
  assert.match(text, /Event pipeline supported/i);
  assert.match(text, /Owner-reviewed November 14, 2026/i);
  assert.doesNotMatch(text, /Scope|Attribution|not revenue|unique learners/i);
  assert.equal((markup.match(/Source &amp; definition/g) ?? []).length, 3);
  assert.doesNotMatch(text, /Tool use followed the MCP server launch/i);
  assert.doesNotMatch(text, /Three AI courses turned working methods/i);
  assert.doesNotMatch(text, /Event programs supported downstream/i);
  assert.doesNotMatch(text, /More than two-thirds|About half/i);
  const main = markup.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? "";
  const mainWordCount =
    initiallyVisibleText(main).match(/[\p{L}\p{N}$+]+/gu)?.length ?? 0;
  assert(
    mainWordCount <= 140,
    `homepage main content exceeds 140 initially visible words (${mainWordCount})`,
  );
  assert.match(html, /property="og:image" content="[^"]*\/og\.jpg"/i);
  assert.match(html, /href="[^"]*\/favicon\.png"/i);
  for (const font of [
    "recursive-latin.woff2",
    "hanken-grotesk-latin.woff2",
    "ibm-plex-mono-medium-latin.woff2",
  ]) {
    assert.match(
      html,
      new RegExp(
        `<link[^>]+rel="preload"[^>]+href="[^"]*\\/fonts\\/${font.replace(".", "\\.")}"[^>]+as="font"[^>]+type="font\\/woff2"[^>]+crossorigin="anonymous"`,
        "i",
      ),
    );
  }
  assert.match(html, /href="#main"[^>]*>Skip to content/i);
  assert.doesNotMatch(markup, /<canvas\b/i);
});

test("all public routes expose useful server-rendered content", async () => {
  const routes = [
    {
      path: "/about",
      required: [
        /About · ML systems/i,
        /turn traces, evaluations, and tools into clearer next actions/i,
        /How the work developed/i,
        /2021–Now/i,
        /Weights &amp; Biases/i,
        /SAP &amp; Brilliant Hire by SAP/i,
        /Temple University/i,
        /Speaker profile/i,
        /For event organizers/i,
        /Agent systems &amp; tool interfaces/i,
        /Evaluation &amp; observability/i,
        /Technical education &amp; workshops/i,
        /Building tool interfaces and recoverable conversations, with examples from MCP and ARIA/i,
        /Tracing failures, testing judges, and checking what an agent evaluation can establish/i,
        /Hands-on labs in reward shortcuts, fine-tuning, and traced experiment loops/i,
        /Copy speaker profile/i,
        /Browse talks and workshops/i,
        /href="https:\/\/www\.linkedin\.com\/in\/anish-shah\/?"/i,
      ],
    },
    {
      path: "/work",
      required: [
        /Built, taught, tested\./i,
        /Work over time\./i,
        /One project per record\. Talks, code, and recordings stay attached\./i,
        /Search projects/i,
        /name="bucket"/i,
        /name="topic"/i,
        /name="year"/i,
        /name="format"/i,
        /Software &amp; tools/i,
        /Courses &amp; labs/i,
        /Research &amp; writing/i,
        /Talks &amp; programs/i,
        /Browse all(?:\s|<!--.*?-->)+organizations/i,
        />Organizations</i,
        /href="\/work\?organization=google-cloud#work-index"/i,
      ],
    },
    {
      path: "/work/wandb-mcp-server",
      required: [/W&amp;B MCP Server/i, />Results</i, /Sources/i],
    },
    {
      path: "/play",
      required: [
        /My Room,? 2001/i,
        /Choose an object\./i,
        />TV<\/strong><small>Watch</i,
        />Bookshelf<\/strong><small>Read</i,
        />Music player<\/strong><small>Listen</i,
        />Record crate<\/strong><small>Collect</i,
        />Computer<\/strong><small>Games</i,
        />Treadmill<\/strong><small>Move</i,
        /data-room-static-stage="true"/i,
        /data-room-project-links="true"/i,
        /aria-labelledby="room-directory-title"/i,
        /fetchpriority="high"/i,
        /my-room-2001-neutral-mobile\.[a-f0-9]{12}\.avif/i,
      ],
    },
    {
      path: "/sources",
      required: [
        /What the numbers mean/i,
        /id="public-footprint"/i,
        /id="internal-analytics"/i,
        /19(?:\s|<!--.*?-->)*claims, each with its limit/i,
        /Count each project once/i,
        /id="bibliography"/i,
      ],
    },
    {
      path: "/privacy",
      required: [
        /Privacy and collections/i,
        /What is stored/i,
        /What visitors load/i,
        /Storage and deletion/i,
        /Provider terms/i,
      ],
    },
  ];

  for (const route of routes) {
    const html = await renderHtml(route.path);
    for (const pattern of route.required) {
      assert.match(html, pattern, `${route.path} is missing ${pattern}`);
    }
    assert.match(html, /<main\b[^>]*\bid="main"[^>]*>/i);
  }
  const workHtml = await renderHtml("/work");
  assert.doesNotMatch(workHtml, /name="organization"/i);
  assert.doesNotMatch(workHtml, /name="role"/i);
  assert.doesNotMatch(
    visibleText(workHtml),
    /\b(?:I|me|my|mine|myself)\b/iu,
    "the default Work overview must remain artifact-first",
  );
  const workDescription = workHtml.match(
    /<meta\b(?=[^>]*\bname="description")(?=[^>]*\bcontent="([^"]*)")[^>]*>/i,
  )?.[1];
  assert(workDescription, "Work must expose a metadata description");
  assert.doesNotMatch(
    decodeHtml(workDescription),
    /\b(?:I|me|my|mine|myself)\b/iu,
    "Work metadata must remain artifact-first",
  );
});

test("Play links to canonical standalone examples and still honors directory bookmarks", async () => {
  const paths = PROJECT_GROUPS.flatMap(({ studies }) => studies.map(id => `/play/projects/${id}`));
  const index = documentMarkup(await renderHtml("/play/projects"));
  assert.match(index, /rel="canonical" href="https:\/\/anish-shah-is\.online\/play\/projects"/u);
  const links = [...index.matchAll(/href="(\/play\/projects\/[^"]+)"/gu)].map(match => match[1]);
  assert.deepEqual(links.slice(0, 3), ["/play/projects/pedal-partner", "/play/projects/naviwatch", "/play/projects/home-pi"]);
  assert.deepEqual(links, projectIndexOrder().map(id => `/play/projects/${id}`));
  assert.equal(index.match(/<small>FlowBlock<\/small>/gu)?.length, 2);
  for (const id of ["cedar-trace", "ridgeway", "hero-hold"]) assert.ok(index.includes(`id="${id}"`));
  assert.doesNotMatch(index, /data-room-static-stage|<canvas\b|data-study=|<video\b|\.mp4/u);
  for (const entry of ["/play", "/play?view=directory"]) {
    const markup = documentMarkup(await renderHtml(entry));
    const directory = markup.match(/<nav\b[^>]*data-room-project-links[^>]*>[\s\S]*?<\/nav>/iu)?.[0] ?? "";
    assert.deepEqual([...directory.matchAll(/href="([^"]+)"/gu)].map(match => match[1]), paths);
    assert.doesNotMatch(markup, /data-study=|<video\b|\.mp4/u);
  }
  for (const id of SIDE_PROJECTS.flatMap(project => project.studies)) {
    const path = `/play/projects/${id}`;
    const response = await renderWithoutFollowingRedirect(path);
    assert.equal(response.status, 200, path);
    const markup = documentMarkup(await response.text());
    const canonical = markup.match(/<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="([^"]+)")[^>]*>/iu)?.[1];
    assert.equal(canonical, `https://anish-shah-is.online${path}`);
    assert.deepEqual([...markup.matchAll(/data-study="([^"]+)"/gu)].map(match => match[1]), [id]);
    assert.match(markup, /<h1\b[^>]*id="rooftop-title"/u);
    assert.equal(markup.match(/<h1\b/gu)?.length, 1, id);
    assert.ok(markup.includes("data-exhibition"), id);
    assert.doesNotMatch(markup, /data-room-project-links|id="project-note"|href="#project-note"|href="\/play\/projects\/[\w-]+" rel="next"/u, id);
    assert.ok(markup.includes('href="/play/projects"'), id);
    if (id === "naviwatch") assert.equal(markup.match(/src="\/assets\/play\/projects\/navi\/\d[^"]+\.png"/g)?.length, 5);
    if (id === "home-pi") assert.match(markup, /src="\/assets\/play\/projects\/house\.svg"/);
    if (id === "namecode") assert.equal(markup.match(/type="radio"/g)?.length, 20);
    if (id === "lantern-crew") assert.equal(markup.match(/data-portrait=/g)?.length, 8);
    if (id === "pedal-partner") {
      assert.match(markup, /src="\/assets\/play\/projects\/vex\/angle-00.webp"/u);
      assert.doesNotMatch(markup, /plates\/pedal-partner.jpg|<canvas\b/iu);
      assert.match(markup, /levelup_banner\.png/);
      assert.doesNotMatch(markup, /night-shift|refinger|pedal-pluck|Night Shift/i);
    }
    if (id === "three-keys") {
      assert.match(markup, /id="screening"/);
      assert.doesNotMatch(markup, /cue-notes|Before the drop|Instrument study|reabd-camera/i);
      const screening = markup.slice(markup.indexOf('id="screening"'), markup.indexOf("</article>"));
      assert.deepEqual([...screening.matchAll(/<h([1-6])\b/gu)].map(match => match[1]), ["1"]);
      const players = markup.match(/<video\b[^>]*>/gu) ?? [];
      assert.equal(players.length, 1);
      assert.match(players[0], /\bcontrols\b/iu);
      assert.match(players[0], /\bplaysinline\b/iu);
      assert.match(players[0], /preload="none"/iu);
      assert.doesNotMatch(players[0], /autoplay|muted|loop/iu);
      assert.ok(players[0].includes(`src="${filmAsset(films[0], "mp4")}"`));
      assert.ok(markup.indexOf('id="film-warning"') >= 0 && markup.indexOf('id="film-warning"') < markup.indexOf(players[0]));
      assert.match(players[0], /aria-describedby="film-warning"/u);
      const tracks = markup.match(/<a\b[^>]*data-film="[^"]+"[^>]*>/gu) ?? [];
      assert.equal(tracks.length, films.length);
      films.forEach((film, i) => assert.ok(tracks[i].includes(`href="${filmAsset(film, "mp4")}"`)));
    } else {
      assert.doesNotMatch(markup, /<video\b|\.mp4/u);
    }
    if (id === "psp-listings") {
      assert.ok(markup.includes('id="psp-directory"'));
      assert.ok(!markup.includes("myrient-memorial.vercel.app"));
      assert.doesNotMatch(markup, /\.zip\b|filename|\?edition=|\sdownload[ =>]/iu);
      assert.match(markup, /psp\.webp/);
      assert.match(markup, /2\.13 TiB/);
      assert.doesNotMatch(markup.match(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/iu)[0], /<a\b|<details\b/u);
      const pasted = await renderWithoutFollowingRedirect(path + "?q=Example%20%28Japan%29.ZIP");
      assert.equal(pasted.status, 307);
      assert.equal(pasted.headers.get("location"), path + "#psp-directory");
      assert.doesNotMatch(await pasted.text(), /\.zip\b/iu);
    }
    if (id === "chord-positions") assert.equal(markup.match(/<audio\b[^>]*preload="none"/g)?.length, 8);
    assert.match(markup, /href="\/play\?view=directory"/u);
    assert.doesNotMatch(markup, /data-room-static-stage|<canvas\b|<link\b(?=[^>]*rel="preload")[^>]*href="\/assets\/play\//iu);
  }
  const unknown = await renderWithoutFollowingRedirect("/play/projects/unknown");
  assert.equal(unknown.status, 404);
  const legacy = await renderWithoutFollowingRedirect("/play?view=directory&rooftop=cedar-trace#rooftop");
  assert.equal(legacy.status, 200);
  const markup = documentMarkup(await legacy.text());
  assert.match(markup, /data-room-static-stage/u);
  assert.match(markup, /id="rooftop"/u);
  assert.match(markup, /data-study="cedar-trace"/u);
  for (const query of ["rooftop=cedar-trace", "view=directory&rooftop=unknown", "view=directory&rooftop=cedar-trace&rooftop=three-keys"]) {
    assert.doesNotMatch(documentMarkup(await renderHtml(`/play?${query}`)), /data-study=/u);
  }
});

test("Reabd serves exact MP4 probe and seek ranges from the reviewed files", async () => {
  for (const film of films) {
    const pathname = filmAsset(film, "mp4");
    const file = await open(path.join(PROJECT_ROOT, "public", pathname));
    try {
      const { size } = await file.stat();
      const ranges = [["0-1", 0, 1]];
      if (film === films[0]) {
        ranges.push(
          ["65531-65551", 65531, 65551],
          [`${size - 64}-`, size - 64, size - 1],
          ["-73", size - 73, size - 1],
        );
      }
      for (const [range, start, end] of ranges) {
        const response = await fetch(`${BASE_URL}${pathname}`, {
          headers: { range: `bytes=${range}` },
          redirect: "manual",
        });
        const label = `${film.slug} bytes=${range}`;
        assert.equal(response.status, 206, label);
        assert.match(response.headers.get("content-type") ?? "", /^video\/mp4\b/i);
        assert.equal(response.headers.get("accept-ranges"), "bytes", label);
        assert.equal(response.headers.get("content-range"), `bytes ${start}-${end}/${size}`, label);
        const expected = Buffer.alloc(end - start + 1);
        assert.equal(response.headers.get("content-length"), String(expected.length), label);
        const { bytesRead } = await file.read(expected, 0, expected.length, start);
        assert.equal(bytesRead, expected.length, label);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, label);
      }
    } finally {
      await file.close();
    }
  }
});

test("Reabd handles metadata, unsatisfiable ranges and speculative requests without video bytes", async () => {
  const pathname = filmAsset(films[0], "mp4");
  const url = `${BASE_URL}${pathname}`;
  const { size } = await stat(path.join(PROJECT_ROOT, "public", pathname));
  const head = await fetch(url, { method: "HEAD", redirect: "manual" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  assert.equal(head.headers.get("content-length"), String(size));
  assert.equal(head.body, null);

  const invalid = await fetch(url, { headers: { range: `bytes=${size}-` }, redirect: "manual" });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), `bytes */${size}`);
  assert.equal((await invalid.arrayBuffer()).byteLength, 0);

  const prefetch = await fetch(url, { headers: { "sec-purpose": "prefetch" }, redirect: "manual" });
  assert.equal(prefetch.status, 204);
  assert.equal(prefetch.body, null);
});

test("About publishes a bounded career profile without resume-level private detail", async () => {
  const response = await fetch(`${BASE_URL}/about`, { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  const main = documentMarkup(html).match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? "";
  assert.equal((main.match(/<h1\b/gi) ?? []).length, 1);
  assert.match(main, /Contact on LinkedIn/i);
  assert.match(
    main,
    /Anish Shah builds agent infrastructure and evaluation workflows at Weights &amp; Biases, part of CoreWeave\./i,
  );
  assert.match(
    main,
    /His path spans programming education, computer-vision research, analytics, recommendation systems, and production ML\./i,
  );
  assert.match(main, />https:\/\/www\.linkedin\.com\/in\/anish-shah<\/span>/i);
  assert.match(main, /<button\b[^>]*\bhidden(?:="")?[^>]*>\s*Copy speaker profile/i);
  assert.doesNotMatch(
    main,
    /mailto:|\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|\b\d{3}[-.)\s]+\d{3}[-.\s]+\d{4}\b|credential\s+id|certificate\s+id|street\s+address/i,
  );
});

test("Sources paginates the complete searchable bibliography 24 rows at a time", async () => {
  const compactHtml = await renderHtml("/sources");
  const compactMarkup = documentMarkup(compactHtml);
  const sourceText = visibleText(compactHtml);
  for (const value of [
    "259",
    "113",
    "246",
    "13",
    "Claims",
    "Method",
    "Sources",
  ]) {
    assert.match(sourceText, new RegExp(value.replace("+", "\\+"), "i"));
  }
  assert.doesNotMatch(sourceText, /184 footprint \+ 85 impact/i);
  assert.doesNotMatch(sourceText, /\b269\b/);
  assert.doesNotMatch(sourceText, /approved public claim/i);
  assert.match(sourceText, /Scope/i);
  assert.match(
    compactMarkup,
    /href="\/sources\?association=claim(?:&amp;|&)q=[^"]+#evidence:[^"]+"/i,
  );
  const compactIndex =
    compactMarkup.match(
      /<section\b[^>]*id="bibliography"[^>]*>[\s\S]*?<\/section>/i,
    )?.[0] ?? "";
  assert.equal(
    (compactIndex.match(/<li\b/g) ?? []).length,
    24,
    "the default bibliography should render its first 24 rows",
  );
  assert.match(compactIndex, /1—24 shown/i);
  assert.match(compactIndex, /Page 1 of 11/i);
  assert.match(
    compactIndex,
    /<form\b[^>]*action="\/sources#bibliography"[^>]*method="get"/i,
  );
  assert.match(compactIndex, /name="q"/i);
  assert.match(compactIndex, /name="kind"/i);
  assert.match(compactIndex, /name="association"/i);
  assert.equal(
    (compactIndex.match(/<li\b[^>]*id="evidence:[^"]+"/gi) ?? []).length,
    24,
    "each visible evidence row should expose a stable fragment target",
  );

  const secondHtml = await renderHtml("/sources?page=2");
  const secondIndex =
    documentMarkup(secondHtml).match(
      /<section\b[^>]*id="bibliography"[^>]*>[\s\S]*?<\/section>/i,
    )?.[0] ?? "";
  assert.equal((secondIndex.match(/<li\b/g) ?? []).length, 24);
  assert.match(secondIndex, /25—48 shown/i);
  assert.match(secondIndex, /Page 2 of 11/i);
  assert.doesNotMatch(secondIndex, /Browse all|Show the first/i);

  const searchHtml = await renderHtml("/sources?q=MCP");
  assert.match(searchHtml, /matching sources/i);
  assert.match(searchHtml, /MCP/i);

  const claimHtml = await renderHtml("/sources?association=claim");
  const claimIndex =
    documentMarkup(claimHtml).match(
      /<section\b[^>]*id="bibliography"[^>]*>[\s\S]*?<\/section>/i,
    )?.[0] ?? "";
  assert.match(claimIndex, /3 matching sources/i);
  assert.equal((claimIndex.match(/<li\b/g) ?? []).length, 3);
  assert.match(claimIndex, /value="claim" selected/i);

  const workHtml = await renderHtml("/sources?association=work");
  const workIndex =
    documentMarkup(workHtml).match(
      /<section\b[^>]*id="bibliography"[^>]*>[\s\S]*?<\/section>/i,
    )?.[0] ?? "";
  assert.match(
    workIndex,
    /href="\/sources\?association=work(?:&amp;|&)page=2#bibliography"/i,
    "association filtering should survive bibliography pagination",
  );
});

test("legacy map URLs redirect to the two-dimensional Work index", async () => {
  const response = await fetch(
    `${BASE_URL}/work?view=map&q=agents&topic=agents&page=2`,
    { redirect: "manual" },
  );
  assert([307, 308].includes(response.status));
  const location = new URL(response.headers.get("location"), BASE_URL);
  assert.equal(location.pathname, "/work");
  assert.equal(location.searchParams.has("view"), false);
  assert.equal(location.searchParams.get("q"), "agents");
  assert.equal(location.searchParams.get("topic"), "agents");
  assert.equal(location.searchParams.get("page"), "2");
});

test("page-only Work URLs canonicalize to the calendar", async () => {
  const response = await renderWithoutFollowingRedirect("/work?page=2");
  assert.equal(response.status, 308);
  const location = new URL(response.headers.get("location"), BASE_URL);
  assert.equal(location.pathname, "/work");
  assert.equal(location.search, "");
});

test("legacy context routes land on a real nested anchor or a useful search", async () => {
  const related = await fetch(
    `${BASE_URL}/work/7-top-machine-learning-operations-startups-and-the-problem-they-solve`,
    { redirect: "manual" },
  );
  assert([307, 308].includes(related.status));
  const relatedLocation = new URL(related.headers.get("location"), BASE_URL);
  assert.equal(
    relatedLocation.pathname,
    "/work/orchestrating-reproducible-automl-experiments-using-pycaret-w-and-b-and-prefect",
  );
  assert.equal(relatedLocation.hash, "#item:fp-0100");
  const relatedHtml = await renderHtml(
    `${relatedLocation.pathname}${relatedLocation.hash}`,
  );
  assert.match(relatedHtml, /id="item:fp-0100"/i);
  assert.match(relatedHtml, /Related context/i);

  const unassociated = await fetch(
    `${BASE_URL}/work/fourthbrain-graduate-testimonial`,
    { redirect: "manual" },
  );
  assert([307, 308].includes(unassociated.status));
  const fallbackLocation = new URL(
    unassociated.headers.get("location"),
    BASE_URL,
  );
  assert.equal(fallbackLocation.pathname, "/work");
  assert.equal(
    fallbackLocation.searchParams.get("q"),
    "FourthBrain Graduate Testimonial",
  );
  assert.equal(fallbackLocation.hash, "#work-index");
});

test("the public shell has the exact compact navigation and footer contract", async () => {
  const html = documentMarkup(await renderHtml("/"));
  const header = html.match(/<header\b[\s\S]*?<\/header>/i)?.[0] ?? "";
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/i)?.[0] ?? "";

  for (const label of ["About", "Work", "Play"]) {
    assert.match(header, new RegExp(`>${label}<`));
  }
  assert.match(header, /data-navigation-key="home"/i);
  assert.match(header, /aria-label="Anish Shah, home"/i);
  assert.equal((header.match(/<a\b[^>]*\bhref="\/card"/giu) ?? []).length, 1);
  assert.match(header, /aria-current="page"/i);
  assert.match(header, /data-primary-navigation/i);
  assert.match(header, /data-primary-navigation-indicator/i);
  assert.doesNotMatch(header, />Sources</);
  for (const label of ["LinkedIn", "GitHub", "W&amp;B", "Sources", "Privacy"]) {
    assert.equal(
      (footer.match(new RegExp(`>${label}<`, "g")) ?? []).length,
      1,
      `${label} must appear exactly once in the footer`,
    );
  }
  assert.match(footer, /© 2026 Anish Shah/);
  assert.doesNotMatch(
    footer,
    /Hugging Face|PyPI|DataTalksClub|Owner Studio|New York|proof travels/i,
  );
});

test("the contact card is noindex and exposes its QR, homepage and download in server HTML", async () => {
  const html = documentMarkup(await renderHtml("/card"));
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/iu)?.[1] ?? "";
  const main = html.match(/<main\b[^>]*\bid="main"[^>]*>([\s\S]*?)<\/main>/iu)?.[1] ?? "";
  assert.equal((main.match(/<h1\b/giu) ?? []).length, 1);
  assert.match(main, /<img\b[^>]*\bsrc="\/assets\/card\/portfolio\.svg"/iu);
  assert.match(main, /<a\b[^>]*\bhref="(?:\/|https:\/\/anish-shah-is\.online\/?)"/iu);
  assert.match(main, /<a\b[^>]*\bhref="\/card\/anish-shah\.vcf"/iu);
  assert.match(head, /<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="https:\/\/anish-shah-is\.online\/card")/iu);
  assert.match(head, /<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="[^"]*\bnoindex\b)/iu);
});

test("the contact download contains only the public name and three clean URLs", async () => {
  const response = await fetch(`${BASE_URL}/card/anish-shah.vcf`, { redirect: "manual" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/vcard;\s*charset=utf-8$/iu);
  assert.equal(response.headers.get("content-disposition"), 'attachment; filename="anish-shah.vcf"');
  assert.match(response.headers.get("x-robots-tag") ?? "", /\bnoindex\b/iu);
  assert.deepEqual((await response.text()).split("\r\n"), [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Shah;Anish;;;",
    "FN:Anish Shah",
    "URL:https://anish-shah-is.online/",
    "URL:https://www.linkedin.com/in/anish-shah",
    "URL:https://github.com/ash0ts",
    "END:VCARD",
    "",
  ]);
});

test("the public surface and build contain no removed experience or private provenance", async () => {
  const forbidden = [
    /field notes/i,
    /remotion/i,
    /motion[-_ ]?story/i,
    /react-loading-skeleton/i,
    /app\.notion\.com/i,
    /notion\.so/i,
    /app\.hex\.tech/i,
    /slack\.com\/archives/i,
    /documents\/new project/i,
    /\/users\/ashah/i,
  ];
  for (const pathname of ["/", "/work", "/play", "/sources", "/privacy"]) {
    const html = await renderHtml(pathname);
    for (const pattern of forbidden) {
      assert.doesNotMatch(html, pattern, `${pathname} contains ${pattern}`);
    }
  }

  const inspectable = (await walk(DIST_ROOT)).filter((file) =>
    /\.(?:css|html|js|json|map|mjs|sql|txt)$/i.test(file),
  );
  for (const file of inspectable) {
    const text = await readFile(file, "utf8");
    for (const pattern of [
      ...forbidden,
      /content\/private/i,
      /anish-content\.v1\.json/i,
    ]) {
      assert.doesNotMatch(
        text,
        pattern,
        `${path.relative(DIST_ROOT, file)} contains ${pattern}`,
      );
    }
  }
  assert.equal(existsSync(path.join(PROJECT_ROOT, "components/VisualArchive.tsx")), false);
  assert.equal(existsSync(path.join(PROJECT_ROOT, "components/LivingWorkIndex.tsx")), false);
  const socialPreviewSize = (
    await stat(path.join(DIST_ROOT, "client/og.jpg"))
  ).size;
  assert(socialPreviewSize > 0);
  assert(
    socialPreviewSize < 200_000,
    `Social preview is ${socialPreviewSize} bytes; budget is 200 KB`,
  );
  assert((await stat(path.join(DIST_ROOT, "client/favicon.png"))).size > 0);
});

test("Home and Work omit 3D, canvas, and chart-library payloads", async () => {
  const workSource = await readFile(
    path.join(PROJECT_ROOT, "app/work/page.tsx"),
    "utf8",
  );
  assert.doesNotMatch(workSource, /three|canvas|VisualArchive/i);

  for (const pathname of ["/", "/work"]) {
    const html = await renderHtml(pathname);
    const markup = documentMarkup(html);
    assert.doesNotMatch(markup, /<canvas\b/i);
    const assets = [
      ...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/gi),
    ].map((match) => match[1]);
    assert(assets.every((asset) => !/three/i.test(asset)));
    assert(
      assets.every((asset) => !/observablehq|WorkPlot|plot-/i.test(asset)),
      "Home and Work must not load a separate charting runtime",
    );
  }
});

test("robots and sitemap publish only public editorial surfaces", async () => {
  const [robots, sitemap] = await Promise.all([
    fetch(`${BASE_URL}/robots.txt`).then((response) => response.text()),
    fetch(`${BASE_URL}/sitemap.xml`).then((response) => response.text()),
  ]);
  assert.match(robots, /Disallow: \/studio/i);
  assert.match(robots, /Disallow: \/api\//i);
  assert.match(robots, /Sitemap: https:\/\/anish-shah-is\.online\/sitemap\.xml/i);
  assert.match(sitemap, /<loc>[^<]+\/work<\/loc>/i);
  assert.match(sitemap, /<loc>[^<]+\/work\/wandb-mcp-server<\/loc>/i);
  for (const bucket of ["products-open-source", "courses-learning", "writing-research", "talks-programs"]) {
    assert.match(sitemap, new RegExp(`<loc>[^<]+/work\\?bucket=${bucket}</loc>`, "u"));
  }
  assert.doesNotMatch(sitemap, /[?&]page=/u);
  assert.match(sitemap, /<loc>[^<]+\/about<\/loc>/i);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/anish-shah-is\.online\/card(?:[/?#<])/iu);
  assert.doesNotMatch(sitemap, /\/studio|\/api\//i);
  assert.doesNotMatch(sitemap, /workers\.dev/i);
  assert.doesNotMatch(sitemap, /<lastmod>/i, "bundle generation is not a substantive page update");
  const disallowed = robots.split("\n").filter((line) => line.startsWith("Disallow: ")).map((line) => line.slice(10).trim());
  const blocked = (pathname) => disallowed.some((pattern) => new RegExp(`^${pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}`).test(pathname));
  for (const parameter of ["q", "topic", "year", "organization", "organizations", "format", "role", "practice", "view"]) {
    assert(blocked(`/work?${parameter}=example`), parameter);
    assert(blocked(`/work?bucket=products-open-source&${parameter}=example`), parameter);
    assert(blocked(`/work/?${parameter}=example`), parameter);
  }
  for (const pathname of ["/", "/about", "/work", "/work?bucket=products-open-source", "/work?bucket=talks-programs&page=2", "/work/wandb-mcp-server", "/assets/organizations/brand.svg"]) {
    assert.equal(blocked(pathname), false, pathname);
  }
});

test("four Work collections self-canonicalize and link every visible project in HTML", async () => {
  const seen = new Set();
  const titles = new Set();
  const types = ["products-open-source", "courses-learning", "writing-research", "talks-programs"];
  for (const bucket of types) {
    const groups = publicBundle.workGroups.filter(({ bucket: kind, publicationState }) => kind === bucket && publicationState === "public");
    for (let page = 1; page <= Math.ceil(groups.length / 24); page += 1) {
      const href = `/work?bucket=${bucket}${page > 1 ? `&page=${page}` : ""}`;
      const markup = documentMarkup(await renderHtml(href));
      const canonical = markup.match(/<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="([^"]+)")[^>]*>/iu)?.[1];
      assert.equal(decodeHtml(canonical ?? ""), `https://anish-shah-is.online${href}`);
      assert.doesNotMatch(markup, /<meta\b[^>]*name="robots"[^>]*noindex/iu);
      const title = markup.match(/<title>([^<]+)<\/title>/iu)?.[1];
      assert(title && !titles.has(title), href);
      titles.add(title);
      for (const [, slug] of markup.matchAll(/<a\b[^>]+href="\/work\/([a-z0-9-]+)(?:#[^"]+)?"[^>]*>/gu)) seen.add(slug);
      if (page < Math.ceil(groups.length / 24)) {
        assert.match(markup, new RegExp(`href="/work\\?bucket=${bucket}&amp;page=${page + 1}(?:#work-index)?"`, "u"));
      }
    }
  }
  assert.deepEqual([...seen].sort(), publicBundle.workGroups.filter(({ publicationState }) => publicationState === "public").map(({ slug }) => slug).sort());
  for (const href of ["/work?bucket=does-not-exist", "/work?bucket=products-open-source&topic=agent-systems", "/work?bucket=products-open-source&utm_source=google"]) {
    assert.match(await renderHtml(href), /<meta\b[^>]*name="robots"[^>]*noindex/iu);
  }
  assert.equal((await render("/work?bucket=courses-learning&page=9")).status, 404);
});

test("public pages expose canonical, social, and structured metadata", async () => {
  const routes = ["/", "/about", "/work", "/play", "/sources", "/privacy"];
  const socialTitles = new Set();
  for (const pathname of routes) {
    const html = await renderHtml(pathname);
    assert.doesNotMatch(html, /static\.cloudflareinsights\.com|data-cf-beacon|cloudflareinsights\.com\/cdn-cgi\/rum/i, "privacy-incompatible analytics must remain disabled");
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert(head, `${pathname} is missing its initial head`);
    const canonical = head.match(
      /<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="([^"]+)")[^>]*>/i,
    )?.[1];
    assert(canonical, `${pathname} is missing its canonical link`);
    assert.equal(new URL(canonical).origin, "https://anish-shah-is.online");
    assert.equal(new URL(canonical).pathname, pathname);
    const socialTitle = head.match(
      /<meta\b(?=[^>]*\bproperty="og:title")(?=[^>]*\bcontent="([^"]+)")[^>]*>/i,
    )?.[1];
    assert(socialTitle, `${pathname} is missing an Open Graph title`);
    socialTitles.add(decodeHtml(socialTitle));
    const description = head.match(
      /<meta\b(?=[^>]*\bname="description")(?=[^>]*\bcontent="([^"]+)")[^>]*>/i,
    )?.[1];
    assert(description, `${pathname} is missing a description`);
    const descriptionLength = decodeHtml(description).length;
    assert(
      descriptionLength >= 80 && descriptionLength <= 160,
      `${pathname} description is ${descriptionLength} characters`,
    );
    assert.match(head, /name="twitter:card"[^>]*content="summary_large_image"/i);
  }
  assert.equal(socialTitles.size, routes.length);

  const [home, about, work] = await Promise.all([
    renderHtml("/"),
    renderHtml("/about"),
    renderHtml("/work/wandb-mcp-server"),
  ]);
  assert.match(home, /"@type":"ProfilePage"/);
  assert.match(home, /"@type":"Person"/);
  assert.match(home, /"@type":"WebSite"/);
  assert.match(about, /"@type":"ProfilePage"/);
  assert.match(about, /"@id":"https:\/\/anish-shah-is\.online\/#anish-shah"/);
  assert.match(about, /"@type":"Person"/);
  assert.doesNotMatch(home + about, /"jobTitle":/);
  const structuredFrom = (html) => JSON.parse(html.match(/<script\b(?=[^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/i)[1]);
  const homePerson = structuredFrom(home)["@graph"].find((entry) => entry["@type"] === "Person");
  const aboutProfile = structuredFrom(about);
  assert.deepEqual(aboutProfile.mainEntity, homePerson);
  assert.equal((about.match(/<title>(.*?)<\/title>/)?.[1].match(/Anish Shah/g) ?? []).length, 1);
  assert.match(work, /"citation":\[/);
  assert.match(work, /"contributor":\{/);
  assert.doesNotMatch(work, /"sameAs":/);
  assert.match(work, /"@type":"CreativeWork"/);
  assert.match(work, /"@type":"BreadcrumbList"/);
  const conciseWorkSummary =
    "Agent access to experiments and traces, with hosted deployment support, compatibility fixes, and usage instrumentation.";
  const workDescription = work.match(
    /<meta\b(?=[^>]*\bname="description")(?=[^>]*\bcontent="([^"]+)")[^>]*>/i,
  )?.[1];
  assert.equal(workDescription, conciseWorkSummary);
  assert.match(
    work,
    /"description":"Agent access to experiments and traces, with hosted deployment support, compatibility fixes, and usage instrumentation\."/,
  );
});

test("expensive and unsupported public requests fail before rendering", async () => {
  for (const pathname of ["/work?page=0", "/work?page=-1", "/work?page=2x", "/work?page=1&page=2", `/work?q=${"x".repeat(201)}`]) {
    const response = await render(pathname);
    assert.equal(response.status, 400, pathname);
    assert.equal(await response.text(), "Bad Request");
  }
  const outOfRange = await render("/work?bucket=products-open-source&page=999999");
  assert.equal(outOfRange.status, 404);
  for (const pathname of ["/_next/rsc", "/work", "/%5fnext/rsc"]) {
    const response = await fetch(`${BASE_URL}${pathname}`, { method: "POST", headers: { "next-action": "malformed", origin: "https://untrusted.example" }, body: "x".repeat(100_000) });
    assert.equal(response.status, 400, pathname);
    assert.equal(await response.text(), "Bad Request");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});

test("every Work route keeps metadata and CreativeWork JSON-LD synchronized", { timeout: 120_000 }, async () => {
  const workGroups = publicBundle.workGroups.filter(
    (group) => group.publicationState === "public",
  );

  for (let index = 0; index < workGroups.length; index += 8) {
    const groupBatch = workGroups.slice(index, index + 8);
    const pages = await Promise.all(
      groupBatch.map(async (group) => ({
        group,
        html: await renderHtml(`/work/${encodeURIComponent(group.slug)}`),
      })),
    );

    for (const { group, html } of pages) {
      const encodedDescription = html.match(
        /<meta\b(?=[^>]*\bname="description")(?=[^>]*\bcontent="([^"]+)")[^>]*>/i,
      )?.[1];
      assert(encodedDescription, `${group.slug} is missing its description`);
      const description = decodeHtml(encodedDescription);
      assert(
        description.length >= 80 && description.length <= 160,
        `${group.slug} description is ${description.length} characters`,
      );

      const structuredDataSource = html.match(
        /<script\b(?=[^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/i,
      )?.[1];
      assert(structuredDataSource, `${group.slug} is missing structured data`);
      const structuredData = JSON.parse(structuredDataSource);
      const creativeWork = structuredData["@graph"]?.find(
        (entry) => entry["@type"] === "CreativeWork",
      );
      assert(creativeWork, `${group.slug} is missing CreativeWork data`);
      assert.equal(
        creativeWork.description,
        description,
        `${group.slug} metadata and JSON-LD descriptions differ`,
      );
    }
  }
});

test("filtered variants are noindexed and the custom 404 is accessible", async () => {
  for (const pathname of ["/work?q=agents", "/sources?q=MCP"]) {
    const html = await renderHtml(pathname);
    assert.match(
      html,
      /<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="[^"]*noindex[^"]*follow)[^>]*>/i,
    );
  }

  const response = await render("/this-page-does-not-exist");
  assert.equal(response.status, 404);
  const html = await response.text();
  assert.match(html, /<main id="main"/i);
  assert.match(html, /That page isn’t here/i);
  assert.match(
    html,
    /<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="[^"]*noindex)[^>]*>/i,
  );
});
