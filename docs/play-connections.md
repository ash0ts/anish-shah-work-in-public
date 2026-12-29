# Play connections: owner setup

This is the provider setup, freshness, publication, and recovery authority for
Play. The protected Studio connects six personal streams without putting credentials
in source code, deployment artifacts, public APIs, or browser storage.

> External provider documentation and mutable account-policy facts were last
> verified on **2026-08-05**, except where a section gives a later date. Recheck
> the linked official provider pages before creating or replacing an
> application; the repository's validated runtime contracts remain
> authoritative for what the site stores and publishes.

Collection synchronization is manual-only. MyAnimeList, Hardcover, Spotify,
Discogs, and Steam call their provider data APIs only after the owner selects
**Refresh all**, or one row's **Sync**, **Sync and publish**, **Refresh now**,
or **Try again**. Public connector reads, OAuth callbacks, credential saves, and
scheduled maintenance never fetch or publish new collection data. Signing in
again or replacing a credential leaves the saved collection as it is until the
next refresh.

Studio presents this as one provider-local lifecycle:

**Connect → Allow public use → Sync → Show**

- Each collapsed provider row shows one public state, the saved item count and
  actual update date, and exactly one next action.
- **Allow public use** records the private permission reference, approval date,
  and optional expiry for both public display and retained last-known-good use.
  The reference is encrypted and never shown again.
- **Sync and publish** is the first synchronization action for MyAnimeList,
  Hardcover, and Steam. Spotify and Discogs require a separate reviewed
  **Publish** step after synchronization because their content-specific
  acknowledgements remain independent of provider permission.
- OAuth callbacks reopen and focus the relevant provider row. A routine
  reauthorization reuses the stored application; replace the app credentials
  only when the registration changed.
- **Advanced / recovery** contains callback registration help, provider
  documentation, diagnostics, fallback configuration, **Undo last refresh**,
  reauthorization, credential replacement, unpublish, and destructive
  disconnect controls.

A failed refresh never erases a valid collection. Studio shows **Saved
snapshot** with the retained count and real update time, then offers a safe
retry when applicable. **Make private** withholds public display while keeping
the connection and snapshot; **Disconnect** deletes them.

## Refresh Play

In Studio's Collections view, select **Refresh all**, or open one row and
select **Refresh now**. **Refresh all** sends one refresh for each connected
collection, one at a time, and lists each result as it arrives. It leaves out
Strava, which has no collection to fetch. It skips a row that is already
refreshing, is waiting out a provider limit, or still needs its sign-in,
credential, or permission. If the session or the connection fails, it sends no
more.

| Result | Public collection |
| --- | --- |
| **Snapshot updated**, with the new item count | The new copy is live |
| **Nothing new since the last refresh** | The same items, with a new update time |
| Studio asks for a decision | Unchanged until the owner chooses |
| Not due, rate limited, or failed | Unchanged |

### When Studio asks first

A provider can answer normally with far less than the owner has, for example
during an outage or after a privacy setting changes. Studio holds a refresh and
saves nothing when:

- it came from a different account than the saved collection;
- it would remove the whole collection, or at least five items and more than a
  fifth of it;
- it would remove that share of a Steam library's played games, because Steam
  can hide play time while the games stay visible; or
- Steam returned no games.

Keeping the saved collection changes nothing. Accepting repeats the refresh,
and Studio asks again if the answer is no longer the one it showed. **Switch
accounts** deletes the previous account's collection and permission, so record
**Allow public use** for the new account and refresh again. **Hide Steam games**
deletes the saved library, which returns to Play only when a later refresh finds
games.

### Undo a refresh

Studio keeps the copy that was live before the current one. **Undo last
refresh** deletes the newer copy and makes the earlier one live again without
contacting the provider. It works once per refresh. Refreshing again brings back
the current data. Nothing is left to undo after an account switch or after
hiding a Steam library. Studio also does not offer it for a Hardcover copy saved
before version 2.12.0, which may name private books.

## Credential map

My Room, 2001 is the public presentation. `/play` reads no connector data; each
direct route reads only the provider shown below.

| Route | Stream | Provider | Obtain from provider | Enter in Studio | Verification |
| --- | --- | --- | --- | --- | --- |
| `/play/watch` | Watch | MyAnimeList | Client ID and client secret | Both app credentials, then approve OAuth | Allow public use → **Sync and publish** |
| `/play/read` | Read | Hardcover | Personal API token | Token, with or without `Bearer` | Allow public use → **Sync and publish** |
| `/play/listen` | Listen | Spotify | Client ID and client secret | Both app credentials, then approve OAuth | Allow public use → **Sync** → review and Publish |
| `/play/collect` | Collect | Discogs | Consumer key and consumer secret | Both app credentials, then approve OAuth | Allow public use → **Sync** → review and Publish |
| `/play/play` | Play | Steam | Web API key and 17-digit SteamID64 | Both values | Allow public use → **Sync and publish** |
| `/play/move` | Move | Strava | Public athlete URL and optional cumulative feed | Athlete URL + complete generated profile-feed/summary iframe | Allow public use; Play uses the saved feed or profile-link fallback |

MyAnimeList is the important distinction: its developer portal correctly gives
you a **client ID** and **client secret**. Those identify the application.
Studio sends you to MyAnimeList for owner approval and exchanges the returned
authorization code for access and refresh tokens. Do not paste the client
secret into a token field or try to create an access token manually.

Spotify follows the same application-then-authorization pattern. Its Top
Tracks response is an affinity ranking for the selected time window, not a
play-count history. Studio never requests listening history or derives minutes,
genres, trends, or a taste profile from Spotify data.

Discogs labels its application credentials **consumer key** and **consumer
secret**. Studio uses them to complete Discogs OAuth 1.0a; it never asks for
the account password or exposes the resulting access-token pair. The public
collection remains off until the owner reviews the normalized physical-media
catalog and explicitly enables publication.

For every API-backed stream, saving credentials establishes only the
connection. Permission and synchronization remain explicit owner actions, and
only a successfully validated snapshot can move the row to **Live**.

## Shared connector setup

Every provider uses the same owner-controlled sequence: prepare the target tier,
create a tier-specific application where OAuth is required, enter credentials
only in that tier's Studio, connect or authorize, record **Allow public use**,
then run the row's synchronization action. Spotify and Discogs finish with a
separate content-specific publication review. Saving credentials or permission
alone never fetches a collection.

### One-time permission setup

An existing installation may temporarily show **Finish permission setup · N of
M ready**. The banner lists only configured providers missing a valid
permission record. Once all configured providers are ready, the owner reviews
and confirms **Finish permission setup** once; future providers then remain
private until their own permission is recorded. After completion, the banner
disappears and permission status stays inside each provider row. Until then, a
collection that is already live keeps refreshing normally.

The implementation still uses the technical `report_only` and `required`
modes and fixed `public_display` plus `retain_last_known_good` scopes. Those are
server policy, not routine Studio choices. Completion remains atomic: the
server refuses it unless every configured provider has both active scopes.

Use the canonical environment guides instead of duplicating their procedures:

- [Testing](./testing.md) owns fresh-clone setup, local secrets, owner fields,
  `doctor`, and the local Studio server.
- [Hosted infrastructure bootstrap](./operations/bootstrap.md) owns one-time
  staging and production resources, durable secrets, Access, and provider-tier
  provisioning.
- [Staging releases](./operations/staging.md) owns live staging preparation,
  isolated acceptance, and noindex/Access verification.
- [Production release](./operations/release.md) owns guarded production code,
  migration, checkpoint, and smoke promotion.

Local, staging, and production keep separate D1 state, encryption material,
Access identity, and OAuth registrations. PR previews are synthetic and cannot
connect providers. Staging cannot issue, stage, accept, or apply a production
promotion code. No credential, snapshot, D1 row, KV value, publication
approval, or encryption key moves between hosted tiers.

Provider credentials and profile URLs are intentionally not loaded from
`.env` or `.env.local`. Variables such as `MAL_CLIENT_ID`,
`MAL_CLIENT_SECRET`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
`DISCOGS_CONSUMER_KEY`, `DISCOGS_CONSUMER_SECRET`,
`HARDCOVER_API_KEY`, `STEAM_API_KEY`, provider profile URLs, and
`NEXT_PUBLIC_STRAVA_EMBED_URL` do not connect a stream. Enter those values
through Studio; API credentials are encrypted in D1, provider profile links are
derived from authenticated identities, and Strava stores only validated athlete
and generated embed URLs.

### Bounded local-to-production promotion

1. Validate locally with `npm run validate` and inspect all affected Play routes.
2. Deploy code, migrations, and intentional non-secret settings.
3. Open the Access-protected production Studio and select **Create one-time
   transfer code**. The code expires after ten minutes and works once.
4. Paste that code into **Local → production** in the local Studio and select
   **Stage in production**. The local server—not the browser—decrypts the local
   Hardcover, Steam, and Strava settings and sends them to the exact
   `PRODUCTION_SITE_URL` over HTTPS.
5. Return to production Studio. Review the provider names, then select
   **Review and import**. Production validates the portable shape and encrypts
   it with the production key without fetching a provider collection. A
   collection already published in production stays public. The next refresh
   asks first if the imported credential opens a different account. A changed
   Strava widget remains on its profile fallback until **Verify now** is
   selected.
6. Record **Allow public use** for each imported provider; publication approval
   is never transferred from local state. Authorize MyAnimeList, Spotify, and Discogs separately
   with their production applications, record their
   permissions, then run each API provider's one explicit synchronization
   action. Complete the Spotify and Discogs publication reviews and inspect all
   six connector-backed object routes.

The transfer never includes MyAnimeList, Spotify, or Discogs app credentials or
OAuth tokens; Spotify or Discogs snapshots and publication approval; any other
provider snapshots; audit history; `.wrangler/state`; or the local encryption
key. A staged payload expires after thirty minutes. Production does not publish
it until the allowlisted owner applies it.

The server-to-server import endpoint is intentionally outside the Studio Access
cookie path so a loopback server can reach it. It rejects browser origins and
cookies, is body-bounded and throttled, and authenticates the exact production
origin and encrypted transaction with the high-entropy, single-use transfer
code. Listing and applying a staged payload remain Access- and owner-protected.

## MyAnimeList

Use separate MyAnimeList API clients for local, staging, and production.

### Local client

1. Open the [MyAnimeList developer portal](https://myanimelist.net/apiconfig)
   and create or edit the local application.
2. Register this exact callback:

   ```text
   http://localhost:3000/api/connectors/myanimelist/oauth/callback
   ```

3. In local Studio, copy the callback shown in the Watch panel and confirm it
   matches character for character.
4. Enter the client ID and client secret, then select **Authorize with
   MyAnimeList**.
5. Sign in to the owner MyAnimeList account and approve access. MyAnimeList
   returns to Studio; no token should appear in the URL or interface.
6. Record **Allow public use**, select **Sync and publish**, confirm **Live**,
   and inspect Watch on the local Play page.

### Staging client

1. Create a separate staging application in the MyAnimeList developer portal.
2. Register this exact callback:

   ```text
   https://staging.anish-shah-is.online/api/connectors/myanimelist/oauth/callback
   ```

3. Enter that application’s client ID and client secret only in staging Studio,
   complete owner approval, record **Allow public use**, then select **Sync and
   publish** and confirm **Live**.
4. Exercise denial, expiry, reauthorization, and Safari callback behavior as
   part of the isolated [staging acceptance](./operations/staging.md).

### Production client

1. Create a separate production application in the same developer portal.
2. Register this exact callback:

   ```text
   https://anish-shah-is.online/api/connectors/myanimelist/oauth/callback
   ```

3. Enter that application’s client ID and client secret only in the production
   HTTPS Studio and complete approval.
4. Record **Allow public use**, select **Sync and publish**, and confirm
   **Live**.

Studio encrypts the client secret, access token, and refresh token. During an
owner-triggered synchronization it refreshes access shortly before expiry,
persists rotated refresh tokens, and retries once after an authorization
failure. This token maintenance never initiates a background collection
refresh. If MyAnimeList revokes access or rejects the refresh token, Studio
reports **Reauthorization required**:

- Choose **Authorize again** to reuse the stored application registration.
- Choose **Replace app credentials** only if the client ID or secret changed.
- If authorization was denied or the ten-minute attempt expired, start it
  again from Studio.
- If callback verification fails, keep the same Studio tab, verify the exact
  callback registration, and start again.

The server stores a complete sanitized Watch snapshot so the distributions are
not biased toward recent updates. The public endpoint sends whole-library
distributions plus only the requested 12, 24, or 36-title gallery page and a
profile link derived from the authorized MyAnimeList identity.

## Hardcover

The key, privacy, status, and rate-limit statements in this section were last
verified against Hardcover's
[setup guide](https://docs.hardcover.app/api/getting-started/) and
[library reference](https://docs.hardcover.app/api/graphql/schemas/userbooks/)
on **2026-12-29**.

1. Read the official setup guide, then select **Create a read-only key** in the
   Read panel's **Advanced / recovery** section. The link preselects
   `read:me:content`, which covers the profile ID and username, and
   `read:library`. A key limited to those two has not been tried with this site.
2. In the Read panel, paste either the bare token or `Bearer <token>`.
3. Select **Connect**, record **Allow public use**, then select **Sync and
   publish**.
4. Confirm **Live** and inspect Read on `/play`.

The server normalizes the authorization value, retrieves the library, and
derives the public profile link from the authenticated identity. The key can
read private books, so the server keeps only books marked **Public** on
Hardcover and drops followers-only, private, and ignored ones before anything is
stored. A response that omits the privacy setting fails the refresh. The public
endpoint sends distributions for those books plus only one bounded gallery page.

A key stops working on the expiration date chosen when it was created, and
Hardcover may reset keys without notice while the API is in beta. Its current
limit is 60 requests per minute. If Studio asks for a new credential, create a
key, choose **Replace credential**, and refresh. If rate-limited, wait before
retrying. The last successful snapshot stays live throughout.

## Spotify

Use separate Spotify applications for local and production. Live staging uses
a third application bound only to staging. Spotify's
[redirect-URI requirements](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)
do not accept `localhost` as an OAuth redirect host; the local callback must
use the explicit loopback address `127.0.0.1` even when Studio itself is
already open at `localhost`.

The Premium/development-mode eligibility statements in this section were last
verified against Spotify's official
[development-mode migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
on **2026-08-05**. The refresh-token lifetime was last verified against its
[expiration announcement](https://developer.spotify.com/blog/2026-06-18-refresh-token-expiration)
on **2026-12-29**.

### Local application

1. Open the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   and create the local application.
2. In the application settings, register this exact redirect URI:

   ```text
   http://127.0.0.1:3000/api/connectors/spotify/oauth/callback
   ```

3. Confirm the application owner has an active Spotify Premium subscription,
   then add the owner Spotify account to the application’s development-mode
   user allowlist. Both are required for a development-mode app to function.
4. In local Studio, open **Listen · Spotify** and confirm its callback matches
   the value above. Enter the local client ID and client secret, then select
   **Authorize with Spotify**.
5. Approve the two displayed permissions for the owner account. Spotify returns
   through `127.0.0.1`; the local owner session accepts either loopback host.
6. Record **Allow public use**, select **Sync**, then review and save the
   provider-specific publication choice. Confirm **Live** and inspect Listen on
   the local Play page.
7. Optionally add an official Spotify track, album, or playlist URL as the
   fallback. Leave **Publish Top Tracks publicly** off during initial testing.

### Staging application

1. Create a separate Spotify application for staging.
2. Register this exact redirect URI:

   ```text
   https://staging.anish-shah-is.online/api/connectors/spotify/oauth/callback
   ```

3. Enter its client ID and secret only in staging Studio, authorize the staging
   owner account, record **Allow public use**, select **Sync**, then complete
   the publication review and confirm **Live**.
4. Test publication acknowledgement, consent-gated playback, expiry,
   reauthorization, and Safari behavior through the
   [staging runbook](./operations/staging.md).

### Production application and publication review

1. Create a separate production application in the Spotify dashboard.
2. Register this exact redirect URI:

   ```text
   https://anish-shah-is.online/api/connectors/spotify/oauth/callback
   ```

3. Enter the production client ID and secret only in the Cloudflare
   Access-protected production Studio. Authorize the owner account there.
4. Record **Allow public use**, select **Sync**, and review the accepted
   snapshot before changing publication.
5. Review the displayed qualification and select the acknowledgement that the
   public site will show Spotify-calculated Top Tracks affinity rather than
   play counts. Then enable **Publish Top Tracks publicly** and save.
6. Open Listen in a logged-out browser. Confirm the ranked list, Spotify
   attribution, direct track links, and consent-gated official player.

Studio requests `user-top-read` and `user-read-private`. It discards country,
subscription, account identifiers, popularity, raw responses, and preview
URLs. It keeps only the current twelve-track rankings for Spotify’s approximate
four-week, six-month, and one-year windows. The ranking order is preserved; the
site does not compare windows or infer play counts, listening time, genres,
trends, or a listener profile.

The fallback accepts only a complete official
`https://open.spotify.com/track/...`, `/album/...`, or `/playlist/...` URL or
the corresponding official embed URL. It is displayed only after visitor
consent. Spotify decides whether and how much audio is playable; the site never
downloads preview audio or promises a fixed clip length.

Spotify refresh tokens expire six months after the original authorization; a
normal refresh does not extend that lifetime. If Studio reports
**Reauthorization required**, select **Authorize again** to reuse the stored
application and create a new authorization. Replace the app credentials only
when the client ID or secret changed. A 403 commonly means the application
owner no longer has Premium or the authorized account is not on the
development-mode allowlist; a 429 requires waiting for the provider’s
`Retry-After` interval. A failed refresh preserves the last eligible snapshot,
and age alone does not unpublish or delete an accepted snapshot. Once provider
permission is active, an older accepted snapshot remains visible as a saved
snapshot with its actual update time. Disconnect deletes
credentials, tokens, snapshots, OAuth state, sync history, fallback, and the
provider publication approval.

The provider row's **Allow public use** step stores a provider-specific
reference encrypted with `CONNECTOR_ENCRYPTION_KEY`. It never returns that
reference after storage. Studio fixes both required scopes as server policy;
the owner supplies only the reference, approval date, and optional expiry. The
one-time **Finish permission setup** action atomically advances the backend
from `report_only` to `required` only when every configured provider is ready.
Required mode withholds missing or expired approvals without deleting the
private snapshot.

Spotify is deliberately excluded from the local-to-production transfer.
Deploy code normally, then authorize and review the separate production
application in production Studio.

## Discogs

Use separate Discogs applications for local, staging, and production. Discogs
calls the two application values a consumer key and consumer secret.

### Local application

1. Open [Discogs developer settings](https://www.discogs.com/settings/developers)
   and create a local application.
2. Register this exact callback:

   ```text
   http://127.0.0.1:3000/api/connectors/discogs/oauth/callback
   ```

3. In local Studio, open **Collect · Discogs** and confirm the displayed
   callback matches. Enter the consumer key and consumer secret, then select
   **Authorize with Discogs**.
4. Approve access to the owner account. Studio completes the signed token
   exchange behind the owner session; OAuth tokens never appear in the page.
5. Record **Allow public use**, select **Sync**, and inspect Overview and Browse
   all on the local Play page. Leave public publication off while testing.

### Staging application

1. Create a separate Discogs application for staging.
2. Register this exact callback:

   ```text
   https://staging.anish-shah-is.online/api/connectors/discogs/oauth/callback
   ```

3. Enter its consumer key and consumer secret only in staging Studio, authorize
   the owner account, record **Allow public use**, select **Sync**, then
   complete the publication review and confirm **Live**.
4. Test publication acknowledgement, expiry, reauthorization, stale behavior,
   and Safari callbacks through the [staging runbook](./operations/staging.md).

### Production application and publication review

1. Create or select the production application and register:

   ```text
   https://anish-shah-is.online/api/connectors/discogs/oauth/callback
   ```

2. Enter the production consumer key and secret only in the Access-protected
   production Studio, then authorize the owner account.
3. Record **Allow public use** and select **Sync**. Review physical-item and
   distinct-release totals, formats, decades, and a sample of the ruled
   collection shelf.
4. Acknowledge that this is a personal, noncommercial public collection, then
   enable **Publish collection publicly**.
5. Open Collect in a logged-out browser and confirm the attribution,
   non-affiliation notice, filters, sorting, and pagination.

Studio retrieves the authenticated identity and folder `0`, then publishes
only titles, artists, release years, normalized physical formats, copy counts,
reconciled distributions, and constructed Discogs links. It excludes cover
images, folders, conditions, ratings, notes, acquisition dates, marketplace
data, pricing, wantlists, account identifiers, and raw provider responses.

Discogs becomes eligible for another owner-triggered refresh after four hours.
Neither public traffic nor the hourly maintenance cron retries a due or failed
synchronization. A 401 requires reauthorization; for a 429, wait until the
Studio-displayed provider retry time before selecting **Refresh now** again.
When Discogs names no wait, Studio uses one minute. The server does not retry a
429 automatically, and any failure leaves the accepted snapshot unchanged.

The owner records provider permission for public display and retained
last-known-good use in the unified protected approval register. An accepted
catalog remains visible as a saved snapshot with its actual update time while
the gate allows it; age alone does not delete or unpublish it. Permission
details never enter public JSON.
Disconnect deletes the application credentials, OAuth state, collection
snapshot, sync history, publication approval, and extended-display approval.
Discogs is deliberately excluded from the local-to-production transfer.

## Steam

1. Read the [Steam Web API overview](https://partner.steamgames.com/doc/webapi_overview).
2. Set both **Profile** and **Game details** to Public in Steam privacy
   settings.
3. Register a standard owner Web API key at
   [Steam Web API key registration](https://steamcommunity.com/dev/apikey).
4. Locate the owner’s 17-digit SteamID64.
5. Confirm the site truthfully declares
   `STEAM_DATA_STORAGE_COUNTRIES=United States`.
6. Enter the API key and SteamID64 in the Play panel, select **Connect**, record
   **Allow public use**, then select **Sync and publish**.
7. Confirm **Live** and inspect Play on `/play`.

The server stores the complete public library with rounded playtime so its
totals and distribution are accurate. The public endpoint sends only one
bounded gallery page plus no more than eight top-played and eight recent games.
It excludes exact minutes, presence, friends, bans, achievements, inventories,
real name, location, remote artwork URLs, and raw provider payloads. Official
game icons are reduced to host-free references and served through the bounded
same-origin artwork endpoint. Retry 429 responses later rather than repeatedly
refreshing.

Steam answers with no games when Game details are private, and users report
that it sometimes does so for public libraries. The server asks once more, then
keeps the saved library and lets the owner decide. Select **Hide Steam games**
when the library was made private on purpose.

## Strava

Strava uses neither an API credential nor a custom API visualization.
The supported embed instructions and generated-path expectations were last
verified against Strava's official documentation on **2026-11-04**.

1. Follow Strava’s [official embed instructions](https://support.strava.com/en-us/articles/15402053-sharing-your-activities-and-routes-with-a-strava-embed).
2. In Studio’s Move panel, enter the public athlete URL, such as
   `https://www.strava.com/athletes/37597587`.
3. If Strava offers a recent profile feed or weekly summary, paste its complete
   generated iframe. Keep the tokenized URL exactly as Strava generated it.
4. Select **Save Strava settings**. Studio makes one anonymous, no-redirect
   header check against this site's actual origin. **Headers allow embedding**
   means only that HTTP and framing policy permit the attempt—not that the
   feed has been visually verified.
   **Verify now** repeats that check only when the owner explicitly requests it.
5. Record **Allow public use**. This authorizes the saved configuration but does
   not run another health check.
6. If headers permit, select **Load Strava preview** in Studio. This is a separate
   consent action that loads only the saved widget. Select **The feed loaded**
   only after seeing the actual feed. The confirmation applies to that exact
   checked widget; if it has changed or the check is older than twelve hours,
   verify again. A confirmed widget remains saved without automatic verification.
6. Open `/play/move`. If headers permit embedding, choose **Load public Strava
   feed** and inspect the feed. Otherwise use the athlete-profile link.
Studio never executes pasted markup. It recognizes only exact generated
`www.strava.com/athletes/.../latest-rides/...`, `activity-summary`, numeric
`strava-embeds.com` activity, or route embed paths. Private-share query parameters, unrelated
paths, non-HTTPS URLs, URL credentials, ports, fragments, and unrecognized
iframe attributes are rejected. If a profile feed redirects to sign-in or
blocks framing, the widget remains visible only to the owner for recovery and
Play uses the public profile-link fallback. Replacing it requires no deployment.

Advanced diagnostics distinguish invalid or retired embed formats, redirects,
provider failures, and framing restrictions. Retired activity embeds under
`/activities/.../embed/...` need fresh code from Strava's share menu; valid
profile-feed embeds are not classified as retired. Enforced CSP
`frame-ancestors` takes precedence over X-Frame-Options, and multiple enforced
policies must all allow this site's origin. Report-only policies do not grant
permission. No check follows redirects or bypasses a provider restriction.

Diagnostics are owner-only. Their saved HTTP result is never labelled a visual
verification, and public reads neither expose it nor repeat the request.

The public site does not fetch, copy, aggregate, or custom-visualize Strava API
data. Reading the public Strava configuration never performs a remote health
check. The official iframe remains the only Strava display surface.

## Routes, retention, and recovery

| Purpose | Route | Owner request |
| --- | --- | --- |
| Start MyAnimeList OAuth | `POST /api/studio/connectors/myanimelist/oauth/start` | `{ "clientId": "…", "clientSecret": "…" }`, or `{}` to reauthorize |
| Finish MyAnimeList OAuth | `GET /api/connectors/myanimelist/oauth/callback` | Provider redirect only |
| Start Spotify OAuth | `POST /api/studio/connectors/spotify/oauth/start` | `{ "clientId": "…", "clientSecret": "…" }`, or `{}` to reauthorize |
| Finish Spotify OAuth | `GET /api/connectors/spotify/oauth/callback` | Provider redirect only |
| Review Spotify display | `GET /api/studio/connectors/spotify/config` | No body |
| Save Spotify display | `PUT /api/studio/connectors/spotify/config` | `{ "publishTopTracks": false, "fallbackEmbed": "optional official URL" }`; publishing also requires explicit acknowledgement |
| Start Discogs OAuth | `POST /api/studio/connectors/discogs/oauth/start` | `{ "consumerKey": "…", "consumerSecret": "…" }`, or `{}` to reauthorize |
| Finish Discogs OAuth | `GET /api/connectors/discogs/oauth/callback` | Provider redirect only |
| Review Discogs display | `GET /api/studio/connectors/discogs/config` | No body |
| Save Discogs display | `PUT /api/studio/connectors/discogs/config` | `{ "publishCollection": false }`; publishing also requires explicit acknowledgement |
| Save/replace Hardcover | `POST /api/studio/connectors/hardcover/credentials` | `{ "secret": "…" }` |
| Save/replace Steam | `POST /api/studio/connectors/steam/credentials` | `{ "apiKey": "…", "steamId64": "…" }` |
| Refresh an API stream | `POST /api/studio/connectors/[provider]/refresh` | No body; `{ "confirm": "…" }` accepts the held refresh the owner was shown |
| Undo the last refresh | `DELETE /api/studio/connectors/[provider]/refresh` | No body; never contacts the provider |
| Read a public API stream | `GET /api/connectors/[provider]` | No owner credential |
| Save/replace Strava | `PUT /api/studio/connectors/strava/config` | `{ "profileUrl": "…", "embed": "optional iframe" }` |
| Verify saved Strava embed | `POST /api/studio/connectors/strava/verify` | No body |
| Read public Strava config | `GET /api/connectors/strava` | No owner credential |
| Disconnect API stream | `DELETE /api/studio/connectors/[provider]/credentials` | No body |
| Disconnect Strava | `DELETE /api/studio/connectors/strava/config` | No body |
| Review composed connector and permission state | `GET /api/studio/connectors/publication-approvals` | No body; references are never returned |
| Save, renew, restore, or make private | `PUT /api/studio/connectors/[provider]/publication-approval` | Studio always supplies both fixed scopes plus dates and enabled state; a protected reference is required when none is stored |
| Finish one-time permission setup | `POST /api/studio/connectors/publication-approvals/activate` | No body; succeeds atomically only when every configured provider is approved |
| Issue one-time promotion code | `POST /api/studio/play-promotion/start` | No body; production only |
| Stage local provider settings | `POST /api/studio/play-promotion/send` | `{ "transferCode": "…" }`; loopback only |
| Review promotion queue | `GET /api/studio/play-promotion` | No body; production only |
| Review and import promotion | `POST /api/studio/play-promotion/[id]/apply` | No body; production only; never fetches provider collections |

Every production write requires same-origin access, a verified Cloudflare Access
session, and an exact email allowlist match. Local development uses only the
constrained loopback owner. API credentials
use AES-256-GCM encryption with provider-bound associated data. OAuth state is
single-use, owner-bound, encrypted, and expires after ten minutes.
Promotion codes also expire after ten minutes. A staged encrypted payload has
a 30-minute review window, is cleared on the next hourly retention pass after
expiry, and its transaction row is deleted within 24 hours of creation.

One explicit owner refresh starts at most one synchronization. Studio reports
the result precisely: **Complete** publishes a newly accepted snapshot;
**Needs review** means nothing was saved and the owner must decide; **Already
running** means the existing attempt remains authoritative; **Not due** means no
provider request occurred; and **Rate limited**, **Failed**, or **Public payload
rejected** means no new snapshot was published. It must show the next safe retry
time when available and must not label **Not due** as a successful sync.
**Refresh all** is a Studio convenience over the same per-provider route. It adds
no server route, schedule, or bulk permission.

A transient provider failure preserves the latest accepted snapshot and active
pointer. Accepted snapshots have no age-based deletion or public cutoff; an
approved older snapshot remains available as **Saved snapshot** with its actual
update time.

An existing installation initially preserves already-configured providers while
the owner records permission for each one. Studio surfaces that rollout as the
one-time **Finish permission setup** banner, not as routine scope or mode
controls. A connection with nothing saved yet, or one the owner switches to
another account, is approval-required immediately and remains private until its
own permission is recorded. Replacing a credential for a saved collection keeps
that collection and its permission. After
all configured providers are ready, the owner confirms the setup once and the
server atomically activates `required` mode. Missing, disabled, or expired
permission then withholds public display without deleting the private snapshot.

Routine permission changes remain provider-local. **Make private** preserves
credentials, configuration, and snapshots; **Restore public access** reenables
an unexpired stored record; **Renew permission** updates dates and may replace
the private reference. Disconnect is different: it deletes that provider’s
credentials, snapshots, approval and requirement marker, pending OAuth state,
sync history, and provider-specific audit history, then unpublishes the stream.

Do not paste credentials into source files, deployment variables intended for
browser code, D1 consoles, screenshots, issues, or chat. Rotate
`CONNECTOR_ENCRYPTION_KEY` only as part of a planned full credential reset;
existing ciphertext cannot be decrypted with a different key.
