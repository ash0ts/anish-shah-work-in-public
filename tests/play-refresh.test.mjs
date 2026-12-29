import assert from "node:assert/strict";
import { register, registerHooks } from "node:module";
import test from "node:test";
import { SqliteD1 } from "./fixtures/sqlite-d1.mjs";

register("./content-connector-loader.mjs", import.meta.url);
// The routes read the signed-in owner from request headers, which only exist
// inside a running server.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === "next/headers.js"
      ? {
          url: "data:text/javascript,export const headers = async () => globalThis.__STUDIO_HEADERS__;",
          shortCircuit: true,
        }
      : nextResolve(specifier, context);
  },
});

const [
  connectors,
  { connectorRefreshDelete, connectorRefreshPost },
  { encryptCredential },
  { heldRefreshReason },
  { describeRefresh, planRefreshAll, requestRefresh, reviewChoices },
] = await Promise.all([
  import("../lib/server/connectors/index.ts"),
  import("../lib/server/http/connector-refresh.ts"),
  import("../lib/server/credential-crypto.ts"),
  import("../lib/server/connectors/refresh-guard.ts"),
  import("../app/studio/connectors/refresh-request.ts"),
]);

const START = Date.parse("2026-12-29T12:00:00.000Z");
const OWNER = "owner@example.com";
const KEY = Buffer.alloc(32, 61).toString("base64");
const ORIGIN = "http://localhost:3000";
const APPROVAL = (provider) =>
  `connector.publication_approval.provider.${provider}`;
const PENDING = (provider) =>
  `connector.publication_approval.pending.${provider}`;

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers });
}

function books(count, overrides = {}) {
  return Array.from({ length: count }, (_, index) => ({
    privacy_setting_id: 1,
    status_id: 3,
    rating: 4,
    updated_at: "2026-12-01T00:00:00Z",
    book: { id: index + 1, title: `Book ${index + 1}`, slug: `book-${index + 1}` },
    ...overrides,
  }));
}

function hardcover(library, username = "reader") {
  return async (_url, init) =>
    JSON.parse(init.body).query.includes("Viewer")
      ? json({ data: { me: [{ id: 7, username }] } })
      : json({ data: { user_books: library } });
}

function games(count, minutes = 120) {
  return Array.from({ length: count }, (_, index) => ({
    appid: index + 1,
    name: `Game ${index + 1}`,
    playtime_forever: minutes,
  }));
}

/** `owned` is one library, or a list of replies in the order Steam gives them. */
function steam(...owned) {
  let reply = 0;
  return async (url) => {
    if (String(url).includes("GetPlayerSummaries")) {
      return json({ response: { players: [{ steamid: "7".repeat(17) }] } });
    }
    if (String(url).includes("GetRecentlyPlayedGames")) {
      return json({ response: { total_count: 0, games: [] } });
    }
    const library = owned[Math.min(reply, owned.length - 1)];
    reply += 1;
    return json({
      response: library ? { game_count: library.length, games: library } : {},
    });
  };
}

/** Studio's own refresh path over real SQL, with time under the test's control. */
async function withStudio(context, callback) {
  context.mock.timers.enable({ apis: ["Date"], now: START });
  const database = new SqliteD1();
  const previousFetch = globalThis.fetch;
  globalThis.__ANISH_CONNECTOR_TEST_ENV__ = {
    DB: database,
    CONNECTOR_ENCRYPTION_KEY: KEY,
    NODE_ENV: "development",
    OWNER_EMAILS: OWNER,
    SITE_URL: ORIGIN,
    STEAM_DATA_STORAGE_COUNTRIES: "United States",
  };
  const studio = {
    database,
    later: (minutes) => context.mock.timers.tick(minutes * 60_000),
    connect: (provider, credential) =>
      connectors.saveConnectorCredential(
        provider,
        credential ??
          (provider === "steam"
            ? { apiKey: "a".repeat(32), steamId: "7".repeat(17) }
            : "hardcover-owner-token"),
        OWNER,
      ),
    async refresh(provider, reply, confirm = null) {
      globalThis.fetch = reply;
      return connectors.refreshConnector(provider, "manual", OWNER, confirm);
    },
    undo: (provider) => connectors.undoConnectorRefresh(provider, OWNER),
    async health(provider) {
      const overview = await connectors.getStudioOverview(OWNER);
      return overview.connectors.find((entry) => entry.provider === provider);
    },
    /** What the public site would serve. A pending permission would hide it. */
    async published(provider) {
      const snapshot = await connectors.getPublicConnectorSnapshot(provider);
      return snapshot.status === "ready"
        ? snapshot.payload.library.length
        : snapshot.reason;
    },
    allowPublicUse(provider) {
      database.sqlite
        .prepare("DELETE FROM editorial_settings WHERE key = ?")
        .run(PENDING(provider));
    },
    snapshots: (provider) =>
      database.rows(
        `SELECT status, item_count AS items FROM connector_snapshots
         WHERE provider = ? ORDER BY fetched_at DESC`,
        provider,
      ),
    runs: (provider) =>
      database.rows(
        `SELECT status, error_code AS code FROM sync_runs
         WHERE provider = ? ORDER BY started_at`,
        provider,
      ),
    setting: (key) =>
      database.rows("SELECT key FROM editorial_settings WHERE key = ?", key)
        .length === 1,
    audits: () =>
      database
        .rows("SELECT action FROM audit_log ORDER BY created_at, rowid")
        .map(({ action }) => action),
  };
  try {
    await callback(studio);
  } finally {
    globalThis.fetch = previousFetch;
    delete globalThis.__ANISH_CONNECTOR_TEST_ENV__;
    database.close();
  }
}

/** A connected, permitted collection with one saved copy. */
async function live(studio, provider, reply) {
  assert.deepEqual(await studio.connect(provider), { status: "saved" });
  studio.allowPublicUse(provider);
  const first = await studio.refresh(provider, reply);
  assert.equal(first.status, "complete");
  studio.later(60);
}

test("a refresh reports what changed and keeps one earlier copy", async (context) => {
  await withStudio(context, async (studio) => {
    await studio.connect("hardcover");
    studio.allowPublicUse("hardcover");
    const first = await studio.refresh("hardcover", hardcover(books(10)));
    assert.deepEqual(
      [first.itemCount, first.previousItemCount, first.changed],
      [10, null, true],
    );

    studio.later(60);
    const second = await studio.refresh("hardcover", hardcover(books(12)));
    assert.deepEqual(
      [second.itemCount, second.previousItemCount, second.changed],
      [12, 10, true],
    );

    studio.later(60);
    const third = await studio.refresh("hardcover", hardcover(books(12)));
    assert.deepEqual([third.status, third.changed], ["complete", false]);
    assert.deepEqual(studio.snapshots("hardcover"), [
      { status: "ready", items: 12 },
      { status: "ready", items: 12 },
    ]);
    assert.equal(await studio.published("hardcover"), 12);
  });
});

test("a refresh that loses much of a collection waits for the owner", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(30)));

    const held = await studio.refresh("hardcover", hardcover(books(12)));
    assert.equal(held.status, "needs_review");
    assert.deepEqual(
      { ...held.review, id: null },
      { id: null, reason: "fewer_items", currentCount: 30, nextCount: 12 },
    );
    assert.match(held.review.id, /^[0-9a-f]{32}$/);
    assert.equal(await studio.published("hardcover"), 30);
    assert.deepEqual(studio.snapshots("hardcover"), [
      { status: "ready", items: 30 },
    ]);
    const health = await studio.health("hardcover");
    assert.deepEqual(
      [health.status, health.lastErrorCode, health.itemCount],
      ["error", "needs_review", 30],
    );

    // The provider now returns something the owner was not shown.
    studio.later(1);
    const different = await studio.refresh(
      "hardcover",
      hardcover(books(4)),
      held.review.id,
    );
    assert.equal(different.status, "needs_review");
    assert.equal(different.review.nextCount, 4);
    assert.equal(await studio.published("hardcover"), 30);

    studio.later(1);
    const accepted = await studio.refresh(
      "hardcover",
      hardcover(books(12)),
      held.review.id,
    );
    assert.deepEqual(
      [accepted.status, accepted.itemCount, accepted.previousItemCount],
      ["complete", 12, 30],
    );
    assert.equal(await studio.published("hardcover"), 12);
    assert.equal((await studio.health("hardcover")).lastErrorCode, null);
  });
});

test("the hold covers empty results and large losses, not ordinary edits", () => {
  const profileUrl = "https://hardcover.app/@reader";
  const reason = (currentCount, nextCount, current = {}, next = {}) =>
    heldRefreshReason(
      {
        id: "saved",
        itemCount: currentCount,
        payload: { profileUrl, ...current },
      },
      { itemCount: nextCount, payload: { profileUrl, ...next } },
    )?.reason ?? null;

  assert.equal(reason(1, 0), "fewer_items");
  assert.equal(reason(0, 0), null);
  assert.equal(reason(10, 6), null);
  assert.equal(reason(25, 20), null);
  assert.equal(reason(25, 19), "fewer_items");
  assert.equal(reason(300, 295), null);
  assert.equal(reason(300, 400), null);

  const played = (playedGameCount) => ({ totals: { playedGameCount } });
  assert.equal(reason(300, 300, played(250), played(0)), "fewer_played");
  assert.equal(reason(300, 300, played(250), played(245)), null);

  // Steam and Spotify profile links differ only by letter case at times.
  assert.equal(
    reason(10, 10, {}, { profileUrl: "https://hardcover.app/@Reader" }),
    null,
  );
  assert.equal(
    reason(10, 10, {}, { profileUrl: "https://hardcover.app/@someone" }),
    "account_changed",
  );
  assert.equal(reason(10, 10, {}, { profileUrl: null }), "account_changed");
});

test("another account changes nothing until the owner switches to it", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));

    const held = await studio.refresh(
      "hardcover",
      hardcover(books(40), "someone-else"),
    );
    assert.equal(held.status, "needs_review");
    assert.equal(held.review.reason, "account_changed");
    assert.equal(await studio.published("hardcover"), 10);

    studio.later(1);
    const switched = await studio.refresh(
      "hardcover",
      hardcover(books(40), "someone-else"),
      held.review.id,
    );
    assert.deepEqual(switched, {
      status: "failed",
      provider: "hardcover",
      code: "account_changed",
      retryable: false,
    });
    assert.deepEqual(studio.snapshots("hardcover"), []);
    assert.equal(studio.setting(PENDING("hardcover")), true);
    assert.equal(await studio.published("hardcover"), "visibility_withheld");
    const stored = JSON.stringify(studio.database.rows("SELECT * FROM audit_log"));
    assert.equal(stored.includes("someone-else"), false);
  });
});

test("an empty Steam reply keeps the saved library", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "steam", steam(games(6)));

    // One empty reply and then the library: an ordinary refresh.
    const recovered = await studio.refresh("steam", steam(null, games(7)));
    assert.deepEqual([recovered.status, recovered.itemCount], ["complete", 7]);

    studio.later(1);
    const held = await studio.refresh("steam", steam(null));
    assert.equal(held.status, "needs_review");
    assert.deepEqual(
      { ...held.review, id: null },
      { id: null, reason: "not_visible", currentCount: 7, nextCount: 0 },
    );
    assert.equal(await studio.published("steam"), 7);

    studio.later(1);
    const hidden = await studio.refresh("steam", steam(null), held.review.id);
    assert.equal(hidden.status, "withheld");
    assert.deepEqual(studio.snapshots("steam"), [
      { status: "withheld", items: 0 },
    ]);
    assert.equal(await studio.published("steam"), "visibility_withheld");

    // Nothing is saved any more, so a second empty reply has nothing to lose.
    studio.later(1);
    assert.equal((await studio.refresh("steam", steam(null))).status, "withheld");

    studio.later(1);
    const visible = await studio.refresh("steam", steam(games(7)));
    assert.equal(visible.status, "complete");
    assert.equal(await studio.published("steam"), 7);
  });
});

test("Steam play time that disappears waits for the owner", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "steam", steam(games(20)));
    const held = await studio.refresh("steam", steam(games(20, 0)));
    assert.equal(held.status, "needs_review");
    assert.deepEqual(
      { ...held.review, id: null },
      { id: null, reason: "fewer_played", currentCount: 20, nextCount: 0 },
    );
    assert.equal(await studio.published("steam"), 20);
  });
});

test("undo returns to the copy before the last refresh", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));
    assert.equal((await studio.health("hardcover")).previousSnapshot, null);
    assert.deepEqual(await studio.undo("hardcover"), {
      status: "unavailable",
      provider: "hardcover",
      reason: "no_previous",
    });

    await studio.refresh("hardcover", hardcover(books(11)));
    assert.deepEqual((await studio.health("hardcover")).previousSnapshot, {
      itemCount: 10,
      fetchedAt: "2026-12-29T12:00:00.000Z",
    });

    // A refresh in progress would replace the copy this one returns to.
    studio.database.sqlite
      .prepare(
        `INSERT INTO sync_runs (id, provider, trigger, status, started_at)
         VALUES ('running', 'hardcover', 'manual', 'running', ?)`,
      )
      .run(new Date().toISOString());
    assert.equal((await studio.undo("hardcover")).reason, "busy");
    assert.equal(await studio.published("hardcover"), 11);
    studio.database.sqlite.exec("DELETE FROM sync_runs WHERE id = 'running'");

    globalThis.fetch = () => assert.fail("Undo must not contact the provider.");
    assert.deepEqual(await studio.undo("hardcover"), {
      status: "restored",
      provider: "hardcover",
      itemCount: 10,
      fetchedAt: "2026-12-29T12:00:00.000Z",
    });
    assert.equal(await studio.published("hardcover"), 10);
    assert.equal(studio.audits().at(-1), "connector.refresh_undone");
    assert.equal((await studio.undo("hardcover")).reason, "no_previous");
  });
});

test("undo keeps the current copy when the earlier one is no longer valid", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));
    studio.database.sqlite.exec(
      `UPDATE connector_snapshots
       SET public_payload_json = json_set(public_payload_json, '$.coverage', 'Unknown')`,
    );
    await studio.refresh("hardcover", hardcover(books(11)));
    assert.equal((await studio.undo("hardcover")).reason, "previous_invalid");
    assert.equal(await studio.published("hardcover"), 11);
  });
});

test("undo never returns to a Hardcover copy that may name private books", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));
    // Copies saved before private books were left out use this older label.
    studio.database.sqlite.exec(
      `UPDATE connector_snapshots
       SET public_payload_json = json_set(
         public_payload_json, '$.coverage', 'Complete book library at sync')`,
    );
    assert.equal(await studio.published("hardcover"), 10);

    await studio.refresh("hardcover", hardcover(books(9)));
    assert.equal((await studio.health("hardcover")).previousSnapshot, null);
    assert.equal((await studio.undo("hardcover")).reason, "previous_invalid");
    assert.equal(await studio.published("hardcover"), 9);

    // One unreadable copy must not take the rest of Studio down with it.
    studio.database.sqlite.exec(
      `UPDATE connector_snapshots SET public_payload_json = 'not json'
       WHERE item_count = 10`,
    );
    assert.equal((await studio.health("hardcover")).itemCount, 9);
  });
});

test("replacing a credential leaves the live collection alone", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));
    const approvalValue = '{"stored":"encrypted"}';
    studio.database.sqlite
      .prepare(
        `INSERT INTO editorial_settings (key, value_json, updated_by_email, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(APPROVAL("hardcover"), approvalValue, OWNER, new Date().toISOString());
    const expired = async () => json({ error: "expired" }, 401);
    assert.equal((await studio.refresh("hardcover", expired)).code, "credential_expired");
    assert.equal((await studio.health("hardcover")).lastErrorCode, "credential_expired");

    studio.later(1);
    await studio.connect("hardcover", "replacement-owner-token");
    const health = await studio.health("hardcover");
    assert.deepEqual(
      [health.status, health.lastErrorCode, health.itemCount],
      ["healthy", null, 10],
    );
    assert.equal(studio.setting(APPROVAL("hardcover")), true);
    assert.equal(studio.setting(PENDING("hardcover")), false);
    assert.equal(studio.audits().at(-1), "connector.credential_saved");

    studio.later(1);
    const next = await studio.refresh("hardcover", hardcover(books(11)));
    assert.deepEqual([next.status, next.previousItemCount], ["complete", 10]);
  });
});

test("a first credential still asks for permission before anything is public", async (context) => {
  await withStudio(context, async (studio) => {
    await studio.connect("steam");
    assert.equal(studio.setting(PENDING("steam")), true);

    // A hidden library is not a saved collection, so its marker goes too.
    await studio.refresh("steam", steam(null));
    assert.deepEqual(studio.snapshots("steam"), [{ status: "withheld", items: 0 }]);
    studio.allowPublicUse("steam");
    studio.later(1);
    await studio.connect("steam");
    assert.deepEqual(studio.snapshots("steam"), []);
    assert.equal(studio.setting(PENDING("steam")), true);
  });
});

test("a refresh overtaken by a new credential closes its own run", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(10)));
    const reply = hardcover(books(25));
    const overtaken = await studio.refresh("hardcover", async (url, init) => {
      if (!init.body.includes("Viewer")) {
        // Another tab signs in again, which leaves this run in place.
        studio.database.sqlite.exec(
          `UPDATE connector_credentials SET generation = generation + 1`,
        );
      }
      return reply(url, init);
    });
    assert.deepEqual(overtaken, {
      status: "failed",
      provider: "hardcover",
      code: "credential_changed",
      retryable: true,
    });
    assert.deepEqual(studio.runs("hardcover").at(-1), {
      status: "failed",
      code: "credential_changed",
    });
    assert.equal(await studio.published("hardcover"), 10);

    studio.later(1);
    assert.equal(
      (await studio.refresh("hardcover", hardcover(books(11)))).status,
      "complete",
    );
  });
});

const oauthProviders = {
  myanimelist: {
    start: connectors.startMyAnimeListOAuth,
    stage: connectors.stageMyAnimeListOAuthCallback,
    complete: connectors.completeMyAnimeListOAuth,
    client: { clientId: "client-id-two", clientSecret: "client-secret-two" },
    saved: {
      kind: "oauth",
      clientId: "client-id-one",
      clientSecret: "client-secret-one",
      accessToken: "saved-access-token",
      refreshToken: "saved-refresh-token",
      accessTokenExpiresAt: new Date(START + 3_600_000).toISOString(),
    },
    tokens: () =>
      json({
        expires_in: 3600,
        access_token: "new-access-token",
        refresh_token: "new-refresh-token",
      }),
  },
  spotify: {
    start: connectors.startSpotifyOAuth,
    stage: connectors.stageSpotifyOAuthCallback,
    complete: connectors.completeSpotifyOAuth,
    client: { clientId: "client-id-two", clientSecret: "client-secret-two" },
    saved: {
      kind: "oauth",
      clientId: "client-id-one",
      clientSecret: "client-secret-one",
      accessToken: "saved-access-token",
      refreshToken: "saved-refresh-token",
      accessTokenExpiresAt: new Date(START + 3_600_000).toISOString(),
      scopes: ["user-top-read", "user-read-private"],
    },
    tokens: () =>
      json({
        access_token: "new-access-token",
        refresh_token: "new-refresh-token",
        expires_in: 3600,
        token_type: "Bearer",
        scope: "user-top-read user-read-private",
      }),
  },
  discogs: {
    start: connectors.startDiscogsOAuth,
    stage: connectors.stageDiscogsOAuthCallback,
    complete: connectors.completeDiscogsOAuth,
    client: { consumerKey: "consumer-key-two", consumerSecret: "consumer-secret-two" },
    saved: {
      kind: "oauth1",
      consumerKey: "consumer-key-one",
      consumerSecret: "consumer-secret-one",
      accessToken: "saved-access-token",
      accessTokenSecret: "saved-access-secret",
    },
    tokens: () =>
      new Response(
        "oauth_token=discogs-token&oauth_token_secret=discogs-secret&oauth_callback_confirmed=true",
        { headers: { "content-type": "application/x-www-form-urlencoded" } },
      ),
  },
};

for (const [provider, flow] of Object.entries(oauthProviders)) {
  for (const replaceApp of [false, true]) {
    test(`signing in to ${provider} again with ${replaceApp ? "a new" : "the same"} app keeps the live collection`, async (context) => {
      await withStudio(context, async (studio) => {
        const now = new Date().toISOString();
        const encrypted = await encryptCredential(flow.saved, KEY, provider);
        const insert = (sql, ...values) =>
          studio.database.sqlite.prepare(sql).run(...values);
        insert(
          `INSERT INTO connector_credentials (
             provider, ciphertext, iv, key_version, credential_label,
             scopes_json, generation, created_at, updated_at
           ) VALUES (?, ?, ?, ?, 'Owner OAuth authorization', '[]', 1, ?, ?)`,
          provider,
          encrypted.ciphertext,
          encrypted.iv,
          encrypted.keyVersion,
          now,
          now,
        );
        insert(
          `INSERT INTO connector_snapshots (
             id, provider, status, public_payload_json, fetched_at, fresh_until, item_count
           ) VALUES ('accepted', ?, 'ready', '{}', ?, ?, 9)`,
          provider,
          now,
          now,
        );
        insert(
          `INSERT INTO sync_runs (id, provider, trigger, status, started_at, finished_at, error_code)
           VALUES ('expired', ?, 'manual', 'failed', ?, ?, 'reauthorization_required')`,
          provider,
          now,
          now,
        );
        const settings = {
          [APPROVAL(provider)]: { stored: "encrypted" },
          [`connector.${provider}.presentation`]: {
            publishCollection: true,
            credentialGeneration: 1,
          },
        };
        for (const [key, value] of Object.entries(settings)) {
          insert(
            `INSERT INTO editorial_settings (key, value_json, updated_by_email, updated_at)
             VALUES (?, ?, ?, ?)`,
            key,
            JSON.stringify(value),
            OWNER,
            now,
          );
        }
        assert.equal(
          (await studio.health(provider)).status,
          "reauthorization_required",
        );

        studio.later(1);
        globalThis.fetch = async () => flow.tokens();
        const browserNonce = "n".repeat(43);
        const started = await flow.start({
          ...(replaceApp ? { ...flow.client, replaceExisting: true } : {}),
          actorEmail: OWNER,
          browserNonce,
          requestUrl: `${ORIGIN}/api/studio/connectors/${provider}/oauth/start`,
        });
        assert.equal(started.status, "authorization_required");
        const authorization = new URL(started.authorizationUrl).searchParams;
        const staged = await flow.stage({
          state: authorization.get("state"),
          requestToken: authorization.get("oauth_token"),
          authorizationCode: "authorization-code-value",
          oauthVerifier: "oauth-verifier-value",
          browserNonce,
          requestUrl: started.callbackUrl,
        });
        assert.equal(staged.status, "ready");
        assert.deepEqual(
          await flow.complete({
            resumeState: staged.resumeState,
            actorEmail: OWNER,
            browserNonce,
            requestUrl: started.callbackUrl,
          }),
          { status: "connected" },
        );

        assert.deepEqual(studio.snapshots(provider), [
          { status: "ready", items: 9 },
        ]);
        assert.equal(studio.setting(APPROVAL(provider)), true);
        assert.equal(studio.setting(PENDING(provider)), false);
        const [presentation] = studio.database.rows(
          "SELECT value_json AS value FROM editorial_settings WHERE key = ?",
          `connector.${provider}.presentation`,
        );
        assert.deepEqual(JSON.parse(presentation.value), {
          publishCollection: true,
          credentialGeneration: provider === "discogs" ? 2 : 1,
        });

        // The sign-in answers the earlier error, so the row can refresh again.
        const health = await studio.health(provider);
        assert.deepEqual([health.lastErrorCode, health.itemCount], [null, 9]);
        assert.notEqual(health.status, "reauthorization_required");
        const [audit] = studio.database.rows(
          "SELECT details_json AS details FROM audit_log WHERE action = 'connector.oauth_connected'",
        );
        assert.deepEqual(JSON.parse(audit.details), {
          appCredentials: replaceApp ? "supplied" : "reused",
        });
      });
    });
  }
}

test("the refresh route accepts only an owner's refresh, confirmation, or undo", async (context) => {
  await withStudio(context, async (studio) => {
    await live(studio, "hardcover", hardcover(books(30)));
    const signedIn = new Headers({
      "x-anish-authenticated-user-email": OWNER,
      "x-anish-authenticated-auth-source": "cloudflare-access",
    });
    const send = async (method, { body, headers = {}, as = signedIn, provider = "hardcover" } = {}) => {
      globalThis.__STUDIO_HEADERS__ = as;
      const handler = method === "POST" ? connectorRefreshPost : connectorRefreshDelete;
      const response = await handler(
        new Request(`${ORIGIN}/api/studio/connectors/${provider}/refresh`, {
          method,
          headers: {
            ...(body === undefined ? {} : { "content-type": "application/json" }),
            ...headers,
          },
          ...(body === undefined ? {} : { body }),
        }),
        { params: Promise.resolve({ provider }) },
      );
      return { status: response.status, headers: response.headers, body: await response.json() };
    };

    try {
      globalThis.fetch = () => assert.fail("A rejected request reached the provider.");
      for (const method of ["POST", "DELETE"]) {
        const elsewhere = { headers: { origin: "https://elsewhere.example" } };
        assert.equal((await send(method, elsewhere)).status, 403);
        assert.equal((await send(method, { as: new Headers() })).status, 401);
        const visitor = new Headers(signedIn);
        visitor.set("x-anish-authenticated-user-email", "visitor@example.com");
        assert.equal((await send(method, { as: visitor })).status, 403);
        assert.equal((await send(method, { provider: "unknown" })).status, 404);
      }
      for (const [body, status] of [
        ["[]", 400],
        ["null", 400],
        ["{", 400],
        ['{"confirm":true}', 400],
        ['{"confirm":"short"}', 400],
        [`{"confirm":"${"a".repeat(32)}","provider":"steam"}`, 400],
        [`{"confirm":"${"a".repeat(400)}"}`, 413],
      ]) {
        assert.equal((await send("POST", { body })).status, status, body);
      }

      globalThis.fetch = hardcover(books(12));
      const held = await send("POST");
      assert.equal(held.status, 409);
      assert.equal(held.headers.get("cache-control"), "private, no-store");
      assert.equal(
        held.body.error,
        "This refresh found 12 items, and the saved collection has 30. Nothing was saved.",
      );

      studio.later(1);
      const confirm = JSON.stringify({ confirm: held.body.review.id });
      const accepted = await send("POST", { body: confirm });
      assert.equal(accepted.status, 200);
      assert.deepEqual(
        [accepted.body.itemCount, accepted.body.previousItemCount],
        [12, 30],
      );

      const undone = await send("DELETE");
      assert.equal(undone.status, 200);
      assert.equal(undone.headers.get("cache-control"), "private, no-store");
      assert.equal(undone.body.itemCount, 30);
      const again = await send("DELETE");
      assert.equal(again.status, 409);
      assert.equal(again.body.error, "There is no earlier copy to go back to.");
    } finally {
      delete globalThis.__STUDIO_HEADERS__;
    }
  });
});

test("Studio says what each refresh did in one sentence", async (context) => {
  const describe = (status, result, environment = "hosted") =>
    describeRefresh({ ok: status < 400, status }, result, environment);
  const complete = { status: "complete", itemCount: 57, previousItemCount: 52 };

  assert.equal(
    describe(200, { ...complete, changed: true }).message,
    "Snapshot updated · 57 items, up from 52.",
  );
  assert.equal(
    describe(200, { ...complete, previousItemCount: 60, changed: true }).message,
    "Snapshot updated · 57 items, down from 60.",
  );
  assert.equal(
    describe(200, { ...complete, previousItemCount: 57, changed: true }, "local")
      .message,
    "Local snapshot updated · 57 items.",
  );
  const unchanged = describe(200, { ...complete, changed: false });
  assert.equal(
    unchanged.message,
    "Nothing new since the last refresh · 57 items.",
  );
  assert.equal(unchanged.updated, false);

  const review = { id: "a".repeat(32), reason: "fewer_items", currentCount: 52, nextCount: 3 };
  const held = describe(409, { status: "needs_review", review, error: "Held." });
  assert.deepEqual(
    [held.held, held.updated, held.reconcile, held.stopsOthers],
    [{ review, message: "Held." }, false, true, false],
  );

  const limited = describe(429, {
    status: "failed",
    error: "Raw text",
    retryNotBefore: "2026-12-29T13:00:00.000Z",
  });
  assert.match(limited.message, /^The provider is limiting requests\. Try again after /);
  assert.equal(limited.retryNotBefore, "2026-12-29T13:00:00.000Z");
  assert.equal(describe(424, { error: "Reconnect." }).message, "Reconnect.");
  assert.deepEqual(
    [
      describe(200, { status: "withheld", message: "Hidden on Steam." }).message,
      describe(202, { status: "already_running" }).updated,
      describe(202, { status: "not_due" }).updated,
    ],
    ["Hidden on Steam.", false, false],
  );
  assert.equal(describe(401, {}).stopsOthers, true);

  const previousFetch = globalThis.fetch;
  context.after(() => {
    globalThis.fetch = previousFetch;
  });
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push([url, init]);
    return json({ ...complete, changed: true });
  };
  await requestRefresh("steam", "hosted");
  await requestRefresh("steam", "hosted", review.id);
  assert.deepEqual(requests, [
    ["/api/studio/connectors/steam/refresh", { method: "POST" }],
    [
      "/api/studio/connectors/steam/refresh",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: review.id }),
      },
    ],
  ]);
  globalThis.fetch = async () => {
    throw new TypeError("offline");
  };
  const offline = await requestRefresh("steam", "hosted");
  assert.deepEqual([offline.stopsOthers, offline.updated], [true, false]);
  assert.match(offline.message, /No new snapshot was saved/);

  for (const reason of ["account_changed", "fewer_items", "fewer_played", "not_visible"]) {
    const choices = reviewChoices(reason);
    assert.match(choices.keep, /^Keep the saved/);
    assert.notEqual(choices.accept, choices.keep);
  }
});

test("Refresh all asks only connected collections that can answer", () => {
  const view = (provider, primaryAction, overrides = {}) => ({
    provider,
    label: provider,
    configured: true,
    primaryAction,
    snapshot: { retryNotBefore: null },
    ...overrides,
  });
  const plan = planRefreshAll(
    [
      view("myanimelist", "refresh"),
      view("hardcover", "record_public_permission"),
      view("spotify", "reauthorize"),
      view("discogs", "refresh", {
        snapshot: { retryNotBefore: new Date(START + 60_000).toISOString() },
      }),
      view("steam", "retry"),
      view("strava", "none"),
      view("steam", "connect", { configured: false }),
    ],
    START,
  );
  assert.deepEqual(
    plan.map(({ provider, skipped }) => [provider, skipped === null]),
    [
      ["myanimelist", true],
      ["hardcover", false],
      ["spotify", false],
      ["discogs", false],
      ["steam", true],
    ],
  );
  assert.equal(plan[1].skipped, "Skipped. Allow public use first.");
  assert.match(plan[3].skipped, /^Skipped\. It can refresh after /);

  const later = planRefreshAll(
    [
      view("discogs", "refresh", {
        snapshot: { retryNotBefore: new Date(START - 1).toISOString() },
      }),
    ],
    START,
  );
  assert.equal(later[0].skipped, null);
});
