# Data model

PostgreSQL is the durable source of truth. Schema setup is assembled from the
feature modules and applied during server startup in a transaction protected
by an advisory lock. The schema uses additive `CREATE TABLE IF NOT EXISTS`,
`CREATE INDEX IF NOT EXISTS`, and selected `ALTER TABLE ... ADD COLUMN IF NOT
EXISTS` statements.

## Entity relationships

This diagram follows the foreign keys for scoring, predictions and fan activity.
A circle means zero is allowed. A fork means many rows can reference one parent.

```mermaid
erDiagram
    direction LR
    matches ||--o{ balls : records
    matches ||--o{ match_results : archives
    balls ||--o| commentary_jobs : queues
    balls ||--o{ radio_clips : provides
    matches ||--o{ predictions : receives
    users ||--o{ predictions : makes
    predictions ||--o| points_ledger : earns
    users ||--o{ sessions : opens
    matches ||--o{ chat_messages : hosts
    users ||--o{ chat_messages : writes
    chat_messages ||--o{ chat_reactions : receives
    users ||--o{ chat_reactions : adds
```

A ball belongs to a match through its match ID. A clip references both that
ID and the delivery sequence, so several languages can share one ball.

## Core entities

| Entity | Purpose | Important invariant |
|---|---|---|
| `matches` | Current simulator projection and control state. | One row is locked before a delivery is advanced. |
| `balls` | Durable, sequenced delivery log. | `(match_id, seq)` identifies a delivery; sequence is append-only. |
| `match_results` | Completed cycle snapshots. | History screens read saved snapshots, not a reconstructed current state. |
| `users` | Fan/admin identity and password hash. | Role is `fan` or `admin`; signup always creates a fan. |
| `sessions` | Bearer-token digests and expiry. | Raw bearer tokens are not stored; session expiry is seven days. |
| `predictions` | One user's bucket for an upcoming over. | Unique by user, match, cycle, innings, and over. |
| `points_ledger` | Points for settled predictions. | Compound key prevents duplicate settlement. |
| `chat_messages`, `chat_reactions` | Moderated chat and reactions. | Messages are inserted only after checks; reactions are unique per user/message/emoji. |
| `commentary_jobs`, `innings_summaries` | Optional AI writing work. | Rows are leased/retried and keyed to the match delivery or innings. |
| `radio_clips` | Shared generated audio. | One clip per match, sequence, and language. |
| `push_subscriptions`, `push_jobs` | Browser endpoints and queued wicket notifications. | Subscriptions belong to a user; jobs are keyed by endpoint and sequence. |
| `gemini_usage` | Per-feature UTC-day attempt counter. | Counters are shared across replicas and include failed attempts. |
| `service_metrics`, `admin_audit` | Recent instance diagnostics and admin action history. | Metrics are periodically refreshed; old metrics are cleaned up. |

Feature-specific schema definitions live beside their server behavior in
`apps/web/server/*.mjs`.

## Match projection and delivery log

The simulator calculates the next state with the cricket engine and persists
the updated projection plus ball in one transaction. Scorecard fields include
innings, batting/bowling figures, extras, partnerships, falls of wickets, over
totals, timeline, current sequence, target, and result.

Consumers should treat `balls` as the event history and `matches` as the
current projection. The WebSocket transport may include a `dispatchAtMs`
diagnostic field; it is transport metadata and is not stored on the ball.

## Prediction settlement

When an over ends, pending predictions for that cycle/innings/over are settled
in one update. Completed picks create ledger entries; void picks do not. This
keeps leaderboard totals idempotent if notifications or workers are retried.

## Retention considerations

The application does not currently implement an archival policy for the
delivery log. Operators should plan database backup, retention, and restore
procedures for their deployment. Do not delete match rows or balls manually:
foreign keys and history links depend on their sequence relationships.
