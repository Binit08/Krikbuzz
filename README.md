# Krikbuzz Live

A simulated T20 match centre with a live scorecard, reconnect replay, fan predictions, chat, commentary, voice questions, analysis, and wicket alerts.

## Run locally

Use Node.js 24+, npm, and PostgreSQL 17+. Redis is optional for delivery hints between app instances.

```sh
cd apps/web
npm ci
cp .env.example .env
npm run dev
```

Set `DATABASE_URL` in `.env` to a dedicated PostgreSQL database. The application creates its tables and starts the `demo` match on startup. Set `REDIS_URL` to enable Redis. Open `http://localhost:3000` for a guest session. Sign up for a fan account to predict, chat, or send questions.

To grant admin access to a known account, run `npm run grant-admin -- fan@example.com` from `apps/web` with access to the database. Registration does not control roles.

Run `npm run build && npm start` to test the production build and service worker. The root Dockerfile provides the same setup for Railway. Set `TRUST_PROXY=1` only behind a proxy that appends the client address to `X-Forwarded-For`.

## Feature behaviour

- The built-in simulator plays two T20 innings, scores extras separately, rotates strike, keeps delivery sequence numbers across cycles, and starts another match automatically.
- Over predictions stay open until the first delivery, including a wide or no-ball. Exact buckets earn 10 points and adjacent buckets earn 3. Incomplete and unplayed overs are void. Rankings carry across demo matches.
- PostgreSQL stores approved chat and reactions. A server-side rules filter always runs. Setting `GEMINI_API_KEY` adds model moderation, and provider failures return a retryable error.
- The answer service uses approved score queries and shows evidence. Score commentary is always available. With Gemini configured, background workers write original commentary and three-highlight recaps, review the prose against scorecard evidence, and retry failed jobs. Radio generates shared, on-demand WAV clips in English, Hindi, and Hinglish. The player falls back to browser speech when clip generation or playback fails. Set `GEMINI_TTS_MODEL` or `GEMINI_TTS_VOICE` to override the defaults.
- The scorecard is stored in IndexedDB, and the service worker caches the public shell. To enable push, set `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, and `VAPID_PRIVATE_KEY`. The inbox uses stored wickets. Shot coordinates require a provider that records them.
- The only cricket feed is the simulator. No licensed feed or fabricated shot coordinates are shown.

## Verification

```sh
cd apps/web
npm test
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/krikbuzz_test \
TEST_REDIS_URL=redis://localhost:6379 npm test
TEST_ORIGIN=http://localhost:3000 node check.mjs
```

Use a dedicated test database. Integration tests create temporary schemas, and the account test creates a temporary user. The browser check uses Chrome, creates a test fan, and tests the production build, including service-worker reload. PostgreSQL and Redis tests are skipped when their URLs are missing.

See [TEST_REPORT.md](TEST_REPORT.md) for local results and [ARCHITECTURE.md](ARCHITECTURE.md) for data flow and public endpoints. [PROPOSAL.md](PROPOSAL.md) is the original plan.

## AI usage

The application’s optional Gemini integration writes grounded commentary and innings highlights, verifies generated claims, synthesizes Radio clips, and reviews chat. Match answers are computed server-side from stored facts. Implementation and regression tests were developed with Codex assistance. [Gemini speech generation documentation](https://aistudio.google.com/docs/speech-generation)
