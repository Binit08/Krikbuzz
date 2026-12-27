# Configuration

Copy `apps/web/.env.example` to `apps/web/.env` for local development. Keep
secrets in environment variables or the deployment's secret manager; never
commit `.env`.

## Runtime

| Variable | Required | Default / behavior |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string. Server startup fails without it. |
| `REDIS_URL` | No | Optional Redis URL for cross-replica delivery hints. Without it, database notifications and polling remain active. |
| `HOST` | No | `0.0.0.0`. |
| `PORT` | No | `3000`. |
| `NODE_ENV` | Deployment-managed | Node/Next runtime mode. In production, omitted AI daily limits disable new attempts. |

## Gemini integration

| Variable | Required | Default / behavior |
|---|---|---|
| `GEMINI_API_KEY` | No | Enables model-backed features. Keep the key server-side. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` for text features. |
| `GEMINI_TTS_MODEL` | No | `gemini-3.8-flash-lite-tts` for audio generation. |
| `GEMINI_TTS_VOICE` | No | `Puck`. |
| `GEMINI_VIEWERS_ONLY` | No | If exactly `1`, background commentary/summary work requires an active local or recently reported viewer. |
| `GEMINI_REUSE_OUTCOMES` | No | Example config sets `1`; reuses verified, context-free outcome phrases to reduce repeated model calls. |

Per-day attempt caps are UTC-based, shared across replicas, and count failures
and retries. Commentary and summary generation may use more than one provider
request per job.

| Variable | Feature |
|---|---|
| `GEMINI_COMMENTARY_DAILY_LIMIT` | Background delivery commentary. |
| `GEMINI_SUMMARY_DAILY_LIMIT` | Innings highlight narration. |
| `GEMINI_RADIO_DAILY_LIMIT` | Shared limit for generated Radio, Rewind, and Ask audio. |
| `GEMINI_ASK_DAILY_LIMIT` | Classification of unfamiliar Ask questions. |
| `GEMINI_CHAT_DAILY_LIMIT` | Model chat moderation. |

An omitted limit means unlimited attempts outside production and zero new
attempts in production. Set a limit to `0` to disable attempts for that feature.
These are request-count limits, not dollar-denominated billing caps.

## Web Push

| Variable | Required | Purpose |
|---|---|---|
| `VAPID_SUBJECT` | All three required | Contact URI, for example `mailto:ops@example.test`. |
| `VAPID_PUBLIC_KEY` | All three required | Public key returned to the browser. |
| `VAPID_PRIVATE_KEY` | All three required | Server-only signing key. Keep it stable across deployments. |

Generate a matching key pair with `npx web-push generate-vapid-keys`. Rotating
the key pair requires clients to create new subscriptions.

## Reverse proxy trust

| Variable | Default | Purpose |
|---|---|---|
| `TRUST_PROXY` | `0` | Set to `1` only when running behind a trusted proxy that appends the client address to `X-Forwarded-For`. |
| `TRUSTED_PROXY_IPS` | Empty | Optional comma-separated exact proxy IP allowlist. |

Do not enable proxy trust on a directly exposed server. A proxy allowlist is
recommended when enabling it.

## Test-only variables

| Variable | Purpose |
|---|---|
| `TEST_DATABASE_URL` | Dedicated PostgreSQL database for integration tests. |
| `TEST_REDIS_URL` | Redis URL for Redis integration tests. |
| `TEST_ORIGIN` | Target origin for browser and live delivery checks. |
| `TEST_FAN_COUNT` | Realtime integration-test client count; default 50. |
| `TEST_BALL_COUNT` | `check-live.mjs` measured deliveries; default 5, allowed 1-100. |
| `TEST_RETRY_HANDSHAKE` | `0` disables retry of connections that never complete their initial handshake. |
| `TEST_IP_FAMILY` | Optional network family for WebSocket tests; `4` isolates IPv4. |
| `TEST_CONNECT_INTERVAL_MS` | Optional delay between test socket starts. |
| `TEST_ALL_LANGUAGES` | `1` adds Hindi and Hinglish provider requests to the Gemini check. |

Use a dedicated test database. Integration tests create temporary schemas and
some tests create temporary users.
