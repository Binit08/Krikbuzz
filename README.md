# Krikbuzz Live

A simulated T20 match centre with a live scorecard, reconnect replay, fan predictions, chat, commentary, voice questions, analysis, and wicket alerts.

## Run locally

Use Node.js 24+ and npm. From the repository root, start the local PostgreSQL 17 and Redis 8 services with Docker Compose. They listen on loopback only. The example database credentials are for local use only.

```sh
docker compose -f compose.local.yaml up -d --wait
cd apps/web
npm ci
cp -n .env.example .env
npm run dev
```

The example connection strings match Compose. For existing services, set `DATABASE_URL` and `REDIS_URL` in `apps/web/.env`. The application creates its tables and starts the `demo` match on startup. Run `docker compose -f compose.local.yaml stop` from the repository root to stop both local services and retain match data. Open `http://localhost:3000` for a guest session. Sign up for a fan account to predict, chat, or send questions.

To grant admin access to a known account, run `npm run grant-admin -- fan@example.com` from `apps/web` with access to the database. Registration does not control roles.

### Public demo judge login

The Judge/Admin login screen and the server both provide this shared demo account:

- Email: `judge@krikbuzz.invalid`
- Password: `KrikbuzzJudge2026`

Anyone can use this account to view admin diagnostics and pause, resume, or step the simulated match. It is intentionally public and must not be used for access to sensitive data or real systems.

Run `npm run build && npm start` to test the production build and service worker. The root Dockerfile provides the same setup for Railway. Set `TRUST_PROXY=1` only behind a proxy that appends the client address to `X-Forwarded-For`. Optionally set `TRUSTED_PROXY_IPS` to a comma-separated exact allowlist of trusted proxy addresses.

## Gemini and notifications

Keep server keys in the ignored `apps/web/.env` file. The example enables a low-usage configuration when a Gemini key is present. With `GEMINI_VIEWERS_ONLY=1`, new background commentary and innings recaps require a connected match viewer on at least one instance. Queued work may finish after viewers leave. Completed recaps can also be requested on demand. Scores continue at all times.

| Setting | Example daily attempts | Behaviour when exhausted |
|---|---:|---|
| `GEMINI_COMMENTARY_DAILY_LIMIT` | 300 | Cached phrasing remains available. New outcomes use score-based lines |
| `GEMINI_SUMMARY_DAILY_LIMIT` | 20 | Scorecard highlights remain available |
| `GEMINI_RADIO_DAILY_LIMIT` | 60 | Existing clips and browser speech remain available |
| `GEMINI_ASK_DAILY_LIMIT` | 100 | Direct scorecard questions continue to work. Unrecognized wording receives a refusal |
| `GEMINI_CHAT_DAILY_LIMIT` | 200 | New messages receive HTTP 503 until moderation is available |

The limits apply per database across replicas and reset at UTC midnight. An attempt includes failures. Writing and checking a line or recap can make two requests. These limits do not cap charges in dollars. The local example enables `GEMINI_REUSE_OUTCOMES=1`. Gemini writes a context-free sentence for an outcome, and a second call checks it against that outcome. On a match, the app reuses the sentence with current names and totals. The feed labels reused phrasing. For original generation on each watched delivery, set `GEMINI_REUSE_OUTCOMES=0`. At 2.8 seconds per ball, 300 attempts in that mode last about 14 minutes without retries. An omitted limit disables new attempts in production and is unlimited in development. Zero disables new attempts. Set `GEMINI_VIEWERS_ONLY=0` for unattended commentary. Keep the same configuration on all replicas.

To enable push, use a matching VAPID key pair and a contact URI such as `mailto:your-address@example.com` for `VAPID_SUBJECT`. Keep the private key stable across deployments. Changing it requires a new subscription.

## Feature behaviour

- The built-in simulator plays two T20 innings, scores extras separately, rotates strike, keeps delivery sequence numbers across cycles, and starts another match automatically.
- Over predictions stay open until the first delivery, including a wide or no-ball. Exact buckets earn 10 points and adjacent buckets earn 3. Incomplete and unplayed overs are void. Rankings carry across demo matches. The achievement screen calculates exact-pick streaks from up to 100 recent picks, skipping pending and void picks.
- PostgreSQL stores approved chat and reactions. The rules filter includes English, Hindi and Hinglish checks. Each fan can attempt five chat messages and twenty reactions per ten seconds. Setting `GEMINI_API_KEY` adds model moderation, and provider failures return a retryable error.
- Ask the Match calculates player scores, bowling economy, partnerships, extras, expensive overs and recent completed-over statistics. It links answers to the scorecard or deliveries and labels hypothetical chases. Score commentary is always available. With Gemini configured, background workers write original commentary and three-highlight recaps, review the prose against scorecard evidence, and retry failed jobs. Radio generates shared, on-demand WAV clips in English, Hindi, and Hinglish. The player falls back to browser speech when clip generation or playback fails. Set `GEMINI_TTS_MODEL` or `GEMINI_TTS_VOICE` to override the defaults.
- The scorecard is stored in IndexedDB, and the service worker caches the public shell. To enable push, set `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, and `VAPID_PRIVATE_KEY`. The inbox uses stored wickets. Shot coordinates require a provider that records them.
- The simulator uses the [24 June 2024 India and Australia playing XIs](https://www.cricketworld.com/cricket/australia-vs-india/match/players/72877). Scores, results and bowling rotations are simulated. Existing matches retain their original rosters through both innings. No licensed feed or fabricated shot coordinates are shown.

## Verification

Create the test database once with `docker compose -f compose.local.yaml exec -T postgres createdb -U postgres krikbuzz_test` from the project root. The browser checks need a running production build.

```sh
cd apps/web
npm test
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/krikbuzz_test \
TEST_REDIS_URL=redis://localhost:6379 npm test
TEST_ORIGIN=http://localhost:3000 node check.mjs
```

To explicitly exercise Gemini, run `TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/krikbuzz_test node --env-file=.env check-gemini.mjs` from `apps/web`. This sends up to six real requests using synthetic match and chat data. Add `TEST_ALL_LANGUAGES=1` for two more speech requests in Hindi and Hinglish. It uses separate counters in a temporary schema and can incur provider charges.

Use a dedicated test database. Integration tests create temporary schemas, and the account test creates a temporary user. The browser check uses Chrome, creates a test fan, and tests the production build, including service-worker reload. PostgreSQL and Redis tests are skipped when their URLs are missing.

See the [engineering documentation](docs/index.md) for maintained project guidance and the [API reference](docs/api-reference.md) for public endpoints. The dated verification report is preserved under [reference/](reference/README.md).

## Engineering documentation

The maintained documentation site covers product features, architecture, data, API contracts, configuration, development, deployment, security, and troubleshooting. Its source is in `docs/`, with navigation in `mkdocs.yml`.

```sh
python3 -m pip install -r requirements-docs.txt
python3 -m mkdocs serve
python3 -m mkdocs build --strict
```

## AI usage

The application’s optional Gemini integration writes grounded commentary and innings highlights, verifies generated claims, synthesizes Radio clips, and reviews chat. Match answers are computed server-side from stored facts. With a Gemini key and an explicit positive `GEMINI_ASK_DAILY_LIMIT`, unfamiliar questions can be sent to Gemini with the playing XIs for classification. The server accepts only a known calculation or an unambiguous player from the question. Model-written answers and statistics are discarded. Implementation and regression tests were developed with Codex assistance. [Gemini speech generation documentation](https://aistudio.google.com/docs/speech-generation)

The [CI workflow](.github/workflows/checks.yml) runs the backend suite, production build, live delivery check and Chrome tests on push and pull request. It needs no external AI keys.

## Local realtime verification

Start the production build with `HOST=127.0.0.1 PORT=3103 GEMINI_API_KEY='' npm start` after building. In a second terminal under `apps/web`, run `node check-live.mjs`. This check keeps 50 viewers connected for five simulator deliveries and then disconnects one viewer for three deliveries to check replay and live resumption. Keep Redis and PostgreSQL running during the check.

For the public check run `TEST_ORIGIN=https://krikbuzz-web-production.up.railway.app node check-live.mjs` from `apps/web`. The default opens 50 sockets together without a WebSocket retry. Use `TEST_RETRY_HANDSHAKE=1` to exercise the app’s retry timing on unopened sockets, up to three retries per viewer on setup and again for the reconnect. It never replaces a connected viewer during measurement. Use `TEST_BALL_COUNT=10` to measure ten balls instead of five. Set `TEST_IP_FAMILY=4` to isolate IPv4 WebSocket connections. Set `TEST_CONNECT_INTERVAL_MS=100` to diagnose staggered connections separately. Timings compare the stored ball timestamp with the receiving machine’s clock and include any clock skew. Any missing, out-of-order or late delivery fails the check.

### Reading the latency measurements

Join the `ball_commit` and `ball_broadcast` JSON logs by sequence. The simulator reports `transactionMs` including pool acquisition and `commitMs` for the COMMIT round trip. The hub puts `dispatchAtMs` on the WebSocket frame just before encoding. The test shows the elapsed time from the stored ball timestamp to dispatch and then from dispatch to the receiving client. The latter includes server queuing, the proxy, the network, client scheduling and clock skew. The `queueMs` log measures encoding and enqueueing on the hub, not network acknowledgement. Do not add it to the test's total. A hub on another replica can start broadcasting before the simulator receives its commit acknowledgement.

## Mobile checks

Open the site online first and wait for Live. On iOS, use Safari’s Share menu to add the app to the Home Screen, then launch from the icon. On Android, use the browser’s Install option. Reload in airplane mode to check the saved scorecard, then reconnect and check Rewind. For Voice, tap Speak, grant microphone access, review the transcript, submit and choose Read aloud. For alerts, sign in, allow notifications, background the app and open a wicket notification to verify the ball link.

Run `TEST_ORIGIN=https://krikbuzz-web-production.up.railway.app node check-pwa.mjs` in `apps/web` to check recovery from a stalled connection, the install manifest, service worker notification and offline scorecard in a temporary Chrome profile. Chrome injects the test event locally. Carrier connectivity, remote push transport and microphone hardware need separate checks.
