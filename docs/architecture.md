# Architecture

## Runtime components

The root `Dockerfile` builds the Next.js app from `apps/web` and starts
`apps/web/server.mjs`. One Node process serves the UI, JSON API, and WebSocket
upgrade on the same origin.

| Component | Responsibility |
|---|---|
| Next.js client | Hash navigation, live state, scorecard, fan features, audio and PWA shell. |
| Node HTTP server | Same-origin API, security headers, WebSocket upgrade, simulator and workers. |
| PostgreSQL | Authoritative match state, delivery log, identities, prediction ledger, chat, queues and metrics. |
| Redis (optional) | Cross-replica delivery wake-up hints. PostgreSQL remains authoritative. |
| Gemini (optional) | Reviewed commentary/highlights, audio generation, question classification and chat moderation. |
| Browser push services (optional) | Deliver queued wicket alerts to subscribed browsers. |

## Delivery lifecycle

1. Each replica runs the simulator loop. A PostgreSQL row lock and match clock
   decide which replica can advance the next delivery.
2. One transaction appends the ball, updates the match projection, settles
   predictions and queues eligible background work.
3. PostgreSQL notification wakes local WebSocket readers; Redis can notify
   other replicas. A periodic poll reconciles missed notifications.
4. Each replica reads committed balls in sequence and sends them to connected
   clients. It then sends a score snapshot at the caught-up sequence.
5. A reconnect supplies its last accepted sequence. The server replays history
   before returning the client to the live state.

The sequence in PostgreSQL is the ordering authority. Redis messages are
hints, not a second event store. Large replays are kept separate from viewers
close to the live edge.

## Process startup and background work

At startup the server:

1. Connects to PostgreSQL and applies idempotent schema setup under an advisory
   lock.
2. Provisions the public demo judge account and initializes the `demo` match
   if needed.
3. Prepares Next.js, opens the WebSocket server, and starts the simulator.
4. Starts periodic workers for commentary, innings summaries, push delivery,
   instance metrics, and expired-record cleanup.

Workers claim queued jobs with PostgreSQL row locking (`SKIP LOCKED`) so
multiple replicas do not process the same job at once.

## Browser state and offline behavior

The live client maintains a bounded in-memory ball feed, uses sequence cursors
for reconnect, and loads earlier history only when requested. It writes the
latest public score snapshot to IndexedDB. The service worker caches only the
public shell and static assets; it does not cache private API responses.

Authentication tokens and draft forms are kept in browser `sessionStorage`.
See [Security](security.md) for the trust boundaries.

## Failure and degradation behavior

- PostgreSQL is required for health, match state, API requests, and simulator
  progress.
- Redis is optional; periodic database polling remains available when Redis is
  absent or degraded.
- Gemini is optional. Score-based commentary, computed summaries, and supported
  scorecard answers remain available without model output.
- Web Push requires VAPID configuration and browser support; the match inbox
  does not depend on push.
- Network loss causes the client to reconnect with its last sequence. The
  offline scorecard can show only the last saved snapshot.

See [Data model](data-model.md), [Configuration](configuration.md), and
[Deployment and operations](operations.md).
