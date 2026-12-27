# Krikbuzz Live

[![Krikbuzz checks](https://github.com/Binit08/Krikbuzz/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Binit08/Krikbuzz/actions/workflows/checks.yml)

**[Watch the live demo](https://krikbuzz-web-production.up.railway.app/#live)** · [Match history](https://krikbuzz-web-production.up.railway.app/#history) · [Documentation](https://binit08.github.io/Krikbuzz/) · [API reference](docs/api-reference.md)

Follow a simulated India–Australia T20 match, ball by ball. Rewind a wicket while the score keeps moving, predict the next over, or ask who scored the most runs and check the answer against the scorecard.

[![Krikbuzz live match showing India batting, the current over, Radio and a prediction card](docs/images/live-match.png)](https://krikbuzz-web-production.up.railway.app/#live)

The simulator uses the [24 June 2024 playing XIs](https://www.cricketworld.com/cricket/australia-vs-india/match/players/72877). It generates scores, bowling rotations and results, then automatically starts the next match.

## Try it in a minute

| Open | What to try |
| --- | --- |
| [Live](https://krikbuzz-web-production.up.railway.app/#live) | Scroll back through commentary, open a delivery and choose **Go live** to catch up. |
| [Match history](https://krikbuzz-web-production.up.railway.app/#history) | Pick a completed match and compare the two innings. |
| [Ask](https://krikbuzz-web-production.up.railway.app/#ask) | Sign in and ask “Who is the top scorer?” Follow the evidence link to the right innings. |
| Predictions | Sign in and pick a runs range before the first ball of the over. An exact pick earns 10 points and an adjacent pick earns 3. |

Guests can watch without an account. The [public judge login](https://krikbuzz-web-production.up.railway.app/#judge-login) displays shared demo credentials. Its pause, resume and step controls affect everyone watching.

## Architecture diagrams

[System overview](https://binit08.github.io/Krikbuzz/architecture/#system-architecture) · [WebSocket replay](https://binit08.github.io/Krikbuzz/architecture/#websocket-replay) · [Database relationships](https://binit08.github.io/Krikbuzz/data-model/#entity-relationships) · [AI processing](https://binit08.github.io/Krikbuzz/features/assistant-media/#ai-processing) · [Railway deployment](https://binit08.github.io/Krikbuzz/operations/#railway-topology)

## How the live feed works

The Node.js server commits each delivery to PostgreSQL before broadcasting it over WebSockets. Every ball has a sequence number. When a browser reconnects, it sends the last number it saw so the server can replay missing deliveries in order. Redis helps wake other replicas.

The Next.js client keeps the latest scorecard in IndexedDB for offline viewing. With browser storage blocked, the app still works online, but session changes and preferences can be lost on reload.

## Run locally

Use **Node.js 24+**, npm and Docker Compose. From the repository root, start the local PostgreSQL 17 and Redis 8 services with Docker Compose. They listen on loopback only. The example database credentials are for local use only.

```sh
docker compose -f compose.local.yaml up -d --wait
cd apps/web
npm ci
cp -n .env.example .env
npm run dev
```

The example connection strings match Compose. For existing services, set `DATABASE_URL` and `REDIS_URL` in `apps/web/.env`. The application creates its tables and starts the `demo` match on startup. Run `docker compose -f compose.local.yaml stop` from the repository root to stop both local services and retain match data. Open [localhost:3000](http://localhost:3000) for a guest session. Sign up for a fan account to predict, chat, or send questions.

For a production build with offline support, run `npm run build && npm start` from `apps/web`.

## Test the app

Run `npm test` in `apps/web` for the core suite. The [testing guide](docs/development.md#integration-and-browser-checks) covers the dedicated test database, Redis and Chrome setup.

| Check | Coverage |
| --- | --- |
| `npm test` with test services | Scoring across 1,000 simulated matches, API contracts, accounts and replay |
| `node check.mjs` | 25 views across five widths, feed continuity, history links, fan interactions and session recovery |
| `node check-live.mjs` | 50 concurrent viewers, delivery order, latency and replay after reconnect |
| `node check-pwa.mjs` | Install manifest, service worker, local notification and offline scorecard |

## Explore the project

- [Architecture](docs/architecture.md) and [data model](docs/data-model.md) explain how the simulator, database and live feed fit together.
- [Fan features](docs/features/fan-engagement.md) covers predictions, rankings and chat moderation.
- [Ask and Radio](docs/features/assistant-media.md) covers voice questions and commentary in English, Hindi and Hinglish.
- [Configuration](docs/configuration.md) and [Railway deployment](docs/operations.md) cover optional providers, limits and health checks.
- [Security](docs/security.md) explains roles and the public demo account. [Troubleshooting](docs/troubleshooting.md) covers common failures.
- [Reference material](reference/README.md) includes the dated verification report.

## AI usage

The application’s optional Gemini integration writes grounded commentary and innings highlights, verifies generated claims, synthesizes Radio clips, and reviews chat. Match answers are computed server-side from stored facts. With a Gemini key and an explicit positive `GEMINI_ASK_DAILY_LIMIT`, unfamiliar questions can be sent to Gemini with the playing XIs for classification. The server accepts only a known calculation or an unambiguous player from the question. Model-written answers and statistics are discarded. Implementation and regression tests were developed with Codex assistance. [Gemini speech generation documentation](https://aistudio.google.com/docs/speech-generation)

<details>
<summary>Provider budgets, latency measurements and device checks</summary>

## Gemini and notifications

Keep server keys in the ignored `apps/web/.env` file. The example enables a low-usage configuration when a Gemini key is present. With `GEMINI_VIEWERS_ONLY=1`, new background commentary and innings recaps require a connected match viewer on at least one instance. Queued work may finish after viewers leave. Completed recaps can also be requested on demand. Scores continue at all times.

| Setting | Example daily attempts | Behaviour when exhausted |
|---|---:|---|
| `GEMINI_COMMENTARY_DAILY_LIMIT` | 300 | Cached phrasing remains available. New outcomes use score-based lines |
| `GEMINI_SUMMARY_DAILY_LIMIT` | 20 | Scorecard highlights remain available |
| `GEMINI_RADIO_DAILY_LIMIT` | 60 | Existing clips and text commentary remain available |
| `GEMINI_ASK_DAILY_LIMIT` | 100 | Direct scorecard questions continue to work. Unrecognized wording receives a refusal |
| `GEMINI_CHAT_DAILY_LIMIT` | 200 | New messages receive HTTP 503 until moderation is available |

The limits apply per database across replicas and reset at UTC midnight. An attempt includes failures. Writing and checking a line or recap can make two requests. These limits do not cap charges in dollars. The local example enables `GEMINI_REUSE_OUTCOMES=1`. Gemini writes a context-free sentence for an outcome, and a second call checks it against that outcome. On a match, the app reuses the sentence with current names and totals. The feed labels reused phrasing. For original generation on each watched delivery, set `GEMINI_REUSE_OUTCOMES=0`. At 2.8 seconds per ball, 300 attempts in that mode last about 14 minutes without retries. An omitted limit disables new attempts in production and is unlimited in development. Zero disables new attempts. Set `GEMINI_VIEWERS_ONLY=0` for unattended commentary. Keep the same configuration on all replicas.

To enable push, use a matching VAPID key pair and a contact URI such as `mailto:your-address@example.com` for `VAPID_SUBJECT`. Keep the private key stable across deployments. Changing it requires a new subscription.

To explicitly exercise Gemini, run `TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/krikbuzz_test node --env-file=.env check-gemini.mjs` from `apps/web`. This sends up to six real requests using synthetic match and chat data. Add `TEST_ALL_LANGUAGES=1` for two more speech requests in Hindi and Hinglish. It uses separate counters in a temporary schema and can incur provider charges.

## Local realtime verification

Start the production build with `HOST=127.0.0.1 PORT=3103 GEMINI_API_KEY='' npm start` after building. In a second terminal under `apps/web`, run `node check-live.mjs`. This check keeps 50 viewers connected for five simulator deliveries and then disconnects one viewer for three deliveries to check replay and live resumption. Keep Redis and PostgreSQL running during the check.

For the public check run `TEST_ORIGIN=https://krikbuzz-web-production.up.railway.app node check-live.mjs` from `apps/web`. The default opens 50 sockets together and retries incomplete handshakes. Use `TEST_RETRY_HANDSHAKE=0` to disable setup retries. It never replaces a connected viewer during measurement. Use `TEST_BALL_COUNT=10` to measure ten balls instead of five. Set `TEST_IP_FAMILY=4` to isolate IPv4 WebSocket connections. Set `TEST_CONNECT_INTERVAL_MS=100` to diagnose staggered connections separately. Timings compare the stored ball timestamp with the receiving machine’s clock and include any clock skew. Any missing, out-of-order or late delivery fails the check.

### Reading the latency measurements

Join the `ball_commit` and `ball_broadcast` JSON logs by sequence. The simulator reports `transactionMs` including pool acquisition and `commitMs` for the COMMIT round trip. The hub puts `dispatchAtMs` on the WebSocket frame just before encoding. The test shows the elapsed time from the stored ball timestamp to dispatch and then from dispatch to the receiving client. The latter includes server queuing, the proxy, the network, client scheduling and clock skew. The `queueMs` log measures encoding and enqueueing on the hub, not network acknowledgement. Do not add it to the test's total. A hub on another replica can start broadcasting before the simulator receives its commit acknowledgement.

## Mobile checks

Open the site online first and wait for Live. On iOS, use Safari’s Share menu to add the app to the Home Screen, then launch from the icon. On Android, use the browser’s Install option. Reload in airplane mode to check the saved scorecard, then reconnect and check Rewind. For Voice, tap Speak, grant microphone access, review the transcript, submit and choose Read aloud. For alerts, sign in, allow notifications, background the app and open a wicket notification to verify the ball link.

Run `TEST_ORIGIN=https://krikbuzz-web-production.up.railway.app node check-pwa.mjs` in `apps/web` to check recovery from a stalled connection, the install manifest, service worker notification and offline scorecard in a temporary Chrome profile. Chrome injects the test event locally. Carrier connectivity, remote push transport and microphone hardware need separate checks.

</details>
