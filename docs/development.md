# Development and testing

## Requirements

- Node.js 24 or newer and npm.
- Docker Compose for the local PostgreSQL 17 and Redis 8 services.
- Chrome for browser checks.
- Gemini credentials only for explicit provider integration checks.

## Local setup

From the repository root:

```sh
docker compose -f compose.local.yaml up -d --wait
cd apps/web
npm ci
cp -n .env.example .env
npm run dev
```

Open `http://localhost:3000`. The app creates its schema and initializes the
`demo` match on startup. Public match viewing works as a guest; sign up to use
predictions, chat posting, and Ask.

Stop local dependencies from the repository root with:

```sh
docker compose -f compose.local.yaml stop
```

This stops containers without deleting the named PostgreSQL volume.

## Common commands

Run from `apps/web` unless noted:

| Command | Purpose |
|---|---|
| `npm ci` | Install the locked Node dependencies. |
| `npm test` | Run the Node test suite. Database/Redis integration tests skip if their test URLs are unset. |
| `npm run build` | Create the optimized Next.js production build and run TypeScript checks. |
| `npm start` | Start the production Node server after a build. |
| `npm run grant-admin -- fan@example.com` | Grant admin role to an existing account using the configured database. |

For a production-mode local run, build first, then set `HOST`, `PORT`,
`DATABASE_URL`, and `REDIS_URL` as needed before `npm start`.

## Integration and browser checks

Create a dedicated test database once from the repository root:

```sh
docker compose -f compose.local.yaml exec -T postgres \
  createdb -U postgres krikbuzz_test
```

Run database and Redis integration tests from `apps/web`:

```sh
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/krikbuzz_test \
TEST_REDIS_URL=redis://localhost:6379 npm test
```

The browser check targets a running production-mode app and uses Chrome:

```sh
export TEST_ORIGIN=http://127.0.0.1:3103
node check.mjs
node check-live.mjs
node check-pwa.mjs
```

`check.mjs` exercises navigation, mobile widths, account flows, predictions,
chat, Ask, scorecards, audio controls, offline reload, and rewind. It also
runs the helpers in `check-controls.mjs` and `check-history.mjs`. The latter
delays a history page while new balls arrive. It checks every sequence number,
the next page cursor, the selected delivery and the return to a 60-ball window.
The browser suite also checks blocked storage and recovery from a temporary
session lookup failure.

`check-live.mjs` opens 50 WebSocket clients by default and checks ordered
delivery, timing, disconnect, replay, and resumed live delivery. Use
`TEST_BALL_COUNT=10` to measure a longer sequence. Public checks use
`TEST_ORIGIN=https://krikbuzz-web-production.up.railway.app`; ensure the
simulator is available. It retries only connections that never complete their
initial handshake; established clients are not retried during delivery checks.
Set `TEST_RETRY_HANDSHAKE=0` to disable those setup retries.

`check-pwa.mjs` uses a temporary Chrome profile to check service-worker
recovery, manifest, notification display, and offline scorecard. `check-gemini.mjs`
makes real provider requests with synthetic data and can incur charges; run it
only when explicitly validating Gemini and with a dedicated test database.

## CI

`.github/workflows/checks.yml` runs on pushes and pull requests with Node 24,
PostgreSQL 17, and Redis 8. It installs dependencies, runs `npm test`, builds
the app, starts it, then runs live delivery, browser, and PWA checks. CI does
not require external AI credentials.

## Documentation preview

From the repository root:

```sh
python3 -m pip install -r requirements-docs.txt
python3 -m mkdocs serve
python3 -m mkdocs build --strict
```
