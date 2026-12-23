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

The ground-truth cricket model covers the simulator’s T20 delivery types. Rain rules, substitutions, third-umpire reversals and licensed feeds would require provider-specific normalization and corrections. The analytics probability is an illustrative estimate. Browser offline mode uses the last public snapshot. HTTP delivery history streams the original JSON shape in batches of 500 through a fixed sequence. WebSockets separate live viewers from clients more than 250 deliveries behind. An archival policy is still needed for long-running deployments.

## Scheduling and AI usage

After each delivery the simulator schedules its next transaction near the 2.8-second deadline. The database lock and database clock still decide which replica can advance. A losing replica waits for the remaining interval. Paused matches are checked every half-second. The writing worker wakes on delivery and checks for retries every five seconds.

When viewer gating is enabled, a connected local socket or a positive client count in a replica heartbeat from the past 15 seconds qualifies. The viewer check only affects background AI work. Each configured feature reserves an attempt with an atomic PostgreSQL upsert keyed by UTC day and feature. In per-delivery mode the queue checks the commentary allowance before insertion. In reuse mode, the worker checks cached outcomes before reserving a new attempt. A daily limit applies to attempts across all users of a database. A provider outage or exhausted moderation allowance leaves messages unpublished.


## Evidence and moderation

The answer service normalizes questions and maps supported wording to fixed calculations. It resolves player names against the two current lineups and asks for a full name when a surname matches twice. Recent-over calculations read the current innings through the sequence in the selected snapshot. They ignore partial overs and require six legal balls per completed over. The response includes links to the first and last deliveries of the range.

Reusable commentary is keyed by batter runs, total runs, extras, dismissal and free-hit status. The writer receives those fields alone. The app checks figures, requests a second model review and only then stores the phrase. Current names and scores come from the delivery. The model can still make language errors. Score-based commentary remains available while verification is pending or fails.

Chat and reactions have separate ten-second limits under the same user lock. A rejected message never enters chat history. Workers clean expired sessions, rate-limit rows and stale instance metrics every 15 minutes. Predictions for one over settle in a single update. The ranking view ignores old ledger rows associated with void overs.
