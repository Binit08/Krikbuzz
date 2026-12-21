# Krikbuzz architecture

The same-origin Node server hosts the Next.js interface, HTTP API, and WebSocket upgrade. Each replica can run background work. PostgreSQL row locks determine which replica advances the simulator, and workers lease queued jobs via `FOR UPDATE SKIP LOCKED`.

```mermaid
flowchart LR
  Browser -->|HTTP and WebSocket| App[App replicas]
  App -->|Read and write| PG[(PostgreSQL)]
  PG -->|Notifications| App
  App -->|Delivery hints| Redis[(Redis)]
  Redis --> App
  PG -->|Leased work| Worker[Background loops]
  Worker --> Gemini[Optional Gemini provider]
  Worker --> Push[Browser push services]
```

## Storage and replay

A persisted match row holds the current projection. The cricket engine computes the next state, and a single transaction updates the match, appends its sequenced delivery, settles eligible predictions and queues optional commentary and push work. Completed matches keep their own scorecard snapshots. PostgreSQL remains authoritative for ordering and reconnect. Notifications and Redis wake replica readers, and periodic reconciliation covers missed hints.

A new socket is associated with a match ID and sequence cursor. Replicas read committed deliveries in ascending order and send a score snapshot once caught up. The browser keeps a bounded visible feed and stores its scorecard and cursor in IndexedDB. A reconnect uses the cursor, then computes the missed range from stored deliveries. Socket heartbeats discard abandoned connections.

Session tokens are opaque, stored as digests, expire in seven days, and can be revoked at logout. Public routes expose scores and rankings. Role enforcement and prediction windows are evaluated server-side. Predictions and their points ledger use compound keys for idempotency. Chat acquires a per-user transaction lock before applying the sliding rate limit. Provider outages can leave pending commentary or summary jobs or disallow chat publication when model moderation is configured.

## Contract

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | PostgreSQL-backed readiness with `{"status":"ok"}` |
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | Account and bearer session |
| GET | `/api/me`, `/api/me/predictions`, `/api/me/stats` | Authenticated profile and picks |
| GET | `/api/matches`, `/api/matches/demo` | Match discovery and current projection |
| GET | `/api/matches/demo/balls?since=0` | Ordered delivery log |
| WS | `/ws?matchId=demo&since=0` | Sequenced `ball` events and score snapshots |
| GET | `/api/matches/demo/scorecard`, `/commentary`, `/results`, `/summary`, `/analytics`, `/rewind` | Match views |
| POST | `/api/matches/demo/predictions`, `/ask`, `/chat` | Authenticated pick, question, or message |
| GET | `/api/matches/demo/leaderboard`, `/chat` | Public rankings and chat |
| POST | `/api/matches/demo/chat/:id/reactions`, `/what-if` | Authenticated reaction and public hypothetical calculator |
| GET | `/api/notifications`, `/api/admin/metrics` | Wicket inbox and protected diagnostics |
| POST / DELETE | `/api/notifications/subscriptions` | Authenticated Web Push registration |
| POST | `/api/matches/demo/simulate` | Protected control with a guarded ten-second pause |

## Trade-offs

Next.js and the Node HTTP server share a deployment and origin. The application has SQL-backed work leases, PostgreSQL notifications and optional Redis hints. It uses one simulator match and a rolling audio cache. Opt-in Radio requests share one database-leased audio asset per language and delivery. The streaming endpoint supports HTTP byte ranges, and the browser falls back to device speech. The simulator and these playback mechanisms can be verified locally.

The ground-truth cricket model covers the simulator’s T20 delivery types. Rain rules, substitutions, third-umpire reversals and licensed feeds would require provider-specific normalization and corrections. The analytics probability is an illustrative estimate. Browser offline mode uses the last public snapshot. Large historical sequences should use bounded continuation in clients and merit an archival policy before sustained production traffic.
